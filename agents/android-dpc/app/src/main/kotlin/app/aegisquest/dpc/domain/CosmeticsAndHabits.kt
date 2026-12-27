package app.aegisquest.dpc.domain

import kotlin.math.roundToInt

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
    val perkLabelSk: String = "",
    val coinBonusPct: Int = 0,
    val xpBonusPct: Int = 0,
)

data class HeroAvatarConfig(
    val baseClass: HeroClass = HeroClass.EXPLORER,
    val equippedHat: String? = null,
    val equippedOutfit: String? = "outfit_explorer",
    val equippedPet: String? = "pet_fox",
    val equippedAura: String? = null,
    val ownedCosmeticIds: Set<String> = setOf("outfit_explorer", "pet_fox"),
)

data class AvatarBonusMultipliers(
    val totalCoinBonusPct: Int,
    val totalXpBonusPct: Int,
) {
    fun boostCoins(base: Int): Int = (base * (100 + totalCoinBonusPct) / 100.0).roundToInt()
    fun boostXp(base: Int): Int = (base * (100 + totalXpBonusPct) / 100.0).roundToInt()
}

object CosmeticCatalog {
    val ALL: List<CosmeticItem> = listOf(
        // Free starters
        CosmeticItem("outfit_explorer", CosmeticSlot.OUTFIT, "Plášť prieskumníka", 0, "explorer", 0xFF22C55E, "+5% XP", 0, 5),
        CosmeticItem("pet_fox", CosmeticSlot.PET, "Malá líška", 0, "fox", 0xFFF97316, "+5% Coins", 5, 0),
        // Hats
        CosmeticItem("hat_crown", CosmeticSlot.HAT, "Zlatá koruna", 60, "crown", 0xFFFACC15, "+15% Coins", 15, 0),
        CosmeticItem("hat_wizard", CosmeticSlot.HAT, "Klobúk mága", 45, "wizard", 0xFFC084FC, "+15% XP", 0, 15),
        CosmeticItem("hat_knight", CosmeticSlot.HAT, "Rytierska prilba", 55, "knight", 0xFF94A3B8, "+10% XP, +5% Coins", 5, 10),
        CosmeticItem("hat_headphones", CosmeticSlot.HAT, "Slúchadlá", 40, "headphones", 0xFF38BDF8, "+10% Coins", 10, 0),
        // Outfits
        CosmeticItem("outfit_royal", CosmeticSlot.OUTFIT, "Kráľovský plášť", 80, "royal", 0xFFEAB308, "+20% Coins", 20, 0),
        CosmeticItem("outfit_star", CosmeticSlot.OUTFIT, "Hviezdny oblek", 90, "star", 0xFFC084FC, "+20% XP", 0, 20),
        // Pets
        CosmeticItem("pet_dragon", CosmeticSlot.PET, "Malý drak", 120, "dragon", 0xFFEF4444, "+15% XP, +15% Coins", 15, 15),
        CosmeticItem("pet_owl", CosmeticSlot.PET, "Múdra sova", 70, "owl", 0xFFD6B98C, "+15% XP", 0, 15),
        CosmeticItem("pet_robopup", CosmeticSlot.PET, "Robo-psík", 95, "robopup", 0xFF38BDF8, "+15% Coins", 15, 0),
        CosmeticItem("pet_kitten", CosmeticSlot.PET, "Mačiatko", 65, "kitten", 0xFFF9A8D4, "+10% XP, +5% Coins", 5, 10),
        // Auras
        CosmeticItem("aura_gold", CosmeticSlot.AURA, "Zlatá žiara", 75, "aura_gold", 0xFFEAB308, "+10% Coins", 10, 0),
        CosmeticItem("aura_galaxy", CosmeticSlot.AURA, "Galaxia", 110, "aura_galaxy", 0xFFC084FC, "+15% XP, +10% Coins", 10, 15),
    )

    fun byId(id: String?): CosmeticItem? = if (id == null) null else ALL.firstOrNull { it.id == id }
    fun bySlot(slot: CosmeticSlot): List<CosmeticItem> = ALL.filter { it.slot == slot }

    fun computeBonusMultipliers(avatar: HeroAvatarConfig): AvatarBonusMultipliers {
        val equipped = listOfNotNull(
            byId(avatar.equippedHat),
            byId(avatar.equippedOutfit),
            byId(avatar.equippedPet),
            byId(avatar.equippedAura),
        )
        return AvatarBonusMultipliers(
            totalCoinBonusPct = equipped.sumOf { it.coinBonusPct },
            totalXpBonusPct = equipped.sumOf { it.xpBonusPct },
        )
    }
}

enum class HabitKind(val labelSk: String) {
    HABIT("Návyk"),
    GOAL("Cieľ"),
}

enum class HabitTrackingMode(val labelSk: String) {
    SIMPLE_CHECK("1× denne"),
    COUNTER("Počítadlo"),
    TIMER_MINUTES("Časovač (min)"),
}

enum class ValuationStatus(val labelSk: String) {
    PENDING_PARENT_VALUATION("Čaká na ohodnotenie rodiča"),
    VALUED_WITH_COINS("Ohodnotené"),
    TRACKING_ONLY("Len sledovanie"),
    REJECTED("Zamietnuté"),
}

data class GoalMilestone(
    val id: String,
    val title: String,
    val done: Boolean = false,
)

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
    val trackingMode: HabitTrackingMode = HabitTrackingMode.SIMPLE_CHECK,
    val targetCount: Int = 1,
    val progressToday: Int = 0,
    val unitLabel: String = "",
    val targetPerWeek: Int = 5,
    val completedDates: Set<String> = emptySet(), // YYYY-MM-DD
    val milestones: List<GoalMilestone> = emptyList(),
    val currentValue: Int = 0,
    val targetValue: Int = 0,
    val deadlineIso: String? = null,
    val streakDays: Int = 0,
    val createdBy: CreatedByRole = CreatedByRole.CHILD,
    val valuationStatus: ValuationStatus = if (createdBy == CreatedByRole.PARENT) ValuationStatus.VALUED_WITH_COINS else ValuationStatus.PENDING_PARENT_VALUATION,
    val parentNote: String? = null,
    val rewardXp: Int = 15,
    val rewardCoins: Int = if (createdBy == CreatedByRole.PARENT) 10 else 0,
    val active: Boolean = true,
) {
    val effectiveRewardCoins: Int
        get() = if (valuationStatus == ValuationStatus.VALUED_WITH_COINS) rewardCoins else 0
}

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
