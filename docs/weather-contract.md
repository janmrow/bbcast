# Weather data contract

This reference preserves the non-obvious data, time and state rules behind BBcast. For how to use the app and the agent workflow, start with [README](../README.md) and [AGENTS.md](../AGENTS.md).

## Request and boundary

The only application-initiated external request goes directly from the browser to Open-Meteo:

```text
https://api.open-meteo.com/v1/forecast
  ?latitude=49.82
  &longitude=19.04
  &current=temperature_2m,apparent_temperature,weather_code,precipitation,wind_speed_10m,is_day
  &hourly=temperature_2m,apparent_temperature,weather_code,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,is_day
  &forecast_hours=7
  &temperature_unit=celsius
  &wind_speed_unit=kmh
  &precipitation_unit=mm
  &timeformat=unixtime
  &timezone=Europe%2FWarsaw
```

The fixed reference point, 49.82° N / 19.04° E, is central Bielsko-Biała. Open-Meteo may return the nearest model grid point, so returned coordinates may differ slightly. BBcast accepts coordinates within 0.25° of the reference point (roughly 28 km north–south and 18 km east–west), which covers normal model-grid selection while rejecting unrelated places such as Warsaw. This is a plausibility check, not proof of the data's origin or accuracy.

All displayed values come from one validated response and snapshot. The request has explicit Celsius, km/h, mm and percent units, and `timeformat=unixtime` with `timezone=Europe/Warsaw`. Unix seconds are converted for display with `Intl` in `Europe/Warsaw`, so browser timezone does not affect labels and DST transitions remain ordinary absolute instants. Source documentation: <https://open-meteo.com/en/docs>. Terms and privacy: <https://open-meteo.com/en/terms>.

Implementation starts in [`src/weather/client.ts`](../src/weather/client.ts), [`src/weather/parse.ts`](../src/weather/parse.ts) and [`src/weather/location.ts`](../src/weather/location.ts).

## Validation and partial availability

The external response is untrusted. The core current reading is required before anything is shown: response sections and fixed-coordinate plausibility, finite `current.temperature_2m`, exact `current_units.temperature_2m === "°C"`, integer Unix-second `current.time`, representable timestamp, and not materially in the future (10-minute clock-skew allowance). A rejected core follows the invalid-data and retained-reading behaviour.

Current supplementary values degrade independently to `null`, never zero or a guess:

- `apparent_temperature`: finite Celsius value with `°C`;
- `wind_speed_10m`: finite non-negative value with `km/h`;
- `precipitation`: finite non-negative value with `mm`, independent of the reporting window;
- `current.interval`: positive safe integer no longer than 24 hours with `current_units.interval === "seconds"`; a valid interval survives a missing amount, and a valid amount survives an unknown interval;
- `weather_code`: integer in the supported WMO map with `wmo code`; unknown codes are unavailable, never clear;
- `is_day`: exactly `0` or `1`; unavailable day/night produces a neutral icon while the condition text remains.

Hourly validation is optional and isolated from the current reading. The forecast is unavailable when containers are malformed, `hourly_units.time` is not `unixtime`, or `hourly.time` is missing, empty, unrepresentable, duplicated, non-increasing or out of order. A future point later than eight hours after the request time is rejected: `forecast_hours=7` starts at the provider's current hour and the extra two hours cover hour rounding, request boundaries and clock skew. Past or already-started points remain parseable because age and expiry are display concerns. Seconds supplied as milliseconds are rejected, never repaired.

Each hourly variable is associated strictly by the same source index as `hourly.time`; arrays are never independently filtered, compressed or sorted. Required units are `°C`, `°C`, `wmo code`, `%` (finite 0–100), `mm` (finite non-negative), `km/h` and `km/h` for the displayed fields, with `is_day` exactly `0` or `1`. A whole variable with a missing array, unequal length or wrong unit becomes unavailable for every index; an individual invalid value becomes `null` only at that index. Rows with no usable weather variable are omitted. Day/night alone is not weather content; apparent temperature, wind, gusts or precipitation amount can make a partial row useful. An empty usable section becomes `null`.

Zero stays a valid measurement, while presentation normalizes IEEE-754 negative zero to plain `0` without rounding source values. A successful refresh replaces the entire snapshot, including current and hourly unavailable values; a successful current reading with no usable hourly forecast clears the previous forecast. A failed refresh retains the previous snapshot unchanged. Values are never merged across readings.

## Current conditions and time scopes

The current source timestamp is kept separate from fetch time, request activity and forecast validity. It is displayed in Warsaw local time as the source time (`Stan na …`). Freshness is calculated from that timestamp: data older than 30 minutes is stale, and freshness updates while the page stays open without another request. Status text is scoped to the current reading (`Aktualny odczyt`, `Nieaktualny odczyt (ponad 30 min)`, `Część odczytu jest niedostępna`) and is independent of forecast availability and refresh outcome. Stale warnings remain prominent during a manual refresh or failed request.

Temperature, apparent temperature and wind speed are instantaneous at the source timestamp. Current precipitation is a backward-looking sum over `current.interval`, anchored to `current.time` (for example `12:30–12:45 przed odczytem`, or `24 godz. przed odczytem` for a full day). It is not an intensity, probability, forecast or snow depth, and a past accumulation is never described as rain happening now.

Current conditions come from the provider's WMO classification. For precipitation families the condition description belongs to the same preceding reporting period as the precipitation sum, and both share one visible backward-looking label: `12:30–12:45 przed odczytem · Słaby deszcz · 0,2 mm` (the amount keeps an accessible `Opady` label). Clear, cloud and fog conditions describe the instant and are never backdated; their separate `Opady` fact carries the amount and backward-looking period. When the interval is missing, the period, condition and amount stay visible using `w poprzednim okresie` together with an explicit `Długość okresu nieznana` note; a missing amount keeps the period and condition visible with `Brak danych`. A full-day interval names its duration (`24 godz. przed odczytem`) instead of repeating the same clock time.

## Hourly forecast and coverage

The request asks for seven points because Open-Meteo may include the already-started current hour. Per the provider contract, for an hourly point at timestamp `T`:

- `temperature_2m`, `apparent_temperature`, `wind_speed_10m`, `is_day` and clear/cloud/fog `weather_code` values describe the indicated hour;
- `precipitation_probability`, `precipitation`, `wind_gusts_10m` and precipitation-family `weather_code` values describe the full preceding hour `[T − 3600 s, T)`.

Probability is the ensemble-derived chance of more than 0.1 mm in that preceding hour, not intensity or a guarantee. Precipitation is the preceding-hour sum; gusts are the preceding-hour maximum. Instantaneous wind and preceding-hour maximum gusts have different temporal meanings and are validated independently; no ordering between them is assumed. Precipitation type is never inferred from temperature.

The UI presents each row as two explicit groups: `W podanym przedziale` (`13:00–14:00` for probability, sum, maximum gusts and precipitation conditions) and `O wskazanej godzinie` (`O 14:00` for temperature, apparent temperature, wind and cloud/fog conditions). Each row names its own range and `O …` time so scope survives scrolling and narrow layouts. On narrow screens both bands use stable label-above-value columns whose values align within each band, with fewer columns allowed as text grows rather than shrinking text, clipping or scrolling horizontally; a stronger boundary separates hours from quieter spacing within a row. The accessible list description explains both scopes, and the single visible ongoing qualifier is `w trakcie · cała godzina`. The first upcoming row may cover an hour that has already started; it keeps the complete range while its values still describe the full hour, never a prorated remainder. An ongoing interval appears at its start as a full upcoming hour, becomes partly elapsed as time passes, and disappears at `T` without another request. Non-hour-aligned timestamps are not interpreted as provider hourly periods.

Upcoming points are selected from the validated source order by comparing absolute Unix timestamps with the weather clock: only strictly future useful points (`T > now`) are shown, up to six. The outlook uses the same selection function and clock as the visible rows, so expiry, refresh and hidden points cannot drift apart. Elapsed rows disappear at their exact timestamp boundary via dedicated clock timers; the 30-second tick and visibility changes are reconciliation fallbacks. A wholly absent forecast shows one scoped message in the forecast section; an empty horizon after all points expired shows its own scoped message. Neither changes current-reading status.

Coverage decisions are pure functions in [`src/weather/forecast.ts`](../src/weather/forecast.ts). When the first usable upcoming point's preceding-hour interval starts after now, `getLeadingForecastGapEndUnixSeconds` returns that interval's start, not the point timestamp. The forecast section shows `Brak prognozy godzinowej do 13:00.` (or, across a day boundary, the Warsaw day reference such as `do jutra, 00:00.`) before any outlook summary. The warning clears at that coverage start without a fetch because `getNextForecastChangeMs` schedules the earlier of the coverage start and the first point's expiry. No synthetic rows or extrapolated dry periods are added. An isolated missing field stays local to that field; a gap warning is not shown when the first usable interval already covers now.

Internal missing hourly entries between selected future useful points at exact hourly timestamp jumps are shown as one bounded marker, not a synthetic weather row. The label names both the missing interval and the missing endpoint values, for example `Brak danych za 13:00–14:00 i na godz. 14:00` for a missing 14:00 point between 13:00 and 15:00 points, or `Brak danych za 13:00–15:00 i na godz. 14:00–15:00` for consecutive missing points. The interval starts one absolute hour before the first missing endpoint and ends at the last missing endpoint; the missing point values use one concise range. The following 14:00–15:00 forecast stays intact, while midnight and daylight-saving endpoints keep their absolute-time qualifiers (`czas letni` / `czas zimowy`) and partially available rows remain ordinary rows with per-field `Brak danych`, never gap markers. Non-hour jumps, ordinary expiry of past points, and leading/trailing absences are not internal gap markers; later Warsaw calendar days are marked `Jutro` or their date.

## Deterministic outlook rules

[`src/weather/outlook.ts`](../src/weather/outlook.ts) is a small pure function over the same upcoming points. It emits at most one short statement chosen by fixed priority; thresholds are deliberately few, conservative and not configurable:

1. **Precipitation**: probability at least 50% is reported for its preceding-hour window, using `wzrasta do` only when a contiguous earlier hour is at least 20 percentage points lower and `spada do` only when the immediately following contiguous hour is at least 20 points lower and below 50%. With no probability signal, a forecast sum of at least 1 mm may be reported, unless probability is at most 10% (contradictory evidence is not turned into certainty or a dry claim). Probability is never converted into intensity or a longer-period chance. When the selected precipitation highlight (probability or amount fallback) is later than a significant gust interval of at least 40 km/h in the ongoing or immediately following absolute clock hour, the summary instead leads with that nearer gust and its full window, then retains the later precipitation fact and window (`13:00–14:00 • porywy do 55 km/h. 16:00–17:00 • 60% szansy opadów.`); this replaces the secondary fall clause. Multiple eligible near gusts follow the existing selection rule, while a missing or sub-threshold gust, a gust outside those two clock hours or one later than the selected precipitation leaves the ordinary priority unchanged. The ongoing gust keeps the full-hour qualifier (`W trwającej godzinie 12:00–13:00 …`), and midnight, DST qualifiers and separate gap ranges remain explicit without implying continuity across missing data.
2. **Wind or gusts**: maximum gusts at least 40 km/h are reported for their preceding-hour window; otherwise instantaneous wind at least 30 km/h is reported around its hour. Gusts and instantaneous wind have separate thresholds and no ordering assumption.
3. **Temperature**: a contiguous run of at least two hours with a maximum-to-minimum range of at least 4°C produces a warming or cooling statement between the relevant instants.
4. **Stable conditions**: only when no higher-priority signal qualifies, there are at least two consecutive hours, and evidence is complete and contiguous. Dry evidence for the named span comes from the covering preceding-hour intervals and requires probability ≤10%, zero amount and no precipitation weather code; the same dry-evidence standard applies to the first available interval as contextual evidence, even if it is partly elapsed, starts now or lies in the future. A missing leading or internal period, missing field or conflicting precipitation signal never becomes a dry claim. Stable temperature/wind wording requires complete values, below-threshold maxima and bounded variation; unsupported summaries are omitted.

An ongoing interval that is already at least half elapsed is not preferred over a later qualifying future interval for the same signal, because its value may describe weather that has already happened. If no later candidate qualifies, the ongoing interval is still reported with its complete window (`w trwającej godzinie 12:00–13:00 …`). Threshold comparisons use a small fixed tolerance for decimal floating-point boundaries. The outlook never claims exact onset/cessation, certainty, safety, a best time or a recommendation, and never bridges gaps. Stale/retained freshness and failure notices stay in their own regions.

## Refresh and failure behaviour

Manual refresh keeps a stable `Odśwież` label, one active request at a time, a 10-second timeout, a delayed non-motion busy cue for reduced-motion users, dynamic focus retention and reserved feedback geometry so the page does not jump. A completed refresh reports only whether the validated current source timestamp advanced (`Pobrano nowszy odczyt.`) or that the check completed neutrally (`Sprawdzono dane.`). It does not compare forecast payloads; a same-timestamp successful response still replaces the whole visible snapshot, and forecast-only changes, forecast disappearance/reappearance and expired-only responses all receive neutral feedback.

A failed refresh keeps the last validated snapshot with its original timestamp, values, still-upcoming rows and freshness, plus one failure notice; no duplicate forecast-specific failure warning is added. With no valid reading, the unavailable state remains visible during manual retry. HTTP 429 honors a valid `Retry-After` (delta-seconds or HTTP-date) as an absolute deadline; the retry control is disabled with an associated note until that deadline, a dedicated timer re-enables it, and visibility changes reconcile the deadline after backgrounding. A missing, unusable or unexposed header creates no invented delay. There are no automatic retries or polling.

Direct browser fetch is the smallest viable design: no backend, secrets or shared infrastructure. Its trade-off is that each page makes its own request, subject to Open-Meteo's per-IP rate limits, and the user's browser connects directly to Open-Meteo. Moving retrieval behind a service later would not require redesigning the presentation layer.
