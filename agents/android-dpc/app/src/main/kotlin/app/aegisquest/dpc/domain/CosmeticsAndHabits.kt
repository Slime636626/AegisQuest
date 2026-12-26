package app.aegisquest.dpc.domain

enum class CosmeticSlot(val labelSk: String) {
    HAT("Klobúky"),
    OUTFIT("Plášte"),
    PET("Maznáčikovia"),
    AURA("Pozadia"),
}

enum class HeroClass(val labelSk: String) {
    EXPLORER("Prieskumník"),
    KNIGHT("Rytier"),
    MAGE("Čarodejník"),
    ASTRONAUT("Astronaut"),
}

data class CosmeticItem(
    val id: String,
    val slot: CosmeticSlot,
    val nameSk: String,
    val costCoins: Int,
    val iconKey: String,
    val colorHex: Long,
)

data class HeroAvatarConfig(
    val baseClass: HeroClass = HeroClass.EXPLORER,
    val equippedHat: String? = null,
    val equippedOutfit: String? = "outfit_explorer",
    val equippedPet: String? = "pet_fox",
    val equippedAura: String? = null,
    val ownedCosmeticIds: Set<String> = setOf("outfit_explorer", "pet_fox"),
)

object CosmeticCatalog {
    val ALL: List<CosmeticItem> = listOf(
        // Free starters
        CosmeticItem("outfit_explorer", CosmeticSlot.OUTFIT, "Plášť prieskumníka", 0, "explorer", 0xFF22C55E),
        CosmeticItem("pet_fox", CosmeticSlot.PET, "Malá líška", 0, "fox", 0xFFF97316),
        // Hats
        CosmeticItem("hat_crown", CosmeticSlot.HAT, "Zlatá koruna", 60, "crown", 0xFFFACC15),
        CosmeticItem("hat_wizard", CosmeticSlot.HAT, "Klobúk mága", 45, "wizard", 0xFFC084FC),
        CosmeticItem("hat_knight", CosmeticSlot.HAT, "Rytierska prilba", 55, "knight", 0xFF94A3B8),
        CosmeticItem("hat_headphones", CosmeticSlot.HAT, "Slúchadlá", 40, "headphones", 0xFF38BDF8),
        // Outfits
        CosmeticItem("outfit_royal", CosmeticSlot.OUTFIT, "Kráľovský plášť", 80, "royal", 0xFFEAB308),
        CosmeticItem("outfit_star", CosmeticSlot.OUTFIT, "Hviezdny oblek", 90, "star", 0xFFC084FC),
        // Pets
        CosmeticItem("pet_dragon", CosmeticSlot.PET, "Malý drak", 120, "dragon", 0xFFEF4444),
        CosmeticItem("pet_owl", CosmeticSlot.PET, "Múdra sova", 70, "owl", 0xFFD6B98C),
        CosmeticItem("pet_robopup", CosmeticSlot.PET, "Robo-psík", 95, "robopup", 0xFF38BDF8),
        CosmeticItem("pet_kitten", CosmeticSlot.PET, "Mačiatko", 65, "kitten", 0xFFF9A8D4),
        // Auras
        CosmeticItem("aura_gold", CosmeticSlot.AURA, "Zlatá žiara", 75, "aura_gold", 0xFFEAB308),
        CosmeticItem("aura_galaxy", CosmeticSlot.AURA, "Galaxia", 110, "aura_galaxy", 0xFFC084FC),
    )

    fun byId(id: String?): CosmeticItem? = if (id == null) null else ALL.firstOrNull { it.id == id }
    fun bySlot(slot: CosmeticSlot): List<CosmeticItem> = ALL.filter { it.slot == slot }
}

enum class HabitKind(val labelSk: String) {
    HABIT("Návyk"),
    GOAL("Cieľ"),
}

enum class CreatedByRole {
    CHILD,
    PARENT,
}

data class HabitGoal(
    val id: String,
    val childId: String = "",
    val title: String,
    val icon: String = "star",
    val kind: HabitKind = HabitKind.HABIT,
    val targetPerWeek: Int = 5,
    val completedDates: Set<String> = emptySet(), // YYYY-MM-DD
    val streakDays: Int = 0,
    val createdBy: CreatedByRole = CreatedByRole.CHILD,
    val parentNote: String? = null,
    val rewardXp: Int = 15,
    val rewardCoins: Int = 10,
    val active: Boolean = true,
)

data class ParentMessage(
    val id: String,
    val childId: String = "",
    val text: String,
    val createdAtMs: Long = 0L,
    val acknowledgedAtMs: Long? = null,
)

/**
 * Pure strict invariant guard for child voluntary self-limits:
 * A child may ONLY make limits STRICTER than the parent's limit — NEVER looser,
 * and can NEVER unblock an app blocked by the parent!
 */
object ChildSelfLimitGuard {

    fun clampChildSelfCap(
        parentBlocked: Boolean,
        parentUnlimited: Boolean,
        parentCapMinutes: Int,
        requestedChildCap: Int?,
    ): Int? {
        if (parentBlocked || (!parentUnlimited && parentCapMinutes <= 0)) return null
        if (requestedChildCap == null) return null
        if (parentUnlimited) return requestedChildCap.coerceIn(5, 480)
        return requestedChildCap.coerceIn(5, parentCapMinutes.coerceAtLeast(5))
    }

    /**
     * Returns effective cap in minutes (`0` = blocked, `-1` = unlimited).
     */
    fun effectiveCapMinutes(rule: AppRule): Int {
        if (rule.blocked) return 0
        if (rule.unlimited) {
            return rule.childSelfCapMinutes?.coerceAtLeast(5) ?: -1
        }
        val parentCap = rule.dailyCapMinutes.coerceAtLeast(0)
        if (parentCap == 0) return 0
        val selfCap = rule.childSelfCapMinutes
        return if (selfCap != null && selfCap > 0) minOf(parentCap, selfCap) else parentCap
    }

    fun effectiveChildDailyLimit(child: ChildProfile): Int {
        val parentLimit = child.dailyLimitMinutes.coerceAtLeast(15)
        val selfLimit = child.childSelfDailyLimitMinutes
        return if (selfLimit != null && selfLimit > 0) {
            minOf(parentLimit, selfLimit.coerceAtLeast(15))
        } else {
            parentLimit
        }
    }

    fun canChildDeleteHabit(habit: HabitGoal): Boolean = habit.createdBy == CreatedByRole.CHILD
}
