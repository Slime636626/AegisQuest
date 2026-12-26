package app.aegisquest.dpc.domain

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

enum class HolidayKind {
    PUBLIC_HOLIDAY,
    SCHOOL_HOLIDAY,
    FAMILY_VACATION,
}

enum class HolidayMatchRule(val labelSk: String) {
    IGNORE("Nezáleží"),
    ONLY_ON("Len vtedy"),
    SKIP_ON("Preskočiť"),
}

data class HolidayEntry(
    val id: String,
    val name: String,
    val startDate: String, // YYYY-MM-DD
    val endDate: String,   // YYYY-MM-DD
    val kind: HolidayKind,
    val countryCode: String,
)

data class SupportedCountry(
    val code: String,
    val labelSk: String,
)

data class HolidayFetchResult(
    val countryCode: String,
    val year: Int,
    val source: String, // "OPEN_HOLIDAYS", "NAGER_DATE", "OFFLINE_FALLBACK"
    val entries: List<HolidayEntry>,
)

/**
 * International Public & School Holidays Calendar Service.
 * Priority: OpenHolidays API (public + school) -> Nager.Date API -> built-in offline defaults.
 */
object HolidayCalendarService {

    val SUPPORTED_COUNTRIES: List<SupportedCountry> = listOf(
        SupportedCountry("SK", "Slovensko"),
        SupportedCountry("CZ", "Česko"),
        SupportedCountry("AT", "Rakúsko"),
        SupportedCountry("DE", "Nemecko"),
        SupportedCountry("PL", "Poľsko"),
        SupportedCountry("HU", "Maďarsko"),
        SupportedCountry("GB", "Spojené kráľovstvo"),
        SupportedCountry("US", "USA"),
        SupportedCountry("FR", "Francúzsko"),
        SupportedCountry("IT", "Taliansko"),
        SupportedCountry("ES", "Španielsko"),
        SupportedCountry("NL", "Holandsko"),
        SupportedCountry("CH", "Švajčiarsko"),
        SupportedCountry("HR", "Chorvátsko"),
        SupportedCountry("SI", "Slovinsko"),
        SupportedCountry("UA", "Ukrajina"),
    )

    fun defaultCountryCode(): String {
        val device = runCatching { Locale.getDefault().country.uppercase() }.getOrDefault("")
        return if (SUPPORTED_COUNTRIES.any { it.code == device }) device else "SK"
    }

    fun countryLabelSk(code: String): String =
        SUPPORTED_COUNTRIES.firstOrNull { it.code.equals(code, ignoreCase = true) }?.labelSk ?: code.uppercase()

    /**
     * Pure date matcher: treats `FAMILY_VACATION` as also matching `SCHOOL_HOLIDAY`.
     */
    fun isDateInHolidayKind(
        isoDate: String,
        entries: List<HolidayEntry>,
        kind: HolidayKind,
    ): Boolean {
        val target = isoDate.trim()
        if (target.length < 10) return false
        return entries.any { entry ->
            val kindMatches = when (kind) {
                HolidayKind.PUBLIC_HOLIDAY -> entry.kind == HolidayKind.PUBLIC_HOLIDAY
                HolidayKind.SCHOOL_HOLIDAY ->
                    entry.kind == HolidayKind.SCHOOL_HOLIDAY || entry.kind == HolidayKind.FAMILY_VACATION
                HolidayKind.FAMILY_VACATION -> entry.kind == HolidayKind.FAMILY_VACATION
            }
            kindMatches && target >= entry.startDate && target <= entry.endDate
        }
    }

    fun parseOpenHolidaysJson(
        rawJson: String,
        kind: HolidayKind,
        countryCode: String,
    ): List<HolidayEntry> = runCatching {
        val arr = JSONArray(rawJson)
        val out = ArrayList<HolidayEntry>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val start = o.optString("startDate", "").trim()
            val end = o.optString("endDate", start).trim().ifBlank { start }
            if (start.isEmpty()) continue
            val nameArr = o.optJSONArray("name")
            var name = ""
            if (nameArr != null && nameArr.length() > 0) {
                name = nameArr.optJSONObject(0)?.optString("text", "").orEmpty()
            }
            val id = o.optString("id", "").ifBlank { "${countryCode}_${kind.name}_$start" }
            out.add(
                HolidayEntry(
                    id = id,
                    name = name.ifBlank { if (kind == HolidayKind.SCHOOL_HOLIDAY) "Školské prázdniny" else "Štátny sviatok" },
                    startDate = start,
                    endDate = end,
                    kind = kind,
                    countryCode = countryCode.uppercase(),
                ),
            )
        }
        out
    }.getOrDefault(emptyList())

    fun parseNagerDateJson(
        rawJson: String,
        countryCode: String,
    ): List<HolidayEntry> = runCatching {
        val arr = JSONArray(rawJson)
        val out = ArrayList<HolidayEntry>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val date = o.optString("date", "").trim()
            if (date.isEmpty()) continue
            val name = o.optString("localName", "").ifBlank { o.optString("name", "Štátny sviatok") }
            out.add(
                HolidayEntry(
                    id = "nager_${countryCode}_$date",
                    name = name,
                    startDate = date,
                    endDate = date,
                    kind = HolidayKind.PUBLIC_HOLIDAY,
                    countryCode = countryCode.uppercase(),
                ),
            )
        }
        out
    }.getOrDefault(emptyList())

    fun offlineDefaults(countryCode: String, year: Int): List<HolidayEntry> {
        val cc = countryCode.uppercase()
        val list = mutableListOf(
            HolidayEntry("off_${cc}_ny", "Nový rok", "$year-01-01", "$year-01-01", HolidayKind.PUBLIC_HOLIDAY, cc),
            HolidayEntry("off_${cc}_xmas", "Vianoce", "$year-12-24", "$year-12-26", HolidayKind.PUBLIC_HOLIDAY, cc),
            HolidayEntry("off_${cc}_summer", "Letné prázdniny", "$year-07-01", "$year-08-31", HolidayKind.SCHOOL_HOLIDAY, cc),
            HolidayEntry("off_${cc}_winter", "Zimné prázdniny", "$year-12-23", "$year-12-31", HolidayKind.SCHOOL_HOLIDAY, cc),
            HolidayEntry("off_${cc}_winter2", "Zimné prázdniny", "$year-01-01", "$year-01-07", HolidayKind.SCHOOL_HOLIDAY, cc),
        )
        if (cc == "SK") {
            list.addAll(
                listOf(
                    HolidayEntry("off_SK_0106", "Zjavenie Pána", "$year-01-06", "$year-01-06", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_SK_0501", "Sviatok práce", "$year-05-01", "$year-05-01", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_SK_0508", "Deň víťazstva nad fašizmom", "$year-05-08", "$year-05-08", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_SK_0705", "Sviatok sv. Cyrila a Metoda", "$year-07-05", "$year-07-05", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_SK_0829", "Výročie SNP", "$year-08-29", "$year-08-29", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_SK_0915", "Sedembolestná Panna Mária", "$year-09-15", "$year-09-15", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_SK_1101", "Sviatok všetkých svätých", "$year-11-01", "$year-11-01", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_SK_1117", "Deň boja za slobodu a demokraciu", "$year-11-17", "$year-11-17", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_SK_autumn", "Jesenné prázdniny", "$year-10-29", "$year-10-31", HolidayKind.SCHOOL_HOLIDAY, cc),
                ),
            )
        } else if (cc == "CZ") {
            list.addAll(
                listOf(
                    HolidayEntry("off_CZ_0501", "Svátek práce", "$year-05-01", "$year-05-01", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_CZ_0508", "Den vítězství", "$year-05-08", "$year-05-08", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_CZ_0705", "Den slovanských věrozvěstů", "$year-07-05", "$year-07-05", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_CZ_0706", "Den upálení mistra Jana Husa", "$year-07-06", "$year-07-06", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_CZ_0928", "Den české státnosti", "$year-09-28", "$year-09-28", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_CZ_1028", "Den vzniku samostatného ČS státu", "$year-10-28", "$year-10-28", HolidayKind.PUBLIC_HOLIDAY, cc),
                    HolidayEntry("off_CZ_1117", "Den boje za svobodu a demokracii", "$year-11-17", "$year-11-17", HolidayKind.PUBLIC_HOLIDAY, cc),
                ),
            )
        }
        return list
    }

    suspend fun fetchHolidaysForCountry(
        countryCode: String,
        year: Int,
    ): HolidayFetchResult = withContext(Dispatchers.IO) {
        val cc = countryCode.trim().uppercase().ifBlank { "SK" }

        // 1. OpenHolidays API (Public + School)
        val pubUrl = "https://openholidaysapi.org/PublicHolidays?countryIsoCode=$cc&validFrom=$year-01-01&validTo=$year-12-31&languageIsoCode=EN"
        val schUrl = "https://openholidaysapi.org/SchoolHolidays?countryIsoCode=$cc&validFrom=$year-01-01&validTo=$year-12-31&languageIsoCode=EN"
        val pubJson = httpGet(pubUrl)
        val schJson = httpGet(schUrl)
        val openPub = pubJson?.let { parseOpenHolidaysJson(it, HolidayKind.PUBLIC_HOLIDAY, cc) }.orEmpty()
        val openSch = schJson?.let { parseOpenHolidaysJson(it, HolidayKind.SCHOOL_HOLIDAY, cc) }.orEmpty()

        if (openPub.isNotEmpty() || openSch.isNotEmpty()) {
            val combined = if (openSch.isNotEmpty()) {
                openPub + openSch
            } else {
                openPub + offlineDefaults(cc, year).filter { it.kind == HolidayKind.SCHOOL_HOLIDAY }
            }
            return@withContext HolidayFetchResult(cc, year, "OPEN_HOLIDAYS", combined)
        }

        // 2. Nager.Date fallback (Public holidays + offline school breaks)
        val nagerUrl = "https://date.nager.at/api/v3/PublicHolidays/$year/$cc"
        val nagerJson = httpGet(nagerUrl)
        val nagerPub = nagerJson?.let { parseNagerDateJson(it, cc) }.orEmpty()
        if (nagerPub.isNotEmpty()) {
            val schoolFallback = offlineDefaults(cc, year).filter { it.kind == HolidayKind.SCHOOL_HOLIDAY }
            return@withContext HolidayFetchResult(cc, year, "NAGER_DATE", nagerPub + schoolFallback)
        }

        // 3. Offline fallback
        HolidayFetchResult(cc, year, "OFFLINE_FALLBACK", offlineDefaults(cc, year))
    }

    private fun httpGet(urlString: String): String? = runCatching {
        val conn = (URL(urlString).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 4_000
            readTimeout = 4_000
            setRequestProperty("Accept", "application/json")
        }
        try {
            if (conn.responseCode in 200..299) {
                BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use(BufferedReader::readText)
            } else null
        } finally {
            conn.disconnect()
        }
    }.getOrNull()
}
