export type HolidayKind = 'PUBLIC_HOLIDAY' | 'SCHOOL_HOLIDAY' | 'FAMILY_VACATION';
export type HolidayMatchRule = 'IGNORE' | 'ONLY_ON' | 'SKIP_ON';

export interface HolidayEntry {
  id: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  kind: HolidayKind;
  countryCode: string;
}

export interface HolidayFetchResult {
  countryCode: string;
  year: number;
  source: 'openholidays' | 'nager' | 'offline-fallback';
  entries: HolidayEntry[];
  publicCount: number;
  schoolCount: number;
}

function localizedName(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (Array.isArray(raw)) {
    const en = raw.find((item) => item && typeof item === 'object' && (item as any).language === 'EN');
    const first = en ?? raw[0];
    if (first && typeof first === 'object' && typeof (first as any).text === 'string') {
      const txt = (first as any).text.trim();
      if (txt) return txt;
    }
  }
  return fallback;
}

export function buildOfflineDefaultHolidays(countryCode: string, year: number): HolidayEntry[] {
  const cc = countryCode.trim().toUpperCase() || 'SK';
  const entries: HolidayEntry[] = [
    { id: `${cc}-${year}-newyear`, name: "New Year's Day", startDate: `${year}-01-01`, endDate: `${year}-01-01`, kind: 'PUBLIC_HOLIDAY', countryCode: cc },
    { id: `${cc}-${year}-labour`, name: 'Labour Day', startDate: `${year}-05-01`, endDate: `${year}-05-01`, kind: 'PUBLIC_HOLIDAY', countryCode: cc },
    { id: `${cc}-${year}-christmas-eve`, name: 'Christmas Eve', startDate: `${year}-12-24`, endDate: `${year}-12-24`, kind: 'PUBLIC_HOLIDAY', countryCode: cc },
    { id: `${cc}-${year}-christmas-1`, name: 'Christmas Day', startDate: `${year}-12-25`, endDate: `${year}-12-25`, kind: 'PUBLIC_HOLIDAY', countryCode: cc },
    { id: `${cc}-${year}-christmas-2`, name: "St. Stephen's Day", startDate: `${year}-12-26`, endDate: `${year}-12-26`, kind: 'PUBLIC_HOLIDAY', countryCode: cc },
    { id: `${cc}-${year}-summer-break`, name: 'Summer School Holidays', startDate: `${year}-07-01`, endDate: `${year}-08-31`, kind: 'SCHOOL_HOLIDAY', countryCode: cc },
    { id: `${cc}-${year}-winter-break-start`, name: 'Winter School Holidays', startDate: `${year}-12-23`, endDate: `${year}-12-31`, kind: 'SCHOOL_HOLIDAY', countryCode: cc },
    { id: `${cc}-${year}-winter-break-end`, name: 'Winter School Holidays', startDate: `${year}-01-01`, endDate: `${year}-01-07`, kind: 'SCHOOL_HOLIDAY', countryCode: cc },
  ];

  if (cc === 'SK') {
    entries.push(
      { id: `SK-${year}-epiphany`, name: 'Zjavenie Pána', startDate: `${year}-01-06`, endDate: `${year}-01-06`, kind: 'PUBLIC_HOLIDAY', countryCode: 'SK' },
      { id: `SK-${year}-cyril-methodius`, name: 'Sviatok sv. Cyrila a Metoda', startDate: `${year}-07-05`, endDate: `${year}-07-05`, kind: 'PUBLIC_HOLIDAY', countryCode: 'SK' },
      { id: `SK-${year}-snp`, name: 'Výročie SNP', startDate: `${year}-08-29`, endDate: `${year}-08-29`, kind: 'PUBLIC_HOLIDAY', countryCode: 'SK' },
      { id: `SK-${year}-allsaints`, name: 'Sviatok všetkých svätých', startDate: `${year}-11-01`, endDate: `${year}-11-01`, kind: 'PUBLIC_HOLIDAY', countryCode: 'SK' },
      { id: `SK-${year}-freedom`, name: 'Deň boja za slobodu a demokraciu', startDate: `${year}-11-17`, endDate: `${year}-11-17`, kind: 'PUBLIC_HOLIDAY', countryCode: 'SK' },
    );
  } else if (cc === 'CZ') {
    entries.push(
      { id: `CZ-${year}-victory`, name: 'Den vítězství', startDate: `${year}-05-08`, endDate: `${year}-05-08`, kind: 'PUBLIC_HOLIDAY', countryCode: 'CZ' },
      { id: `CZ-${year}-cyril-methodius`, name: 'Den slovanských věrozvěstů', startDate: `${year}-07-05`, endDate: `${year}-07-05`, kind: 'PUBLIC_HOLIDAY', countryCode: 'CZ' },
      { id: `CZ-${year}-hus`, name: 'Den upálení mistra Jana Husa', startDate: `${year}-07-06`, endDate: `${year}-07-06`, kind: 'PUBLIC_HOLIDAY', countryCode: 'CZ' },
      { id: `CZ-${year}-statehood`, name: 'Den české státnosti', startDate: `${year}-09-28`, endDate: `${year}-09-28`, kind: 'PUBLIC_HOLIDAY', countryCode: 'CZ' },
      { id: `CZ-${year}-republic`, name: 'Den vzniku samostatného československého státu', startDate: `${year}-10-28`, endDate: `${year}-10-28`, kind: 'PUBLIC_HOLIDAY', countryCode: 'CZ' },
      { id: `CZ-${year}-freedom`, name: 'Den boje za svobodu a demokracii', startDate: `${year}-11-17`, endDate: `${year}-11-17`, kind: 'PUBLIC_HOLIDAY', countryCode: 'CZ' },
    );
  }

  return entries;
}

function summarize(
  countryCode: string,
  year: number,
  source: HolidayFetchResult['source'],
  entries: HolidayEntry[],
): HolidayFetchResult {
  const publicCount = entries.filter((e) => e.kind === 'PUBLIC_HOLIDAY').length;
  const schoolCount = entries.filter(
    (e) => e.kind === 'SCHOOL_HOLIDAY' || e.kind === 'FAMILY_VACATION',
  ).length;
  return { countryCode, year, source, entries, publicCount, schoolCount };
}

/**
 * Fetches public & school holidays using FREE keyless APIs:
 * 1. OpenHolidays API (PublicHolidays + SchoolHolidays)
 * 2. Nager.Date API fallback (PublicHolidays)
 * 3. Built-in offline international defaults
 */
export async function fetchCountryHolidays(
  countryCodeRaw: string,
  year: number,
  fetchImpl: typeof fetch = fetch,
): Promise<HolidayFetchResult> {
  const cc = (countryCodeRaw || 'SK').trim().toUpperCase().slice(0, 2);
  const validFrom = `${year}-01-01`;
  const validTo = `${year}-12-31`;

  // 1. OpenHolidays API
  try {
    const [pubRes, schRes] = await Promise.all([
      fetchImpl(
        `https://openholidaysapi.org/PublicHolidays?countryIsoCode=${encodeURIComponent(cc)}&validFrom=${validFrom}&validTo=${validTo}&languageIsoCode=EN`,
      ),
      fetchImpl(
        `https://openholidaysapi.org/SchoolHolidays?countryIsoCode=${encodeURIComponent(cc)}&validFrom=${validFrom}&validTo=${validTo}&languageIsoCode=EN`,
      ),
    ]);

    const entries: HolidayEntry[] = [];
    if (pubRes.ok) {
      const pubData = await pubRes.json();
      if (Array.isArray(pubData)) {
        for (const item of pubData) {
          const rec = item as Record<string, unknown>;
          const startDate = String(rec.startDate ?? '').slice(0, 10);
          const endDate = String(rec.endDate ?? startDate).slice(0, 10);
          if (!startDate) continue;
          entries.push({
            id: String(rec.id ?? `${cc}-pub-${startDate}`),
            name: localizedName(rec.name, 'Public Holiday'),
            startDate,
            endDate: endDate || startDate,
            kind: 'PUBLIC_HOLIDAY',
            countryCode: cc,
          });
        }
      }
    }
    if (schRes.ok) {
      const schData = await schRes.json();
      if (Array.isArray(schData)) {
        for (const item of schData) {
          const rec = item as Record<string, unknown>;
          const startDate = String(rec.startDate ?? '').slice(0, 10);
          const endDate = String(rec.endDate ?? startDate).slice(0, 10);
          if (!startDate) continue;
          entries.push({
            id: String(rec.id ?? `${cc}-sch-${startDate}`),
            name: localizedName(rec.name, 'School Holiday'),
            startDate,
            endDate: endDate || startDate,
            kind: 'SCHOOL_HOLIDAY',
            countryCode: cc,
          });
        }
      }
    }
    if (entries.length > 0) {
      return summarize(cc, year, 'openholidays', entries);
    }
  } catch {
    // Fall through to Nager.Date
  }

  // 2. Nager.Date fallback
  try {
    const nagerRes = await fetchImpl(
      `https://date.nager.at/api/v3/PublicHolidays/${year}/${encodeURIComponent(cc)}`,
    );
    if (nagerRes.ok) {
      const data = await nagerRes.json();
      if (Array.isArray(data) && data.length > 0) {
        const entries: HolidayEntry[] = data
          .map((item, idx): HolidayEntry | null => {
            const rec = item as Record<string, unknown>;
            const date = String(rec.date ?? '').slice(0, 10);
            if (!date) return null;
            return {
              id: `${cc}-nager-${year}-${idx}`,
              name: String(rec.name ?? rec.localName ?? 'Public Holiday').trim(),
              startDate: date,
              endDate: date,
              kind: 'PUBLIC_HOLIDAY',
              countryCode: cc,
            };
          })
          .filter((x): x is HolidayEntry => x !== null);
        if (entries.length > 0) {
          return summarize(cc, year, 'nager', entries);
        }
      }
    }
  } catch {
    // Fall through to offline defaults
  }

  // 3. Offline international fallback
  return summarize(cc, year, 'offline-fallback', buildOfflineDefaultHolidays(cc, year));
}

/**
 * Checks whether an ISO date (`YYYY-MM-DD`) matches any entry of `kind`.
 * Treats `FAMILY_VACATION` entries as also matching `SCHOOL_HOLIDAY`.
 */
export function isDateMatchingHolidayKind(
  isoDate: string,
  entries: HolidayEntry[],
  kind: HolidayKind,
): boolean {
  const target = isoDate.slice(0, 10);
  if (!target) return false;
  return entries.some((entry) => {
    const kindMatches =
      entry.kind === kind ||
      (kind === 'SCHOOL_HOLIDAY' && entry.kind === 'FAMILY_VACATION');
    if (!kindMatches) return false;
    return target >= entry.startDate.slice(0, 10) && target <= entry.endDate.slice(0, 10);
  });
}
