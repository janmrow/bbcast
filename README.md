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

- **Official warnings:** a compact warnings panel sits near the top of the page under the `obszar administracyjny` tag. Relevant active and upcoming IMGW warnings for Bielsko-Biała city (`TERYT 2461`, distinct from surrounding Bielski powiat `2402`) sort active first by severity then start, upcoming by start. Each card shows the event and `Stopień N`, a prominent lead, administrative area and either `Obowiązuje do …` or `Nadchodzące · …` in Warsaw time; meaningful comments stay visible. Recognised explicit IMGW snow-cover-accumulation and wind-gust templates lift only the measurable effect and any explicit altitude phrase into a concise source-derived lead, e.g. `Przyrost pokrywy śnieżnej o 20–30 cm, na obszarach położonych powyżej 700 m n.p.m.`; snow ranges may be shortened while approximation qualifiers such as `około` and the distinct snow-cover wording are preserved, and wind gusts reuse the official phrase. Unmatched wording (including modal uncertainty such as `mogące powodować`), numeric/time qualifiers, extra hazards, ambiguous scopes, genuinely multi-sentence text or any other warning fall back to the complete official wording prominently. `Pełna treść ostrzeżenia IMGW` details preserve the complete official text verbatim with original timestamps, probability when supplied, publication/office metadata and provenance. Every other warning or multi-part advisory falls back to prominent verbatim official wording with metadata in `Terminy i źródło`; no generated paraphrase replaces official text. Explicit altitude phrases are emphasised with bold underline, never colour alone; no restriction is inferred and warnings are never suppressed by city-centre weather. Stale checks show one consolidated notice, failures and malformed data never claim no warnings, and retained active warnings keep their original check time. A fresh verified empty response is a compact line with check time and official link; the official IMGW warnings link stays visible in the panel through active and failure states. Loading and partial states are independent of weather and air quality.
- **Current reading:** a compact header with the BBcast identity, Bielsko-Biała, the `prognoza: centrum` scope marker and one appearance action, followed by a softly tinted mobile-first panel: distinctive temperature, `Odczuwalna` immediately below, one plain-Polish WMO condition with its symbol, a small original layered Beskid foothill silhouette and paired wind/recent-precipitation facts. A past precipitation condition shares one reporting window with its amount (`19:00–19:15 · 0,2 mm` together, with a quiet `przed odczytem` cue when the range alone could read as ongoing); cloud and fog conditions stay instant and carry the window on their separate `Opady` fact. Under the panel, a compact `Stan na …` source timestamp (full date when the reading is from another Warsaw day, with full date/time available to assistive technology), stale/partial statuses when relevant and a visible 44 × 44 `Odśwież dane` pill describe provenance and freshness; its accessible description names all three refreshed sources. Routine copy such as `Aktualny odczyt` and `Dane modelowe Open-Meteo` is omitted from the main view; a concise resident-facing explanation, reading guide and privacy note live under `O danych`, next to visible linked Open-Meteo/CC BY 4.0, CAMS/Copernicus and IMGW-PIB attribution.
- **Next hours and radar:** `Najbliższe godziny` leads with a natural short outlook paragraph (no redundant `W skrócie` heading), then shared column labels (`Godzina`, `Pogoda`, `Szansa opadów`, `Temp. na koniec przedziału`, shortened on narrow screens) and one whole-row disclosure entry per available upcoming point in source order. Each collapsed row shows the preceding-hour range, one weather symbol with concise condition text, precipitation probability, endpoint temperature and a chevron; instant cloud/fog/clear conditions carry their endpoint time (`Pochmurno o 17:00`), while precipitation conditions need no repeated range. One tap or keyboard activation expands in place into `W przedziale …` and `O …` groups with chance, sum, gusts, wind and apparent temperature; an ongoing interval explains that values cover the full hour including elapsed time. Several rows stay open keyed by absolute endpoint; focus recovers safely, and no horizontal scroll, carousel or chart is used. Amount and significant-gust notes stay quiet beneath the row only when meaningful; `Jutro` and DST qualifiers stay explicit, and narrow/zoomed layouts reflow without breaking short ranges. The outlook is a short deterministic Polish sentence such as `Szansa opadów wzrasta z 59% (19–20) do 100% (22–23).` or `Między 13:00 a 18:00 opady są mało prawdopodobne, a temperatura i wiatr bez większych zmian.`, never a mechanical report or unsupported certainty. A small accessible external link `Sprawdź radar opadów IMGW` sits below the forecast with the note `Radar pokazuje bieżące opady, nie czas ich początku ani końca.` and stays available when weather data are unavailable or a refresh fails.
- **Air quality:** a compact card leads with the meaning: `Jakość powietrza` with the model source time in Warsaw time (full date on another day), the numeric EAQI and Polish category as the focal result (`40 · Zadowalająca`), `Europejski indeks AQI`, the explicit note `Prognoza modelowa CAMS, nie pomiar ze stacji.`, PM2.5/PM10 in `μg/m³`, and a `Źródła i pomiary GIOŚ` disclosure containing the CAMS ENSEMBLE via Open-Meteo attribution and the official GIOŚ Bielsko-Biała station link (an alternative measurement reference, not the displayed source). Polish categories are Dobra, Zadowalająca, Umiarkowana, Zła, Bardzo zła, Skrajnie zła, always written as text with colour as a secondary cue. A missing overall index says `Indeks niedostępny` and is never inferred from pollutant values; missing pollutants say `Brak danych`; zero remains a value. Hourly model data are marked stale after 2 hours next to the heading time; partial, retained-on-failure and unavailable states are independent of weather and warnings, and the source disclosure remains discoverable through loading, failure and retained states.
- **Tomorrow:** a compact `Jutro` card (placed before air quality on mobile and desktop, after the hourly forecast in reading order) shows the Warsaw calendar date, condition with its symbol, the clarification `Możliwa w ciągu dnia, nie przez całą dobę.` and forecast minimum/maximum temperatures (`Minimalna`/`Maksymalna`, `°C`); the model source explanation lives in `O danych`. Missing daily fields show `Brak danych` or `Brak opisu pogody`; missing daily data shows `Brak prognozy na jutro.` without fabricating values. Provider daily timestamps are decoded with the response's fixed `utc_offset_seconds`, so the date, temperatures and condition stay on the same intended calendar day across daylight-saving transitions; three daily entries are requested so the card rolls over at Warsaw midnight without another request.
- **Everyday trust:** the app starts dark, including on a light OS, and one icon action shows the next theme (`Włącz jasny motyw` when dark, `Włącz ciemny motyw` when light). Only an explicit light/dark choice is stored under `bbcast:appearance`; missing, invalid, legacy `system` or unreadable values resolve to dark without being rewritten, OS colour-scheme changes do not alter the theme, and storage failures still toggle in memory. The root CSS fallback, pre-React bootstrap attribute, `color-scheme` and `theme-color` metadata match the resolved dark or warm light palette. The single visible `Odśwież dane` control refreshes all sources that are not busy or in their own `Retry-After` cooldown, keeps one request per source, and gives truthful transient feedback (`Pobrano nowszy odczyt.`, `Sprawdzono dane.`, `Odświeżono część danych.`, `Sprawdzono dostępne dane.` or none when nothing was attempted). Each source keeps its own failure, stale, partial, retry and retained-data notice with its original source time; one unavailable provider never hides the others, and the official radar, GIOŚ station and IMGW warning links stay discoverable in their sections through initial failures, failed refreshes and recovery. No automatic polling or retries occur. Missing fields show locally as `Brak danych`, zero remains a value, and 320px/200% text, keyboard access, touch targets, reduced motion and forced-colors layouts are supported. The mobile-only ordering after warnings is current weather → next hours and radar → tomorrow → air quality → `O danych`; desktop uses the same reading order in its two-column layout. Deeper validation, time-scope, coverage, outlook, source and refresh rules are in [Data contract](docs/weather-contract.md).

## Data sources and privacy

BBcast makes three direct browser requests without credentials; there is no backend or shared infrastructure:

| Source | Request | Data and notes |
| --- | --- | --- |
| [Open-Meteo](https://open-meteo.com/) forecast | `https://api.open-meteo.com/v1/forecast?...` with fixed 49.82° N, 19.04° E, current/hourly/daily parameters, `timeformat=unixtime`, `timezone=Europe/Warsaw` | Model output for central Bielsko-Biała (nearest grid point may differ slightly): current reading, up to six upcoming hourly points, three daily entries for tomorrow. Daily dates are decoded with the response's fixed `utc_offset_seconds`. Not a local station measurement; not exact precipitation onset/cessation or mountain safety advice. Data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); docs <https://open-meteo.com/en/docs>; terms <https://open-meteo.com/en/terms>. |
| [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) | `https://air-quality-api.open-meteo.com/v1/air-quality?...current=pm10,pm2_5,european_aqi&timeformat=unixtime&timezone=Europe/Warsaw` | CAMS ENSEMBLE (~11 km) European model forecast/estimate, hourly; European AQI (EAQI) and PM2.5/PM10 in `μg/m³`. Model estimate, not a GIOŚ station measurement; EAQI is not the Polish GIOŚ index. Attribution to CAMS ENSEMBLE (Copernicus Atmosphere Monitoring Service) and Open-Meteo; source links and the official [GIOŚ station Bielsko-Biała, ul. Partyzantów](https://powietrze.gios.gov.pl/pjp/current/station_details/info/10158) live under `Źródła i pomiary GIOŚ`. |
| [IMGW-PIB public data](https://danepubliczne.imgw.pl/apiinfo) | `https://danepubliczne.imgw.pl/api/data/warningsmeteo` | Official meteorological warnings array filtered client-side to city `TERYT 2461` (Bielsko-Biała administrative area, separate from Bielski powiat `2402`). Polish wall-clock validity timestamps parsed as `Europe/Warsaw` including DST; active/upcoming/expired derived from the local clock; snapshot stale after 2 hours. Complete official wording is preserved verbatim in details or fallback; only explicit recognised IMGW snow-cover-accumulation and wind-gust templates derive the effect and explicit altitude phrase into a concise lead (ranges may be shortened while approximation qualifiers are preserved), while any unmatched qualifier, extra hazard, ambiguous scope or other advisory shows the official wording prominently. Source attribution: Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy, data processed (`dane przetworzone`); official warning map <https://meteo.imgw.pl/dyn/index.html?osmet=true>. |
| [IMGW radar link](https://meteo.imgw.pl/dyn/index.html) | External link only; no embedded map and no request unless the user opens it | Verified deep link `https://meteo.imgw.pl/dyn/index.html#group=radar&param=sri&loc=49.82,19.04,8` opens the official `Natężenie opadu` radar layer centred on Bielsko-Biała in a new tab. Radar shows current precipitation, not guaranteed forecast timing. |

### Why air quality is model-based, not the GIOŚ station

The preferred outcome was official local GIOŚ observations, preferably station 10158 at ul. Partyzantów. On 24 December 2026 the current official API returned data but sent `Access-Control-Allow-Origin: powietrze.gios.gov.pl`; browser fetches from `https://janmrow.github.io` failed with a CORS `TypeError` in Chromium. A scheduled GitHub Actions job publishing a GIOŚ snapshot to Pages was assessed and rejected for this small static app: it would add a second whole-site Pages deployment path with cron/deploy delays, make manual refresh unable to refresh the GIOŚ data, and sit at the provider's two-requests-per-hour terms limit. BBcast therefore delivers live, clearly labelled Open-Meteo/CAMS model estimates with a prominent link to the official GIOŚ station, rather than presenting stale or proxy data as local measurements. The city fixes one reference point; Open-Meteo's grid point may differ slightly and model values can miss local valley variations.

Fetching directly from the browser is the smallest viable design: no backend, secrets or shared infrastructure. Its trade-off is that each page normally makes two requests to Open-Meteo and one to IMGW from the user's IP, subject to provider rate limits; no continuous polling occurs. Moving retrieval behind a service later would not require redesigning the presentation layer.

## Testing

- **Vitest** runs pure domain tests in Node and React/DOM integration tests in jsdom. It covers weather/WMO/current/hourly/daily parsing and isolated degradation, provider fixed-offset daily fixtures across spring/autumn DST, Warsaw midnight rollover, browser-timezone-independent tomorrow selection, air-quality EAQI/PM units/zero/missing/partial/stale/failure contracts, IMGW warning parsing/filtering (`2461` vs `2402`), Warsaw-local DST warning times, active/upcoming/expired/multiple/malformed/duplicate/stale states, explicit-template source-derived warning leads with preserved snow-cover/approximation qualifiers, abbreviation-aware sentence boundaries and verbatim fallback, compact warning validity formatting, the nearest-first deterministic outlook with natural sentences (earlier meaningful amounts, later peaks, same-interval immediate gusts, ongoing intervals, gaps and wording constraints), hourly row notes/accessible names/condition scope, refresh/freshness/cooldown/partial-failure lifecycle across three independent sources, official-link availability through initial failure, failed refresh and recovery, appearance and storage rules, disclosure behaviour and compact formatting.
- **Playwright** runs the production build at `/bbcast/`. Its setup installs a catch-all route that aborts any unmatched external request, then mocks all three provider APIs (weather, air quality, warnings) with deterministic fixtures, so no test can reach a live service. Desktop scenarios cover source rendering, partial/missing/zero/stale/failure states, multi-source refresh and truthful partial feedback, geometry stability under refresh feedback, per-source and all-source cooldowns, radar link destination/accessibility, official-link persistence through failures and recovery, warnings placement/filtering/failure/malformed/retained/stale states, concise/fallback warning details with full text/timestamps/probability/provenance, the real-world snow-accumulation regression warning with full official details across mobile and desktop, explicit altitude restrictions alongside a calm city-centre forecast, meaning-first air quality with source disclosure, natural outlook and expanded-row interval/endpoint semantics, appearance/theme persistence, reading order at 320/390/430 and desktop, responsive/reflow and 125%/200% text at 320px and 960px. A focused mobile project covers coarse-pointer touch, a non-Warsaw browser timezone (`America/New_York`), provider-offset DST tomorrow selection, narrow viewports, Warsaw tomorrow/warning-time rendering and above-the-fold current/next-hours usability. Shared deterministic fixtures and support helpers live under [src/test/](src/test) and [e2e/support/](e2e/support).
- **Harness guard** `src/harnessConfig.test.ts` runs in the same Vitest suite and parses `opencode.jsonc` with the installed TypeScript JSONC API to catch structural permission and delegation regressions. It is a cheap change detector, not proof of runtime enforcement; fresh OpenCode sessions validate actual behavior.

Automated tests check that BBcast represents the provider contracts and state transitions correctly; they cannot establish the accuracy of meteorological models, official warning completeness or replace live browser verification on every platform. Browser tests use Chromium only. Live provider checks (GIOŚ CORS failure, IMGW/Open-Meteo browser access, radar/warning destination pages) were performed manually on 24 December 2026 and are not part of CI, which stays deterministic and offline from providers.

## Limitations

- One fixed city reference point and model snapshots; weather and air quality are modelled estimates, not local station measurements. Air-quality delivery uses CAMS estimates rather than GIOŚ station observations because direct browser access to GIOŚ is CORS-blocked in the current Pages deployment.
- Daily tomorrow data are provider aggregations; the condition is the most severe weather condition of the day (it does not last all day), min/max are not derived from incomplete data, and the card deliberately shows no multi-day dashboard or whole-day precipitation probability.
- IMGW warnings are public, filtered to city TERYT `2461` and processed; the administrative area can include mountainous districts while the Open-Meteo forecast refers to central Bielsko-Biała, so both can be correct at once. An official warning remains authoritative. The concise lead is limited to explicit conservative IMGW templates for snow-cover accumulation (keeping approximation qualifiers and the accumulation wording distinct from generic snowfall) and wind gusts, derived from official values and phrasing; unmatched wording including modal uncertainty, numeric/time qualifiers, extra hazards, ambiguous scopes, genuinely multi-sentence advisories and all other warnings display the complete official wording prominently. A warning is never suppressed based on city-centre weather. The endpoint can fail, return malformed data or become stale; the app never converts a failure into a no-warning claim and keeps the official IMGW warning link available in the warnings section. Always follow official emergency information in severe weather.
- Hourly probability is the preceding-hour chance of more than 0.1 mm, not intensity or a guarantee; hourly sums/gusts describe the complete preceding hour and are never prorated. Weather conditions in precipitation families describe that same preceding hour, while clear/cloud/fog conditions and temperature/wind describe the endpoint hour. The outlook never claims exact onset/cessation, safety or a best departure time and never bridges gaps.
- Manual refresh only; no polling, service worker, offline mode or persistent weather cache. Rate limits are respected per source; a source in `Retry-After` cooldown is skipped while available sources can still refresh. Each `Odśwież dane` can make up to three provider requests (two to Open-Meteo and one to IMGW).
- The radar and GIOŚ/IMGW official links are external sites with their own availability, terms and privacy policies; BBcast does not embed or scrape them. Link discovery inside cards uses accessible disclosures (`Źródła i pomiary GIOŚ`, warning details) so provider links remain available without competing with the main reading. No accounts, cookies (other than the app's optional localStorage theme), ads, analytics or geolocation are used. The browser sends ordinary connection metadata (including IP address and browser information) to Open-Meteo and IMGW as independent controller(s); weather readings stay in memory only. The only stored value is the optional explicit `light`/`dark` theme under `bbcast:appearance`, written only after a toggle.
- With multiple simultaneous long warnings on narrow phones, or an unfamiliar warning that must show its complete official wording, the warning panel can still fill the first screen before current weather; active warnings intentionally take priority over compactness. A typical concise warning keeps the current panel visible near the top at representative phone viewports; quiet warnings remain a compact line with the official link. At 320px/200% text the hourly rows switch to stacked labelled layouts and the wide-range DST row spans its own line to avoid clipped or mid-word-broken content.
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
| [src/warnings/](src/warnings) | IMGW warnings client, schema/Warsaw-time parser, TERYT filtering, validity partitioning/sorting, stale rules, format helpers, conservative source-derived summary/fallback and failure copy. |
| [src/App.tsx](src/App.tsx) | Calm mobile-first composition, header, appearance control, multi-source refresh coordination/feedback and responsive layout. |
| [src/CurrentWeather.tsx](src/CurrentWeather.tsx) | Current-weather panel, shared precipitation window, status/refresh control and retained-data notice. |
| [src/HourlyForecast.tsx](src/HourlyForecast.tsx) | Comparable disclosure rows keyed by absolute endpoint, condition column, natural outlook, coverage warning, radar link and safe focus recovery. |
| [src/AirQuality.tsx](src/AirQuality.tsx) | Meaning-first model air-quality card with EAQI/PM values, source time, model disclaimer and discoverable source/GIOŚ disclosure. |
| [src/WarningsPanel.tsx](src/WarningsPanel.tsx) | Near-top concise/fallback warning cards with validity, details/provenance, quiet verified-none state and distinct stale/failure/malformed/retained states. |
| [src/TomorrowForecast.tsx](src/TomorrowForecast.tsx) | Compact `Jutro` card for the Warsaw next calendar day, placed before air quality. |
| [src/AboutData.tsx](src/AboutData.tsx) | Concise accessible `O danych` explanation, reading guide, refresh scope and visible provider attribution. |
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
