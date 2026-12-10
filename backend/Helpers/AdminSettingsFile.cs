using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace RestroMenu.Helpers;

/// <summary>Reads/writes Admin:Token in appsettings.json while preserving every other setting.</summary>
public static class AdminSettingsFile
{
    public static void WriteToken(string path, string token)
    {
        JsonObject root;
        if (File.Exists(path))
        {
            var text = File.ReadAllText(path);
            root = JsonNode.Parse(text, documentOptions: new JsonDocumentOptions
            {
                CommentHandling = JsonCommentHandling.Skip,
                AllowTrailingCommas = true
            }) as JsonObject ?? new JsonObject();
        }
        else
        {
            root = new JsonObject();
        }

        if (root["Admin"] is not JsonObject admin)
        {
            admin = new JsonObject();
            root["Admin"] = admin;
        }
        admin["Token"] = token;

        var json = root.ToJsonString(new JsonSerializerOptions
        {
            WriteIndented = true,
            Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
        });

        // Write atomically so a crash never leaves a half-written settings file.
        var temp = path + ".tmp";
        File.WriteAllText(temp, json + Environment.NewLine, new UTF8Encoding(false));
        File.Move(temp, path, overwrite: true);
    }
}
