using AegisQuest.Desktop.Services;
using Xunit;

namespace AegisQuest.Desktop.Tests;

public sealed class PixelArtSpriteTests
{
    [Fact]
    public void AllCosmeticSprites_RenderValidNonEmptyRgbaBuffers()
    {
        Assert.Equal(14, PixelArtSpriteRenderer.AllCosmeticIds.Count);

        foreach (var itemId in PixelArtSpriteRenderer.AllCosmeticIds)
        {
            var rgba = PixelArtSpriteRenderer.RenderCosmeticRgba(itemId, scale: 4, out var width, out var height);

            Assert.Equal(64, width);
            Assert.Equal(64, height);
            Assert.Equal(width * height * 4, rgba.Length);

            // Confirm sprite has visible (non-transparent) pixels
            var hasOpaquePixel = false;
            for (var i = 3; i < rgba.Length; i += 4)
            {
                if (rgba[i] > 0)
                {
                    hasOpaquePixel = true;
                    break;
                }
            }
            Assert.True(hasOpaquePixel, $"Sprite '{itemId}' rendered completely transparent.");
        }
    }

    [Fact]
    public void RenderHeroRgba_CompositesFull24x24HeroHeadlessly()
    {
        var rgba = PixelArtSpriteRenderer.RenderHeroRgba(
            baseClass: "KNIGHT",
            equippedHat: "hat_crown",
            equippedOutfit: "outfit_royal",
            equippedPet: "pet_dragon",
            equippedAura: "aura_gold",
            scale: 4,
            out var width,
            out var height);

        Assert.Equal(96, width);
        Assert.Equal(96, height);
        Assert.Equal(width * height * 4, rgba.Length);

        var opaqueCount = 0;
        for (var i = 3; i < rgba.Length; i += 4)
        {
            if (rgba[i] > 0) opaqueCount++;
        }
        Assert.True(opaqueCount > 100);
    }
}
