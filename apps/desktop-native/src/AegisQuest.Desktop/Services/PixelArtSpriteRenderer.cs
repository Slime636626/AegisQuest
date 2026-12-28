using System.Runtime.InteropServices;
using AegisQuest.Desktop.Models;
using Avalonia;
using Avalonia.Media.Imaging;
using Avalonia.Platform;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// 16-bit Nordic Pixel Art sprite library and RGBA renderer (Habbo / Habitica style).
/// Strictly zero dark navy — crisp Nordic Carbon #141413 1px outlines,
/// 2-tone shading, and cream #F5F5F0 specular highlights.
/// </summary>
public static class PixelArtSpriteRenderer
{
    public readonly record struct Rgba(byte R, byte G, byte B, byte A);

    private static readonly Dictionary<char, Rgba> Palette = new()
    {
        ['k'] = Hex(0x14, 0x14, 0x13), // Nordic Carbon outline
        ['w'] = Hex(0xF5, 0xF5, 0xF0), // Specular Cream / White
        ['G'] = Hex(0xEA, 0xB3, 0x08), // Nordic Gold
        ['Y'] = Hex(0xFA, 0xCC, 0x15), // Bright Gold highlight
        ['D'] = Hex(0xA1, 0x62, 0x07), // Deep Gold / Brass shade
        ['P'] = Hex(0xC0, 0x84, 0xFC), // Purple / Arcane
        ['p'] = Hex(0x93, 0x33, 0xEA), // Deep Purple shade
        ['l'] = Hex(0xE9, 0xD5, 0xFF), // Lavender highlight
        ['O'] = Hex(0xF9, 0x73, 0x16), // Orange
        ['o'] = Hex(0xC2, 0x41, 0x0C), // Deep Orange shade
        ['E'] = Hex(0x22, 0xC5, 0x5E), // Emerald
        ['e'] = Hex(0x15, 0x80, 0x3D), // Deep Emerald shade
        ['B'] = Hex(0x38, 0xBD, 0xF8), // Sky
        ['b'] = Hex(0x02, 0x84, 0xC7), // Deep Sky shade
        ['R'] = Hex(0xF9, 0xA8, 0xD4), // Rose / Blush
        ['r'] = Hex(0xDB, 0x27, 0x77), // Deep Rose shade
        ['X'] = Hex(0xEF, 0x44, 0x44), // Danger / Royal Red
        ['x'] = Hex(0xB9, 0x1C, 0x1C), // Deep Crimson shade
        ['S'] = Hex(0xF3, 0xD2, 0xB3), // Warm Skin
        ['s'] = Hex(0xD4, 0xA3, 0x73), // Warm Skin shade
        ['M'] = Hex(0x94, 0xA3, 0xB8), // Steel
        ['m'] = Hex(0x64, 0x74, 0x8B), // Dark Steel shade
        ['T'] = Hex(0x78, 0x35, 0x0F), // Warm Brown
        ['t'] = Hex(0x45, 0x1A, 0x03), // Dark Umber
        ['c'] = Hex(0x29, 0x25, 0x24), // Warm Charcoal
        ['C'] = Hex(0xD6, 0xB9, 0x8C), // Sand / Owl Cream
        ['u'] = Hex(0x57, 0x53, 0x4E), // Stone Grey
        ['A'] = Hex(0xA3, 0xE6, 0x35), // Lime sparkle
    };

    private static Rgba Hex(byte r, byte g, byte b) => new(r, g, b, 255);

    private static readonly Dictionary<string, string[]> CosmeticSprites = new(StringComparer.OrdinalIgnoreCase)
    {
        ["outfit_explorer"] =
        [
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
        ],
        ["outfit_royal"] =
        [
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
        ],
        ["outfit_star"] =
        [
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
        ],
        ["hat_crown"] =
        [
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
        ],
        ["hat_wizard"] =
        [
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
        ],
        ["hat_knight"] =
        [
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
        ],
        ["hat_headphones"] =
        [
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
        ],
        ["pet_fox"] =
        [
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
        ],
        ["pet_dragon"] =
        [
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
        ],
        ["pet_owl"] =
        [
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
        ],
        ["pet_robopup"] =
        [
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
        ],
        ["pet_kitten"] =
        [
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
        ],
        ["aura_gold"] =
        [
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
        ],
        ["aura_galaxy"] =
        [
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
        ],
    };

    private static readonly string[] FallbackShield =
    [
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
    ];

    private static readonly string[] HeroAuraGold24 =
    [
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
    ];

    private static readonly string[] HeroAuraGalaxy24 =
    [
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
    ];

    private static readonly string[] HeroCapeExplorer24 =
    [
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
    ];

    private static readonly string[] HeroCapeRoyal24 =
    [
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
    ];

    private static readonly string[] HeroCapeStar24 =
    [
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
    ];

    private static readonly string[] HeroBodyBase24 =
    [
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
    ];

    private static readonly string[] HeroHairExplorer24 =
    [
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
    ];

    private static readonly string[] HeroHelmKnight24 =
    [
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
    ];

    private static readonly string[] HeroHoodMage24 =
    [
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
    ];

    private static readonly string[] HeroAstronautHead24 =
    [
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
    ];

    private static readonly string[] HeroHatCrown24 =
    [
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
    ];

    private static readonly string[] HeroHatWizard24 =
    [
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
    ];

    private static readonly string[] HeroHatKnight24 =
    [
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
    ];

    private static readonly string[] HeroHatHeadphones24 =
    [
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
    ];

    private static readonly string[] HeroPetFox24 =
    [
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
    ];

    private static readonly string[] HeroPetDragon24 =
    [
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
    ];

    private static readonly string[] HeroPetOwl24 =
    [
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
    ];

    private static readonly string[] HeroPetRobopup24 =
    [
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
    ];

    private static readonly string[] HeroPetKitten24 =
    [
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
    ];

    public static IReadOnlyCollection<string> AllCosmeticIds => CosmeticSprites.Keys;

    /// <summary>
    /// Headless-safe RGBA8888 renderer for any 16x16 cosmetic sprite.
    /// </summary>
    public static byte[] RenderCosmeticRgba(string itemId, int scale, out int width, out int height)
    {
        var safeScale = Math.Max(1, scale);
        var rows = CosmeticSprites.TryGetValue(itemId ?? string.Empty, out var spr) ? spr : FallbackShield;
        return Rasterize(rows, 16, 16, safeScale, out width, out height);
    }

    public static byte[] RenderCosmeticRgba(string itemId, out int width, out int height) =>
        RenderCosmeticRgba(itemId, 4, out width, out height);

    /// <summary>
    /// Headless-safe RGBA8888 renderer for the composite 24x24 hero avatar.
    /// Layer order: aura -> cape/outfit -> hero body/head/eyes -> hat -> pet.
    /// </summary>
    public static byte[] RenderHeroRgba(
        string? baseClass,
        string? equippedHat,
        string? equippedOutfit,
        string? equippedPet,
        string? equippedAura,
        int scale,
        out int width,
        out int height)
    {
        var safeScale = Math.Max(1, scale);
        var grid = new char[24][];
        for (var y = 0; y < 24; y++)
        {
            grid[y] = new char[24];
            Array.Fill(grid[y], '.');
        }

        void Blit(string[]? layer)
        {
            if (layer is null) return;
            for (var y = 0; y < 24; y++)
            {
                var row = layer[y];
                for (var x = 0; x < 24; x++)
                {
                    var ch = row[x];
                    if (ch != '.') grid[y][x] = ch;
                }
            }
        }

        // 1. Aura
        Blit(equippedAura switch
        {
            "aura_gold" => HeroAuraGold24,
            "aura_galaxy" => HeroAuraGalaxy24,
            _ => null
        });

        // 2. Cape / Outfit
        Blit(equippedOutfit switch
        {
            "outfit_royal" => HeroCapeRoyal24,
            "outfit_star" => HeroCapeStar24,
            _ => HeroCapeExplorer24
        });

        // 3. Base body + class hair/helm/hood
        Blit(HeroBodyBase24);
        var cls = (baseClass ?? "EXPLORER").ToUpperInvariant();
        Blit(cls switch
        {
            "KNIGHT" => HeroHelmKnight24,
            "MAGE" => HeroHoodMage24,
            "ASTRONAUT" => HeroAstronautHead24,
            _ => HeroHairExplorer24
        });

        // 4. Hat
        Blit(equippedHat switch
        {
            "hat_crown" => HeroHatCrown24,
            "hat_wizard" => HeroHatWizard24,
            "hat_knight" => HeroHatKnight24,
            "hat_headphones" => HeroHatHeadphones24,
            _ => null
        });

        // 5. Companion Pet
        Blit(equippedPet switch
        {
            "pet_fox" => HeroPetFox24,
            "pet_dragon" => HeroPetDragon24,
            "pet_owl" => HeroPetOwl24,
            "pet_robopup" => HeroPetRobopup24,
            "pet_kitten" => HeroPetKitten24,
            _ => null
        });

        var composed = new string[24];
        for (var y = 0; y < 24; y++)
        {
            composed[y] = new string(grid[y]);
        }

        return Rasterize(composed, 24, 24, safeScale, out width, out height);
    }

    public static byte[] RenderHeroRgba(
        string? baseClass,
        string? equippedHat,
        string? equippedOutfit,
        string? equippedPet,
        string? equippedAura,
        out int width,
        out int height) =>
        RenderHeroRgba(baseClass, equippedHat, equippedOutfit, equippedPet, equippedAura, 4, out width, out height);

    /// <summary>
    /// Creates an Avalonia WriteableBitmap (Rgba8888, Unpremul) for a cosmetic sprite.
    /// </summary>
    public static WriteableBitmap RenderCosmeticBitmap(string itemId, int scale = 4)
    {
        var rgba = RenderCosmeticRgba(itemId, scale, out var w, out var h);
        return CreateBitmapFromRgba(rgba, w, h);
    }

    /// <summary>
    /// Creates an Avalonia WriteableBitmap (Rgba8888, Unpremul) for a composite hero avatar.
    /// </summary>
    public static WriteableBitmap RenderHeroBitmap(HeroAvatarConfig? avatar, int scale = 4)
    {
        var rgba = RenderHeroRgba(
            avatar?.BaseClass.ToString(),
            avatar?.EquippedHat,
            avatar?.EquippedOutfit,
            avatar?.EquippedPet,
            avatar?.EquippedAura,
            scale,
            out var w,
            out var h);
        return CreateBitmapFromRgba(rgba, w, h);
    }

    private static WriteableBitmap CreateBitmapFromRgba(byte[] rgba, int width, int height)
    {
        var bitmap = new WriteableBitmap(
            new PixelSize(width, height),
            new Vector(96, 96),
            PixelFormats.Rgba8888,
            AlphaFormat.Unpremul);

        using var locked = bitmap.Lock();
        Marshal.Copy(rgba, 0, locked.Address, rgba.Length);
        return bitmap;
    }

    private static byte[] Rasterize(string[] rows, int srcW, int srcH, int scale, out int width, out int height)
    {
        width = srcW * scale;
        height = srcH * scale;
        var buffer = new byte[width * height * 4];

        for (var sy = 0; sy < srcH; sy++)
        {
            var row = rows[sy];
            for (var sx = 0; sx < srcW; sx++)
            {
                var ch = row[sx];
                if (ch == '.' || !Palette.TryGetValue(ch, out var color)) continue;

                for (var dy = 0; dy < scale; dy++)
                {
                    var yOffset = (sy * scale + dy) * width;
                    for (var dx = 0; dx < scale; dx++)
                    {
                        var idx = (yOffset + (sx * scale + dx)) * 4;
                        buffer[idx] = color.R;
                        buffer[idx + 1] = color.G;
                        buffer[idx + 2] = color.B;
                        buffer[idx + 3] = color.A;
                    }
                }
            }
        }

        return buffer;
    }
}
