/**
 * 16-bit Nordic Pixel Art SVG renderer (Habbo / Habitica retro RPG style).
 * Strictly zero dark navy — crisp Nordic Carbon #141413 1px outlines,
 * 2-tone shading, and cream #F5F5F0 specular highlights.
 */

export interface PixelSprite {
  width: number;
  height: number;
  rows: string[];
  palette: Record<string, string>;
}

export const NORDIC_PIXEL_PALETTE: Record<string, string> = {
  k: '#141413', // Nordic Carbon outline
  w: '#F5F5F0', // Specular Cream / White
  G: '#EAB308', // Nordic Gold
  Y: '#FACC15', // Bright Gold highlight
  D: '#A16207', // Deep Gold / Brass shade
  P: '#C084FC', // Purple / Arcane
  p: '#9333EA', // Deep Purple shade
  l: '#E9D5FF', // Lavender highlight
  O: '#F97316', // Orange
  o: '#C2410C', // Deep Orange shade
  E: '#22C55E', // Emerald
  e: '#15803D', // Deep Emerald shade
  B: '#38BDF8', // Sky
  b: '#0284C7', // Deep Sky shade
  R: '#F9A8D4', // Rose / Blush
  r: '#DB2777', // Deep Rose shade
  X: '#EF4444', // Danger / Royal Red
  x: '#B91C1C', // Deep Crimson shade
  S: '#F3D2B3', // Warm Skin
  s: '#D4A373', // Warm Skin shade
  M: '#94A3B8', // Steel
  m: '#64748B', // Dark Steel shade
  T: '#78350F', // Warm Brown
  t: '#451A03', // Dark Umber
  c: '#292524', // Warm Charcoal
  C: '#D6B98C', // Sand / Owl Cream
  u: '#57534E', // Stone Grey
  A: '#A3E635', // Lime sparkle
};

function makeSprite(width: number, height: number, rows: string[]): PixelSprite {
  return { width, height, rows, palette: NORDIC_PIXEL_PALETTE };
}

const COSMETIC_SPRITES: Record<string, PixelSprite> = {
  outfit_explorer: makeSprite(16, 16, [
    '................',
    '.....kk..kk.....',
    '....kEEkkEEk....',
    '...kEwEEEEwEk...',
    '..kEEkGGGGkEEk..',
    '..kEeEkTTkEeEk..',
    '.kEEEekGYkeEEEk.',
    '.kEEeEkTTkEeEEk.',
    '.kEEeEETTeEeEEk.',
    '.kEeEeTTeeEeEek.',
    '..kEeEeEEeEeEk..',
    '..keEeEEEEeEek..',
    '..keeEeeeeEeek..',
    '...kkke..ekkk...',
    '................',
    '................',
  ]),
  outfit_royal: makeSprite(16, 16, [
    '................',
    '....kkk..kkk....',
    '...kwwwkkwwwk...',
    '..kwGwYYYYwGwk..',
    '..kXXkGGGGkXXk..',
    '.kXXXXkYYkXXXXk.',
    '.kXXwXkGGkXwXXk.',
    '.kXXXxXGGxXXXXk.',
    '.kXXxXXGGXXxXXk.',
    '.kXXxXXGGXXxXXk.',
    '.kGGGGGYYGGGGGk.',
    '.kYGGGGYYGGGGYk.',
    '..kxxxxxxxxxxk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
  ]),
  outfit_star: makeSprite(16, 16, [
    '................',
    '.....kk..kk.....',
    '....kPPkkPPk....',
    '...kPlPYYPlPk...',
    '..kPPPpYYpPPPk..',
    '..kPpPYYYYPpPk..',
    '.kPPpPPYYPPpPPk.',
    '.kPwPPkYYkPPwPk.',
    '.kPPpPBBBBPpPPk.',
    '.kPpPPBwwBPPpPk.',
    '..kPppBBBBppPk..',
    '..kppppYYppppk..',
    '..kpppYYYYpppk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
  ]),
  hat_crown: makeSprite(16, 16, [
    '................',
    '................',
    '................',
    '..kk...kk...kk..',
    '.kYYk.kYYk.kYYk.',
    '.kYGk.kYGk.kYGk.',
    '.kGGkkkGGkkkGGk.',
    '.kGwGYYGGYYGwGk.',
    '.kGXGGBGGBGGXEk.',
    '.kGGGGGYYGGGGGk.',
    '.kDDDDDDDDDDDDk.',
    '..kGGGGYYGGGGk..',
    '...kkkkkkkkkk...',
    '................',
    '................',
    '................',
  ]),
  hat_wizard: makeSprite(16, 16, [
    '................',
    '..........kk....',
    '.........kPlk...',
    '........kPPpk...',
    '.......kPlPPk...',
    '......kPPpPPk...',
    '......kPPYPPk...',
    '.....kPPYYYPPk..',
    '.....kPpPYPpPk..',
    '....kGGGGGGGGk..',
    '...kYYYYYYYYYYk.',
    '..kPPPPpYYpPPPPk',
    '.kppPPpGGGGpPPpk',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
  ]),
  hat_knight: makeSprite(16, 16, [
    '................',
    '......kkkk......',
    '.....kXXXXk.....',
    '....kXwXXXXk....',
    '....kMMxxMMk....',
    '...kMwwMMMMMk...',
    '..kMwMMMMMMMmk..',
    '..kMMMMMMMMmmk..',
    '..kMkkkkkkkkmk..',
    '..kMmkcGGckmmk..',
    '..kMmkcccckmmk..',
    '..kMMmkkkkMMmk..',
    '...kMMmmmmmmk...',
    '....kkkkkkkk....',
    '................',
    '................',
  ]),
  hat_headphones: makeSprite(16, 16, [
    '................',
    '................',
    '....kkkkkkkk....',
    '...kMMMMMMMMk...',
    '..kMwwMMMMwwMk..',
    '..kMk......kMk..',
    '..kMk......kMk..',
    '.kkMk......kMkk.',
    'kBBMk......kMBBk',
    'kBwBk......kBwBk',
    'kBBbk......kbBBk',
    'kBBbk......kbBBk',
    '.kbbk......kbbk.',
    '..kk........kk..',
    '................',
    '................',
  ]),
  pet_fox: makeSprite(16, 16, [
    '................',
    '..kk......kk....',
    ".kOOk....kOOk...",
    '.kOwk....kwOk...',
    '.kOOkkkkkkOOk...',
    '.kOOOOOOOOOOk...',
    '.kOOkOOOOOkOk...',
    '.kOwOOSkSOOwOk..',
    '.kOOOwwwwOOOk...',
    '..kOOwwwwOOk..k.',
    '..kOOwwwwOOk.kwk',
    '..kOowwwwoOk.kOk',
    '...kOOwwOOkkkOOk',
    '...kck..kckkOOk.',
    '....kk..kk..kk..',
    '................',
  ]),
  pet_dragon: makeSprite(16, 16, [
    '................',
    '..kYkk..kkYk....',
    '...kXXkkXXk.....',
    '...kXwwXXXk.....',
    '..kXXkXXkXXk.kk.',
    '..kXXXXXXXk.kYYk',
    '.kkXXSSSSXkkYGGk',
    'kXkkXXSSXXXkGGGk',
    '.kkXXYYYYXXkYYk.',
    '...kXXYYXXkkXk..',
    '...kXXYYXXXkXk..',
    '...kXxYYxXkkXk..',
    '...kXkkkkXk.k...',
    '...kYk..kYk.....',
    '................',
    '................',
  ]),
  pet_owl: makeSprite(16, 16, [
    '................',
    '..kk......kk....',
    '.kTsk....ksTk...',
    '..ksskkkkssk....',
    '.kssCCCCCCssk...',
    '.ksCkCCkCCkCsk..',
    '.ksCwkYkkwCCsk..',
    '.kssCCYYCCsssk..',
    'kTTsCCwwCCsTTk..',
    'kTtsCCwwCCstTk..',
    '.kTsCCCCwwsTk...',
    '..ksCCCCCCsk....',
    '...kkYkkYkk.....',
    '....kY..Yk......',
    '................',
    '................',
  ]),
  pet_robopup: makeSprite(16, 16, [
    '................',
    '.......kk.......',
    '.......kBk......',
    '........k.......',
    '..kkkkkkkkkkkk..',
    '.kMMwwMMMMwwMMk.',
    'kBBkMMMMMMMMkBBk',
    'kBbkMkkkkkkMkBbk',
    '.kMkMkBwwBMkMk..',
    '..k.kMkkkkMk.k..',
    '...kMMBBBBMMk...',
    '...kMwwMMwwMk...',
    '...kMmmMMmmMk...',
    '...kMMk..kMMk...',
    '...kkk....kkk...',
    '................',
  ]),
  pet_kitten: makeSprite(16, 16, [
    '................',
    '..kk......kk....',
    '.kRRk....kRRk...',
    '.kRwk....kwRk...',
    '.kRRkkkkkkRRk...',
    '.kRRRwwwwRRRk...',
    '.kRRkRRRRkRRk...',
    '.kRwRwRRwRwRk.k.',
    '.kRRwRRRRwRRkkRk',
    '..kRRwwwwRRkkRwk',
    '..kRRwwwwRRkkRRk',
    '..kRrrwwrrRkkRk.',
    '...kRRwwRRkkk...',
    '...kRk..kRk.....',
    '....kk..kk......',
    '................',
  ]),
  aura_gold: makeSprite(16, 16, [
    '.......YY.......',
    '......YwwY......',
    '..Y....YY....Y..',
    '.YwY........YwY.',
    '..Y...GGGG...Y..',
    '.....G....G.....',
    '....G..YY..G..Y.',
    'Y...G.YwwY.G.YwY',
    'w...G..YY..G..Y.',
    'Y....G....G.....',
    '......GGGG......',
    '..Y..........Y..',
    '.YwY...YY...YwY.',
    '..Y...YwwY...Y..',
    '.......YY.......',
    '................',
  ]),
  aura_galaxy: makeSprite(16, 16, [
    '.......PP.......',
    '......PwwP...B..',
    '..B....PP...BwB.',
    '.BwB........B...',
    '..B...pPPp...l..',
    '.....p....p.lwl.',
    '....p..YY..p.l..',
    'l...p.YwwY.p....',
    'w...p..YY..p..P.',
    'l....p....p..PwP',
    '......pPPp....P.',
    '..P..........B..',
    '.PwP...ll...BwB.',
    '..P...lwwl...B..',
    '.......ll.......',
    '................',
  ]),
};

const ICON_SPRITES: Record<string, PixelSprite> = {
  coin: makeSprite(16, 16, [
    '................',
    '.....kkkkkk.....',
    '...kkYYYYYYkk...',
    '..kYYGGGGGGYYk..',
    '.kYGGwwGGwwGGYk.',
    '.kYGwGGYYGGwGYk.',
    'kYGGwGYYYYGwGGYk',
    'kYGGwGYDDYGwGGYk',
    'kYGGwGYDDYGwGGYk',
    'kYGGwGYYYYGwGGYk',
    '.kYGwGGYYGGwGYk.',
    '.kYGGDDGGDDGGYk.',
    '..kGGDDDDDDGGk..',
    '...kkDDDDDDkk...',
    '.....kkkkkk.....',
    '................',
  ]),
  time_gem: makeSprite(16, 16, [
    '................',
    '....kkkkkkkk....',
    '...kGGGGGGGGk...',
    '...kYwwBBwwYk...',
    '....kBBBBBBk....',
    '.....kBwwBk.....',
    '......kBBk......',
    '......kYYk......',
    '.....kYwwYk.....',
    '....kYYBBYYk....',
    '...kBYYGGYYBk...',
    '...kYGGwwGGYk...',
    '...kGGGGGGGGk...',
    '....kkkkkkkk....',
    '................',
    '................',
  ]),
  shield: makeSprite(16, 16, [
    '................',
    '...kkkkkkkkkk...',
    '..kMMwwwwwwMMk..',
    '..kMGGEEEEGGMk..',
    '.kMGwEEwwEEwGMk.',
    '.kMGGEEwwEEGGMk.',
    '.kMGGEEEEEEGGMk.',
    '.kMGGeGGGGeeGMk.',
    '.kMGGeeYYeeGGMk.',
    "..kMGeEEEEeGMk..",
    '..kMMGeeeeGMMk..',
    '...kMMGGGGMMk...',
    '....kMMMMMMk....',
    '.....kMMMMk.....',
    '......kkkk......',
    '................',
  ]),
};

export const PIXEL_COSMETIC_IDS: readonly string[] = Object.keys(COSMETIC_SPRITES);

export function getCosmeticPixelSprite(id: string): PixelSprite {
  return COSMETIC_SPRITES[id] ?? ICON_SPRITES[id] ?? ICON_SPRITES.shield;
}

// ---------------------------------------------------------------------------
// 24x24 Composite Hero Layers
// ---------------------------------------------------------------------------

const HERO_AURA_GOLD_24 = [
  '........................',
  '.........YY.............',
  '........YwwY.......Y....',
  '..Y......YY.......YwY...',
  '.YwY...............Y....',
  '..Y.....................',
  '......GGGGGGGGGGGG......',
  '....GG............GG....',
  '...G................G...',
  '..G..................G..',
  '..G..................G..',
  '.G....................G.',
  'YG....................GY',
  'wG....................Gw',
  'YG....................GY',
  '..G..................G..',
  '..G..................G..',
  '...G................G...',
  '....GG............GG....',
  '..Y...GGGGGGGGGGGG...Y..',
  '.YwY................YwY.',
  '..Y........YY........Y..',
  '..........YwwY..........',
  '...........YY...........',
];

const HERO_AURA_GALAXY_24 = [
  '........................',
  '.........PP.......B.....',
  '........PwwP.....BwB....',
  '..B......PP.......B.....',
  '.BwB....................',
  '..B....l.........l......',
  '......pppppppppppp......',
  '....pp............pp....',
  '...p................p...',
  '..p..................p..',
  '.lp..................p..',
  'wlP..................P..',
  '.lP..................Pl.',
  '..p..................pwp',
  '..p..................pl.',
  '...p................p...',
  '....pp............pp....',
  '..Y...pppppppppppp...P..',
  '.YwY................PwP.',
  '..Y........ll........P..',
  '..........lwwl..........',
  '...........ll...........',
  '........................',
  '........................',
];

const HERO_CAPE_EXPLORER_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '......kk........kk......',
  '.....kEEk......kEEk.....',
  '....kEEEkEEEEEEkEEEk....',
  '....kEeEETTGTTTEeEEk....',
  '....kEEeeTTYYTTeEEEk....',
  '....kEeEeEETTEEeEeEk....',
  '....keeEeEEEEEEeEeek....',
  '.....kkeeEeeeeEeekk.....',
  '.......kk..kk..kk.......',
  '........................',
  '........................',
];

const HERO_CAPE_ROYAL_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.....kwwk......kwwk.....',
  '....kXXwXk....kXwXXk....',
  '...kXXXXXkYYYYkXXXXXk...',
  '...kXXxXXkGGGGkXXxXXk...',
  '...kXXxXXkGGGGkXXxXXk...',
  '...kXXxXXkGYYGkXXxXXk...',
  '...kGGGGGkGGGGkGGGGGk...',
  '...kYGGGGGGGGGGGGGGYk...',
  '....kxxxxxxxxxxxxxxk....',
  '.....kkkkkkkkkkkkkk.....',
  '........................',
];

const HERO_CAPE_STAR_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '......kk........kk......',
  '.....kPPk......kPPk.....',
  '....kPPPlPPYYPPlPPPk....',
  '....kPPpPPYYYYPPpPPk....',
  '....kPpPPPBwwBPPPpPk....',
  '....kPPpPPBBBBPPpPPk....',
  '....kpppPPPYYPPPpppk....',
  '.....kkppYYYYYYppkk.....',
  '.......kkkkkkkkkk.......',
  '........................',
  '........................',
];

const HERO_BODY_BASE_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.......kkkkkkkkkk.......',
  '......kSSSSSSSSSSk......',
  '......kSSSSSSSSSSk......',
  '......kSSkSSSSkSSk......',
  '......kSwkSSSSkwSk......',
  '......kSRSSSSSSRSk......',
  '.......kSSSSSSSSk.......',
  '........kkkkkkkk........',
  '.......kSSk..kSSk.......',
  '......kSSk....kSSk......',
  '......kSSk....kSSk......',
  '......kSk......kSk......',
  '.......k........k.......',
  '........................',
  '.......kkk....kkk.......',
  '......kcck....kcck......',
  '......kkkk....kkkk......',
  '........................',
];

const HERO_HAIR_EXPLORER_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......kkkkkkkkkk.......',
  '......kTTTTTTTTTTk......',
  '.....kTTttTTTTTTttk.....',
  '.....kTTk......kTTk.....',
  '.....kTk........kTk.....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_HELM_KNIGHT_24 = [
  '........................',
  '........................',
  '........................',
  '.........kXXXXk.........',
  '.......kkMMMMMMkk.......',
  '......kMMwwMMMMMMk......',
  '.....kMMMmmMMMMMMmk.....',
  '.....kMk........kMk.....',
  '.....kMk........kMk.....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_HOOD_MAGE_24 = [
  '........................',
  '........................',
  '........................',
  '........kkkkkkkk........',
  '.......kPPlPPPPPk.......',
  '......kPPpPPPPPPPk......',
  '.....kPPpPPPPPPPPpk.....',
  '.....kPk........kPk.....',
  '.....kpk........kpk.....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_ASTRONAUT_HEAD_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '.......kkkkkkkkkk.......',
  '......kwwwwwwwwwwk......',
  '.....kwMMMMMMMMMMwk.....',
  '.....kMMBBBBBBBBMMk.....',
  '.....kMMBwBBBBbBMMk.....',
  '.....kMMBBBBBBBBMMk.....',
  '.....kMMbbbbbbbbMMk.....',
  '.....kwMMMMMMMMMMwk.....',
  '......kwwwwwwwwwwk......',
  '.......kkOOkkOOkk.......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_HAT_CROWN_24 = [
  '........................',
  '.......kk..kk..kk.......',
  '......kYYkkYYkkYYk......',
  '......kGYYYYYYYYGk......',
  '......kGwGXGGBGGwk......',
  '......kGGGGYYGGGGk......',
  '......kDDDDDDDDDDk......',
  '.......kkkkkkkkkk.......',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_HAT_WIZARD_24 = [
  '.............kk.........',
  '............kPlk........',
  '...........kPPpk........',
  '..........kPPYPPk.......',
  '.........kPPYYYPPk......',
  '.......kkGGGGGGGGkk.....',
  '.....kPPPPpYYYYpPPPPk...',
  '......kkkkkkkkkkkkkk....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_HAT_KNIGHT_24 = [
  '..........kkkk..........',
  '.........kXXXXk.........',
  '........kXwXXXXk........',
  '.......kMMMMMMMk........',
  '......kMwwMMMMMMk.......',
  '......kMMmmMMMMmk.......',
  '......kMkkkkkkkmk.......',
  '.......kMmkGGkmk........',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_HAT_HEADPHONES_24 = [
  '........................',
  '........................',
  '........................',
  '.......kkkkkkkkkk.......',
  '......kMMMMMMMMMMk......',
  '.....kMwwMMMMMMwwMk.....',
  '.....kMk........kMk.....',
  '....kBBk........kBBk....',
  '....kBwBk......kBwBk....',
  '....kBBbk......kbBBk....',
  '....kbbk........kbbk....',
  '.....kk..........kk.....',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_PET_FOX_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.................k..k...',
  '................kOkkOk..',
  '................kOOOOk..',
  '................kOkwOk..',
  '................kOwwOk.k',
  '................kOwwOkkO',
  '................kOooOkOk',
  '.................kOOkkk.',
  '.................kk.k...',
  '........................',
];

const HERO_PET_DRAGON_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '................kY..Yk..',
  '................kXXXXk..',
  '................kXkXXk..',
  '................kXYYXk..',
  '...............kXXYYXkkY',
  '...............kXxYYxkYk',
  '................kXYYXkk.',
  '................kYkkYk..',
  '.................k..k...',
  '........................',
];

const HERO_PET_OWL_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.................k..k...',
  '................ksCCsk..',
  '................kCkwCk..',
  '................ksYYsk..',
  '................kTCCsTk.',
  '................kTwwsTk.',
  '................kCCCCk..',
  '.................kY.Yk..',
  '........................',
  '........................',
];

const HERO_PET_ROBOPUP_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '...................k....',
  '..................kBk...',
  '................kkkkkk..',
  '...............kBMwwMBk.',
  '...............kMkkkkMk.',
  '................kMBBMk..',
  '................kMwwMk..',
  '................kMmmMk..',
  '................kk..kk..',
  '........................',
  '........................',
];

const HERO_PET_KITTEN_24 = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.................k..k...',
  '................kRkkRk..',
  '................kRwRRk..',
  '................kRkRRk..',
  '................kRwwRk.k',
  '................kRwwRkkR',
  '................kRrrRkRk',
  '.................kRRkkk.',
  '.................kk.k...',
  '........................',
];

function renderSpriteToSvg(sprite: PixelSprite, size: number, label: string): string {
  const rects: string[] = [];
  for (let y = 0; y < sprite.height; y++) {
    const row = sprite.rows[y];
    let x = 0;
    while (x < sprite.width) {
      const ch = row[x];
      if (ch === '.' || !sprite.palette[ch]) {
        x++;
        continue;
      }
      // Run-length merge horizontally for crisp, compact SVG output.
      let span = 1;
      while (x + span < sprite.width && row[x + span] === ch) {
        span++;
      }
      rects.push(`<rect x="${x}" y="${y}" width="${span}" height="1" fill="${sprite.palette[ch]}"/>`);
      x += span;
    }
  }
  const safeLabel = label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sprite.width} ${sprite.height}" width="${size}" height="${size}" shape-rendering="crispEdges" style="image-rendering:pixelated" role="img" aria-label="${safeLabel}">${rects.join('')}</svg>`;
}

export function renderCosmeticSpriteSvg(itemId: string, size = 48): string {
  const sprite = getCosmeticPixelSprite(itemId);
  return renderSpriteToSvg(sprite, size, itemId);
}

export interface PixelHeroAvatarInput {
  baseClass?: string;
  equippedHat?: string | null;
  equippedOutfit?: string | null;
  equippedPet?: string | null;
  equippedAura?: string | null;
}

export function renderPixelHeroSvg(avatar?: PixelHeroAvatarInput, size = 96): string {
  const grid: string[][] = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const blit = (layer?: string[] | null) => {
    if (!layer) return;
    for (let y = 0; y < 24; y++) {
      const row = layer[y];
      for (let x = 0; x < 24; x++) {
        const ch = row[x];
        if (ch && ch !== '.') grid[y][x] = ch;
      }
    }
  };

  // 1. Aura
  if (avatar?.equippedAura === 'aura_gold') blit(HERO_AURA_GOLD_24);
  else if (avatar?.equippedAura === 'aura_galaxy') blit(HERO_AURA_GALAXY_24);

  // 2. Cape / Outfit
  if (avatar?.equippedOutfit === 'outfit_royal') blit(HERO_CAPE_ROYAL_24);
  else if (avatar?.equippedOutfit === 'outfit_star') blit(HERO_CAPE_STAR_24);
  else blit(HERO_CAPE_EXPLORER_24);

  // 3. Base Body + Class Headgear/Hair
  blit(HERO_BODY_BASE_24);
  const cls = (avatar?.baseClass ?? 'EXPLORER').toUpperCase();
  if (cls === 'KNIGHT') blit(HERO_HELM_KNIGHT_24);
  else if (cls === 'MAGE') blit(HERO_HOOD_MAGE_24);
  else if (cls === 'ASTRONAUT') blit(HERO_ASTRONAUT_HEAD_24);
  else blit(HERO_HAIR_EXPLORER_24);

  // 4. Hat
  if (avatar?.equippedHat === 'hat_crown') blit(HERO_HAT_CROWN_24);
  else if (avatar?.equippedHat === 'hat_wizard') blit(HERO_HAT_WIZARD_24);
  else if (avatar?.equippedHat === 'hat_knight') blit(HERO_HAT_KNIGHT_24);
  else if (avatar?.equippedHat === 'hat_headphones') blit(HERO_HAT_HEADPHONES_24);

  // 5. Companion Pet
  if (avatar?.equippedPet === 'pet_fox') blit(HERO_PET_FOX_24);
  else if (avatar?.equippedPet === 'pet_dragon') blit(HERO_PET_DRAGON_24);
  else if (avatar?.equippedPet === 'pet_owl') blit(HERO_PET_OWL_24);
  else if (avatar?.equippedPet === 'pet_robopup') blit(HERO_PET_ROBOPUP_24);
  else if (avatar?.equippedPet === 'pet_kitten') blit(HERO_PET_KITTEN_24);

  const composed = makeSprite(24, 24, grid.map((r) => r.join('')));
  return renderSpriteToSvg(composed, size, `Hero avatar (${cls})`);
}
