package app.aegisquest.dpc

import app.aegisquest.dpc.data.AegisLocalStore
import app.aegisquest.dpc.domain.ChildProfile
import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.RewardItem
import app.aegisquest.dpc.domain.ShopStarterPack
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ShopStarterPackAndCurrenciesTest {

    @Test
    fun `ShopStarterPack provides 5 curated rewards with Time Gems costs`() {
        val pack = ShopStarterPack.defaultItems()
        assertEquals(5, pack.size)
        assertEquals(listOf(20, 35, 50, 60, 75), pack.map { it.costCoins })
        assertTrue(pack.any { it.title == "+15 min času navyše" && it.bonusMinutes == 15 })
        assertTrue(pack.any { it.title == "+30 min víkendový bonus" && it.bonusMinutes == 30 })
        assertTrue(pack.any { it.title == "Výber filmu na rodinný večer" && it.bonusMinutes == 0 })
        assertTrue(pack.any { it.title == "Obľúbená večera podľa výberu" && it.bonusMinutes == 0 })
        assertTrue(pack.any { it.title == "1 hodina bez limitu na obľúbenú hru" && it.bonusMinutes == 60 })
    }

    @Test
    fun `addStarterPack prevents duplicates case-insensitively`() {
        val initial = listOf(
            RewardItem(id = "custom-1", title = "  +15 min času navyše  ", costCoins = 10, bonusMinutes = 15),
        )
        val merged = ShopStarterPack.addStarterPack(initial)
        assertEquals(5, merged.size)
        assertEquals(10, merged.first().costCoins)

        val secondRun = ShopStarterPack.addStarterPack(merged)
        assertEquals(5, secondRun.size)
    }

    @Test
    fun `upsertReward edits existing reward and deleteReward removes it`() {
        val pack = ShopStarterPack.addStarterPack(emptyList())
        val first = pack.first()
        val edited = first.copy(title = "Extra 20 min", description = "Upravené rodičom", costCoins = 25, bonusMinutes = 20)

        val afterEdit = ShopStarterPack.upsertReward(pack, edited)
        assertEquals(5, afterEdit.size)
        assertEquals("Extra 20 min", afterEdit.first().title)
        assertEquals("Upravené rodičom", afterEdit.first().description)
        assertEquals(25, afterEdit.first().costCoins)
        assertEquals(20, afterEdit.first().bonusMinutes)

        val afterDelete = ShopStarterPack.deleteReward(afterEdit, first.id)
        assertEquals(4, afterDelete.size)
        assertTrue(afterDelete.none { it.id == first.id })
    }

    @Test
    fun `JSON keys cosmeticGems and coins stay unchanged across round-trip with rewards`() {
        val state = FamilyState(
            familyId = "fam-1",
            children = listOf(ChildProfile(id = "c1", name = "Leo", coins = 45, cosmeticGems = 120)),
            rewards = ShopStarterPack.defaultItems(),
        )
        val json = AegisLocalStore.toJsonString(state)
        assertTrue(json.contains("\"coins\":45"))
        assertTrue(json.contains("\"cosmeticGems\":120"))

        val restored = AegisLocalStore.fromJsonString(json)
        assertEquals(45, restored.children.first().coins)
        assertEquals(120, restored.children.first().cosmeticGems)
        assertEquals(5, restored.rewards.size)
        assertEquals("starter_1h_game", restored.rewards.last().id)
    }
}
