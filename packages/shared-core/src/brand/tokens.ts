/**
 * AegisQuest Brand Tokens — Nordic Carbon & Gold Palette.
 * Strictly avoids generic dark navy tones.
 */
export const BRAND = {
  name: 'AegisQuest',
  parentAppName: 'AegisQuest Guard',
  childAppName: 'AegisQuest Launcher',
  taglineSk: 'Štít pre rodičov, dobrodružstvo pre deti.',
  taglineEn: 'Shield for Parents, Adventure for Kids.',
} as const;

export const NORDIC_CARBON_GOLD = {
  // Light surface (Parent Guard)
  canvasLight: '#F9F9F8',
  surfaceLight: '#FFFFFF',
  inkPrimary: '#18181B',
  inkMuted: '#52525B',
  borderLight: '#E4E4E7',

  // Dark matte carbon surface (Child Launcher)
  carbonCanvas: '#141413',
  carbonSurface: '#20201E',
  carbonElevated: '#2A2A27',
  carbonBorder: '#32322E',
  carbonInk: '#F9F9F8',
  carbonInkMuted: '#A1A1AA',

  // Gold & Quest accents
  gold: '#EAB308',
  goldBright: '#FACC15',
  goldDark: '#CA8A04',
  questPurple: '#C084FC',
  streakOrange: '#F97316',

  // Semantic status
  safeGreen: '#15803D',
  onlineGreen: '#22C55E',
  warningAmber: '#CA8A04',
  dangerRed: '#DC2626',
} as const;

export const PARENT_THEME = {
  mode: 'light' as const,
  background: NORDIC_CARBON_GOLD.canvasLight,
  surface: NORDIC_CARBON_GOLD.surfaceLight,
  text: NORDIC_CARBON_GOLD.inkPrimary,
  textMuted: NORDIC_CARBON_GOLD.inkMuted,
  border: NORDIC_CARBON_GOLD.borderLight,
  accent: NORDIC_CARBON_GOLD.goldDark,
  safe: NORDIC_CARBON_GOLD.safeGreen,
  warning: NORDIC_CARBON_GOLD.warningAmber,
  danger: NORDIC_CARBON_GOLD.dangerRed,
} as const;

export const CHILD_THEME = {
  mode: 'dark' as const,
  background: NORDIC_CARBON_GOLD.carbonCanvas,
  surface: NORDIC_CARBON_GOLD.carbonSurface,
  elevated: NORDIC_CARBON_GOLD.carbonElevated,
  text: NORDIC_CARBON_GOLD.carbonInk,
  textMuted: NORDIC_CARBON_GOLD.carbonInkMuted,
  border: NORDIC_CARBON_GOLD.carbonBorder,
  gold: NORDIC_CARBON_GOLD.gold,
  goldBright: NORDIC_CARBON_GOLD.goldBright,
  xp: NORDIC_CARBON_GOLD.questPurple,
  streak: NORDIC_CARBON_GOLD.streakOrange,
  online: NORDIC_CARBON_GOLD.onlineGreen,
  danger: NORDIC_CARBON_GOLD.dangerRed,
} as const;

export type BrandPalette = typeof NORDIC_CARBON_GOLD;
