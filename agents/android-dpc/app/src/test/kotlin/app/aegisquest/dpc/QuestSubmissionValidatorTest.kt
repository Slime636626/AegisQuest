package app.aegisquest.dpc

import app.aegisquest.dpc.domain.FamilyState
import app.aegisquest.dpc.domain.QuestItem
import app.aegisquest.dpc.domain.QuestStatus
import app.aegisquest.dpc.domain.QuestSubmissionValidator
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class QuestSubmissionValidatorTest {

    @Test
    fun `rejects empty photo proof when requiresPhotoProof is true`() {
        val quest = QuestItem(
            id = "q-1",
            title = "Upratať izbu",
            requiresPhotoProof = true,
            status = QuestStatus.ACTIVE,
        )

        val resultNull = QuestSubmissionValidator.validate(quest, photoUri = null, photoBytesSize = 0L)
        assertFalse(resultNull.allowed)
        assertNotNull(resultNull.errorMessageSk)
        assertFalse(QuestSubmissionValidator.canSubmit(true, null))

        val resultBlank = QuestSubmissionValidator.validate(quest, photoUri = "   ", photoBytesSize = 0L)
        assertFalse(resultBlank.allowed)
        assertFalse(QuestSubmissionValidator.canSubmit(true, "   "))
    }

    @Test
    fun `accepts photo proof when URI is attached`() {
        val quest = QuestItem(
            id = "q-2",
            title = "Umyť riad",
            requiresPhotoProof = true,
            status = QuestStatus.ACTIVE,
        )

        val result = QuestSubmissionValidator.validate(
            quest = quest,
            photoUri = "content://app.aegisquest.dpc.fileprovider/quest_photos_cache/quest_1.jpg",
        )
        assertTrue(result.allowed)
        assertNull(result.errorMessageSk)
        assertTrue(QuestSubmissionValidator.canSubmit(true, "content://example/photo.jpg"))
    }

    @Test
    fun `accepts photo proof when raw bytes are attached`() {
        val quest = QuestItem(
            id = "q-3",
            title = "Domáca úloha",
            requiresPhotoProof = true,
            status = QuestStatus.ACTIVE,
        )

        val result = QuestSubmissionValidator.validate(
            quest = quest,
            photoUri = null,
            photoBytesSize = 4096L,
        )
        assertTrue(result.allowed)
        assertTrue(QuestSubmissionValidator.canSubmit(true, null, 4096L))
    }

    @Test
    fun `allows submission without photo when requiresPhotoProof is false`() {
        val quest = QuestItem(
            id = "q-4",
            title = "Čítať knihu 15 minút",
            requiresPhotoProof = false,
            status = QuestStatus.ACTIVE,
        )

        val result = QuestSubmissionValidator.validate(quest, photoUri = null)
        assertTrue(result.allowed)
        assertTrue(QuestSubmissionValidator.canSubmit(false, null))
    }

    @Test
    fun `rejects resubmission of already approved quest`() {
        val quest = QuestItem(
            id = "q-5",
            title = "Dokončená úloha",
            requiresPhotoProof = false,
            status = QuestStatus.APPROVED,
        )

        val result = QuestSubmissionValidator.validate(quest, photoUri = "content://example/p.jpg")
        assertFalse(result.allowed)
    }

    @Test
    fun `initial family state contains zero mock data`() {
        val empty = FamilyState()
        assertFalse(empty.isConfigured)
        assertTrue(empty.children.isEmpty())
        assertTrue(empty.quests.isEmpty())
        assertTrue(empty.rewards.isEmpty())
        assertTrue(empty.geofences.isEmpty())
    }
}
