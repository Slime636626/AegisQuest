using System.Text.Json;
using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Result of loading public and school holidays for a country and year.
/// </summary>
public sealed record HolidayFetchResult(
    string CountryCode,
    int Year,
    string Source,
    List<HolidayEntry> Entries);

/// <summary>
/// Fetches international public and school holidays from OpenHolidays API,
/// falling back to Nager.Date API and then built-in offline defaults.
/// </summary>
public sealed class HolidayCalendarService(HttpClient? httpClient = null)
{
    private readonly HttpClient _httpClient = httpClient ?? new HttpClient { Timeout = TimeSpan.FromSeconds(10) };

    /// <summary>Supported country codes with Slovak display labels.</summary>
    public static IReadOnlyList<(string Code, string NameSk)> SupportedCountries { get; } =
    [
        ("SK", "Slovensko"),
        ("CZ", "Česko"),
        ("AT", "Rakúsko"),
        ("DE", "Nemecko"),
        ("PL", "Poľsko"),
        ("HU", "Maďarsko"),
        ("GB", "Spojené kráľovstvo"),
        ("US", "USA"),
        ("FR", "Francúzsko"),
        ("IT", "Taliansko"),
        ("ES", "Španielsko"),
        ("NL", "Holandsko"),
        ("CH", "Švajčiarsko"),
        ("HR", "Chorvátsko"),
        ("SI", "Slovinsko"),
        ("UA", "Ukrajina")
    ];

    /// <summary>
    /// Fetches holidays for <paramref name="countryCode"/> and <paramref name="year"/>:
    /// OpenHolidays API → Nager.Date fallback → built-in offline defaults.
    /// </summary>
    public async Task<HolidayFetchResult> FetchHolidaysAsync(
        string countryCode,
        int year,
        CancellationToken ct = default)
    {
        var cc = string.IsNullOrWhiteSpace(countryCode) ? "SK" : countryCode.Trim().ToUpperInvariant();
        var entries = new List<HolidayEntry>();

        // 1. OpenHolidays API (Public + School)
        try
        {
            var publicUrl = $"https://openholidaysapi.org/PublicHolidays?countryIsoCode={cc}&validFrom={year}-01-01&validTo={year}-12-31&languageIsoCode=EN";
            var schoolUrl = $"https://openholidaysapi.org/SchoolHolidays?countryIsoCode={cc}&validFrom={year}-01-01&validTo={year}-12-31&languageIsoCode=EN";

            var pubJson = await _httpClient.GetStringAsync(publicUrl, ct).ConfigureAwait(false);
            entries.AddRange(ParseOpenHolidaysJson(pubJson, HolidayKind.PublicHoliday, cc));

            try
            {
                var schJson = await _httpClient.GetStringAsync(schoolUrl, ct).ConfigureAwait(false);
                entries.AddRange(ParseOpenHolidaysJson(schJson, HolidayKind.SchoolHoliday, cc));
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
            {
                // Keep public holidays even if school endpoint fails
            }

            if (entries.Count > 0)
                return new HolidayFetchResult(cc, year, "openholidays", entries);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            // Fall through to Nager.Date
        }

        // 2. Nager.Date API fallback (Public holidays + offline school breaks)
        try
        {
            var nagerUrl = $"https://date.nager.at/api/v3/PublicHolidays/{year}/{cc}";
            var nagerJson = await _httpClient.GetStringAsync(nagerUrl, ct).ConfigureAwait(false);
            var nagerEntries = ParseNagerDateJson(nagerJson, cc);
            if (nagerEntries.Count > 0)
            {
                nagerEntries.AddRange(BuildOfflineSchoolBreaks(cc, year));
                return new HolidayFetchResult(cc, year, "nager", nagerEntries);
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            // Fall through to offline defaults
        }

        // 3. Offline built-in international fallback
        return new HolidayFetchResult(cc, year, "offline", BuildOfflineDefaults(cc, year));
    }

    /// <summary>
    /// Parses an OpenHolidays API JSON array response into <see cref="HolidayEntry"/> records.
    /// </summary>
    public static List<HolidayEntry> ParseOpenHolidaysJson(string json, HolidayKind kind, string countryCode)
    {
        var list = new List<HolidayEntry>();
        if (string.IsNullOrWhiteSpace(json))
            return list;

        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Array)
                return list;

            var cc = countryCode.Trim().ToUpperInvariant();
            var idx = 0;
            foreach (var item in doc.RootElement.EnumerateArray())
            {
                var startDate = item.TryGetProperty("startDate", out var s) ? s.GetString() : null;
                var endDate = item.TryGetProperty("endDate", out var e) ? e.GetString() : startDate;
                if (string.IsNullOrWhiteSpace(startDate))
                    continue;

                var id = item.TryGetProperty("id", out var idEl) && idEl.ValueKind == JsonValueKind.String
                    ? idEl.GetString()!
                    : $"oh-{cc}-{kind}-{idx}";

                var name = "Holiday";
                if (item.TryGetProperty("name", out var namesEl) && namesEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var n in namesEl.EnumerateArray())
                    {
                        if (n.TryGetProperty("text", out var txt) && txt.ValueKind == JsonValueKind.String &&
                            !string.IsNullOrWhiteSpace(txt.GetString()))
                        {
                            name = txt.GetString()!;
                            break;
                        }
                    }
                }

                list.Add(new HolidayEntry(id, name, startDate, endDate ?? startDate, kind, cc));
                idx++;
            }
        }
        catch (JsonException)
        {
            // Ignore malformed JSON
        }

        return list;
    }

    /// <summary>
    /// Parses a Nager.Date API JSON array response into <see cref="HolidayEntry"/> records.
    /// </summary>
    public static List<HolidayEntry> ParseNagerDateJson(string json, string countryCode)
    {
        var list = new List<HolidayEntry>();
        if (string.IsNullOrWhiteSpace(json))
            return list;

        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Array)
                return list;

            var cc = countryCode.Trim().ToUpperInvariant();
            var idx = 0;
            foreach (var item in doc.RootElement.EnumerateArray())
            {
                var date = item.TryGetProperty("date", out var d) ? d.GetString() : null;
                if (string.IsNullOrWhiteSpace(date))
                    continue;

                var name = item.TryGetProperty("localName", out var ln) && !string.IsNullOrWhiteSpace(ln.GetString())
                    ? ln.GetString()!
                    : (item.TryGetProperty("name", out var nm) && !string.IsNullOrWhiteSpace(nm.GetString())
                        ? nm.GetString()!
                        : "Holiday");

                list.Add(new HolidayEntry($"nager-{cc}-{date}-{idx}", name, date, date, HolidayKind.PublicHoliday, cc));
                idx++;
            }
        }
        catch (JsonException)
        {
            // Ignore malformed JSON
        }

        return list;
    }

    /// <summary>
    /// Returns true if <paramref name="isoDate"/> (<c>YYYY-MM-DD</c>) matches any holiday of <paramref name="kind"/>.
    /// <see cref="HolidayKind.FamilyVacation"/> also matches <see cref="HolidayKind.SchoolHoliday"/>.
    /// </summary>
    public static bool IsDateInHolidayKind(string isoDate, IEnumerable<HolidayEntry> entries, HolidayKind kind)
    {
        if (string.IsNullOrWhiteSpace(isoDate))
            return false;

        foreach (var entry in entries)
        {
            var kindMatch = entry.Kind == kind ||
                            (kind == HolidayKind.SchoolHoliday && entry.Kind == HolidayKind.FamilyVacation);
            if (!kindMatch)
                continue;

            if (string.CompareOrdinal(isoDate, entry.StartDate) >= 0 &&
                string.CompareOrdinal(isoDate, entry.EndDate) <= 0)
            {
                return true;
            }
        }

        return false;
    }

    /// <summary>
    /// Built-in offline international defaults including common SK/CZ holidays and school breaks.
    /// </summary>
    public static List<HolidayEntry> BuildOfflineDefaults(string countryCode, int year)
    {
        var cc = string.IsNullOrWhiteSpace(countryCode) ? "SK" : countryCode.Trim().ToUpperInvariant();
        var list = new List<HolidayEntry>
        {
            new($"off-{cc}-ny", "Nový rok", $"{year}-01-01", $"{year}-01-01", HolidayKind.PublicHoliday, cc),
            new($"off-{cc}-xmas", "Vianoce", $"{year}-12-24", $"{year}-12-26", HolidayKind.PublicHoliday, cc)
        };

        if (cc is "SK" or "CZ")
        {
            list.Add(new($"off-{cc}-epiphany", "Traja králi", $"{year}-01-06", $"{year}-01-06", HolidayKind.PublicHoliday, cc));
            list.Add(new($"off-{cc}-labour", "Sviatok práce", $"{year}-05-01", $"{year}-05-01", HolidayKind.PublicHoliday, cc));
            list.Add(new($"off-{cc}-victory", "Deň víťazstva", $"{year}-05-08", $"{year}-05-08", HolidayKind.PublicHoliday, cc));
            list.Add(new($"off-{cc}-cyril", "Cyril a Metod", $"{year}-07-05", $"{year}-07-05", HolidayKind.PublicHoliday, cc));
        }

        if (cc == "SK")
        {
            list.Add(new($"off-SK-snp", "SNP", $"{year}-08-29", $"{year}-08-29", HolidayKind.PublicHoliday, cc));
            list.Add(new($"off-SK-nov17", "Deň boja za slobodu", $"{year}-11-17", $"{year}-11-17", HolidayKind.PublicHoliday, cc));
        }

        list.AddRange(BuildOfflineSchoolBreaks(cc, year));
        return list;
    }

    private static List<HolidayEntry> BuildOfflineSchoolBreaks(string cc, int year) =>
    [
        new($"off-{cc}-summer", "Letné prázdniny", $"{year}-07-01", $"{year}-08-31", HolidayKind.SchoolHoliday, cc),
        new($"off-{cc}-winter-end", "Zimné prázdniny", $"{year}-12-23", $"{year}-12-31", HolidayKind.SchoolHoliday, cc),
        new($"off-{cc}-winter-start", "Zimné prázdniny", $"{year}-01-01", $"{year}-01-07", HolidayKind.SchoolHoliday, cc)
    ];
}
