export type CosmeticSlot = 'HAT' | 'OUTFIT' | 'PET' | 'AURA';
export type HeroBaseClass = 'EXPLORER' | 'KNIGHT' | 'MAGE' | 'ASTRONAUT';

export interface CosmeticItem {
  id: string;
  slot: CosmeticSlot;
  nameSk: string;
  nameEn: string;
  costCoins: number;
  iconKey: string;
  colorHex: string;
  perkLabelSk: string;
  coinBonusPct: number;
  xpBonusPct: number;
}

export interface HeroAvatarConfig {
  baseClass: HeroBaseClass;
  equippedHat: string | null;
  equippedOutfit: string | null;
  equippedPet: string | null;
  equippedAura: string | null;
  ownedCosmeticIds: string[];
}

export const COSMETIC_CATALOG: CosmeticItem[] = [
  // Free starters
  { id: 'outfit_explorer', slot: 'OUTFIT', nameSk: 'Plášť bádateľa', nameEn: 'Explorer Cloak', costCoins: 0, iconKey: 'cloak', colorHex: '#2563EB', perkLabelSk: '+5% XP', coinBonusPct: 0, xpBonusPct: 5 },
  { id: 'pet_fox', slot: 'PET', nameSk: 'Líška', nameEn: 'Fox Cub', costCoins: 0, iconKey: 'fox', colorHex: '#F97316', perkLabelSk: '+5% mince', coinBonusPct: 5, xpBonusPct: 0 },
  // Hats
  { id: 'hat_crown', slot: 'HAT', nameSk: 'Zlatá koruna', nameEn: 'Golden Crown', costCoins: 120, iconKey: 'crown', colorHex: '#EAB308', perkLabelSk: '+15% mince', coinBonusPct: 15, xpBonusPct: 0 },
  { id: 'hat_wizard', slot: 'HAT', nameSk: 'Čarodejnícky klobúk', nameEn: 'Wizard Hat', costCoins: 90, iconKey: 'wizard_hat', colorHex: '#7C3AED', perkLabelSk: '+15% XP', coinBonusPct: 0, xpBonusPct: 15 },
  { id: 'hat_knight', slot: 'HAT', nameSk: 'Rytierska prilba', nameEn: 'Knight Helm', costCoins: 100, iconKey: 'helm', colorHex: '#94A3B8', perkLabelSk: '+10% XP, +5% mince', coinBonusPct: 5, xpBonusPct: 10 },
  { id: 'hat_headphones', slot: 'HAT', nameSk: 'Slúchadlá PRO', nameEn: 'Pro Headphones', costCoins: 75, iconKey: 'headphones', colorHex: '#0EA5E9', perkLabelSk: '+10% XP', coinBonusPct: 0, xpBonusPct: 10 },
  // Outfits
  { id: 'outfit_royal', slot: 'OUTFIT', nameSk: 'Kráľovské brnenie', nameEn: 'Royal Armor', costCoins: 150, iconKey: 'armor', colorHex: '#F59E0B', perkLabelSk: '+15% mince, +10% XP', coinBonusPct: 15, xpBonusPct: 10 },
  { id: 'outfit_star', slot: 'OUTFIT', nameSk: 'Hviezdny skafander', nameEn: 'Star Suit', costCoins: 140, iconKey: 'suit', colorHex: '#6366F1', perkLabelSk: '+20% XP', coinBonusPct: 0, xpBonusPct: 20 },
  // Pets
  { id: 'pet_dragon', slot: 'PET', nameSk: 'Ohnivý dráčik', nameEn: 'Baby Dragon', costCoins: 180, iconKey: 'dragon', colorHex: '#EF4444', perkLabelSk: '+20% mince, +10% XP', coinBonusPct: 20, xpBonusPct: 10 },
  { id: 'pet_owl', slot: 'PET', nameSk: 'Múdra sova', nameEn: 'Wise Owl', costCoins: 110, iconKey: 'owl', colorHex: '#A16207', perkLabelSk: '+15% XP', coinBonusPct: 0, xpBonusPct: 15 },
  { id: 'pet_robopup', slot: 'PET', nameSk: 'Robo-psík', nameEn: 'Robo-Pup', costCoins: 130, iconKey: 'robot_dog', colorHex: '#14B8A6', perkLabelSk: '+10% mince, +10% XP', coinBonusPct: 10, xpBonusPct: 10 },
  { id: 'pet_kitten', slot: 'PET', nameSk: 'Hviezdne mačiatko', nameEn: 'Star Kitten', costCoins: 95, iconKey: 'kitten', colorHex: '#EC4899', perkLabelSk: '+12% mince', coinBonusPct: 12, xpBonusPct: 0 },
  // Auras
  { id: 'aura_gold', slot: 'AURA', nameSk: 'Zlatá aura', nameEn: 'Golden Aura', costCoins: 160, iconKey: 'aura_gold', colorHex: '#FACC15', perkLabelSk: '+20% mince', coinBonusPct: 20, xpBonusPct: 0 },
  { id: 'aura_galaxy', slot: 'AURA', nameSk: 'Galaktická aura', nameEn: 'Galaxy Aura', costCoins: 200, iconKey: 'aura_galaxy', colorHex: '#8B5CF6', perkLabelSk: '+15% mince, +20% XP', coinBonusPct: 15, xpBonusPct: 20 },
];

export const DEFAULT_FREE_COSMETIC_IDS = COSMETIC_CATALOG.filter((i) => i.costCoins === 0).map(
  (i) => i.id,
);

export function createDefaultHeroAvatar(): HeroAvatarConfig {
  return {
    baseClass: 'EXPLORER',
    equippedHat: null,
    equippedOutfit: 'outfit_explorer',
    equippedPet: 'pet_fox',
    equippedAura: null,
    ownedCosmeticIds: [...DEFAULT_FREE_COSMETIC_IDS],
  };
}

export function findCosmeticItem(itemId: string): CosmeticItem | undefined {
  return COSMETIC_CATALOG.find((item) => item.id === itemId);
}

/**
 * Computes combined RPG coin and XP multipliers from all equipped cosmetics.
 */
export function computeAvatarBonusMultipliers(avatar?: HeroAvatarConfig): {
  coinMultiplier: number;
  xpMultiplier: number;
} {
  if (!avatar) return { coinMultiplier: 1, xpMultiplier: 1 };
  const equippedIds = [
    avatar.equippedHat,
    avatar.equippedOutfit,
    avatar.equippedPet,
    avatar.equippedAura,
  ].filter((id): id is string => Boolean(id));

  let coinBonusPct = 0;
  let xpBonusPct = 0;
  for (const id of equippedIds) {
    const item = findCosmeticItem(id);
    if (!item) continue;
    coinBonusPct += item.coinBonusPct;
    xpBonusPct += item.xpBonusPct;
  }

  return {
    coinMultiplier: Number((1 + coinBonusPct / 100).toFixed(2)),
    xpMultiplier: Number((1 + xpBonusPct / 100).toFixed(2)),
  };
}

/**
 * Resolves the effective daily app cap under the strict child self-limit invariant:
 * - If the parent blocked the app (`parentBlocked === true` or `parentCapMinutes === 0`),
 *   the child can NEVER unblock it -> always returns `{ blocked: true, effectiveCapMinutes: 0 }`.
 * - Otherwise, returns the stricter (minimum) of positive parent cap and positive child self-cap.
 */
export function resolveEffectiveAppCap(
  parentBlocked: boolean,
  parentCapMinutes: number,
  childSelfCapMinutes?: number | null,
): { blocked: boolean; effectiveCapMinutes: number } {
  if (parentBlocked || parentCapMinutes === 0) {
    return { blocked: true, effectiveCapMinutes: 0 };
  }

  const hasChildCap =
    typeof childSelfCapMinutes === 'number' &&
    Number.isFinite(childSelfCapMinutes) &&
    childSelfCapMinutes > 0;

  if (!hasChildCap) {
    return { blocked: false, effectiveCapMinutes: parentCapMinutes };
  }

  const childCap = Math.round(childSelfCapMinutes);
  if (parentCapMinutes < 0) {
    // Parent left unlimited; child chose a stricter voluntary limit.
    return { blocked: false, effectiveCapMinutes: childCap };
  }

  return {
    blocked: false,
    effectiveCapMinutes: Math.min(parentCapMinutes, childCap),
  };
}

export type ChildSelfLimitValidation =
  | { ok: true; value: number | null }
  | { ok: false; error: 'APP_BLOCKED_BY_PARENT' | 'CANNOT_EXCEED_PARENT_LIMIT' | 'INVALID_SELF_LIMIT' };

/**
 * Validates a child's voluntary self-limit against the parent's limit.
 * Rejects unblocking parent-blocked apps (`APP_BLOCKED_BY_PARENT`) and
 * rejects values looser than the parent's cap (`CANNOT_EXCEED_PARENT_LIMIT`).
 */
export function validateChildSelfLimit(
  parentBlocked: boolean,
  parentCapMinutes: number,
  requestedChildCapMinutes: number | null,
): ChildSelfLimitValidation {
  if (parentBlocked || parentCapMinutes === 0) {
    return { ok: false, error: 'APP_BLOCKED_BY_PARENT' };
  }

  if (requestedChildCapMinutes === null) {
    return { ok: true, value: null };
  }

  if (!Number.isFinite(requestedChildCapMinutes) || requestedChildCapMinutes < 5) {
    return { ok: false, error: 'INVALID_SELF_LIMIT' };
  }

  const rounded = Math.round(requestedChildCapMinutes);
  if (parentCapMinutes > 0 && rounded > parentCapMinutes) {
    return { ok: false, error: 'CANNOT_EXCEED_PARENT_LIMIT' };
  }

  return { ok: true, value: rounded };
}
