using AegisQuest.Desktop.Models;
using AegisQuest.Desktop.Services;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class QuestProofValidatorTests
{
    private readonly QuestProofValidator _validator = new();

    private static byte[] CreateMinimalPngBytes() =>
    [
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
        0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01
    ];

    [Fact]
    public void ValidateSubmission_WhenPhotoRequiredAndMissing_Rejects()
    {
        var missingPath = _validator.ValidateSubmission(true, CreateMinimalPngBytes(), null);
        var missingBytes = _validator.ValidateSubmission(true, null, "proof.png");
        var emptyBytes = _validator.ValidateSubmission(true, [], "proof.png");

        Assert.False(missingPath.IsValid);
        Assert.Equal("PHOTO_PATH_MISSING", missingPath.ErrorCode);

        Assert.False(missingBytes.IsValid);
        Assert.Equal("PHOTO_BYTES_MISSING", missingBytes.ErrorCode);

        Assert.False(emptyBytes.IsValid);
        Assert.Equal("PHOTO_BYTES_MISSING", emptyBytes.ErrorCode);
    }

    [Fact]
    public void ValidateSubmission_WhenPhotoRequiredAndValidPng_Accepts()
    {
        var result = _validator.ValidateSubmission(true, CreateMinimalPngBytes(), "/tmp/homework.png");

        Assert.True(result.IsValid);
        Assert.Null(result.ErrorCode);
    }

    [Fact]
    public void ValidateSubmission_WhenPhotoRequiredAndFakeTextBytes_Rejects()
    {
        var fakeBytes = System.Text.Encoding.UTF8.GetBytes("not a real image payload at all");
        var result = _validator.ValidateSubmission(true, fakeBytes, "/tmp/homework.jpg");

        Assert.False(result.IsValid);
        Assert.Equal("INVALID_IMAGE_SIGNATURE", result.ErrorCode);
    }

    [Fact]
    public void ValidateSubmission_WhenPhotoNotRequired_AcceptsWithoutProof()
    {
        var result = _validator.ValidateSubmission(false, null, null);

        Assert.True(result.IsValid);
    }

    [Fact]
    public void ValidateQuest_UsesRequiresPhotoProofFlag()
    {
        var quest = new QuestItem
        {
            Id = "q1",
            Title = "Upratať stôl",
            RequiresPhotoProof = true
        };

        Assert.False(_validator.ValidateQuest(quest).IsValid);

        quest.ProofFileName = "desk.png";
        quest.ProofFilePath = "/home/user/desk.png";
        quest.ProofBytes = CreateMinimalPngBytes();

        Assert.True(_validator.ValidateQuest(quest).IsValid);
    }
}
