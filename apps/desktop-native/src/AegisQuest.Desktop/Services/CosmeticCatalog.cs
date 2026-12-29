using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Built-in Habitica-style cosmetics catalog (14 items including 2 free starters)
/// with real RPG XP/coin bonus perks. Purchased strictly with earned coins — never real money.
/// </summary>
public static class CosmeticCatalog
{
    /// <summary>All 14 available cosmetic items.</summary>
    public static IReadOnlyList<CosmeticItem> All { get; } =
    [
        // Free starters (2)
        new("outfit_explorer", CosmeticSlot.Outfit, "Plášť objaviteľa", "Explorer Cape", 0, "🧭", "#22C55E", "+5 % XP", 0, 5),
        new("pet_fox", CosmeticSlot.Pet, "Líška", "Fox", 0, "🦊", "#F97316", "+5 % mincí", 5, 0),

        // Hats (4)
        new("hat_crown", CosmeticSlot.Hat, "Zlatá koruna", "Gold Crown", 80, "👑", "#FACC15", "+15 % mincí", 15, 0),
        new("hat_wizard", CosmeticSlot.Hat, "Čarodejnícky klobúk", "Wizard Hat", 60, "🧙", "#C084FC", "+15 % XP", 0, 15),
        new("hat_knight", CosmeticSlot.Hat, "Rytierska prilba", "Knight Helm", 70, "⛑️", "#A1A1AA", "+10 % XP", 0, 10),
        new("hat_headphones", CosmeticSlot.Hat, "Slúchadlá", "Headphones", 45, "🎧", "#EAB308", "+10 % mincí", 10, 0),

        // Outfits (2 paid)
        new("outfit_royal", CosmeticSlot.Outfit, "Kráľovský plášť", "Royal Cloak", 90, "🧥", "#CA8A04", "+15 % mincí", 15, 5),
        new("outfit_star", CosmeticSlot.Outfit, "Hviezdny plášť", "Star Cloak", 100, "★", "#F59E0B", "+20 % XP", 5, 20),

        // Pets (4 paid)
        new("pet_dragon", CosmeticSlot.Pet, "Mini drak", "Mini Dragon", 120, "🐉", "#F97316", "+20 % mincí", 20, 10),
        new("pet_owl", CosmeticSlot.Pet, "Sova", "Owl", 65, "🦉", "#EAB308", "+15 % XP", 0, 15),
        new("pet_robopup", CosmeticSlot.Pet, "Robo psík", "Robo Pup", 85, "🤖", "#22C55E", "+10 % mincí", 10, 10),
        new("pet_kitten", CosmeticSlot.Pet, "Mačiatko", "Kitten", 50, "🐱", "#FACC15", "+10 % mincí", 10, 0),

        // Auras (2 paid)
        new("aura_gold", CosmeticSlot.Aura, "Zlatá žiara", "Gold Aura", 75, "🌟", "#FACC15", "+15 % mincí", 15, 0),
        new("aura_galaxy", CosmeticSlot.Aura, "Hviezdna obloha", "Galaxy Aura", 110, "🌌", "#C084FC", "+20 % XP", 10, 20)
    ];

    /// <summary>Looks up a cosmetic item by ID.</summary>
    public static CosmeticItem? FindById(string? id) =>
        string.IsNullOrWhiteSpace(id)
            ? null
            : All.FirstOrDefault(i => string.Equals(i.Id, id, StringComparison.OrdinalIgnoreCase));

    /// <summary>
    /// Computes combined coin and XP multipliers from all equipped cosmetic items.
    /// </summary>
    public static (double CoinMultiplier, double XpMultiplier) ComputeBonusMultipliers(HeroAvatarConfig? avatar)
    {
        if (avatar is null)
            return (1.0, 1.0);

        var coinPct = 0;
        var xpPct = 0;
        string?[] equippedIds = [avatar.EquippedHat, avatar.EquippedOutfit, avatar.EquippedPet, avatar.EquippedAura];

        foreach (var id in equippedIds)
        {
            var item = FindById(id);
            if (item is null) continue;
            coinPct += item.CoinBonusPct;
            xpPct += item.XpBonusPct;
        }

        return (1.0 + (coinPct / 100.0), 1.0 + (xpPct / 100.0));
    }
}
