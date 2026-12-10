using RestroMenu.Helpers;
using RestroMenu.Interface;

namespace RestroMenu.Services;

/// <summary>Stores uploaded images under App_Data/uploads and serves them at /uploads/{file}.</summary>
public sealed class UploadService(IConfiguration configuration, IWebHostEnvironment env, ILogger<UploadService> logger) : IUploadService
{
    public static string UploadsPath(string contentRoot) => Path.Combine(contentRoot, "App_Data", "uploads");

    private readonly string _root = UploadsPath(env.ContentRootPath);
    private readonly long _maxBytes = (configuration.GetValue<int?>("Uploads:MaxFileSizeMB") ?? 5) * 1024L * 1024L;

    public async Task<string> SaveImageAsync(IFormFile? file, CancellationToken ct = default)
    {
        if (file is null || file.Length == 0) throw AppException.BadRequest("Please choose an image file.");
        if (file.Length > _maxBytes) throw AppException.BadRequest($"Image is too large. Maximum size is {_maxBytes / 1024 / 1024} MB.");

        // Trust the file's actual bytes, not its name or declared content type.
        var header = new byte[12];
        await using (var peek = file.OpenReadStream())
        {
            var read = await peek.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, ct);
            if (read < 4) throw AppException.BadRequest("The file is not a valid image.");
        }

        var extension = DetectExtension(header)
            ?? throw AppException.BadRequest("Only JPG, PNG, WEBP and GIF images are supported.");

        Directory.CreateDirectory(_root);
        var fileName = $"{Guid.NewGuid():N}{extension}";
        var fullPath = Path.Combine(_root, fileName);

        await using (var target = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true))
        await using (var source = file.OpenReadStream())
        {
            await source.CopyToAsync(target, ct);
        }

        logger.LogInformation("Stored uploaded image {File} ({Bytes} bytes)", fileName, file.Length);
        return $"/uploads/{fileName}";
    }

    private static string? DetectExtension(byte[] h)
    {
        if (h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF) return ".jpg";
        if (h[0] == 0x89 && h[1] == 0x50 && h[2] == 0x4E && h[3] == 0x47) return ".png";
        if (h[0] == (byte)'G' && h[1] == (byte)'I' && h[2] == (byte)'F' && h[3] == (byte)'8') return ".gif";
        if (h[0] == (byte)'R' && h[1] == (byte)'I' && h[2] == (byte)'F' && h[3] == (byte)'F'
            && h[8] == (byte)'W' && h[9] == (byte)'E' && h[10] == (byte)'B' && h[11] == (byte)'P') return ".webp";
        return null;
    }
}
