using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Built-in Habitica-style cosmetics catalog (14 items including 2 free starters).
/// Purchased strictly with earned coins — never real money.
/// </summary>
public static class CosmeticCatalog
{
    /// <summary>All 14 available cosmetic items.</summary>
    public static IReadOnlyList<CosmeticItem> All { get; } =
    [
        // Free starters (2)
        new("outfit_explorer", CosmeticSlot.Outfit, "Plášť objaviteľa", "Explorer Cape", 0, "🧭", "#22C55E"),
        new("pet_fox", CosmeticSlot.Pet, "Líška", "Fox", 0, "🦊", "#F97316"),

        // Hats (4)
        new("hat_crown", CosmeticSlot.Hat, "Zlatá koruna", "Gold Crown", 80, "👑", "#FACC15"),
        new("hat_wizard", CosmeticSlot.Hat, "Čarodejnícky klobúk", "Wizard Hat", 60, "🧙", "#C084FC"),
        new("hat_knight", CosmeticSlot.Hat, "Rytierska prilba", "Knight Helm", 70, "⛑️", "#A1A1AA"),
        new("hat_headphones", CosmeticSlot.Hat, "Slúchadlá", "Headphones", 45, "🎧", "#EAB308"),

        // Outfits (2 paid)
        new("outfit_royal", CosmeticSlot.Outfit, "Kráľovský plášť", "Royal Cloak", 90, "🧥", "#CA8A04"),
        new("outfit_star", CosmeticSlot.Outfit, "Hviezdny plášť", "Star Cloak", 100, "✨", "#C084FC"),

        // Pets (4 paid)
        new("pet_dragon", CosmeticSlot.Pet, "Mini drak", "Mini Dragon", 120, "🐉", "#F97316"),
        new("pet_owl", CosmeticSlot.Pet, "Sova", "Owl", 65, "🦉", "#EAB308"),
        new("pet_robopup", CosmeticSlot.Pet, "Robo psík", "Robo Pup", 85, "🤖", "#22C55E"),
        new("pet_kitten", CosmeticSlot.Pet, "Mačiatko", "Kitten", 50, "🐱", "#FACC15"),

        // Auras (2 paid)
        new("aura_gold", CosmeticSlot.Aura, "Zlatá žiara", "Gold Aura", 75, "🌟", "#FACC15"),
        new("aura_galaxy", CosmeticSlot.Aura, "Hviezdna obloha", "Galaxy Aura", 110, "🌌", "#C084FC")
    ];

    /// <summary>Looks up a cosmetic item by ID.</summary>
    public static CosmeticItem? FindById(string? id) =>
        string.IsNullOrWhiteSpace(id)
            ? null
            : All.FirstOrDefault(i => string.Equals(i.Id, id, StringComparison.OrdinalIgnoreCase));
}
