package app.aegisquest.dpc.domain

enum class AppCategory(val labelSk: String, val defaultDailyMinutes: Int) {
    VIDEO_GAMES("Videohry", 45),
    EDUCATIONAL("Edukatívne", -1), // -1 = unlimited ("Bez limitu")
    SOCIAL("Sociálne siete", 30),
    VIDEO_MEDIA("Video a hudba", 60),
    BROWSERS("Prehliadače", 60),
    TOOLS_CREATIVITY("Nástroje a tvorba", -1),
    OTHER("Ostatné", 60),
}

data class AppClassification(
    val category: AppCategory,
    val tags: List<String>,
)

/**
 * Smart pure-Kotlin app categorizer & tagger distinguishing Videohry vs Edukatívne
 * and building friendly Slovak tag pills for both Parent and Child UIs.
 */
object AppCategorizer {

    private val EDUCATIONAL_TOKENS = listOf(
        "duolingo", "khan", "scratch", "photomath", "geogebra", "quizlet", "kahoot",
        "wikipedia", "anki", "brilliant", "babbel", "busuu", "edupage", "classroom",
        "moodle", "wolfram", "desmos", "sololearn", "mimo", "lingvist", "memrise",
        "study", "learn", "math", "english", "dictionary", "slovnik", "edu",
    )

    private val VIDEO_GAME_TOKENS = listOf(
        "roblox", "minecraft", "brawlstars", "brawl", "clash", "fortnite", "amongus",
        "subway", "supercell", "mojang", "garena", "pubg", "callofduty", "fifa",
        "steam", "epicgames", "genshin", "candycrush", "angrybirds", "terraria",
        "pokemon", "toca", "stumble", "geometry", "gd.", "game", "hry",
    )

    private val SOCIAL_TOKENS = listOf(
        "instagram", "snapchat", "tiktok", "facebook", "messenger", "whatsapp",
        "viber", "telegram", "discord", "reddit", "threads", "twitter", "x.com",
        "signal", "pinterest", "bereal",
    )

    private val VIDEO_MEDIA_TOKENS = listOf(
        "youtube", "netflix", "disney", "hbomax", "max.", "twitch", "spotify",
        "tidal", "applemusic", "music", "podcast", "vlc", "plex", "hulu",
        "primevideo", "voyo", "skyshowtime", "video", "audio",
    )

    private val BROWSER_TOKENS = listOf(
        "chrome", "firefox", "opera", "brave", "duckduckgo", "edge", "browser",
        "vivaldi", "samsunginternet", "sbrowser", "webview",
    )

    private val TOOLS_TOKENS = listOf(
        "calculator", "calendar", "notes", "keep", "clock", "alarm", "files",
        "camera", "gallery", "photos", "maps", "waze", "docs", "sheets", "slides",
        "drive", "dropbox", "canva", "ibispaint", "procreate", "sketch", "paint",
        "recorder", "translate", "scanner", "weather", "calculator", "kalkula",
    )

    fun classify(
        packageName: String,
        label: String,
        rawOsCategory: String = "",
    ): AppClassification {
        val hay = "${packageName.lowercase()} ${label.lowercase()} ${rawOsCategory.lowercase()}"

        if (EDUCATIONAL_TOKENS.any { hay.contains(it) }) {
            val tags = buildList {
                add("Učenie")
                if (hay.contains("math") || hay.contains("geogebra") || hay.contains("desmos")) add("Matematika")
                else if (hay.contains("duolingo") || hay.contains("babbel") || hay.contains("english") || hay.contains("slovnik")) add("Jazyky")
                else if (hay.contains("scratch") || hay.contains("sololearn") || hay.contains("mimo")) add("Programovanie")
                else add("Bez limitu")
            }
            return AppClassification(AppCategory.EDUCATIONAL, tags)
        }

        if (VIDEO_GAME_TOKENS.any { hay.contains(it) } || rawOsCategory.equals("Hry", ignoreCase = true)) {
            val tags = buildList {
                add("Hra")
                if (hay.contains("roblox") || hay.contains("minecraft") || hay.contains("fortnite") || hay.contains("brawl") || hay.contains("amongus")) {
                    add("Multiplayer")
                } else {
                    add("Zábava")
                }
            }
            return AppClassification(AppCategory.VIDEO_GAMES, tags)
        }

        if (SOCIAL_TOKENS.any { hay.contains(it) } || rawOsCategory.equals("Sociálne", ignoreCase = true)) {
            return AppClassification(AppCategory.SOCIAL, listOf("Chat", "Sociálne"))
        }

        if (VIDEO_MEDIA_TOKENS.any { hay.contains(it) } ||
            rawOsCategory.equals("Video", ignoreCase = true) ||
            rawOsCategory.equals("Hudba", ignoreCase = true)
        ) {
            val mediaTag = if (hay.contains("spotify") || hay.contains("music") || rawOsCategory.equals("Hudba", ignoreCase = true)) {
                "Hudba"
            } else {
                "Video"
            }
            return AppClassification(AppCategory.VIDEO_MEDIA, listOf(mediaTag, "Médiá"))
        }

        if (BROWSER_TOKENS.any { hay.contains(it) } || rawOsCategory.equals("Prehliadač", ignoreCase = true)) {
            return AppClassification(AppCategory.BROWSERS, listOf("Internet", "Prehliadač"))
        }

        if (TOOLS_TOKENS.any { hay.contains(it) } ||
            rawOsCategory.equals("Nástroje", ignoreCase = true) ||
            rawOsCategory.equals("Mapy", ignoreCase = true)
        ) {
            return AppClassification(AppCategory.TOOLS_CREATIVITY, listOf("Užitočné"))
        }

        return AppClassification(AppCategory.OTHER, listOf("Aplikácia"))
    }

    fun defaultCategoryLimits(): List<CategoryLimit> = AppCategory.entries.map { cat ->
        CategoryLimit(
            category = cat,
            dailyLimitMinutes = cat.defaultDailyMinutes,
            blocked = false,
        )
    }

    /**
     * Categorizes detected apps and optionally applies smart default category limits.
     */
    fun autoCategorizeAndApplyPreset(
        rules: List<AppRule>,
        existingCategoryLimits: List<CategoryLimit>,
        applyDefaultLimits: Boolean,
    ): Pair<List<AppRule>, List<CategoryLimit>> {
        val limits = if (applyDefaultLimits || existingCategoryLimits.isEmpty()) {
            defaultCategoryLimits()
        } else {
            existingCategoryLimits
        }
        val limitByCategory = limits.associateBy { it.category }

        val updatedRules = rules.map { rule ->
            val cls = classify(rule.packageName, rule.label, rule.category)
            val catLimit = limitByCategory[cls.category]
            if (applyDefaultLimits && catLimit != null) {
                val isUnlimited = catLimit.dailyLimitMinutes < 0
                rule.copy(
                    category = cls.category.labelSk,
                    appCategory = cls.category,
                    tags = cls.tags,
                    dailyCapMinutes = if (isUnlimited) 0 else catLimit.dailyLimitMinutes,
                    unlimited = isUnlimited,
                    blocked = catLimit.blocked,
                )
            } else {
                rule.copy(
                    category = cls.category.labelSk,
                    appCategory = cls.category,
                    tags = rule.tags.ifEmpty { cls.tags },
                )
            }
        }
        return updatedRules to limits
    }
}
