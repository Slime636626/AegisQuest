using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Strict validator enforcing mandatory photo proof before a quest can be submitted.
/// </summary>
public sealed class QuestProofValidator
{
    /// <summary>Minimum allowed image payload size in bytes (prevents empty/stub files).</summary>
    public const int MinImageBytes = 16;

    /// <summary>Maximum allowed image payload size in bytes (15 MiB).</summary>
    public const int MaxImageBytes = 15 * 1024 * 1024;

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".heic", ".bmp", ".gif"
    };

    /// <summary>
    /// Validates whether a quest can be submitted with the supplied proof photo bytes and path.
    /// Rejects submission whenever <paramref name="requiresPhotoProof"/> is true and proof data is missing or invalid.
    /// </summary>
    /// <param name="requiresPhotoProof">Whether the parent enabled mandatory photo proof for the quest.</param>
    /// <param name="proofBytes">Raw bytes of the selected image file.</param>
    /// <param name="proofPathOrFileName">Optional file path or filename of the selected image.</param>
    /// <returns>A <see cref="ProofValidationResult"/> describing pass or rejection.</returns>
    public ProofValidationResult ValidateSubmission(
        bool requiresPhotoProof,
        byte[]? proofBytes,
        string? proofPathOrFileName)
    {
        if (!requiresPhotoProof)
        {
            return new ProofValidationResult(true);
        }

        if (string.IsNullOrWhiteSpace(proofPathOrFileName))
        {
            return new ProofValidationResult(
                false,
                ErrorCode: "PHOTO_PATH_MISSING",
                ErrorMessage: "Najprv vyber fotku ako dôkaz splnenia úlohy.");
        }

        var ext = Path.GetExtension(proofPathOrFileName);
        if (!string.IsNullOrEmpty(ext) && !AllowedExtensions.Contains(ext))
        {
            return new ProofValidationResult(
                false,
                ErrorCode: "UNSUPPORTED_IMAGE_FORMAT",
                ErrorMessage: "Vyber prosím obrázok (JPG, PNG, WEBP alebo GIF).");
        }

        if (proofBytes is null || proofBytes.Length == 0)
        {
            return new ProofValidationResult(
                false,
                ErrorCode: "PHOTO_BYTES_MISSING",
                ErrorMessage: "Fotka sa nenačítala. Vyber prosím skutočný obrázok.");
        }

        if (proofBytes.Length < MinImageBytes)
        {
            return new ProofValidationResult(
                false,
                ErrorCode: "PHOTO_TOO_SMALL",
                ErrorMessage: "Vybraný súbor nevyzerá ako platná fotka.");
        }

        if (proofBytes.Length > MaxImageBytes)
        {
            return new ProofValidationResult(
                false,
                ErrorCode: "PHOTO_TOO_LARGE",
                ErrorMessage: "Fotka je príliš veľká. Vyber prosím menšiu fotku.");
        }

        if (!HasValidImageSignature(proofBytes))
        {
            return new ProofValidationResult(
                false,
                ErrorCode: "INVALID_IMAGE_SIGNATURE",
                ErrorMessage: "Tento súbor nie je skutočný obrázok.");
        }

        return new ProofValidationResult(true);
    }

    /// <summary>
    /// Validates a <see cref="QuestItem"/> directly before transitioning it to pending approval.
    /// </summary>
    /// <param name="quest">The quest being submitted.</param>
    /// <returns>Validation result.</returns>
    public ProofValidationResult ValidateQuest(QuestItem quest)
    {
        ArgumentNullException.ThrowIfNull(quest);
        return ValidateSubmission(
            quest.RequiresPhotoProof,
            quest.ProofBytes,
            quest.ProofFilePath ?? quest.ProofFileName);
    }

    /// <summary>
    /// Checks common raster image magic bytes (JPEG, PNG, GIF, BMP, WEBP).
    /// </summary>
    private static bool HasValidImageSignature(ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length < 12)
            return false;

        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47 &&
            bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A)
            return true;

        // JPEG: FF D8 FF
        if (bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF)
            return true;

        // GIF: GIF87a / GIF89a
        if (bytes[0] == (byte)'G' && bytes[1] == (byte)'I' && bytes[2] == (byte)'F' && bytes[3] == (byte)'8')
            return true;

        // BMP: BM
        if (bytes[0] == (byte)'B' && bytes[1] == (byte)'M')
            return true;

        // WEBP: RIFF....WEBP
        if (bytes[0] == (byte)'R' && bytes[1] == (byte)'I' && bytes[2] == (byte)'F' && bytes[3] == (byte)'F' &&
            bytes[8] == (byte)'W' && bytes[9] == (byte)'E' && bytes[10] == (byte)'B' && bytes[11] == (byte)'P')
            return true;

        return false;
    }
}
