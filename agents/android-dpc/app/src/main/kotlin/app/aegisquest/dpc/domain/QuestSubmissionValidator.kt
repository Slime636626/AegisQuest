package app.aegisquest.dpc.domain

/**
 * Pure Kotlin validator enforcing mandatory photo proof before a quest can be submitted.
 * Kept Android-free so it can be thoroughly verified with JUnit unit tests.
 */
object QuestSubmissionValidator {

    data class ValidationResult(
        val allowed: Boolean,
        val errorMessageSk: String? = null,
        val errorMessageEn: String? = null,
    )

    const val HINT_PHOTO_REQUIRED_SK = "Najprv odfoť alebo vyber fotku."
    const val HINT_PHOTO_REQUIRED_EN = "Please take or choose a photo first."
    const val SUBMIT_BLOCKED_SK = "Najprv pridaj fotku, potom môžeš úlohu odoslať."
    const val SUBMIT_BLOCKED_EN = "Add a photo first, then you can send this quest."

    fun hasAttachedPhoto(photoUri: String?, photoBytesSize: Long = 0L): Boolean =
        !photoUri.isNullOrBlank() || photoBytesSize > 0L

    fun canSubmit(
        requiresPhotoProof: Boolean,
        photoUri: String?,
        photoBytesSize: Long = 0L,
    ): Boolean {
        if (!requiresPhotoProof) return true
        return hasAttachedPhoto(photoUri, photoBytesSize)
    }

    fun validate(
        quest: QuestItem,
        photoUri: String?,
        photoBytesSize: Long = 0L,
    ): ValidationResult {
        if (quest.status == QuestStatus.APPROVED) {
            return ValidationResult(
                allowed = false,
                errorMessageSk = "Táto úloha je už splnená.",
                errorMessageEn = "This quest is already completed.",
            )
        }
        if (!canSubmit(quest.requiresPhotoProof, photoUri, photoBytesSize)) {
            return ValidationResult(
                allowed = false,
                errorMessageSk = SUBMIT_BLOCKED_SK,
                errorMessageEn = SUBMIT_BLOCKED_EN,
            )
        }
        return ValidationResult(allowed = true)
    }
}
