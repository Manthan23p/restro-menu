using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

[Route("api/admin/uploads")]
public class UploadsController(IUploadService uploads) : AdminControllerBase
{
    /// <summary>Upload an image (JPG/PNG/WEBP/GIF). Returns a URL to store on a category, item or the logo.</summary>
    [HttpPost]
    [RequestSizeLimit(10 * 1024 * 1024)]
    [Consumes("multipart/form-data")]
    public async Task<UploadResultDto> Upload(IFormFile file, CancellationToken ct) =>
        new(await uploads.SaveImageAsync(file, ct));
}
