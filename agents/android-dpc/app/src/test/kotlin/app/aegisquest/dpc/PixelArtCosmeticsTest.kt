package app.aegisquest.dpc

import androidx.compose.ui.graphics.Color
import app.aegisquest.dpc.domain.CosmeticCatalog
import app.aegisquest.dpc.domain.HeroAvatarConfig
import app.aegisquest.dpc.domain.HeroClass
import app.aegisquest.dpc.ui.pixelart.NordicPixelPalette
import app.aegisquest.dpc.ui.pixelart.PixelArtCatalog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PixelArtCosmeticsTest {

    @Test
    fun `every CosmeticCatalog item has a non-empty rectangular 16x16 PixelSprite`() {
        assertEquals(14, CosmeticCatalog.ALL.size)
        val spriteIds = PixelArtCatalog.allCosmeticSpriteIds()
        CosmeticCatalog.ALL.forEach { item ->
            assertTrue("Missing pixel sprite for ${item.id}", item.id in spriteIds)
            val sprite = PixelArtCatalog.spriteForCosmetic(item.id)
            assertEquals(16, sprite.width)
            assertEquals(16, sprite.height)
            assertEquals(16, sprite.rows.size)
            assertTrue("Sprite ${item.id} must have visible pixels", sprite.rows.any { row -> row.any { it != '.' } })
        }
    }

    @Test
    fun `all HeroClass entries and composite 24x24 hero resolve cleanly`() {
        HeroClass.entries.forEach { cls ->
            val classSprite = PixelArtCatalog.spriteForClass(cls)
            assertEquals(16, classSprite.width)
            assertEquals(16, classSprite.height)

            val hero = PixelArtCatalog.composeHeroSprite(
                HeroAvatarConfig(
                    baseClass = cls,
                    equippedHat = "hat_crown",
                    equippedOutfit = "outfit_royal",
                    equippedPet = "pet_fox",
                    equippedAura = "aura_gold",
                ),
            )
            assertEquals(24, hero.width)
            assertEquals(24, hero.height)
            assertTrue(hero.rows.any { row -> row.any { it != '.' } })
        }
    }

    @Test
    fun `NordicPixelPalette contains zero forbidden dark navy colors`() {
        val forbidden = setOf(Color(0xFF0F172A), Color(0xFF1E1B4B))
        NordicPixelPalette.DEFAULT.values.forEach { color ->
            assertFalse("Forbidden dark navy color found in NordicPixelPalette", color in forbidden)
        }
    }
}
