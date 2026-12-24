# Data contract

This reference preserves the non-obvious data, time, source and state rules behind BBcast. For how to use the app and the agent workflow, start with [README](../README.md) and [AGENTS.md](../AGENTS.md).

## Requests and boundaries

BBcast makes three independent, credential-free browser requests to public provider APIs:

1. **Open-Meteo forecast** for the fixed central Bielsko-Biała reference point (49.82° N, 19.04° E; 49.82, 19.04) — current conditions, seven hourly points and three daily entries:

```text
https://api.open-meteo.com/v1/forecast
  ?latitude=49.82
  &longitude=19.04
  &current=temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m,is_day
  &hourly=temperature_2m,apparent_temperature,weather_code,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,is_day
  &daily=temperature_2m_max,temperature_2m_min,weather_code
  &forecast_hours=7
  &forecast_days=3
  &temperature_unit=celsius
  &wind_speed_unit=kmh
  &precipitation_unit=mm
  &timeformat=unixtime
  &timezone=Europe%2FWarsaw
```

2. **Open-Meteo air quality** for the same point — hourly CAMS ENSEMBLE model estimate:

```text
https://air-quality-api.open-meteo.com/v1/air-quality
  ?latitude=49.82
  &longitude=19.04
  &current=pm10,pm2_5,european_aqi
  &timeformat=unixtime
  &timezone=Europe%2FWarsaw
```

3. **IMGW-PIB public warnings** — the current national warnings array, filtered in the browser to Bielsko-Biała city (`TERYT 2461`):

```text
https://danepubliczne.imgw.pl/api/data/warningsmeteo
```

The official radar link points to the verified IMGW dynamic-map radar layer (`https://meteo.imgw.pl/dyn/index.html#group=radar&param=sri&loc=49.82,19.04,8`). It is an ordinary external link; BBcast does not embed a map or request radar data. The link opens in a new tab and the adjacent note states that radar shows current precipitation, not a guaranteed start or end time.

Open-Meteo may return the nearest model grid point, so returned coordinates can differ slightly. BBcast accepts coordinates within 0.25° of the reference point (roughly 28 km north–south and 18 km east–west), which covers normal model-grid selection while rejecting unrelated places such as Warsaw. This is a plausibility check, not proof of the data's origin or accuracy.

The weather request has explicit Celsius, km/h, mm and percent units, and `timeformat=unixtime` with `timezone=Europe/Warsaw`. The response returns a fixed `utc_offset_seconds` resolved at request time and used for daily boundaries throughout the response, including across daylight-saving transitions; daily calendar dates are recovered with that fixed offset rather than the actual offset at each timestamp. Current and hourly Unix seconds are converted for display with `Intl` in `Europe/Warsaw`, so browser timezone does not affect labels and DST transitions remain ordinary absolute instants. Source documentation: <https://open-meteo.com/en/docs> and <https://open-meteo.com/en/docs/air-quality-api>. Terms and privacy: <https://open-meteo.com/en/terms>. Air-quality attribution: CAMS ENSEMBLE data provider via Open-Meteo.

### Why air quality is model-based

The preferred local GIOŚ station (Bielsko-Biała, ul. Partyzantów, station 10158) is not read directly in the browser. Verified on 24 December 2026, the GIOŚ v1 REST responses (`https://api.gios.gov.pl/pjp-api/v1/rest/...`) send `Access-Control-Allow-Origin: powietrze.gios.gov.pl`; a browser page on `https://janmrow.github.io` cannot read them. A scheduled GIOŚ snapshot published to GitHub Pages was rejected for this scope: it would add a second whole-site Pages deployment path and cron/deploy delays, would make the in-app refresh button unable to actually refresh GIOŚ data, and would sit at GIOŚ's two-requests-per-hour terms ceiling. BBcast therefore displays clearly labelled Open-Meteo/CAMS model estimates (European AQI and PM2.5/PM10) and links to the official GIOŚ station page rather than presenting model values as local station measurements.

Implementation starts in [`src/weather/client.ts`](../src/weather/client.ts), [`src/weather/parse.ts`](../src/weather/parse.ts), [`src/air/client.ts`](../src/air/client.ts), [`src/air/parse.ts`](../src/air/parse.ts), [`src/warnings/client.ts`](../src/warnings/client.ts), [`src/warnings/parse.ts`](../src/warnings/parse.ts) and [`src/data/request.ts`](../src/data/request.ts).

## Validation and partial availability

Every external response is untrusted and validated at its boundary. The three sources are independent: a failure or malformed response in one never hides valid data from another.

### Weather forecast

The core current reading is required before anything from that snapshot is shown: response sections and fixed-coordinate plausibility, finite `current.temperature_2m`, exact `current_units.temperature_2m === "°C"`, integer Unix-second `current.time`, representable timestamp, and not materially in the future (10-minute clock-skew allowance). A rejected core follows the invalid-data and retained-reading behaviour.

Current supplementary values degrade independently to `null`, never zero or a guess:

- `apparent_temperature`: finite Celsius value with `°C`;
- `wind_speed_10m`: finite non-negative value with `km/h`;
- `precipitation`: finite non-negative value with `mm`, independent of the reporting window;
- `current.interval`: positive safe integer no longer than 24 hours with `current_units.interval === "seconds"`; a valid interval survives a missing amount, and a valid amount survives an unknown interval;
- `weather_code`: integer in the supported WMO map with `wmo code`; unknown codes are unavailable, never clear;
- `is_day`: exactly `0` or `1`; unavailable day/night produces a neutral icon while the condition text remains.

Hourly validation is optional and isolated from the current reading. The forecast is unavailable when containers are malformed, `hourly_units.time` is not `unixtime`, or `hourly.time` is missing, empty, unrepresentable, duplicated, non-increasing or out of order. A future point later than eight hours after the request time is rejected: `forecast_hours=7` starts at the provider's current hour and the extra two hours cover hour rounding, request boundaries and clock skew. Past or already-started points remain parseable because age and expiry are display concerns. Seconds supplied as milliseconds are rejected, never repaired.

Each hourly variable is associated strictly by the same source index as `hourly.time`; arrays are never independently filtered, compressed or sorted. Required units are `°C`, `°C`, `wmo code`, `%` (finite 0–100), `mm` (finite non-negative), `km/h` and `km/h` for the displayed fields, with `is_day` exactly `0` or `1`. A whole variable with a missing array, unequal length or wrong unit becomes unavailable for every index; an individual invalid value becomes `null` only at that index. Rows with no usable weather variable are omitted. Day/night alone is not weather content; apparent temperature, wind, gusts or precipitation amount can make a partial row useful. An empty usable section becomes `null`.

Daily validation is also optional and independent from current/hourly. `daily_units.time` must be `unixtime`; the top-level `utc_offset_seconds` must be a safe integer within ±24 hours; `daily.time` must be a non-empty strictly increasing array of safe-integer Unix seconds within a plausibility window of two days in the past to four days in the future (covering `forecast_days=3` and timezone/DST edges). Each daily timestamp, shifted by the fixed response `utc_offset_seconds`, must land exactly on local midnight (an exact UTC day boundary); otherwise the daily section becomes `null`. Its recovered calendar day number (`(timestamp + utc_offset_seconds) / 86400`) is stored with the raw provider timestamp, so selection and date display stay on the intended provider calendar day even when the response crosses a DST transition. Outside the window or otherwise malformed daily containers become `null` without hiding current or hourly data. `temperature_2m_max` and `temperature_2m_min` require `°C`; `weather_code` requires `wmo code`. Each variable degrades independently to `null` at an index for missing/invalid values, and an unavailable code is never interpreted as clear.

Zero stays a valid measurement, while presentation normalizes IEEE-754 negative zero to plain `0` without rounding source values. A successful weather refresh replaces the entire weather snapshot, including current, hourly and daily unavailable values; a successful current reading with no usable hourly or daily section clears the previous section. A failed weather refresh retains the previous weather snapshot unchanged. Values are never merged across readings.

### Air quality

The air-quality response requires plausible Bielsko-Biała coordinates, `current_units.time === "unixtime"`, and a safe-integer `current.time` that is representable and not more than 10 minutes in the future. Missing/malformed containers, wrong time unit, invalid time or implausible coordinates reject the snapshot as invalid data.

Within a valid snapshot, the three displayed values degrade independently to `null`:

- `european_aqi` requires unit `EAQI` and a finite non-negative number;
- `pm2_5` and `pm10` require unit `μg/m³` and a finite non-negative number.

Zero is a valid concentration or index. A missing overall EAQI is shown as `Indeks niedostępny`; it is never inferred from pollutant concentrations. The European AQI is the maximum of pollutant sub-indices and may be driven by a pollutant not displayed, so copy never claims it is derived from PM2.5/PM10. Freshness is 2 hours from the source hour (hourly source cadence plus slack), including the displayed `Dane modelu na` time; exactly 2 hours is fresh. A failed refresh retains the previous validated snapshot with its original timestamp and a retained-data notice.

### IMGW warnings

The response must be a JSON array; every item is validated before any are used. Required fields are non-empty string `id` (unique within the response), non-empty `nazwa_zdarzenia`, `stopien` exactly `"1"`, `"2"` or `"3"`, non-empty `tresc`, non-empty `teryt` array of four-digit strings, and valid `obowiazuje_od` / `obowiazuje_do` timestamps with start before end. One malformed or duplicate item makes the whole response unavailable because an unparsable area list cannot prove that the warning is unrelated to Bielsko-Biała. Optional `prawdopodobienstwo` degrades to `null` unless it is an integer string 0–100; optional `komentarz`, `biuro` and `opublikowano` degrade to `null` if absent or malformed.

IMGW supplies Polish wall-clock timestamps without an offset. They are parsed explicitly as `Europe/Warsaw` (CET/CEST), never via the browser timezone. For the repeated autumn hour, warning start uses the earlier occurrence and warning end uses the later occurrence, keeping validity conservative; a spring-forward gap timestamp is invalid.

Relevant warnings contain the exact city TERYT code `2461` (Bielsko-Biała city). The surrounding Bielski powiat code `2402` is distinct and is not matched. Validity is half-open local time: upcoming before `obowiazuje_od`, active from start inclusive until end exclusive, expired at `obowiazuje_do` and after. Expired warnings are not displayed. Active warnings sort by severity descending then start, then id; upcoming warnings sort by start then severity. Multiple active and upcoming warnings are shown; future-only state is labelled `Nadchodzące`, active state `Obowiązuje teraz`. A card shows event, `Stopień N`, administrative area (`Obszar: Bielsko-Biała`), validity period, optional probability, full official text and meaningful comment with explicit altitude phrases already in the source text highlighted inline, stale note when needed and source links. The full text is preserved verbatim and no restriction is inferred or warning suppressed based on the city-centre weather forecast.

The snapshot records the local check time. Active and upcoming warnings are derived from the current clock without another request; dedicated timers update at warning boundaries. A snapshot older than 2 hours (exactly 2 hours is still fresh) is stale. States are deliberately distinct:

- fresh valid response with no active/upcoming warnings → `Brak ostrzeżeń IMGW dla Bielska-Białej` with check time;
- one or more active/upcoming warnings → warning cards with severity, area, validity, text and source links;
- request failure, invalid/malformed data, or stale/no-warning state → never displays "no warnings"; failed refresh may retain previously known active warnings with an explicit retained-data and source-time notice, while an unconfirmed no-warning state says `Nie można potwierdzić aktualnego stanu ostrzeżeń IMGW.`

IMGW attribution: the source is Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy, and the data are marked as processed (`dane przetworzone`). The official warning information link is `https://meteo.imgw.pl/dyn/index.html?osmet=true`. Documentation: <https://danepubliczne.imgw.pl/apiinfo>.

## Current conditions and time scopes

The current source timestamp is kept separate from fetch time, request activity and forecast validity. It is displayed in Warsaw local time under the panel as `Stan na 19:00` when the reading is from the current Warsaw calendar day; readings from another day show a full unambiguous date and time. The complete timestamp (including a `czas letni`/`czas zimowy` qualifier when the clock time repeats during the autumn fold) remains available to assistive technology for every reading, and the `<time>` element always carries the source ISO instant. Freshness is calculated from that timestamp: data older than 30 minutes is stale, and freshness updates while the page stays open without another request. Non-routine status text is scoped to the current reading (`Dane sprzed ponad 30 min`, `Część odczytu jest niedostępna`, `Pobieranie danych…`, `Brak aktualnych danych`); a fresh complete reading omits routine `Aktualny odczyt` copy, and status is independent of forecast availability and refresh outcome. Stale warnings remain prominent during a manual refresh or failed request.

Temperature, apparent temperature and wind speed are instantaneous at the source timestamp. Current precipitation is a backward-looking sum over `current.interval`, anchored to `current.time`. Ordinary same-day windows are shown compactly (for example `12:15–12:30`); a full day names its duration (`24 godz. przed odczytem`), a range crossing midnight adds context (`23:45–00:00 przed odczytem`), and a missing interval shows `w poprzednim okresie` together with `Długość okresu nieznana`. It is not an intensity, probability, forecast or snow depth, and a past accumulation is never described as rain happening now.

Current conditions come from the provider's WMO classification. For precipitation families the condition description belongs to the same preceding reporting period as the precipitation sum, and both share one visible backward-looking group: condition label and `19:00–19:15 · 0,2 mm` together (the amount keeps an accessible `Opady` label), with a quiet `przed odczytem` cue when the clock range alone could be read as ongoing; clear, cloud and fog conditions describe the instant and are never backdated; their separate `Opady` fact carries the amount with its period immediately attached, and no present-tense claim (`Pada`, `Nie pada`, `Teraz sucho`) is promoted from a sum or code. A missing amount keeps the period and condition visible with `Brak danych`; a full-day interval names its duration instead of repeating the same clock time; a missing interval keeps `Długość okresu nieznana`.

## Hourly forecast and coverage

The request asks for seven points because Open-Meteo may include the already-started current hour. Per the provider contract, for an hourly point at timestamp `T`:

- `temperature_2m`, `apparent_temperature`, `wind_speed_10m`, `is_day` and clear/cloud/fog `weather_code` values describe the indicated hour;
- `precipitation_probability`, `precipitation`, `wind_gusts_10m` and precipitation-family `weather_code` values describe the full preceding hour `[T − 3600 s, T)`.

Probability is the ensemble-derived chance of more than 0.1 mm in that preceding hour, not intensity or a guarantee. Precipitation is the preceding-hour sum; gusts are the preceding-hour maximum. Instantaneous wind and preceding-hour maximum gusts have different temporal meanings and are validated independently; no ordering between them is assumed. Precipitation type is never inferred from temperature.

The UI presents `Najbliższe godziny` with one shared visible header row (`Godzina`, `Szansa opadów`, `Temperatura`) and one aligned vertical list of full-width disclosure rows. Each collapsed row shows the preceding-hour range and precipitation chance in the interval group, and the repeated instant endpoint `o 14:00` with the temperature (and an instant cloud/fog/clear symbol when applicable) in the endpoint group. For precipitation codes, the precipitation-type symbol sits in the interval group with the chance, never in the endpoint group; an empty endpoint-symbol slot keeps temperatures aligned across weather types. Non-aligned times and DST qualifiers keep full clock labels; whole-hour ranges abbreviate (`19–20`, including `23–00` across midnight), while the full range and units are read to assistive technology. The endpoint group also carries the `Jutro` day marker and fog description without repeating `o HH:MM`, so tomorrow applies to the endpoint (for `23–00` as well) and fog is visibly attached to the instant rather than the whole interval; `Mgła osadzająca szadź` stays intact and DST qualifiers keep their own row context. A quiet second line appears only for meaningful context: local DST ambiguity (`czas letni`/`czas zimowy`), snow/rain/freezing precipitation or thunderstorms with their full preceding-hour window, a meaningful or contradictory precipitation amount when probability is unavailable or very low, significant gusts at least 40 km/h or a missing weather description. Routine collapsed rows carry no ongoing label or reserved note gap. One tap or keyboard activation expands the row in place into two groups: the full preceding-hour range with applicable precipitation condition, `Szansa opadów`, `Suma opadów` and `Porywy do`, and `O 14:00` with applicable instant condition, `Temperatura`, `Odczuwalna` and `Wiatr`, all with full Polish names and units. For an ongoing interval only, one short explanation under the interval heading states that chance, sum and gusts cover the whole hour including elapsed time; it is not attached to endpoint temperature or wind. Several rows may remain open; open state is keyed by absolute endpoint timestamp, never by list index or formatted clock, so open rows survive refresh and expiry of earlier rows without transferring details to a neighbour. Focus ownership is invalidated when the user deliberately leaves a summary; on expiry, focus moves to the nearest surviving row (or the forecast heading) only if the disappearing summary actually held focus at removal, never stealing focus from another control after user left it. The accessible list description states the interval/instant relationship once without left/right or second-line references that break under reflow. The first upcoming row may cover an hour that has already started; it keeps the complete range while its values still describe the full hour, never a prorated remainder. An ongoing interval appears at its start as a full upcoming hour, becomes partly elapsed as time passes, and disappears at `T` without another request. Non-hour-aligned timestamps are not interpreted as provider hourly periods.

Upcoming points are selected from the validated source order by comparing absolute Unix timestamps with the weather clock: only strictly future useful points (`T > now`) are shown, up to six. The outlook uses the same selection function and clock as the visible rows, so expiry, refresh and hidden points cannot drift apart. Elapsed rows disappear at their exact timestamp boundary via dedicated clock timers; the 30-second tick and visibility changes are reconciliation fallbacks. A wholly absent forecast shows one scoped message in the forecast section; an empty horizon after all points expired shows its own scoped message. Neither changes current-reading status.

Coverage decisions are pure functions in [`src/weather/forecast.ts`](../src/weather/forecast.ts). When the first usable upcoming point's preceding-hour interval starts after now, `getLeadingForecastGapEndUnixSeconds` returns that interval's start, not the point timestamp. The forecast section shows `Brak prognozy godzinowej do 13:00.` (or, across a day boundary, the Warsaw day reference such as `do jutra, 00:00.`) before any outlook summary. The warning clears at that coverage start without a fetch because `getNextForecastChangeMs` schedules the earlier of the coverage start and the first point's expiry. No synthetic rows or extrapolated dry periods are added. An isolated missing field stays local to that field; a gap warning is not shown when the first usable interval already covers now.

Internal missing hourly entries between selected future useful points at exact hourly timestamp jumps are shown as one bounded marker, not a synthetic weather row. The label names both the missing interval and the missing endpoint values, for example `Brak danych za 13:00–14:00 i na godz. 14:00` for a missing 14:00 point between 13:00 and 15:00 points, or `Brak danych za 13:00–15:00 i na godz. 14:00–15:00` for consecutive missing points. The interval starts one absolute hour before the first missing endpoint and ends at the last missing endpoint; the missing point values use one concise range. The following 14:00–15:00 forecast stays intact, while midnight and daylight-saving endpoints keep their absolute-time qualifiers (`czas letni` / `czas zimowy`) and partially available rows remain ordinary rows with per-field `Brak danych`, never gap markers. Non-hour jumps, ordinary expiry of past points, and leading/trailing absences are not internal gap markers; later Warsaw calendar days are marked `Jutro` or their date.

## Compact tomorrow forecast

`daily` describes Europe/Warsaw calendar days as supplied by Open-Meteo. Its `weather_code` is documented by the provider as **the most severe weather condition on a given day**, not a condition that lasts all day; daily min/max are provider daily aggregations. Open-Meteo encodes daily local midnights with the fixed `utc_offset_seconds` of the response, so BBcast recovers each provider calendar day with that offset rather than recomputing the actual Warsaw offset at each timestamp. BBcast then selects tomorrow by comparing that recovered provider civil day with `getWarsawDayNumber(now) + 1`, independent of the browser timezone and of 24-hour arithmetic across DST. Three daily entries are requested so that after midnight the next day's entry remains available from the same snapshot; a clock timer updates the selection at Warsaw midnight without another request. The displayed date, min/max values and condition all come from that same selected provider day. Missing or invalid daily data (including missing/invalid offset or non-midnight boundaries) show `Brak prognozy na jutro.` without fabricating values.

The card heading is `Jutro`, shows the local date, condition with the adjacent clarification `Możliwa pogoda w ciągu dnia: najbardziej znaczący warunek, nie przez całą dobę.` (and bottom source note `Prognoza modelowa Open-Meteo.`), and `Minimalna`/`Maksymalna` values with `°C`. Missing min or max is shown as `Brak danych`; missing/unsupported condition is `Brak opisu pogody`; a missing daily section shows `Brak prognozy na jutro.` (and a daily section without tomorrow's entry `Brak danych na jutro.`). No values are fabricated from hourly data or neighbouring days, and the section deliberately does not show a multi-day dashboard or daily maximum precipitation probability as an all-day rain chance.

## Deterministic outlook rules

[`src/weather/outlook.ts`](../src/weather/outlook.ts) is a small pure function over the same upcoming points. It emits at most a short primary statement about the **nearest** relevant forecast signal plus, when useful, one later peak or approaching hazard. The region is visibly labelled `W skrócie: najbliższe zmiany` to explain what the highlight represents; later additions are prefixed `Później`. Thresholds are deliberately few, conservative and not configurable:

1. **Precipitation**: the nearest upcoming interval (in source order, regardless of elapsed portion) with probability at least 50% or, when that earlier interval does not have a qualifying probability, a forecast sum of at least 1 mm, is reported for its **complete** preceding-hour window. Probability is preferred over an amount fallback at the same interval, and a contradictory low probability (≤10%) prevents promoting that amount; an earlier meaningful amount is not hidden solely because a later interval has a qualifying probability. Probability uses `Szansa opadów wzrasta do` only when a contiguous earlier hour is at least 20 percentage points lower and `, potem spada do` / `, a w następnej godzinie spada do` only when the immediately following contiguous hour is at least 20 points lower and below 50% (and no later peak/hazard replaces that secondary clause). With no probability signal, the nearest forecast sum of at least 1 mm is reported as `Prognozowana suma opadów … mm`, unless probability is at most 10% (contradictory evidence is not turned into certainty or a dry claim). Probability is never converted into intensity or a longer-period chance. A later interval whose probability exceeds a probability primary by at least 20 points (or whose qualifying probability reaches 50% after an amount primary, or whose amount exceeds an amount primary by at least 1 mm) may follow as `Później: … · Szansa opadów wynosi …%` / `Prognozowana suma opadów … mm`. A later significant gust (≥40 km/h) can instead be the single secondary hazard if its interval starts no later than that later peak; the earlier later item wins. When the selected precipitation interval is later than a significant gust in the ongoing or immediately following absolute clock hour, the summary instead leads with that nearer gust and its full window, then retains the precipitation fact and window (`13:00–14:00 · Porywy do 55 km/h. 16:00–17:00 · 60% szansy opadów.`); this replaces the secondary clause. When a significant immediate gust occurs in the **same** ongoing or immediately following interval as the selected precipitation signal, both are kept together in that interval's leading statement (`W trwającej godzinie 12:00–13:00 · Porywy do 85 km/h. Szansa opadów wynosi 61%.`), with an eligible later peak still secondary. Multiple eligible near gusts choose the highest. The ongoing gust keeps the full-hour qualifier (`W trwającej godzinie 12:00–13:00 · Porywy do 55 km/h.`), and midnight, DST qualifiers and separate gap ranges remain explicit without implying continuity across missing data.
2. **Wind or gusts**: the nearest interval with maximum gusts at least 40 km/h is reported for its complete preceding-hour window; otherwise the nearest instantaneous wind point at least 30 km/h is reported around its hour (`Około 15:00 · Wiatr osiągnie 30 km/h.`). Gusts and instantaneous wind have separate thresholds and no ordering assumption. A later gust/wind peak at least 10 km/h higher may be added as `Później`.
3. **Temperature**: a contiguous run of at least two hours with a maximum-to-minimum range of at least 4°C produces a range-led warming or cooling statement between the relevant instants (`13:00–16:00 · Temperatura spadnie z 9 do 4°C.`).
4. **Stable conditions**: only when no higher-priority signal qualifies, there are at least two consecutive hours, and evidence is complete and contiguous. Dry evidence for the named span comes from the covering preceding-hour intervals and requires probability ≤10%, zero amount and no precipitation weather code; the same dry-evidence standard applies to the first available interval as contextual evidence, even if it is partly elapsed, starts now or lies in the future. A missing leading or internal period, missing field or conflicting precipitation signal never becomes a dry claim. Stable wording uses `Prognoza: bez opadów.`/`Prognoza: mała szansa opadów.` followed by `Temperatura i wiatr bez większych zmian.` (or the supported subset) with complete values, below-threshold maxima and bounded variation; unsupported summaries are omitted. Model output is framed as a forecast rather than an unconditional guarantee.

The ongoing hour is always named with its full range, never implied to cover only remaining minutes. The outlook never claims exact onset/cessation, certainty, safety, a best time or a recommendation, and never bridges gaps. Stale/retained freshness and failure notices stay in their own regions.

## Air-quality presentation

The air-quality card is a compact secondary panel alongside current weather/forecast; it shows:

- `Jakość powietrza` and `Model CAMS` tag plus `Dane modelu na … · Prognoza dla okolicy, nie pomiar ze stacji.`;
- `Europejski indeks AQI (EAQI)` label, numeric value and Polish category from the six EAQI bands: 0–20 `Dobra`, >20–40 `Zadowalająca`, >40–60 `Umiarkowana`, >60–80 `Zła`, >80–100 `Bardzo zła`, >100 `Skrajnie zła` (text category and tone, never colour alone); unavailable index shows `Indeks niedostępny`;
- PM2.5 and PM10 values with `μg/m³`, zero as a value and missing as `Brak danych`;
- `Dane modelu na` source time in Warsaw time with full accessible timestamp; stale after 2 hours shows `Dane sprzed ponad 2 godz.`; partial values show `Część danych jest niedostępna` and all-missing values `Brak dostępnych danych`;
- links `CAMS ENSEMBLE przez Open-Meteo` and `Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów` (explicitly an alternative official-measurement reference, not the displayed data source), kept available during loading, failure and retained states as well as after success;
- independent loading, unavailable, malformed and retained-on-failure notices, plus its own `Retry-After` note.

EAQI is never labelled as the Polish GIOŚ index, and link labels announce new-tab behaviour to assistive technology.

## IMGW warnings presentation

Warnings sit above the main weather content so active warnings are noticeable. The panel heading carries the `obszar administracyjny` tag, while the page header labels weather as `prognoza: centrum` for the fixed central Bielsko-Biała reference point; both can differ because IMGW covers the whole administrative city, including mountain districts. Fresh verified absence is a compact single line (`Ostrzeżenia IMGW: brak ostrzeżeń dla Bielska-Białej · sprawdzono HH:MM`) so it does not crowd out immediate weather. Active/upcoming warnings render as cards with `Stopień N` beside the event title, `Obowiązuje teraz` or `Nadchodzące`, `Obszar: Bielsko-Biała`, validity period in Warsaw time with DST qualifiers and emphasized end time, probability when present, full official text with explicit altitude phrases highlighted inline using the unchanged source wording, meaningful comment, stale note when relevant and source links (`IMGW-PIB (dane przetworzone, TERYT 2461)` and `Oficjalne ostrzeżenia IMGW`). Highlighting uses only exact altitude phrases already present in official text; it never infers a restriction or suppresses a warning, so a calm city-centre forecast and an altitude-restricted official warning remain understandable together. Upcoming cards use a quieter neutral surface than active warm/red cards. Loading, unavailable, malformed, stale and retained-failure states never claim absence of warnings; initial failure still exposes the source links inside the warnings section. The attribution `Źródłem pochodzenia danych jest Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy` and the processed-data note are also present in `O danych` and the footer. With two long warnings on narrow phones the panel can fill the first screen before current weather; active warnings intentionally take priority, while at 390×844 the current panel and refresh control remain inside the viewport and the outlook follows below. Quiet warnings keep current weather and the outlook above the fold.

## Refresh and failure behaviour

Each source uses the same small request lifecycle in [`src/data/useRemoteResource.ts`](../src/data/useRemoteResource.ts): one active request per source, 10-second timeout with abort on timeout/unmount, sequence guard, retention of the last validated snapshot on failure, and per-source `Retry-After` cooldown. The shared `Odśwież` control has a stable accessible name, `aria-busy`, and a 44 × 44 hit area. It refreshes all sources that are not busy or in their own `Retry-After` cooldown; sources in cooldown are skipped without a request and keep their retry note. The control is disabled while any request is in flight or when every source is in cooldown; otherwise a source-specific cooldown does not block refreshing the remaining sources. Multiple retry notes are associated with the button; each note shows the absolute Warsaw deadline and releases at the exact deadline via dedicated timers and visibility reconciliation. No automatic polling or background retry occurs.

Transient feedback clears after about four seconds while failure/stale/partial/retry information stays visible:

- all triggered sources succeeded and the weather source timestamp advanced → `Pobrano nowszy odczyt.`;
- all triggered sources succeeded without a newer weather timestamp → `Sprawdzono dane.`;
- some triggered sources failed → `Odświeżono część danych.` (never a full-success claim; each failed section shows its own detail notice);
- all triggered sources were already in cooldown and none was attempted → no feedback;
- some sources were skipped due to cooldown while the rest succeeded → `Sprawdzono dostępne dane.`

A failed refresh keeps each source's last validated snapshot with its original timestamp and values, plus one retained-data notice per failed source with its failure detail and retry note where applicable. Weather/air/warnings failures never suppress the other sections, and official external links stay accessible when their provider is unavailable: the IMGW radar link remains in the forecast section on an initial weather failure, the GIOŚ station link remains in the air-quality section on an initial air-quality failure, and the official IMGW warning links remain in the warnings section on an initial warnings failure, as well as through failed refreshes and recovery. HTTP 429 honours a valid `Retry-After` delta-seconds or HTTP-date value as an absolute deadline; missing/unusable/unexposed headers create no invented delay. Provider rate limits are respected by avoiding duplicate in-flight requests, manual-only refresh and per-source cooldown; a page load normally makes two Open-Meteo requests and one IMGW request.

Direct browser fetch remains the smallest viable design for this static GitHub Pages app: no backend, secrets or shared infrastructure. Each page makes its own provider requests and exposes ordinary connection metadata (IP address, browser information) to Open-Meteo and IMGW. Moving retrieval behind a service later would not require redesigning the presentation layer.
