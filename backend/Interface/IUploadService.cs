namespace RestroMenu.Interface;

/// <summary>Stores uploaded images (JPEG, PNG, GIF, WebP) and returns their public URL.</summary>
public interface IUploadService
{
    Task<string> SaveImageAsync(IFormFile? file, CancellationToken ct = default);
}
