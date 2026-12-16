# BBcast

A small weather app for Bielsko-Biała, built as an exploration of high-quality software engineering with AI agents.

BBcast shows a compact current-weather overview and a short-term hourly forecast for Bielsko-Biała from [Open-Meteo](https://open-meteo.com/). The current overview includes the current 2 m air temperature, a Polish description of the modelled conditions, apparent temperature, accumulated precipitation with the provider's reporting interval, and wind speed. Current precipitation-related descriptions show the reporting period anchored to the source timestamp and validated provider interval, while cloud and fog descriptions remain instantaneous. A concise, deterministic “W najbliższych godzinach” statement highlights the most relevant upcoming change from the same validated forecast and clock. The “Godzina po godzinie” forecast shows up to six upcoming hourly points with instant values (temperature, apparent temperature and wind speed) at the indicated time and preceding-hour values (precipitation probability, precipitation sum and maximum gusts) attached to their explicit local time window, with restrained markers for internal missing hourly periods. The interface is in Polish; code, tests and documentation are in English.

Production target: <https://janmrow.github.io/bbcast/>

The scope is deliberately narrow: one fixed location, one coherent current-plus-hourly weather snapshot and manual refresh. It is not a weather platform, a local station measurement or a mountain-safety assessment.

## What it delivers

- Current 2 m air temperature in Celsius as the primary value, paired with apparent temperature as a first-class companion.
- A concise Polish description of the current modelled conditions, covering the complete documented WMO weather-code set, with original day/night-aware iconography.
- Accumulated precipitation in millimetres with the reporting interval supplied by the response, shown as a backward-looking sum anchored to the reading, and wind speed in kilometres per hour. The amount and reporting interval are validated and preserved independently: a valid interval remains available for the current condition period when the amount is missing, and a valid amount remains visible with an explicit unknown-period-length note (`Długość okresu nieznana`) when the interval is missing.
- A concise Polish description of the current modelled conditions covering the complete documented WMO weather-code set. Precipitation-related descriptions carry the validated backward-looking reporting window near the condition (for example `12:15–12:30 przed odczytem`, anchored to the source timestamp and provider interval rather than browser time; a full 24-hour window names its duration instead of repeating the same clock time), or an honest `w poprzednim okresie` fallback when the interval is unavailable; clear, cloud and fog descriptions remain instantaneous without a period tag.
- A short-term “W najbliższych godzinach” outlook derived from the same upcoming forecast points and clock as the visible rows. It prioritizes meaningful precipitation, wind/gusts, warming/cooling and, only with sufficient complete contiguous data, narrow stable-conditions statements; it omits a statement rather than inferring across missing hours or describing unavailable or contradictory data as dry. The dry-evidence standard applies to every available upcoming point, including the first, nearest interval whether it is partly elapsed, starts exactly now or lies in the future; a dry or low-chance clause about a later span is shown only when all of that evidence supports it, so a material or conflicting precipitation signal (or missing evidence) in the first or covered intervals suppresses the reassuring clause while independently supported temperature and wind facts remain. The detailed “Godzina po godzinie” forecast shows up to six upcoming hourly points in chronological order, with Warsaw local time, instant temperature/apparent temperature/wind speed, the existing Polish WMO condition description with day/night-aware iconography, and preceding-hour precipitation probability, precipitation sum and maximum gusts. Each row states its preceding-hour window explicitly (for example `13:00–14:00`); a partly elapsed first interval keeps its full window and is marked `w trakcie`, precipitation weather descriptions carry a short visible preceding-hour time tag while cloud/fog descriptions remain instantaneous, internal missing hourly entries are marked as `Brak prognozy na 14:00` for one entry or `Brak 2 wpisów godzinowych (14:00, 15:00)` with a compact count and range for longer gaps, without synthetic weather values, a “Jutro” marker makes the next Warsaw calendar day clear, and repeated autumn DST hours remain distinguishable. Mobile captions, desktop group headings, accessible descriptions and the explanatory “O danych” disclosure state that probability, sum and gusts refer to the displayed preceding interval.
- Honest partial availability: a valid core reading stays visible when a supplementary current or forecast value is missing or invalid, with an explicit unavailable state instead of zero or a guess, and a status that distinguishes a complete current reading from a partially available one. Every hourly variable degrades independently, and a row is kept when any weather variable (including apparent temperature, wind, gusts or precipitation amount) is usable. Forecast unavailability uses a scoped message inside the forecast section rather than changing the current-weather status.
- The source timestamp shown in the Europe/Warsaw time zone, independent of the browser's time zone; forecast times are formatted in Europe/Warsaw regardless of the browser's location. It appears separately as “Stan na …”. User-facing measurement formatting normalizes negative zero to `0` while preserving legitimate negative values, nonzero small negatives and variable precision.
- Loading, unavailable-data, failure, retained-data and stale-data states, including exact forecast-hour expiry and retained snapshots after failed refreshes. Current-reading freshness status is explicitly scoped to the current reading (“Aktualny odczyt” / “Nieaktualny odczyt (ponad 30 min)” / “Część odczytu jest niedostępna”) and remains independent of forecast availability, request activity and request outcome, without duplicating the same failure warning in several parts of the page.
- Manual refresh and retry with a stable “Odśwież” label, a quiet outlined secondary button with permanently reserved icon space, and one active request at a time. Loading activity is shown by a delayed CSS animation plus an accessible busy status; reduced-motion users keep a non-motion cue and assistive technology is informed without replacing the weather panel. Completed manual refreshes show a restrained outcome in a reserved one-line slot without moving the button, source timestamp or forecast: “Pobrano nowszy odczyt.” when the validated current source timestamp advances, otherwise the neutral “Sprawdzono dane.”. The feedback deliberately does not compare forecast payloads or claim that an unchanged timestamp means unchanged weather; the accepted response still replaces the visible snapshot. The request still has a 10-second timeout and Retry-After deadlines are enforced without automatic retries.
- A visible distinction between a fresh current reading (“Aktualny odczyt”) and data older than 30 minutes (“Nieaktualny odczyt (ponad 30 min)”), kept visible and unchanged while a refresh is in progress, with the source timestamp shown separately as “Stan na …”.
- A compact masthead and quiet text-toggle appearance control that keep system, light and dark options keyboard-accessible and persistent without dominating the first screen. On mobile the current reading, outlook, measurements and refresh access are prioritized ahead of the forecast, the caption states that probability, sum and gusts refer to the displayed interval, and each hour uses a separate scope line with fixed two-column instant and three-column interval metric bands so probability, sum and gusts stay in the same place across neighbouring hours; on wide screens the hourly forecast becomes an aligned grouped ledger using the available horizontal space, with a quiet gutter and hairline separating instant and preceding-hour columns labelled “O wskazanej godzinie” and “W podanym przedziale”, all from a single responsive markup tree.
- An expanded “O danych” disclosure with four short sections covering data source, current-weather interpretation, forecast interpretation and freshness. Clear attribution to Open-Meteo and the CC BY 4.0 data licence remain in the footer.
- A light, dark and system appearance preference with a warm paper/charcoal palette, persisted locally only as an explicit preference and applied by an early inline script before the application renders, rather than waiting for the application bundle. The interface theme is independent from the provider's day/night value.
- Responsive, semantic markup for mobile and desktop, keyboard access, focus-preserving refresh and accessible status messages.

There is no polling, persistent weather cache, service worker, account, analytics or backend.

## Local development

BBcast uses Node.js 24 LTS, pinned in [.nvmrc](.nvmrc) and used by CI. Install dependencies and Playwright Chromium once:

```sh
nvm use
npm ci
npx playwright install chromium
```

On a fresh Linux machine that lacks browser system libraries, use `npx playwright install --with-deps chromium`.

Start the development server:

```sh
npm run dev
```

The application and all normal development, test, build and CI commands work without Hallmark. For substantial visual design work, optionally install the pinned repository-local Hallmark skill (kept out of Git) with `npm run setup:hallmark`; see [Agent harness](docs/agent-harness.md#skills) for the pinned upstream source, verification and update procedure. It is never installed automatically by `npm ci`, builds, tests, CI or deployment.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server. |
| `npm run lint` | ESLint over source, tests, configs and scripts. |
| `npm run typecheck` | Strict TypeScript checking without emitting files. |
| `npm run test:unit` | Vitest unit and integration tests, non-watch mode. |
| `npm run test:e2e` | Build the production bundle and run Playwright against it. |
| `npm run test:e2e:built` | Run Playwright against an existing `dist/` build. |
| `npm run build` | Type-check and build to `dist/`. |
| `npm run build:app` | Build the production bundle only; CI uses this after its separate type check. |
| `npm run preview` | Serve the built production bundle locally. |
| `npm run smoke -- <url>` | Check a deployed page and its static assets. |
| `npm run setup:hallmark` | Optional pinned installation of the Hallmark design skill into the ignored `.agents/skills/hallmark/` directory. |

`test:e2e` builds the production output and serves it through Vite preview at the `/bbcast/` base path. CI builds once with `build:app` and runs `test:e2e:built` against that same `dist/`. Playwright runs a desktop Chromium project for the main browser scenarios and a focused mobile Chromium project for touch refresh, coarse-pointer geometry and the non-Warsaw browser time zone. Both projects intercept weather requests, so tests never call the live API.

## Weather data

The only application-initiated external data request goes directly from the browser to:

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

The fixed reference point, 49.82 N / 19.04 E, is central Bielsko-Biała. Open-Meteo may answer with the nearest weather-model grid point, so its returned coordinates can differ slightly. BBcast accepts coordinates within 0.25° of the reference point, roughly 28 km north-south and 18 km east-west here. That covers typical model-grid selection and nearby places while rejecting clearly unrelated locations such as Warsaw. It is a plausibility check, not proof of the data's exact geographic origin or accuracy.

All displayed values come from the same response and the same validated snapshot: current values from `current` share `current.time`, while hourly values come from the parallel `hourly` arrays anchored to `hourly.time`. `current.interval` is the reporting window in seconds used for backward-looking accumulations; `current_units.interval` must be `seconds`. Current precipitation is therefore an accumulated total over that window, not an instantaneous rate, an hourly rate, a probability, snow depth or a forecast. Current conditions are based on the provider's 15-minutely model output, so the typical interval is 900 seconds; BBcast uses the validated value rather than assuming 15 minutes. The current weather code follows the provider's WMO classification; by the same provider semantics as hourly weather codes, precipitation codes describe conditions in the preceding reporting period while clear, cloud and fog codes describe the instant. The displayed current condition window is anchored to `current.time` and `current.interval`, never to browser time or request time. BBcast does not infer precipitation type from temperature, and an unknown code is never treated as clear weather.

The hourly request asks for seven points because Open-Meteo may include the already-started current hour. Per the provider contract, hourly temperature (`temperature_2m`), apparent temperature and wind speed (`wind_speed_10m`) are instantaneous values for the indicated hour. `precipitation_probability` is the ensemble-derived probability of more than 0.1 mm of precipitation in the preceding hourly interval; `precipitation` is the accumulated sum over that preceding hour; `wind_gusts_10m` is the maximum gust over the preceding hour; and `weather_code` is instantaneous for cloud/fog but describes the preceding hour for precipitation conditions. Instantaneous wind speed and preceding-hour maximum gusts have different temporal meanings; no numerical ordering between them is assumed, so valid provider values are not rejected merely because a gust value is lower than a same-index instant wind speed. `is_day` is 0 or 1 for the indicated hour. `timeformat=unixtime` with `timezone=Europe/Warsaw` is used because the provider's ISO timestamps ignore DST changes within a requested range; BBcast converts Unix seconds with `Intl` in `Europe/Warsaw` for display. The request has explicit Celsius, km/h, mm and percent units, and one HTTP request remains the only network dependency.

Source documentation: <https://open-meteo.com/en/docs>. Terms and privacy: <https://open-meteo.com/en/terms>.

### Data flow and integrity

```text
Open-Meteo JSON
  -> boundary validation (src/weather/parse.ts)
  -> WeatherSnapshot { current: WeatherReading; hourly: HourlyForecast[] | null }
  -> request lifecycle and refresh outcome (src/weather/useWeather.ts, refresh.ts)
  -> time selection (src/weather/forecast.ts) -> outlook (outlook.ts) + forecast/presentation
```

The external response is untrusted input. The core current reading is required before anything reaches the interface:

- the required response structure exists;
- `latitude` and `longitude` are finite, geographically valid and within 0.25° of the fixed reference point;
- `current.temperature_2m` is a finite number, not a string or null;
- `current_units.temperature_2m` is exactly `°C`;
- `current.time` is integer Unix seconds, not milliseconds;
- the timestamp is representable and not materially in the future (a 10-minute clock-skew allowance).

A rejected core reading follows the existing invalid-data and retained-reading behaviour.

Current supplementary values are validated independently, including their expected units:

- `apparent_temperature` is a finite Celsius value;
- `wind_speed_10m` is a finite, non-negative value in `km/h`;
- `precipitation` is a finite, non-negative value in `mm` and `current_units.precipitation` must be `mm`;
- `current.interval` is a positive safe integer no longer than 24 hours with `current_units.interval` equal to `seconds`; amount and interval are independent, so a valid interval is preserved when the amount is missing or invalid, and a valid amount is preserved with an unknown-period note when the interval is missing or invalid;
- `weather_code` is an integer present in the supported WMO map with `current_units.weather_code` equal to `wmo code`;
- `is_day`, when used, is exactly `0` or `1`; an unavailable value produces a neutral icon while the textual condition remains.

Hourly forecast validation is optional and isolated so a malformed forecast never hides a valid current reading. The section becomes unavailable when the hourly containers are missing or malformed, `hourly_units.time` is not `unixtime`, or `hourly.time` is missing, empty, unrepresentable, not strictly increasing, duplicated or out of chronological order. A future hourly point later than eight hours after the request time is also rejected: `forecast_hours=7` starts at the provider's current hour, so the last point is roughly six hours ahead, and the extra two hours cover hour rounding, request-boundary and clock-skew tolerance. This one-sided bound also rejects Unix milliseconds supplied under a declared `unixtime` unit, because a millisecond epoch lands far beyond the horizon; values are never rescaled or repaired. Past or already-started points remain parseable because age and expiry are display concerns, partial forecasts are accepted, and Unix seconds make Warsaw DST transitions ordinary chronological points. Each measurement variable is associated strictly by the same source index as `hourly.time`; no measurement array is independently filtered, compressed or sorted:

- `temperature_2m` requires `°C` and finite Celsius values (including zero and negatives);
- `apparent_temperature` requires `°C` and finite Celsius values (including zero and negatives);
- `weather_code` requires `wmo code` and a supported WMO code;
- `precipitation_probability` requires `%` and finite values between 0 and 100 inclusive;
- `precipitation` requires `mm` and finite non-negative values, preserving zero;
- `wind_speed_10m` and `wind_gusts_10m` require `km/h` and finite non-negative values, preserving zero;
- `is_day` requires the provider's dimensionless unit and exactly `0` or `1`;
- a variable whose array is missing, not an array, has an unequal length to `time`, or has an unexpected unit becomes unavailable for every index; an individual invalid value becomes `null` only at that index, so values from a later hour can never shift into an earlier one;
- rows with no usable weather variable are omitted; day/night alone is not weather content, while apparent temperature, wind, gusts or precipitation amount can make a partial row useful; an empty usable section becomes `null`. When selected upcoming useful points have an internal jump of an exact multiple of one hour in absolute Unix time, the visible list inserts one bounded marker for the missing hourly entries (`Brak prognozy na 14:00` for one, `Brak 2 wpisów godzinowych (14:00, 15:00)` for two, and a compact count with a range for longer gaps) without manufacturing values or rejecting the surrounding forecast. A row dropped as unusable and a missing source timestamp both appear as the same gap; ordinary expiry of past points, non-hour-aligned jumps, and leading or trailing absences are not treated as internal gaps. Daylight-saving clock transitions remain ordinary 3600-second absolute steps.

A missing, malformed or unsupported current or forecast value becomes `null`, never zero and never a guess. Zero itself remains a valid measurement, and an unknown forecast code is never treated as clear weather. A successful refresh replaces the entire snapshot, including current and hourly unavailable values; a newer valid current reading with no usable hourly forecast clears the previous forecast instead of merging it. A failed refresh keeps the whole previous snapshot. Values are never merged across readings or timestamps.

The deterministic weather-code map lives in [src/weather/conditions.ts](src/weather/conditions.ts). It covers the complete documented Open-Meteo WMO set, keeps unknown codes unavailable rather than interpreting them as clear weather, and shares the period-scoped precipitation classification between current and hourly presentations. Formatting preserves the source numeric value and its precision, normalizing only IEEE-754 negative zero to ordinary zero so it never displays as `-0`.

Upcoming forecast points are selected from the validated source-order list by comparing their Unix timestamps with the current clock: a point at or before the current instant is the already-started hour and is excluded, and at most six strictly future useful points are shown. Fewer points are shown honestly when fewer remain. The existing weather clock schedules a deadline at the next displayed forecast timestamp, so an elapsed row disappears at its exact hour boundary without another network request; visibility reconciliation and the 30-second tick remain fallbacks. An expired horizon shows a concise explanation while the manual refresh action obtains a new result. The outlook summary and the visible forecast call the same selection function with the same clock and snapshot, so they cannot drift apart on expiry or refresh.

### Short-term outlook rules

The outlook is a small pure function (`src/weather/outlook.ts`) over the same upcoming points; it emits a short factual statement (at most two concise narrow sentences), chosen by priority:

1. **Precipitation**: a point with probability at least 50% is highlighted in its preceding-hour window, using “wzrasta do” only when a contiguous earlier hour was at least 20 percentage points lower; “spada do” appears only for the immediately following contiguous hour when the drop is at least 20 points below 50%. A substantial forecast sum (at least 1 mm) is used when no probability signal exists; a low probability (≤10%) with a substantial sum is treated as contradictory and not turned into a certainty or dry claim. Probability is never converted into intensity or a derived longer-period chance.
2. **Wind or gusts**: maximum gusts at least 40 km/h are reported for their preceding-hour window; otherwise an instantaneous wind speed of at least 30 km/h is reported around its hour. The two measurements have different temporal meanings and are validated independently against the significance thresholds; no gust-versus-instant-wind ordering rule is imposed.
3. **Temperature**: a contiguous run of at least two hours with a maximum-to-minimum range of at least 4°C produces a warming or cooling statement between the relevant instants.
4. **Stable conditions**: only when there is no higher-priority statement, at least two consecutive hours exist, and the evidence is complete and contiguous. The statement is anchored to the span between the first and last point instants, for example “Między 19:00 a 20:00 …”; dry evidence comes from the later points' preceding-hour intervals, which tile that span, so a missing leading or internal period is never bridged. A dry claim requires probability ≤10%, exactly zero amount and no precipitation weather code on those covering intervals; zero probability reads “bez opadów”, while a low nonzero probability reads “Mała szansa opadów”. The same dry-evidence standard must also hold for the first available upcoming interval regardless of whether it is partly elapsed, starts exactly now or lies in the future; it is contextual evidence for the nearest period before the named span. When that first interval or any covered interval carries a precipitation signal, a precipitation weather code or missing evidence, no dry or low-chance clause is included; only independently supported temperature/wind stability is stated, or the summary is omitted. This avoids an unqualified reassuring outlook when the nearest available interval is wet or insufficiently known, without claiming remaining precipitation or estimating it. Temperature stability is below 4°C range and wind stability stays below the wind/gust thresholds with at most 10 km/h wind and 15 km/h gust variation. The summary never claims broad weather stability from temperature/wind alone; missing or contradictory data covering the span never becomes “dry” and unsupported summaries are omitted.

The first upcoming point's preceding-hour window may already be partly in the past; the outlook names the complete ongoing interval (“W trwającej godzinie 17:00–18:00 …”) rather than presenting a full-hour probability, sum or maximum as a forecast for the remaining minutes. When an ongoing hour is already at least half elapsed and a later qualifying point exists for the same interval signal, the later fully future point is preferred; an ongoing signal is still reported accurately when no later qualifying point exists. Threshold comparisons use a tiny fixed tolerance so exact decimal boundaries such as the 4°C difference between 8.2 and 4.2 are classified consistently without rounding source values. A gap in usable hourly rows is never bridged for a change or stable claim. Thresholds are deliberately few, conservative and fixed rather than configurable. The outlook does not claim exact rain onset/cessation, safety or certainty, and stale/retained freshness and failure context remain in their existing status and notice regions.

The current source timestamp is kept separate from fetch time, request activity, request outcome and forecast validity. It is formatted explicitly in `Europe/Warsaw`, including summer and winter offsets and daylight-saving transitions. Freshness is calculated from the current source timestamp, not from when the response arrived or from when the forecast model was issued (the provider does not supply a model issuance time in this request). Data older than 30 minutes is marked stale with status text explicitly scoped to the current reading (“Aktualny odczyt” / “Nieaktualny odczyt (ponad 30 min)” / “Część odczytu jest niedostępna”), separate from the “Stan na …” source timestamp and the forecast section's own availability message. The indication updates while the page stays open without another request. A stale warning remains visible and keeps its colour during a manual refresh; request activity is communicated separately by the refresh control rather than changing the freshness text. A successful response containing an old current reading therefore keeps the current reading's stale status without claiming that a newly fetched, valid hourly forecast failed to refresh.

A completed manual refresh distinguishes only whether the validated current source timestamp advanced. The result is shown in a reserved one-line feedback slot with the existing polite live region: an advanced timestamp shows “Pobrano nowszy odczyt.”; otherwise the neutral “Sprawdzono dane.” confirms that the manual check completed. Forecast-only changes, forecast disappearance or reappearance, expired-only points and same-timestamp value changes still replace the visible snapshot, but the feedback makes no claim about them, so it cannot announce a forecast update beside an unavailable forecast or report a change only outside the displayed rows. The slot is cleared when a new request starts or fails, stays separate from the freshness status and source timestamp, and has stable geometry so refreshing does not move the button or forecast.

After a failed refresh, the last successfully validated snapshot remains visible with its original timestamp, current values, forecast rows that are still upcoming and actual freshness, together with one failure notice explaining that previously fetched data remains visible. The notice stays mounted while a retry is in progress; there is no duplicate forecast-specific failure warning. If no valid reading exists, the app reports that data is unavailable instead of inventing a value, and that unavailable state remains visible while a manual retry is in flight.

A valid `Retry-After` delay disables manual retry until its absolute deadline. The button keeps its stable “Odśwież” label; the adjacent note explains the deadline and is associated with the control for assistive technology. A dedicated timer re-enables the control promptly, and visibility changes reconcile the deadline after backgrounding. There are no automatic retries or additional weather requests. `Retry-After` is not a CORS-safelisted response header, so a cross-origin response may not expose it to JavaScript; when the value is missing, inaccessible or unusable, BBcast does not invent a delay.

### Architecture note: direct browser fetch

Fetching directly from the browser is the smallest viable design for this milestone. It avoids a backend, secrets and shared infrastructure. The trade-off is that requests are not shared across users, so each page load makes its own request and can be subject to Open-Meteo's per-IP rate limits. If request volume or response sharing becomes important, the retrieval layer can move without redesigning the presentation layer.

## Testing

Data integrity is the highest testing priority. Automated tests show that BBcast represents the source contract correctly; they cannot establish the accuracy of the meteorological model itself.

- **Vitest** runs pure weather-domain tests in a Node environment and React/DOM integration tests in jsdom. It covers the complete weather-code map, current response validation and independent supplementary units and values (including independent preservation of the precipitation amount and reporting interval, exact and fallback current condition periods, midnight and DST windows, and non-precipitation conditions without a period tag), hourly forecast parsing and positional parallel-array integrity for all variables (isolated malformed timestamp cases, unequal lengths, invalid units/values, missing start/middle/end values, duplicates and ordering, the eight-hour future plausibility bound, seconds/milliseconds confusion, partial forecasts, DST transitions, unknown codes, zero/100 probability boundaries, new supplemental variables as the sole useful content, and independent degradation), strict future-hour selection including exact boundaries, fewer than six points, expired horizons and bounded internal gap markers, deterministic outlook scenarios (stable/dry completeness, the first-interval dry-evidence gate at exact boundaries, with missing leading coverage, threshold boundaries and with missing or contradictory evidence, zero versus low nonzero probability, narrow temperature/wind wording across fog/missing codes, rising and falling probability, later future signal preference over a majority-elapsed ongoing hour, high probability with low amount, amount-only data, missing and contradictory precipitation, leading and internal gaps, complete ongoing-interval wording, non-aligned current time, decimal and integer temperature/gust/stable-range thresholds, independent gust and wind significance thresholds without an ordering assumption, midnight, tomorrow and Warsaw DST transitions, exact expiry and refreshed snapshots), local instant/preceding-hour markup, visible precipitation scope tags and accessible labels, refresh outcome for identical, newer and same-timestamp changes, visible rendering after current and forecast updates, forecast availability loss and reappearance, expired-only and hidden-point refresh scenarios, exact forecast-expiry deadline timing without a visibility change, Warsaw time formatting and midnight/month/year/DST day markers, zero, negative-zero normalization and negative measurements, precipitation interval boundaries, Unix seconds versus milliseconds, future timestamps, independent location plausibility limits, request construction, freshness boundaries, stale data during refresh, separation of reading freshness from request activity/outcome, successful old-current-reading-with-fresh-forecast handling, presentation decisions, Retry-After parsing and exact deadline expiry, network/HTTP/invalid-JSON failures, timeouts during request and response-body handling, whole-snapshot replacement including clearing old forecasts, retained data and stable failure notices during failures, manual refresh feedback lifecycle, and the appearance preference including system/light/dark resolution, local storage failures, missing media queries, control semantics, and theme independence from reading state, requests, freshness deadlines, retry cooldowns and focus.
- **Playwright** runs the production build at `/bbcast/` and intercepts only the weather API, exercising the real parser, state transitions and rendering. The desktop project covers loading, a complete current overview with condition period scope, label/value/unit/interval associations and “Stan na” timestamp, the short-term outlook and grouped hourly forecast with local instant/preceding-hour windows, visible gap markers, aligned desktop comparison columns, expanded “O danych” sections, forecast unavailability with a valid current reading, error recovery, retained data after a failed refresh, stale transitions without polling, browser-enforced Retry-After cooldown release and the unreadable cross-origin header, keyboard navigation with focus retention and no focus theft, visually stable geometry and freshness with delayed CSS activity and a non-motion reduced-motion cue during a gated identical refresh, a neutral identical-refresh outcome without layout shift, a stable failure notice while retrying, a forecast-only update with an unchanged source timestamp that renders changed rows and neutral feedback, a forecast disappearing and reappearing with valid current weather and neutral feedback, rendered palette and `theme-color` agreement while switching light/dark and across reloads, early theme application before the app renders, system colour-scheme changes including a real system transition ignored by an explicit choice, forced-colors selected-state visibility and focus distinction, no extra requests on theme change, host privacy, and geometry with long Polish descriptions and partially unavailable current and forecast data across 320/390/768/1280/1920 px. The focused mobile project covers the complete current and forecast associations in the America/New_York browser time zone, first-screen outlook/refresh/forecast placement at 390/360/320 px, aligned mobile metric columns across hours with different content lengths, visible precipitation scope tags versus instantaneous conditions, a manual refresh activated through a real touch tap on the coarse-pointer device that replaces both current values and forecast rows, stable geometry/scroll/freshness during a gated identical touch refresh with duplicate-tap prevention, immediate layout checks and condition-based resting appearance verification, the longest refresh outcome geometry at 320 px with 125% root text size, and coarse-pointer appearance target/viewport geometry with forecast rows readable at 320/390 px with missing and new values.

Deterministic weather payload fixtures, HTTP stubs, appearance installers and geometry helpers are shared under `src/test/` and `e2e/support/` and are not imported by the production bundle. Time-dependent tests use controlled clocks and explicit request gates instead of sleeps. CI never needs the live weather provider.

The test-only additions are React Testing Library for component integration, `user-event` for realistic interactions, `jest-dom` matchers, jsdom as the DOM environment for React/DOM tests and the React Hooks ESLint plugin. All are development dependencies; the shipped application has only React and React DOM at runtime.

## CI and deployment

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs automatically on pull requests targeting `main` and on pushes to `main`, and it can be started manually with `workflow_dispatch`.

The **Quality checks** job:

1. Installs dependencies reproducibly with `npm ci`.
2. Runs ESLint, TypeScript checking and Vitest once each.
3. Builds the production bundle once with `npm run build:app`.
4. Installs Chromium and runs Playwright once against that existing `dist/` build, without rebuilding.
5. On `main`, uploads the tested `dist/` output as the Pages artifact.

After a successful quality job on `main` from a push or a manual dispatch, a separate deployment job deploys that artifact with the official GitHub Pages actions, using the `github-pages` environment. Pages and OIDC write permissions are granted only to that job. A bounded smoke check then requests the published page, its JavaScript and CSS bundles and the favicon; it does not call the weather API. Pull requests never deploy.

External GitHub Actions are pinned to full commit SHAs with readable version comments.

### Manual execution

Start a run from **Actions → CI → Run workflow** and select a branch, or use GitHub CLI:

```sh
gh workflow run ci.yml --ref main
```

Manual execution from `main` runs the same quality checks and, after they pass, uploads the tested artifact and deploys it to production. Selecting any other branch or tag runs the quality checks only; it never deploys.

The **Run workflow** button and CLI dispatch only become available once this workflow exists on the default branch, `main`. Write access to the repository is required.

### Required manual GitHub configuration

1. In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
2. After the first run of the workflow, protect `main` and add **Quality checks** as a required status check.
3. Optionally add protection rules to the `github-pages` environment. No repository secrets are required.

Deployment happens only after changes reach `main`. Before the first successful `main` deployment, the production URL above is not live.

## Privacy and limitations

BBcast has no accounts, cookies, advertising, analytics or browser geolocation. The only application-initiated external request is the weather request to Open-Meteo. It is sent without credentials, and the response is not rendered as HTML.

The only value BBcast stores in the browser is the optional appearance preference (`system`, `light` or `dark`) under the namespaced `localStorage` key `bbcast:appearance`. It is used only to render the interface theme, is never sent over the network, and the application remains usable with the chosen theme in memory when storage is unavailable, blocked or full. Following the system preference reads `prefers-color-scheme` without storing a resolved theme. Weather readings stay in memory only and are never persisted.

Direct browser requests expose ordinary connection metadata to Open-Meteo, including the user's IP address, browser information and requested coordinates. Open-Meteo acts as an independent data controller and its privacy notice states that webserver logs are retained for up to 90 days. This design does not provide anonymity, and no absolute privacy or security guarantee is claimed.

Current limitations:

- One short-term model forecast for one fixed city reference point: current conditions plus at most six strictly upcoming hourly points (instant temperature, apparent temperature, wind speed and day/night; preceding-hour probability, precipitation sum and maximum gusts; mixed-semantics weather code), not a multi-day or daily forecast.
- The short-term outlook is a deliberately small deterministic rule set over those six points, not a meteorological narrative or activity recommendation. Its thresholds are fixed; it can omit a summary when evidence is partial, gapped or contradictory and can surface only the highest-priority change. It does not predict exact rain onset/cessation, precipitation type from temperature, or safety. Stable statements describe only the evaluated instant span and narrow temperature/wind/precipitation facts, never an unevaluated claim that all weather conditions remain unchanged.
- The values are modelled forecast output, not local station measurements, and must not be used as a mountain-weather safety assessment. Forecast accuracy and availability belong to Open-Meteo; BBcast only validates and presents the response.
- Conditions come from the provider's WMO code. BBcast does not infer precipitation type from temperature and does not treat an unknown code as clear weather. For precipitation codes the provider's description refers to the preceding reporting period (the preceding hour for hourly rows, the validated backward-looking interval for current conditions); the current condition window is inferred from the provider's interval contract and anchored to `current.time`. For clouds and fog descriptions are instantaneous at the indicated time.
- Current precipitation is a backward-looking accumulation in millimetres over the interval supplied in the response. It is not an instantaneous rate, an hourly rate, a probability, snow depth or a forecast. Hourly precipitation probability is a percentage chance of more than 0.1 mm in the preceding hour, not intensity or a guarantee of dry/wet conditions at the exact timestamp; hourly precipitation is a preceding-hour sum and hourly gusts a preceding-hour maximum. Instantaneous temperature, apparent temperature and wind speed belong to the indicated hour, while the first upcoming row's preceding-hour window may be partly elapsed; its values still describe the complete hour, not just the remaining minutes. Instantaneous wind speed and preceding-hour maximum gusts are not compared by an ordering rule because the provider contract does not guarantee one.
- Internal missing hourly entries are indicated only between selected future useful points at exact hourly timestamp jumps; leading or trailing absences and non-hour-aligned jumps are not marked, no weather values are interpolated or manufactured, and the forecast horizon is unchanged. The outlook never bridges such gaps.
- The provider does not supply the forecast model's issuance time in this response; the displayed current observation timestamp is not a forecast issuance time. Individual forecast points are shown while their timestamps are still in the future and disappear at their timestamp through the existing weather clock, without a new request; the outlook recomputes with the same clock.
- No automatic refresh, multi-day forecast, offline mode, persistent cache or request sharing across tabs; a successful refresh replaces the complete current and forecast snapshot, and a failed refresh retains the previous snapshot with its original timestamp/freshness and one failure notice. Refresh feedback uses only the in-memory previous and new validated current source timestamps, so it reports whether a newer source reading arrived or that the check completed, without comparing forecast payloads or describing changes before the page loaded.
- The 30-minute freshness threshold describes the age of the displayed current snapshot, not the age, issuance or accuracy of the underlying model or forecast horizon.
- The coordinate check is a plausibility boundary around one fixed point, not a geolocation or meteorological accuracy guarantee.
- The free API is for non-commercial use and is rate-limited. BBcast handles HTTP 429 and enforces a valid `Retry-After` deadline when the browser exposes it, but cannot guarantee provider availability and never retries automatically.
- Browser testing uses Chromium only.
- Theme application is verified by checking the theme attribute and browser metadata before application content appears, and rendered palette/metadata agreement after rendering; it is not a direct measurement of the first painted frame.

## Keep it simple

Build what is needed today. Deliver small, working increments. Add complexity only when it brings meaningful value.

The project follows **KISS**, **YAGNI** and the [Just Enough](https://github.com/janmrow/just-enough) approach. Simplicity applies not only to application code, but also to tests, architecture, tooling and the development process itself.

## Working with agents

The project uses [OpenCode](https://opencode.ai/) with five specialized agents.

| Agent | Responsibility |
| --- | --- |
| Developer | Plans, implements, coordinates and integrates changes. Owns technical decisions, Git operations, documentation and the final handoff. |
| Principal | Optional architectural advisor, read-only within the harness configuration. Challenges unnecessary complexity and evaluates significant trade-offs before implementation. Does not implement, approve changes or replace independent testing and review. |
| Designer | Optional visual and UX advisor, read-only within the harness configuration. Inspects rendered screenshots, develops a coherent visual direction, assesses hierarchy, typography, responsiveness, accessibility and interface copy, and reviews implemented designs. Does not implement changes or replace testing and review. |
| Tester | Designs and runs independent tests. Can edit test files and dedicated test support under `src/test/` and `e2e/support/`, but not production code, tooling or Git state. |
| Reviewer | Examines the complete change, including tests, CI and documentation, without editing files. Reviews independently and may disagree with the principal, designer or developer. |

This follows the **Orchestrator–Worker** pattern: one agent coordinates the work while others provide specialized, independent perspectives. Separating responsibilities reduces the risk of an agent validating its own mistakes.

The principal and designer are optional. The developer consults the principal selectively for significant architectural decisions, new infrastructure or dependencies, persistence or concurrency changes, and other high-impact choices with credible alternatives, and the designer selectively for substantial UI work, redesigns, new screens, important interaction changes and meaningful hierarchy changes. There is no mandatory architecture or design approval stage: routine fixes, small product changes, tests and documentation proceed directly. When installed with `npm run setup:hallmark`, the designer can use the pinned repository-local Hallmark design skill; without it, visual work that does not require Hallmark remains usable and missing Hallmark capabilities are reported honestly.

Detailed role permissions and their limits are in [docs/agent-harness.md](docs/agent-harness.md). Permissions follow the **principle of least privilege** where practical; restricted roles, independent review and approval prompts reduce risk but do not guarantee correctness or provide full system isolation.

## How it works

**Requirements → Plan → Build → Test → Review → Verify → Human approval**

Significant architectural decisions may include an optional principal consultation before implementation; it is advisory and does not replace testing or final review. When testing or review reveals a problem, the developer fixes it and the affected checks are repeated.

The input is a small product milestone with clear acceptance criteria. The output is a committed, verified change with test results, review findings, current documentation and a pull request description.

The human defines the goal, authorizes publication and makes the final merge decision.

## Quality is part of the process

Testing is not just the last step before delivery.

| Practice | How it is applied |
| --- | --- |
| Shift-left testing | Consider risks and testability before writing code. |
| Specification-based testing | Derive expected behavior from requirements, not from the implementation. |
| Risk-based testing | Focus on failures that matter rather than arbitrary coverage targets. |
| Independent verification | Use separate agents for implementation, testing and review. |
| Test effectiveness | Examine whether tests would actually detect relevant defects. |
| Traceability | Associate verification results with the exact Git commit being delivered. |

Passing tests are useful evidence, but they are not proof of correctness.

Imagine a weather API returning an error. A meaningful test would check whether the application handles the failure honestly, rather than displaying invented data. A green test that misses this behavior provides little confidence.

A change is ready only when acceptance criteria, required checks, independent testing and review all pass on the final commit. Missing evidence is a blocker, not an assumption of success. [AGENTS.md](AGENTS.md) defines the full workflow.

## Try the workflow

Clone the repository and start a new OpenCode session in the project directory:

```sh
git clone https://github.com/janmrow/bbcast.git
cd bbcast
opencode
```

The configuration requires access to OpenCode Go. The developer is the default agent and coordinates the tester, reviewer and optional principal and designer.

Describe a small milestone, for example:

> Show when the weather data was last checked.
>
> - Keep the model timestamp and the last successful check time visibly distinct.
> - Show the check time in Europe/Warsaw and update it only after a successful manual refresh.
> - Do not update it after a failed refresh, and do not imply the reading is newer than its source timestamp.
> - Keep the existing stale, retained-data and failure behavior intact.
> - Cover successful, failed and retained-data refreshes with deterministic tests.

The example is illustrative and is not implemented in the app. The agent workflow is defined in [AGENTS.md](AGENTS.md).

Pushing the branch and opening a pull request require an explicit request. Choose **Allow once** when approving these operations to retain confirmation for future actions. Merging remains a human responsibility.

## Under the hood

AGENTS.md is the operational source of truth for agents; this README is the human-oriented overview.

| Path | Purpose |
| --- | --- |
| [`src/weather/`](src/weather) | Data boundary, WMO condition mapping, location plausibility, formatting, freshness, deterministic outlook, refresh outcome, presentation decisions, weather clock and request lifecycle. |
| [`src/App.tsx`](src/App.tsx) | User interface composition, short-term outlook and Polish copy. |
| [`src/HourlyForecast.tsx`](src/HourlyForecast.tsx) | Responsive upcoming-hours ledger with explicit instant/preceding-hour groups and accessible associations. |
| [`src/appearance.ts`](src/appearance.ts) | Appearance preference, safe local storage and system colour-scheme handling. |
| [`src/WeatherIcon.tsx`](src/WeatherIcon.tsx) | Original inline SVG weather-icon families. |
| [`src/test/`](src/test) | Shared deterministic fixtures, HTTP and appearance helpers for Vitest. |
| [`e2e/`](e2e) | Playwright production-build scenarios and shared support helpers under [`e2e/support/`](e2e/support). |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Quality checks and GitHub Pages deployment. |
| [`scripts/smoke-check.mjs`](scripts/smoke-check.mjs) | Bounded post-deployment static-asset check. |
| [opencode.jsonc](opencode.jsonc) | Agent roles, models and permissions. |
| [AGENTS.md](AGENTS.md) | Development workflow, engineering standards and README guidance. |
| [Just Enough](.agents/skills/just-enough/SKILL.md) | Evaluating whether complexity is justified. |
| [Hallmark setup](docs/agent-harness.md#skills) | Optional pinned repository-local design skill (not tracked or bundled). |
| [Agent harness](docs/agent-harness.md) | Permission model and its limitations. |
| [PR template](.github/pull_request_template.md) | Reporting changes, evidence and risks. |

## License

Application code: [MIT](LICENSE). Weather data: Open-Meteo under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
