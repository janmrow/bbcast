# BBcast

**Live app:** <https://janmrow.github.io/bbcast/>

BBcast is a small Polish-language weather app for people in Bielsko-Biała deciding when to leave home. It combines independent sources in one calm view: an Open-Meteo model snapshot for central Bielsko-Biała (current conditions, up to six upcoming hourly intervals and a compact tomorrow forecast), a model-based Open-Meteo/CAMS air-quality estimate (European AQI, PM2.5 and PM10), official IMGW-PIB meteorological warnings filtered to the Bielsko-Biała administrative area, and a link to the official IMGW precipitation radar.

It is deliberately narrow: one fixed city point, manual refresh and no accounts, maps, polling, geolocation or analytics. Weather and air-quality values are model output estimates, not local station measurements. IMGW warnings are official public warnings, processed and filtered to the city; they are not a complete replacement for official safety information. BBcast is not a mountain-safety assessment.

## Quick start

Requires Node.js 24 LTS, pinned in [.nvmrc](.nvmrc) and used by CI. Install dependencies and Playwright Chromium once:

```sh
nvm use
npm ci
npx playwright install chromium
```

On a fresh Linux machine without browser system libraries, use `npx playwright install --with-deps chromium`.

Start the development server:

```sh
npm run dev
```

To inspect the production build at `/bbcast/`:

```sh
npm run build
npm run preview
```

### Essential checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | ESLint over source, tests, configs and scripts. |
| `npm run typecheck` | Strict TypeScript checking without emitting files. |
| `npm run test:unit` | Vitest unit and integration tests in one non-watch run. |
| `npm run build` | Type-check and build the production bundle to `dist/`. |
| `npm run test:e2e` | Build and run Playwright against the production build. |
| `npm run test:e2e:built` | Run Playwright against an existing `dist/` build. |
| `npm run smoke -- <url>` | Bounded check of a deployed page and its static assets. |
| `npm run setup:hallmark` | Optional pinned installation of the Hallmark design skill into the ignored local directory. See [Agent harness](docs/agent-harness.md#skills). |

All normal development, test, build and CI commands work without Hallmark. Tests use deterministic fixtures, mocked external sources and controlled clocks; they never call live providers. Even an accidental unmocked browser request is blocked by the Playwright setup.

## What it shows

- **Official warnings:** a compact warnings panel sits near the top of the page under the `obszar administracyjny` tag. Relevant active and upcoming IMGW warnings for Bielsko-Biała city (`TERYT 2461`, distinct from surrounding Bielski powiat `2402`) show event, `Stopień N`, `Obowiązuje teraz` or `Nadchodzące`, `Obszar: Bielsko-Biała`, validity in Warsaw time, optional probability, full official text, meaningful comments, and source links to IMGW-PIB and the official warnings map. Explicit altitude phrases already present in official text (for example `na obszarach powyżej 700 m n.p.m.`) are highlighted inline without altering the complete wording; no restriction is inferred when none is written, and warnings are never suppressed by city-centre weather. A fresh valid empty response is a compact verified no-warning line with check time. Failures, malformed responses, stale checks and retained data are distinct and never claim there are no warnings; official IMGW links remain available inside the panel on failure, and active warnings retained after a failed refresh keep their original check time and a clear notice. Loading and partial states are independent of weather and air quality.
- **Current reading:** a compact header with the BBcast identity, Bielsko-Biała, the `prognoza: centrum` scope marker and one appearance action, followed by a softly tinted mobile-first panel: distinctive temperature, `Odczuwalna` immediately below, one plain-Polish WMO condition with its symbol, a small original layered Beskid foothill silhouette and paired wind/recent-precipitation facts. A past precipitation condition shares one reporting window with its amount (`19:00–19:15 · 0,2 mm` together, with a quiet `przed odczytem` cue when the range alone could read as ongoing); cloud and fog conditions stay instant and carry the window on their separate `Opady` fact. Under the panel, a compact `Stan na …` source timestamp (full date when the reading is from another Warsaw day, with full date/time available to assistive technology), stale/partial statuses when relevant and a 44 × 44 `Odśwież` control describe provenance and freshness. Routine copy such as `Aktualny odczyt` and `Dane modelowe Open-Meteo` is omitted from the main view; a concise resident-facing explanation, reading guide and privacy note live under `O danych`, next to visible linked Open-Meteo/CC BY 4.0, CAMS/Copernicus and IMGW-PIB attribution.
- **Next hours and radar:** `Najbliższe godziny` leads with the short outlook headed `W skrócie: najbliższe zmiany`, then one shared header row (`Godzina`, `Szansa opadów`, `Temperatura`) and one full-width disclosure row per available upcoming point in source order. The outlook leads with the nearest relevant forecast signal (including an ongoing full-hour interval when present, an earlier meaningful amount when probability is unavailable, or a significant immediate gust in the same precipitation interval) and may add one later notable peak or approaching hazard prefixed `Później`; it uses forecast wording such as `Prognoza: bez opadów.` and preserves interval/instant semantics and coverage gaps. Each row shows left interval/time-and-chance content and right endpoint content (`o 20:00`, instant symbol and temperature), with quiet context notes only when meaningful; one tap or keyboard activation expands full interval and endpoint groups, and an ongoing interval explains that values cover the complete hour including elapsed time. Several rows stay open keyed by absolute endpoint; focus moves safely only when the open summary held focus. No horizontal scroll, carousel, chart or desktop data grid is used. A small accessible external link `Sprawdź radar opadów IMGW` near the forecast opens the verified official IMGW radar layer (`Natężenie opadu`) centred on Bielsko-Biała in a new tab, with a note that radar shows current precipitation, not a guaranteed start or end time. The radar link stays available when weather data are unavailable or a refresh fails.
- **Air quality:** a compact card shows `Jakość powietrza`, a `Model CAMS` tag, a clear note that values are a model forecast for the area rather than a station measurement, the European AQI (`Europejski indeks AQI (EAQI)`) with its Polish category (Dobra, Zadowalająca, Umiarkowana, Zła, Bardzo zła, Skrajnie zła), and PM2.5/PM10 concentrations in `μg/m³`. source hour in Warsaw time as `Dane modelu na …`. A missing overall index says `Indeks niedostępny` and is never inferred from pollutant values; missing pollutants say `Brak danych`; zero remains a value. Hourly model data are marked stale after 2 hours; partial, retained-on-failure and unavailable states are independent of weather and warnings. Source links identify CAMS ENSEMBLE via Open-Meteo and `Oficjalne pomiary: GIOŚ Bielsko-Biała, ul. Partyzantów` (station 10158), clearly labelled as an alternative official-measurement reference rather than the displayed data source, and remain available during loading, failure and retained states.
- **Tomorrow:** a compact `Jutro` card under the current/air column on wide screens (and after the forecast on narrow screens) shows the Warsaw calendar date, forecast minimum and maximum temperatures (`Minimalna`/`Maksymalna`, `°C`) and the day's condition with the adjacent clarification `Możliwa pogoda w ciągu dnia: najbardziej znaczący warunek, nie przez całą dobę.` and the source note `Prognoza modelowa Open-Meteo.` Missing daily fields show `Brak danych` or `Brak opisu pogody`; missing daily data shows `Brak prognozy na jutro.` without fabricating values. Provider daily timestamps are decoded with the response's fixed `utc_offset_seconds`, so the date, temperatures and condition stay on the same intended calendar day across daylight-saving transitions; three daily entries are requested so the card rolls over at Warsaw midnight without another request.
- **Everyday trust:** the app starts dark, including on a light OS, and one icon action shows the next theme (`Włącz jasny motyw` when dark, `Włącz ciemny motyw` when light). Only an explicit light/dark choice is stored under `bbcast:appearance`; missing, invalid, legacy `system` or unreadable values resolve to dark without being rewritten, OS colour-scheme changes do not alter the theme, and storage failures still toggle in memory. The root CSS fallback, pre-React bootstrap attribute, `color-scheme` and `theme-color` metadata match the resolved dark or warm light palette. The single `Odśwież` control refreshes all sources that are not busy or in their own `Retry-After` cooldown, keeps one request per source, and gives truthful transient feedback (`Pobrano nowszy odczyt.`, `Sprawdzono dane.`, `Odświeżono część danych.`, `Sprawdzono dostępne dane.` or none when nothing was attempted). Each source keeps its own failure, stale, partial, retry and retained-data notice with its original source time; one unavailable provider never hides the others, and the official radar, GIOŚ station and IMGW warning links stay available inside their sections through initial failures, failed refreshes and recovery. No automatic polling or retries occur. Missing fields show locally as `Brak danych`, zero remains a value, and 320px/200% text, keyboard access, touch targets, reduced motion and forced-colors layouts are supported. Deeper validation, time-scope, coverage, outlook, source and refresh rules are in [Data contract](docs/weather-contract.md).

## Data sources and privacy

BBcast makes three direct browser requests without credentials; there is no backend or shared infrastructure:

| Source | Request | Data and notes |
| --- | --- | --- |
| [Open-Meteo](https://open-meteo.com/) forecast | `https://api.open-meteo.com/v1/forecast?...` with fixed 49.82° N, 19.04° E, current/hourly/daily parameters, `timeformat=unixtime`, `timezone=Europe/Warsaw` | Model output for central Bielsko-Biała (nearest grid point may differ slightly): current reading, up to six upcoming hourly points, three daily entries for tomorrow. Daily dates are decoded with the response's fixed `utc_offset_seconds`. Not a local station measurement; not exact precipitation onset/cessation or mountain safety advice. Data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); docs <https://open-meteo.com/en/docs>; terms <https://open-meteo.com/en/terms>. |
| [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) | `https://air-quality-api.open-meteo.com/v1/air-quality?...current=pm10,pm2_5,european_aqi&timeformat=unixtime&timezone=Europe/Warsaw` | CAMS ENSEMBLE (~11 km) European model forecast/estimate, hourly; European AQI (EAQI) and PM2.5/PM10 in `μg/m³`. Model estimate, not a GIOŚ station measurement; EAQI is not the Polish GIOŚ index. Attribution to CAMS ENSEMBLE (Copernicus Atmosphere Monitoring Service) and Open-Meteo; docs linked in-app to the official [GIOŚ station Bielsko-Biała, ul. Partyzantów](https://powietrze.gios.gov.pl/pjp/current/station_details/info/10158). |
| [IMGW-PIB public data](https://danepubliczne.imgw.pl/apiinfo) | `https://danepubliczne.imgw.pl/api/data/warningsmeteo` | Official meteorological warnings array filtered client-side to city `TERYT 2461` (Bielsko-Biała administrative area, separate from Bielski powiat `2402`). Polish wall-clock validity timestamps parsed as `Europe/Warsaw` including DST; active/upcoming/expired derived from the local clock; snapshot stale after 2 hours. Full official wording is preserved and explicit altitude phrases are highlighted inline; no restriction is inferred. Source attribution: Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy, data processed (`dane przetworzone`); official warning map <https://meteo.imgw.pl/dyn/index.html?osmet=true>. |
| [IMGW radar link](https://meteo.imgw.pl/dyn/index.html) | External link only; no embedded map and no request unless the user opens it | Verified deep link `https://meteo.imgw.pl/dyn/index.html#group=radar&param=sri&loc=49.82,19.04,8` opens the official `Natężenie opadu` radar layer centred on Bielsko-Biała in a new tab. Radar shows current precipitation, not guaranteed forecast timing. |

### Why air quality is model-based, not the GIOŚ station

The preferred outcome was official local GIOŚ observations, preferably station 10158 at ul. Partyzantów. On 24 December 2026 the current official API returned data but sent `Access-Control-Allow-Origin: powietrze.gios.gov.pl`; browser fetches from `https://janmrow.github.io` failed with a CORS `TypeError` in Chromium. A scheduled GitHub Actions job publishing a GIOŚ snapshot to Pages was assessed and rejected for this small static app: it would add a second whole-site Pages deployment path with cron/deploy delays, make manual refresh unable to refresh the GIOŚ data, and sit at the provider's two-requests-per-hour terms limit. BBcast therefore delivers live, clearly labelled Open-Meteo/CAMS model estimates with a prominent link to the official GIOŚ station, rather than presenting stale or proxy data as local measurements. The city fixes one reference point; Open-Meteo's grid point may differ slightly and model values can miss local valley variations.

Fetching directly from the browser is the smallest viable design: no backend, secrets or shared infrastructure. Its trade-off is that each page normally makes two requests to Open-Meteo and one to IMGW from the user's IP, subject to provider rate limits; no continuous polling occurs. Moving retrieval behind a service later would not require redesigning the presentation layer.

## Testing

- **Vitest** runs pure domain tests in Node and React/DOM integration tests in jsdom. It covers weather/WMO/current/hourly/daily parsing and isolated degradation, provider fixed-offset daily fixtures across spring/autumn DST, Warsaw midnight rollover, browser-timezone-independent tomorrow selection, air-quality EAQI/PM units/zero/missing/partial/stale/failure contracts, IMGW warning parsing/filtering (`2461` vs `2402`), Warsaw-local DST warning times, active/upcoming/expired/multiple/malformed/duplicate/stale states, explicit altitude-restriction highlighting without rewording official text, the nearest-first deterministic outlook (including earlier meaningful amounts, later peaks, same-interval immediate gusts, ongoing intervals, gaps and forecast wording), refresh/freshness/cooldown/partial-failure lifecycle across three independent sources, official-link availability through initial failure, failed refresh and recovery, appearance and storage rules, disclosure behaviour and compact formatting.
- **Playwright** runs the production build at `/bbcast/`. Its setup installs a catch-all route that aborts any unmatched external request, then mocks all three provider APIs (weather, air quality, warnings) with deterministic fixtures, so no test can reach a live service. Desktop scenarios cover source rendering, partial/missing/zero/stale/failure states, multi-source refresh and truthful partial feedback, per-source and all-source cooldowns, radar link destination/accessibility, official-link persistence through failures and recovery, warnings placement/filtering/failure/malformed states, explicit altitude restrictions alongside a calm city-centre forecast, appearance/theme persistence, responsive/reflow and 200% text at 320px and 960px. A focused mobile project covers coarse-pointer touch, a non-Warsaw browser timezone (`America/New_York`), provider-offset DST tomorrow selection, narrow viewports, Warsaw tomorrow/warning-time rendering and above-the-fold current/next-hours usability. Shared deterministic fixtures and support helpers live under [src/test/](src/test) and [e2e/support/](e2e/support).
- **Harness guard** `src/harnessConfig.test.ts` runs in the same Vitest suite and parses `opencode.jsonc` with the installed TypeScript JSONC API to catch structural permission and delegation regressions. It is a cheap change detector, not proof of runtime enforcement; fresh OpenCode sessions validate actual behavior.

Automated tests check that BBcast represents the provider contracts and state transitions correctly; they cannot establish the accuracy of meteorological models, official warning completeness or replace live browser verification on every platform. Browser tests use Chromium only. Live provider checks (GIOŚ CORS failure, IMGW/Open-Meteo browser access, radar/warning destination pages) were performed manually on 24 December 2026 and are not part of CI, which stays deterministic and offline from providers.

## Limitations

- One fixed city reference point and model snapshots; weather and air quality are modelled estimates, not local station measurements. Air-quality delivery uses CAMS estimates rather than GIOŚ station observations because direct browser access to GIOŚ is CORS-blocked in the current Pages deployment.
- Daily tomorrow data are provider aggregations; the condition is the most significant forecast condition of the day (it does not last all day), min/max are not derived from incomplete data, and the card deliberately shows no multi-day dashboard or whole-day precipitation probability.
- IMGW warnings are public, filtered to city TERYT `2461` and processed; the administrative area can include mountainous districts while the Open-Meteo forecast refers to central Bielsko-Biała, so both can be correct at once. An official warning remains authoritative; only explicit altitude wording already in its text is highlighted, never inferred or dropped. The warning endpoint can fail, return malformed data or become stale; the app never converts a failure into a no-warning claim and keeps the official IMGW warning link available in the warnings section. Always follow official emergency information in severe weather.
- Hourly probability is the preceding-hour chance of more than 0.1 mm, not intensity or a guarantee; hourly sums/gusts describe the complete preceding hour and are never prorated. The outlook never claims exact onset/cessation, safety or a best departure time and never bridges gaps.
- Manual refresh only; no polling, service worker, offline mode or persistent weather cache. Rate limits are respected per source; a source in `Retry-After` cooldown is skipped while available sources can still refresh. Each `Odśwież` can make up to three provider requests (two to Open-Meteo and one to IMGW).
- The radar and GIOŚ/IMGW official links are external sites with their own availability, terms and privacy policies; BBcast does not embed or scrape them. No accounts, cookies (other than the app's optional localStorage theme), ads, analytics or geolocation are used. The browser sends ordinary connection metadata (including IP address and browser information) to Open-Meteo and IMGW as independent controller(s); weather readings stay in memory only. The only stored value is the optional explicit `light`/`dark` theme under `bbcast:appearance`, written only after a toggle.
- With two simultaneous long warnings on narrow phones (for example 320px), the warning panel can fill the first screen before current weather; active warnings intentionally take priority. At 390×844 the current panel and refresh control remain within the viewport, with the outlook below; with quiet warnings, current weather, outlook and the first forecast row stay above the fold at representative phone viewports.
- Browser verification uses Chromium only. Theme application is verified through the dark root fallback, pre-React theme attribute, metadata and rendered palette agreement, not by measuring the first painted frame. Live post-merge scheduled refreshes are not used; the deployed build reads providers live from each visitor's browser.

## Keep it simple

The project follows **KISS**, **YAGNI** and the [Just Enough](https://github.com/janmrow/just-enough) approach for application code, tests, architecture, tooling and process. Add complexity only when it creates enough value to justify its maintenance and cognitive cost.

## Engineering experiment

BBcast is also a small exploration of high-quality software engineering with AI agents through [OpenCode](https://opencode.ai/). It uses an orchestrator–worker split so no single agent validates all of its own work:

| Role | Responsibility |
| --- | --- |
| Developer | Primary agent and sole Git owner: plans, implements, integrates, verifies and reports; consults specialists when warranted and owns final technical decisions. |
| Principal | Optional read-only architectural advisor: challenges unnecessary complexity, failure modes and simpler alternatives before significant decisions. |
| Designer | Optional read-only visual/UX advisor: inspects rendered evidence, recommends coherent hierarchy, copy and responsive/accessibility improvements, and reviews implemented views. |
| Tester | Independent quality engineer: derives risks and expected behaviour from requirements, writes and runs focused tests in permitted paths, and reports evidence and defects. |
| Challenger | Optional read-only exploratory tester: probes one uncertain contract question with the smallest realistic counterexample and reports evidence or missing evidence. |
| Mutator | Optional read-only mutation-experiment advisor: proposes one realistic minimal fault and checks the evidence; Developer runs the experiment in a disposable copy and Tester independently confirms material results. |
| Reviewer | Independent read-only technical reviewer: examines the complete change, including tests, CI and docs, challenges assumptions and reports blocking findings separately from suggestions. |

The human sets milestones, authorizes publication and makes merge decisions. Deterministic fixtures, controlled clocks, risk-based tests, focused exploratory challenges, targeted mutation evidence and separate independent verification make results traceable to a specific commit. Routine changes stay on the developer–tester–reviewer path; specialists are optional and used only when an uncertainty justifies them. Detailed role triggers, permissions, limits, delegation examples and the optional pinned Hallmark design skill are in [AGENTS.md](AGENTS.md) and [docs/agent-harness.md](docs/agent-harness.md).

## CI and deployment

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs on pull requests targeting `main`, pushes to `main` and manual dispatch. The **Quality checks** job installs reproducibly with `npm ci`, runs `lint`, `typecheck`, `test:unit`, builds with `build:app`, installs Chromium and runs `test:e2e:built`. On `main`, it uploads the tested `dist/` output as the Pages artifact. Pull requests never deploy. A successful `main` run deploys with the official GitHub Pages actions, then runs a bounded `scripts/smoke-check.mjs` check of the page, bundles and favicon without calling any provider API. Actions are pinned to full commit SHAs.

Manual execution requires the workflow on `main` and write access:

```sh
gh workflow run ci.yml --ref main
```

For the first deployment, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**, then protect `main` and add **Quality checks** as a required status check (environment protection for `github-pages` is optional). No repository secrets are required. No scheduled GIOŚ or other provider workflow exists.

## Under the hood

| Path | Purpose |
| --- | --- |
| [src/data/](src/data) | Shared request/validation failure types, Retry-After parsing, Warsaw time conversion (including DST) and the independent-source request lifecycle hook. |
| [src/weather/](src/weather) | Weather boundary, WMO conditions, location check, current/hourly/daily formatting, tomorrow selection, freshness, nearest-first deterministic outlook, presentation decisions, weather clock and request lifecycle. |
| [src/air/](src/air) | Open-Meteo/CAMS air-quality client, contract parser, EAQI categories, 2-hour freshness and failure copy. |
| [src/warnings/](src/warnings) | IMGW warnings client, schema/Warsaw-time parser, TERYT filtering, validity partitioning/sorting, stale rules and failure copy. |
| [src/App.tsx](src/App.tsx) | Calm mobile-first composition, header, appearance control, multi-source refresh coordination/feedback and responsive layout. |
| [src/CurrentWeather.tsx](src/CurrentWeather.tsx) | Current-weather panel, shared precipitation window, status/refresh control and retained-data notice. |
| [src/HourlyForecast.tsx](src/HourlyForecast.tsx) | Comparable disclosure rows keyed by absolute endpoint, outlook, coverage warning, radar link and safe focus recovery. |
| [src/AirQuality.tsx](src/AirQuality.tsx) | Model air-quality card with EAQI/PM values, source time, model disclaimer and official/GIOŚ links. |
| [src/WarningsPanel.tsx](src/WarningsPanel.tsx) | Near-top warning cards, quiet verified-none state and distinct stale/failure/malformed/retained states. |
| [src/TomorrowForecast.tsx](src/TomorrowForecast.tsx) | Compact `Jutro` card for the Warsaw next calendar day. |
| [src/AboutData.tsx](src/AboutData.tsx) | Concise accessible `O danych` explanation and visible provider attribution. |
| [src/Ridge.tsx](src/Ridge.tsx) | Original decorative Beskid foothill and header ridge marks. |
| [src/appearance.ts](src/appearance.ts) | Dark-first appearance, explicit light/dark storage, safe fallback and single toggle. |
| [src/WeatherIcon.tsx](src/WeatherIcon.tsx) | Original inline SVG weather-icon families. |
| [src/weather/forecastRow.ts](src/weather/forecastRow.ts) | Pure collapsed-row context cues and thresholds. |
| [src/test/](src/test) | Shared deterministic fixtures, URL-routed HTTP and appearance helpers for Vitest. |
| [e2e/](e2e) | Playwright production-build scenarios and shared support helpers under [e2e/support/](e2e/support). |
| [docs/weather-contract.md](docs/weather-contract.md) | Detailed validation, time-scope, source, coverage, outlook and refresh reference. |
| [src/harnessConfig.test.ts](src/harnessConfig.test.ts) | Structural guard for agent configuration invariants. |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | Quality checks and GitHub Pages deployment. |
| [scripts/smoke-check.mjs](scripts/smoke-check.mjs) | Bounded post-deployment static-asset check. |
| [opencode.jsonc](opencode.jsonc) | Agent roles, models and permissions. |
| [AGENTS.md](AGENTS.md) | Operational workflow, engineering standards and README guidance. |
| [Just Enough](.agents/skills/just-enough/SKILL.md) | Evaluating whether complexity is justified. |
| [Agent harness](docs/agent-harness.md) | Permission model, skills and limitations. |
| [PR template](.github/pull_request_template.md) | Reporting changes, evidence and risks. |

## License

Application code: [MIT](LICENSE). Weather and air-quality data: Open-Meteo under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with air-quality model attribution to CAMS ENSEMBLE (Copernicus Atmosphere Monitoring Service) via Open-Meteo. IMGW-PIB warnings: public data of Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy, processed and attributed in-app. Official GIOŚ station link is provided for reference; displayed air-quality values are not GIOŚ measurements.
