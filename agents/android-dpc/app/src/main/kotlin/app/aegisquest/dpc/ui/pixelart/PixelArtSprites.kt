package app.aegisquest.dpc.ui.pixelart

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import app.aegisquest.dpc.domain.HeroAvatarConfig
import app.aegisquest.dpc.domain.HeroClass
import kotlin.math.ceil
import kotlin.math.floor

/**
 * Immutable 16-bit integer-grid pixel sprite.
 * Every row in [rows] must have length == [width], and rows.size == [height].
 * '.' is always transparent.
 */
data class PixelSprite(
    val width: Int,
    val height: Int,
    val rows: List<String>,
    val palette: Map<Char, Color>,
) {
    init {
        require(rows.size == height) { "Expected $height rows, got ${rows.size}" }
        rows.forEachIndexed { idx, row ->
            require(row.length == width) { "Row $idx expected width $width, got ${row.length}" }
        }
    }
}

/**
 * Shared Nordic 16-bit palette (Habbo / Habitica inspired).
 * Strictly zero dark navy — crisp Nordic Carbon #141413 1px outlines,
 * 2-tone shading, and cream #F5F5F0 specular highlights.
 */
object NordicPixelPalette {
    val DEFAULT: Map<Char, Color> = mapOf(
        'k' to Color(0xFF141413), // Nordic Carbon outline
        'w' to Color(0xFFF5F5F0), // Specular Cream / White
        'G' to Color(0xFFEAB308), // Nordic Gold
        'Y' to Color(0xFFFACC15), // Bright Gold highlight
        'D' to Color(0xFFA16207), // Deep Gold / Brass shade
        'P' to Color(0xFFC084FC), // Purple / Arcane
        'p' to Color(0xFF9333EA), // Deep Purple shade
        'l' to Color(0xFFE9D5FF), // Lavender highlight
        'O' to Color(0xFFF97316), // Orange
        'o' to Color(0xFFC2410C), // Deep Orange shade
        'E' to Color(0xFF22C55E), // Emerald
        'e' to Color(0xFF15803D), // Deep Emerald shade
        'B' to Color(0xFF38BDF8), // Sky
        'b' to Color(0xFF0284C7), // Deep Sky shade
        'R' to Color(0xFFF9A8D4), // Rose / Blush
        'r' to Color(0xFFDB2777), // Deep Rose shade
        'X' to Color(0xFFEF4444), // Danger / Royal Red
        'x' to Color(0xFFB91C1C), // Deep Crimson shade
        'S' to Color(0xFFF3D2B3), // Warm Skin
        's' to Color(0xFFD4A373), // Warm Skin shade
        'M' to Color(0xFF94A3B8), // Steel
        'm' to Color(0xFF64748B), // Dark Steel shade
        'T' to Color(0xFF78350F), // Warm Brown
        't' to Color(0xFF451A03), // Dark Umber
        'c' to Color(0xFF292524), // Warm Charcoal
        'C' to Color(0xFFD6B98C), // Sand / Owl Cream
        'u' to Color(0xFF57534E), // Stone Grey
        'A' to Color(0xFFA3E635), // Lime sparkle
    )
}

/**
 * Catalog of all 14 cosmetic sprites, 4 hero classes, 3 RPG icons (16x16),
 * plus 24x24 composite hero layer matrices.
 */
object PixelArtCatalog {
    private fun sprite16(vararg rows: String): PixelSprite =
        PixelSprite(16, 16, rows.toList(), NordicPixelPalette.DEFAULT)

    // -------------------------------------------------------------------------
    // 14 Cosmetics (16x16)
    // -------------------------------------------------------------------------

    private val OUTFIT_EXPLORER = sprite16(
        "................",
        ".....kk..kk.....",
        "....kEEkkEEk....",
        "...kEwEEEEwEk...",
        "..kEEkGGGGkEEk..",
        "..kEeEkTTkEeEk..",
        ".kEEEekGYkeEEEk.",
        ".kEEeEkTTkEeEEk.",
        ".kEEeEETTeEeEEk.",
        ".kEeEeTTeeEeEek.",
        "..kEeEeEEeEeEk..",
        "..keEeEEEEeEek..",
        "..keeEeeeeEeek..",
        "...kkke..ekkk...",
        "................",
        "................",
    )

    private val OUTFIT_ROYAL = sprite16(
        "................",
        "....kkk..kkk....",
        "...kwwwkkwwwk...",
        "..kwGwYYYYwGwk..",
        "..kXXkGGGGkXXk..",
        ".kXXXXkYYkXXXXk.",
        ".kXXwXkGGkXwXXk.",
        ".kXXXxXGGxXXXXk.",
        ".kXXxXXGGXXxXXk.",
        ".kXXxXXGGXXxXXk.",
        ".kGGGGGYYGGGGGk.",
        ".kYGGGGYYGGGGYk.",
        "..kxxxxxxxxxxk..",
        "...kkkkkkkkkk...",
        "................",
        "................",
    )

    private val OUTFIT_STAR = sprite16(
        "................",
        ".....kk..kk.....",
        "....kPPkkPPk....",
        "...kPlPYYPlPk...",
        "..kPPPpYYpPPPk..",
        "..kPpPYYYYPpPk..",
        ".kPPpPPYYPPpPPk.",
        ".kPwPPkYYkPPwPk.",
        ".kPPpPBBBBPpPPk.",
        ".kPpPPBwwBPPpPk.",
        "..kPppBBBBppPk..",
        "..kppppYYppppk..",
        "..kpppYYYYpppk..",
        "...kkkkkkkkkk...",
        "................",
        "................",
    )

    private val HAT_CROWN = sprite16(
        "................",
        "................",
        "................",
        "..kk...kk...kk..",
        ".kYYk.kYYk.kYYk.",
        ".kYGk.kYGk.kYGk.",
        ".kGGkkkGGkkkGGk.",
        ".kGwGYYGGYYGwGk.",
        ".kGXGGBGGBGGXEk.",
        ".kGGGGGYYGGGGGk.",
        ".kDDDDDDDDDDDDk.",
        "..kGGGGYYGGGGk..",
        "...kkkkkkkkkk...",
        "................",
        "................",
        "................",
    )

    private val HAT_WIZARD = sprite16(
        "................",
        "..........kk....",
        ".........kPlk...",
        "........kPPpk...",
        ".......kPlPPk...",
        "......kPPpPPk...",
        "......kPPYPPk...",
        ".....kPPYYYPPk..",
        ".....kPpPYPpPk..",
        "....kGGGGGGGGk..",
        "...kYYYYYYYYYYk.",
        "..kPPPPpYYpPPPPk",
        ".kppPPpGGGGpPPpk",
        "..kkkkkkkkkkkk..",
        "................",
        "................",
    )

    private val HAT_KNIGHT = sprite16(
        "................",
        "......kkkk......",
        ".....kXXXXk.....",
        "....kXwXXXXk....",
        "....kMMxxMMk....",
        "...kMwwMMMMMk...",
        "..kMwMMMMMMMmk..",
        "..kMMMMMMMMmmk..",
        "..kMkkkkkkkkmk..",
        "..kMmkcGGckmmk..",
        "..kMmkcccckmmk..",
        "..kMMmkkkkMMmk..",
        "...kMMmmmmmmk...",
        "....kkkkkkkk....",
        "................",
        "................",
    )

    private val HAT_HEADPHONES = sprite16(
        "................",
        "................",
        "....kkkkkkkk....",
        "...kMMMMMMMMk...",
        "..kMwwMMMMwwMk..",
        "..kMk......kMk..",
        "..kMk......kMk..",
        ".kkMk......kMkk.",
        "kBBMk......kMBBk",
        "kBwBk......kBwBk",
        "kBBbk......kbBBk",
        "kBBbk......kbBBk",
        ".kbbk......kbbk.",
        "..kk........kk..",
        "................",
        "................",
    )

    private val PET_FOX = sprite16(
        "................",
        "..kk......kk....",
        ".kOOk....kOOk...",
        ".kOwk....kwOk...",
        ".kOOkkkkkkOOk...",
        ".kOOOOOOOOOOk...",
        ".kOOkOOOOOkOk...",
        ".kOwOOSkSOOwOk..",
        ".kOOOwwwwOOOk...",
        "..kOOwwwwOOk..k.",
        "..kOOwwwwOOk.kwk",
        "..kOowwwwoOk.kOk",
        "...kOOwwOOkkkOOk",
        "...kck..kckkOOk.",
        "....kk..kk..kk..",
        "................",
    )

    private val PET_DRAGON = sprite16(
        "................",
        "..kYkk..kkYk....",
        "...kXXkkXXk.....",
        "...kXwwXXXk.....",
        "..kXXkXXkXXk.kk.",
        "..kXXXXXXXk.kYYk",
        ".kkXXSSSSXkkYGGk",
        "kXkkXXSSXXXkGGGk",
        ".kkXXYYYYXXkYYk.",
        "...kXXYYXXkkXk..",
        "...kXXYYXXXkXk..",
        "...kXxYYxXkkXk..",
        "...kXkkkkXk.k...",
        "...kYk..kYk.....",
        "................",
        "................",
    )

    private val PET_OWL = sprite16(
        "................",
        "..kk......kk....",
        ".kTsk....ksTk...",
        "..ksskkkkssk....",
        ".kssCCCCCCssk...",
        ".ksCkCCkCCkCsk..",
        ".ksCwkYkkwCCsk..",
        ".kssCCYYCCsssk..",
        "kTTsCCwwCCsTTk..",
        "kTtsCCwwCCstTk..",
        ".kTsCCCCwwsTk...",
        "..ksCCCCCCsk....",
        "...kkYkkYkk.....",
        "....kY..Yk......",
        "................",
        "................",
    )

    private val PET_ROBOPUP = sprite16(
        "................",
        ".......kk.......",
        ".......kBk......",
        "........k.......",
        "..kkkkkkkkkkkk..",
        ".kMMwwMMMMwwMMk.",
        "kBBkMMMMMMMMkBBk",
        "kBbkMkkkkkkMkBbk",
        ".kMkMkBwwBMkMk..",
        "..k.kMkkkkMk.k..",
        "...kMMBBBBMMk...",
        "...kMwwMMwwMk...",
        "...kMmmMMmmMk...",
        "...kMMk..kMMk...",
        "...kkk....kkk...",
        "................",
    )

    private val PET_KITTEN = sprite16(
        "................",
        "..kk......kk....",
        ".kRRk....kRRk...",
        ".kRwk....kwRk...",
        ".kRRkkkkkkRRk...",
        ".kRRRwwwwRRRk...",
        ".kRRkRRRRkRRk...",
        ".kRwRwRRwRwRk.k.",
        ".kRRwRRRRwRRkkRk",
        "..kRRwwwwRRkkRwk",
        "..kRRwwwwRRkkRRk",
        "..kRrrwwrrRkkRk.",
        "...kRRwwRRkkk...",
        "...kRk..kRk.....",
        "....kk..kk......",
        "................",
    )

    private val AURA_GOLD = sprite16(
        ".......YY.......",
        "......YwwY......",
        "..Y....YY....Y..",
        ".YwY........YwY.",
        "..Y...GGGG...Y..",
        ".....G....G.....",
        "....G..YY..G..Y.",
        "Y...G.YwwY.G.YwY",
        "w...G..YY..G..Y.",
        "Y....G....G.....",
        "......GGGG......",
        "..Y..........Y..",
        ".YwY...YY...YwY.",
        "..Y...YwwY...Y..",
        ".......YY.......",
        "................",
    )

    private val AURA_GALAXY = sprite16(
        ".......PP.......",
        "......PwwP...B..",
        "..B....PP...BwB.",
        ".BwB........B...",
        "..B...pPPp...l..",
        ".....p....p.lwl.",
        "....p..YY..p.l..",
        "l...p.YwwY.p....",
        "w...p..YY..p..P.",
        "l....p....p..PwP",
        "......pPPp....P.",
        "..P..........B..",
        ".PwP...ll...BwB.",
        "..P...lwwl...B..",
        ".......ll.......",
        "................",
    )

    // -------------------------------------------------------------------------
    // 4 Hero Classes (16x16)
    // -------------------------------------------------------------------------

    private val CLASS_EXPLORER = sprite16(
        "................",
        ".....kkkkkk.....",
        "....kTTTTTTk....",
        "...kTTttTTTTk...",
        "...kTSSSSSSTk...",
        "...kSSkSSkSSk...",
        "...kSwkSSkwSk...",
        "...kSRSSSSRSk...",
        "....kSSSSSSk....",
        "...kEEkGGkEEk...",
        "..kEEEkTTkEEEk..",
        "..kEeEEYYEEeEk..",
        "...keEETTEEek...",
        "...kTTk..kTTk...",
        "...kcck..kcck...",
        "................",
    )

    private val CLASS_KNIGHT = sprite16(
        "................",
        ".....kkkkkk.....",
        "....kXXXXXXk....",
        "...kMMMMMMMk....",
        "...kMwwMMMMMk...",
        "...kMSSSSSSMk...",
        "...kMSkSSkSMk...",
        "...kMSwSSwSMk...",
        "....kSSSSSSk....",
        "...kMMGGGGMMk...",
        "..kXMMkMMkMMXk..",
        "..kXMMmYYmMMXk..",
        "...kMMMMMMMMk...",
        "...kMmk..kmMk...",
        "...kcck..kcck...",
        "................",
    )

    private val CLASS_MAGE = sprite16(
        "................",
        "......kkkk......",
        ".....kPPllk.....",
        "....kPPpPPPk....",
        "...kPSSSSSSPk...",
        "...kSSkSSkSSk...",
        "...kSwkSSkwSk...",
        "...kSRSSSSRSk...",
        "....kSSSSSSk....",
        "...kPPGGGGPPk...",
        "..kPPPlYYlPPPk..",
        "..kPpPPYYPPpPk..",
        "...kppppppppk...",
        "...kppk..kppk...",
        "...kcck..kcck...",
        "................",
    )

    private val CLASS_ASTRONAUT = sprite16(
        "................",
        ".....kkkkkk.....",
        "....kwwwwwwk....",
        "...kwMMMMMMwk...",
        "...kMBBBBBBMk...",
        "...kMBwBBbBMk...",
        "...kMBBBBBBMk...",
        "...kMbbbbbbMk...",
        "....kMMMMMMk....",
        "...kwOOkkOOwk...",
        "..kwwOwBBwOwwk..",
        "..kwMMMwwMMMwk..",
        "...kwMMMMMMwk...",
        "...kwwk..kwwk...",
        "...kOOo..oOOk...",
        "................",
    )

    // -------------------------------------------------------------------------
    // 3 RPG Icons (16x16)
    // -------------------------------------------------------------------------

    private val ICON_COIN = sprite16(
        "................",
        ".....kkkkkk.....",
        "...kkYYYYYYkk...",
        "..kYYGGGGGGYYk..",
        ".kYGGwwGGwwGGYk.",
        ".kYGwGGYYGGwGYk.",
        "kYGGwGYYYYGwGGYk",
        "kYGGwGYDDYGwGGYk",
        "kYGGwGYDDYGwGGYk",
        "kYGGwGYYYYGwGGYk",
        ".kYGwGGYYGGwGYk.",
        ".kYGGDDGGDDGGYk.",
        "..kGGDDDDDDGGk..",
        "...kkDDDDDDkk...",
        ".....kkkkkk.....",
        "................",
    )

    private val ICON_TIME_GEM = sprite16(
        "................",
        "....kkkkkkkk....",
        "...kGGGGGGGGk...",
        "...kYwwBBwwYk...",
        "....kBBBBBBk....",
        ".....kBwwBk.....",
        "......kBBk......",
        "......kYYk......",
        ".....kYwwYk.....",
        "....kYYBBYYk....",
        "...kBYYGGYYBk...",
        "...kYGGwwGGYk...",
        "...kGGGGGGGGk...",
        "....kkkkkkkk....",
        "................",
        "................",
    )

    private val ICON_SHIELD = sprite16(
        "................",
        "...kkkkkkkkkk...",
        "..kMMwwwwwwMMk..",
        "..kMGGEEEEGGMk..",
        ".kMGwEEwwEEwGMk.",
        ".kMGGEEwwEEGGMk.",
        ".kMGGEEEEEEGGMk.",
        ".kMGGeGGGGeeGMk.",
        ".kMGGeeYYeeGGMk.",
        "..kMGeEEEEeGMk..",
        "..kMMGeeeeGMMk..",
        "...kMMGGGGMMk...",
        "....kMMMMMMk....",
        ".....kMMMMk.....",
        "......kkkk......",
        "................",
    )

    private val COSMETICS: Map<String, PixelSprite> = mapOf(
        "outfit_explorer" to OUTFIT_EXPLORER,
        "outfit_royal" to OUTFIT_ROYAL,
        "outfit_star" to OUTFIT_STAR,
        "hat_crown" to HAT_CROWN,
        "hat_wizard" to HAT_WIZARD,
        "hat_knight" to HAT_KNIGHT,
        "hat_headphones" to HAT_HEADPHONES,
        "pet_fox" to PET_FOX,
        "pet_dragon" to PET_DRAGON,
        "pet_owl" to PET_OWL,
        "pet_robopup" to PET_ROBOPUP,
        "pet_kitten" to PET_KITTEN,
        "aura_gold" to AURA_GOLD,
        "aura_galaxy" to AURA_GALAXY,
    )

    private val CLASSES: Map<HeroClass, PixelSprite> = mapOf(
        HeroClass.EXPLORER to CLASS_EXPLORER,
        HeroClass.KNIGHT to CLASS_KNIGHT,
        HeroClass.MAGE to CLASS_MAGE,
        HeroClass.ASTRONAUT to CLASS_ASTRONAUT,
    )

    val ICONS: Map<String, PixelSprite> = mapOf(
        "coin" to ICON_COIN,
        "time_gem" to ICON_TIME_GEM,
        "shield" to ICON_SHIELD,
    )

    fun spriteForCosmetic(id: String): PixelSprite =
        COSMETICS[id] ?: ICONS["shield"]!!

    fun spriteForClass(heroClass: HeroClass): PixelSprite =
        CLASSES[heroClass] ?: CLASS_EXPLORER

    fun spriteForIcon(name: String): PixelSprite =
        ICONS[name] ?: ICON_COIN

    fun allCosmeticSpriteIds(): Set<String> = COSMETICS.keys

    fun allSprites(): Map<String, PixelSprite> = buildMap {
        putAll(COSMETICS)
        CLASSES.forEach { (cls, spr) -> put("class_${cls.name.lowercase()}", spr) }
        ICONS.forEach { (k, spr) -> put("icon_$k", spr) }
    }

    // -------------------------------------------------------------------------
    // 24x24 Composite Hero Layers
    // -------------------------------------------------------------------------

    private fun layer24(vararg rows: String): List<String> {
        val list = rows.toList()
        require(list.size == 24) { "Expected 24 rows, got ${list.size}" }
        list.forEachIndexed { i, r ->
            require(r.length == 24) { "Layer row $i expected 24 chars, got ${r.length}" }
        }
        return list
    }

    internal val HERO_AURA_GOLD_24 = layer24(
        "........................",
        ".........YY.............",
        "........YwwY.......Y....",
        "..Y......YY.......YwY...",
        ".YwY...............Y....",
        "..Y.....................",
        "......GGGGGGGGGGGG......",
        "....GG............GG....",
        "...G................G...",
        "..G..................G..",
        "..G..................G..",
        ".G....................G.",
        "YG....................GY",
        "wG....................Gw",
        "YG....................GY",
        "..G..................G..",
        "..G..................G..",
        "...G................G...",
        "....GG............GG....",
        "..Y...GGGGGGGGGGGG...Y..",
        ".YwY................YwY.",
        "..Y........YY........Y..",
        "..........YwwY..........",
        "...........YY...........",
    )

    internal val HERO_AURA_GALAXY_24 = layer24(
        "........................",
        ".........PP.......B.....",
        "........PwwP.....BwB....",
        "..B......PP.......B.....",
        ".BwB....................",
        "..B....l.........l......",
        "......pppppppppppp......",
        "....pp............pp....",
        "...p................p...",
        "..p..................p..",
        ".lp..................p..",
        "wlP..................P..",
        ".lP..................Pl.",
        "..p..................pwp",
        "..p..................pl.",
        "...p................p...",
        "....pp............pp....",
        "..Y...pppppppppppp...P..",
        ".YwY................PwP.",
        "..Y........ll........P..",
        "..........lwwl..........",
        "...........ll...........",
        "........................",
        "........................",
    )

    internal val HERO_CAPE_EXPLORER_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "......kk........kk......",
        ".....kEEk......kEEk.....",
        "....kEEEkEEEEEEkEEEk....",
        "....kEeEETTGTTTEeEEk....",
        "....kEEeeTTYYTTeEEEk....",
        "....kEeEeEETTEEeEeEk....",
        "....keeEeEEEEEEeEeek....",
        ".....kkeeEeeeeEeekk.....",
        ".......kk..kk..kk.......",
        "........................",
        "........................",
    )

    internal val HERO_CAPE_ROYAL_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        ".....kwwk......kwwk.....",
        "....kXXwXk....kXwXXk....",
        "...kXXXXXkYYYYkXXXXXk...",
        "...kXXxXXkGGGGkXXxXXk...",
        "...kXXxXXkGGGGkXXxXXk...",
        "...kXXxXXkGYYGkXXxXXk...",
        "...kGGGGGkGGGGkGGGGGk...",
        "...kYGGGGGGGGGGGGGGYk...",
        "....kxxxxxxxxxxxxxxk....",
        ".....kkkkkkkkkkkkkk.....",
        "........................",
    )

    internal val HERO_CAPE_STAR_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "......kk........kk......",
        ".....kPPk......kPPk.....",
        "....kPPPlPPYYPPlPPPk....",
        "....kPPpPPYYYYPPpPPk....",
        "....kPpPPPBwwBPPPpPk....",
        "....kPPpPPBBBBPPpPPk....",
        "....kpppPPPYYPPPpppk....",
        ".....kkppYYYYYYppkk.....",
        ".......kkkkkkkkkk.......",
        "........................",
        "........................",
    )

    internal val HERO_BODY_BASE_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        ".......kkkkkkkkkk.......",
        "......kSSSSSSSSSSk......",
        "......kSSSSSSSSSSk......",
        "......kSSkSSSSkSSk......",
        "......kSwkSSSSkwSk......",
        "......kSRSSSSSSRSk......",
        ".......kSSSSSSSSk.......",
        "........kkkkkkkk........",
        ".......kSSk..kSSk.......",
        "......kSSk....kSSk......",
        "......kSSk....kSSk......",
        "......kSk......kSk......",
        ".......k........k.......",
        "........................",
        ".......kkk....kkk.......",
        "......kcck....kcck......",
        "......kkkk....kkkk......",
        "........................",
    )

    internal val HERO_HAIR_EXPLORER_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        ".......kkkkkkkkkk.......",
        "......kTTTTTTTTTTk......",
        ".....kTTttTTTTTTttk.....",
        ".....kTTk......kTTk.....",
        ".....kTk........kTk.....",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    )

    internal val HERO_HELM_KNIGHT_24 = layer24(
        "........................",
        "........................",
        "........................",
        ".........kXXXXk.........",
        ".......kkMMMMMMkk.......",
        "......kMMwwMMMMMMk......",
        ".....kMMMmmMMMMMMmk.....",
        ".....kMk........kMk.....",
        ".....kMk........kMk.....",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    )

    internal val HERO_HOOD_MAGE_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........kkkkkkkk........",
        ".......kPPlPPPPPk.......",
        "......kPPpPPPPPPPk......",
        ".....kPPpPPPPPPPPpk.....",
        ".....kPk........kPk.....",
        ".....kpk........kpk.....",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    )

    internal val HERO_ASTRONAUT_HEAD_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        ".......kkkkkkkkkk.......",
        "......kwwwwwwwwwwk......",
        ".....kwMMMMMMMMMMwk.....",
        ".....kMMBBBBBBBBMMk.....",
        ".....kMMBwBBBBbBMMk.....",
        ".....kMMBBBBBBBBMMk.....",
        ".....kMMbbbbbbbbMMk.....",
        ".....kwMMMMMMMMMMwk.....",
        "......kwwwwwwwwwwk......",
        ".......kkOOkkOOkk.......",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    )

    internal val HERO_HAT_CROWN_24 = layer24(
        "........................",
        ".......kk..kk..kk.......",
        "......kYYkkYYkkYYk......",
        "......kGYYYYYYYYGk......",
        "......kGwGXGGBGGwk......",
        "......kGGGGYYGGGGk......",
        "......kDDDDDDDDDDk......",
        ".......kkkkkkkkkk.......",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    )

    internal val HERO_HAT_WIZARD_24 = layer24(
        ".............kk.........",
        "............kPlk........",
        "...........kPPpk........",
        "..........kPPYPPk.......",
        ".........kPPYYYPPk......",
        ".......kkGGGGGGGGkk.....",
        ".....kPPPPpYYYYpPPPPk...",
        "......kkkkkkkkkkkkkk....",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    )

    internal val HERO_HAT_KNIGHT_24 = layer24(
        "..........kkkk..........",
        ".........kXXXXk.........",
        "........kXwXXXXk........",
        ".......kMMMMMMMk........",
        "......kMwwMMMMMMk.......",
        "......kMMmmMMMMmk.......",
        "......kMkkkkkkkmk.......",
        ".......kMmkGGkmk........",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    )

    internal val HERO_HAT_HEADPHONES_24 = layer24(
        "........................",
        "........................",
        "........................",
        ".......kkkkkkkkkk.......",
        "......kMMMMMMMMMMk......",
        ".....kMwwMMMMMMwwMk.....",
        ".....kMk........kMk.....",
        "....kBBk........kBBk....",
        "....kBwBk......kBwBk....",
        "....kBBbk......kbBBk....",
        "....kbbk........kbbk....",
        ".....kk..........kk.....",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    )

    internal val HERO_PET_FOX_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        ".................k..k...",
        "................kOkkOk..",
        "................kOOOOk..",
        "................kOkwOk..",
        "................kOwwOk.k",
        "................kOwwOkkO",
        "................kOooOkOk",
        ".................kOOkkk.",
        ".................kk.k...",
        "........................",
    )

    internal val HERO_PET_DRAGON_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "................kY..Yk..",
        "................kXXXXk..",
        "................kXkXXk..",
        "................kXYYXk..",
        "...............kXXYYXkkY",
        "...............kXxYYxkYk",
        "................kXYYXkk.",
        "................kYkkYk..",
        ".................k..k...",
        "........................",
    )

    internal val HERO_PET_OWL_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        ".................k..k...",
        "................ksCCsk..",
        "................kCkwCk..",
        "................ksYYsk..",
        "................kTCCsTk.",
        "................kTwwsTk.",
        "................kCCCCk..",
        ".................kY.Yk..",
        "........................",
        "........................",
    )

    internal val HERO_PET_ROBOPUP_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "...................k....",
        "..................kBk...",
        "................kkkkkk..",
        "...............kBMwwMBk.",
        "...............kMkkkkMk.",
        "................kMBBMk..",
        "................kMwwMk..",
        "................kMmmMk..",
        "................kk..kk..",
        "........................",
        "........................",
    )

    internal val HERO_PET_KITTEN_24 = layer24(
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
        ".................k..k...",
        "................kRkkRk..",
        "................kRwRRk..",
        "................kRkRRk..",
        "................kRwwRk.k",
        "................kRwwRkkR",
        "................kRrrRkRk",
        ".................kRRkkk.",
        ".................kk.k...",
        "........................",
    )

    /**
     * Composes a 24x24 pixel-art hero sprite from [avatar] configuration.
     * Layer order: aura -> cape/outfit -> hero body/head/eyes -> hat -> pet.
     */
    fun composeHeroSprite(avatar: HeroAvatarConfig): PixelSprite {
        val grid = Array(24) { CharArray(24) { '.' } }
        fun blit(layer: List<String>?) {
            if (layer == null) return
            for (y in 0 until 24) {
                val row = layer[y]
                for (x in 0 until 24) {
                    val ch = row[x]
                    if (ch != '.') grid[y][x] = ch
                }
            }
        }

        // 1. Aura sparkle background
        blit(
            when (avatar.equippedAura) {
                "aura_gold" -> HERO_AURA_GOLD_24
                "aura_galaxy" -> HERO_AURA_GALAXY_24
                else -> null
            }
        )

        // 2. Cape / Outfit
        blit(
            when (avatar.equippedOutfit) {
                "outfit_explorer" -> HERO_CAPE_EXPLORER_24
                "outfit_royal" -> HERO_CAPE_ROYAL_24
                "outfit_star" -> HERO_CAPE_STAR_24
                else -> HERO_CAPE_EXPLORER_24
            }
        )

        // 3. Base Hero Body + Class Headgear/Hair
        blit(HERO_BODY_BASE_24)
        blit(
            when (avatar.baseClass) {
                HeroClass.EXPLORER -> HERO_HAIR_EXPLORER_24
                HeroClass.KNIGHT -> HERO_HELM_KNIGHT_24
                HeroClass.MAGE -> HERO_HOOD_MAGE_24
                HeroClass.ASTRONAUT -> HERO_ASTRONAUT_HEAD_24
            }
        )

        // 4. Equipped Hat
        blit(
            when (avatar.equippedHat) {
                "hat_crown" -> HERO_HAT_CROWN_24
                "hat_wizard" -> HERO_HAT_WIZARD_24
                "hat_knight" -> HERO_HAT_KNIGHT_24
                "hat_headphones" -> HERO_HAT_HEADPHONES_24
                else -> null
            }
        )

        // 5. Companion Pixel Pet
        blit(
            when (avatar.equippedPet) {
                "pet_fox" -> HERO_PET_FOX_24
                "pet_dragon" -> HERO_PET_DRAGON_24
                "pet_owl" -> HERO_PET_OWL_24
                "pet_robopup" -> HERO_PET_ROBOPUP_24
                "pet_kitten" -> HERO_PET_KITTEN_24
                else -> null
            }
        )

        return PixelSprite(
            width = 24,
            height = 24,
            rows = grid.map { String(it) },
            palette = NordicPixelPalette.DEFAULT,
        )
    }
}

/**
 * Draws any [PixelSprite] onto a Compose [Canvas] using integer-snapped
 * floor/ceil pixel bounds to eliminate hairline anti-aliasing gaps.
 */
@Composable
fun PixelSpriteCanvas(
    sprite: PixelSprite,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier.aspectRatio(sprite.width.toFloat() / sprite.height.toFloat())) {
        val pxW = size.width / sprite.width
        val pxH = size.height / sprite.height
        val palette = sprite.palette

        for (y in 0 until sprite.height) {
            val row = sprite.rows[y]
            val top = floor(y * pxH)
            val bottom = ceil((y + 1) * pxH)
            val cellH = bottom - top

            for (x in 0 until sprite.width) {
                val ch = row[x]
                if (ch == '.') continue
                val color = palette[ch] ?: continue
                val left = floor(x * pxW)
                val right = ceil((x + 1) * pxW)
                drawRect(
                    color = color,
                    topLeft = Offset(left, top),
                    size = Size(right - left, cellH),
                )
            }
        }
    }
}

/**
 * Renders the 24x24 composite 16-bit Nordic pixel-art hero for [avatar].
 */
@Composable
fun PixelHeroAvatarCanvas(
    avatar: HeroAvatarConfig,
    modifier: Modifier = Modifier,
) {
    val composed = remember(
        avatar.baseClass,
        avatar.equippedHat,
        avatar.equippedOutfit,
        avatar.equippedPet,
        avatar.equippedAura,
    ) {
        PixelArtCatalog.composeHeroSprite(avatar)
    }
    PixelSpriteCanvas(sprite = composed, modifier = modifier)
}
