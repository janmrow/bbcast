# BBcast

**Live app:** <https://janmrow.github.io/bbcast/>

BBcast is a small Polish-language weather app for people in Bielsko-Biała deciding when to leave home. It shows one validated Open-Meteo model snapshot: how cold it feels now, the recent and current conditions, and up to six upcoming hourly intervals in a compact, comparable list whose details open in place.

It is deliberately narrow: one fixed city point, one coherent current-plus-hourly snapshot and manual refresh. There are no accounts, maps, polling or extra forecast horizon. Data are modelled forecast output, not a local station measurement or a mountain-safety assessment.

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

All normal development, test, build and CI commands work without Hallmark. Tests use deterministic fixtures, mocked weather and controlled clocks; they never call the live weather API.

## What it shows

- **Current reading:** a compact header with the BBcast identity, Bielsko-Biała and one appearance action, followed by a softly tinted mobile-first panel: distinctive temperature, `Odczuwalna` immediately below, one plain-Polish WMO condition with its symbol, a small original layered Beskid foothill silhouette and paired wind/recent-precipitation facts. A past precipitation condition shares one reporting window with its amount (`19:00–19:15 · 0,2 mm` together, with a quiet `przed odczytem` cue when the range alone could read as ongoing); cloud and fog conditions stay instant and carry the window on their separate `Opady` fact. Under the panel, a compact `Stan na …` source timestamp (full date when the reading is from another Warsaw day, with full date/time available to assistive technology), stale/partial statuses when relevant and a 44 × 44 `Odśwież` control describe provenance and freshness. Routine copy such as `Aktualny odczyt` and `Dane modelowe Open-Meteo` is omitted from the main view; a concise resident-facing model explanation, reading guide and privacy note live under `O danych`, next to visible linked Open-Meteo and CC BY 4.0 attribution. Technical request, validation and storage details stay in this README and the weather contract.
- **Next hours:** `Najbliższe godziny` leads with the short evidence-based outlook and one shared header row (`Godzina`, `Szansa opadów`, `Temperatura`). Each available upcoming point is one full-width disclosure row in source order: left group shows the interval and precipitation chance, with a precipitation-type symbol beside the chance for precipitation codes; right group shows the repeated `o 20:00` endpoint, the instant condition symbol when applicable and the temperature. Columns stay stable across weather types, including an empty endpoint-symbol slot for preceding-hour precipitation conditions. The endpoint cell groups its own `Jutro` marker and fog label next to `o 20:00`, so their time is stated once and tomorrow attaches to the endpoint rather than the whole interval. A quiet second line appears only for meaningful context: local DST ambiguity, snow/rain/freezing precipitation or thunderstorms with their full preceding-hour window, a meaningful or contradictory precipitation amount when probability is unavailable or very low, significant gusts at least 40 km/h or a missing weather description. Routine collapsed rows carry no ongoing label. One tap or keyboard activation expands full range, condition, probability, accumulation and maximum gusts in one group, and `O 20:00` temperature, apparent temperature, wind and applicable instant condition in another. An ongoing interval shows one short explanation under its interval heading about the full-hour facts without applying it to the endpoint temperature or wind. Several rows can stay open, open state is keyed by absolute endpoint across refresh/expiry, and focus moves safely only when the disappearing row actually held focus. No horizontal scroll, carousel, chart or desktop data grid is used; on wide screens the same semantic order becomes a centered two-column composition (~40% current conditions, ~60% forecast) and stacks when content needs room. Around the current panel's paired wind and recent-precipitation facts, a narrow width with long values stacks the facts on a shared starting edge instead of pushing them diagonally. Leading coverage gaps stay before any outlook and internal missing hours are marked without synthetic rows.
- **Everyday trust:** the app starts dark, including on a light OS, and one icon action shows the next theme (`Włącz jasny motyw` when dark, `Włącz ciemny motyw` when light). Only an explicit light/dark choice is stored under `bbcast:appearance` when the user toggles; missing, invalid, legacy `system` or unreadable values resolve to dark without being rewritten, OS colour-scheme changes do not alter the theme, and storage failures still toggle in memory. The root CSS fallback, pre-React bootstrap attribute, `color-scheme` and `theme-color` metadata all match the resolved dark or warm light palette, avoiding a light flash on a fresh visit or a dark flash for stored light. Manual refresh keeps a stable accessible `Odśwież` name, quiet feedback that clears after about four seconds while stale/failure/partial/rate-limit/retry information remains, absolute `Retry-After` deadlines and one retained-data notice on failure; stale readings remain prominent during refresh and keep their original timestamp and values. Missing fields show locally as `Brak danych`, zero remains a value, and 320px/200% text, keyboard access, reduced motion and forced-colors layouts are supported. The deeper validation, time-scope, coverage and outlook rules are in [Weather data contract](docs/weather-contract.md).

## Weather data

BBcast makes one external request directly from the browser to Open-Meteo for central Bielsko-Biała (49.82° N, 19.04° E; 49.82, 19.04). The provider may select the nearest weather-model grid point, so returned coordinates can differ slightly. Data are model output for the city reference point, not a measurement from a local station, and mountain-weather accuracy is not guaranteed.

The request parameters, units, validation boundaries, time-window semantics, coverage rules and refresh/failure contracts are documented in [Weather data contract](docs/weather-contract.md). Attribution: [Open-Meteo](https://open-meteo.com/), data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Open-Meteo documentation: <https://open-meteo.com/en/docs>; terms and privacy: <https://open-meteo.com/en/terms>.

Fetching directly from the browser is the smallest viable design: no backend, secrets or shared infrastructure. The trade-off is that each page makes its own request and is subject to Open-Meteo's per-IP rate limits; moving retrieval behind a service later would not require redesigning the presentation layer.

## Testing

- **Vitest** runs pure weather-domain tests in Node and React/DOM integration tests in jsdom. It covers the complete WMO mapping, request/response validation and isolated field degradation, time formatting and Warsaw DST/midnight cases, strictly upcoming-point selection, leading coverage starts, the deterministic outlook rules, refresh/freshness/feedback lifecycle and temporary success notices, dark-first appearance and storage rules, collapsed-row context rules, compact current/forecast formatting, keyboard-operable disclosures with multi-open state, absolute-endpoint open-row preservation and safe focus recovery.
- **Playwright** runs the production build at `/bbcast/` and intercepts only the weather API. The desktop project covers current reading and shared precipitation windows, mobile-first comparison rows and expanded details, aligned columns, coverage warnings clearing at exact clock boundaries, missing values, refresh/failure/retry behaviour and controlled-clock feedback expiry, focus and scroll stability including deliberately leaving focus before expiry, dark-first/both-theme pre-paint probes and toggle persistence, the focused fixture scenarios and enlarged-text reflow. A focused mobile project adds coarse-pointer touch, a non-Warsaw browser timezone and narrow-viewport checks, including the measured compact fixture at review viewports. Shared deterministic fixtures and support helpers live under [src/test/](src/test) and [e2e/support/](e2e/support).
- **Harness guard** `src/harnessConfig.test.ts` runs in the same Vitest suite and parses `opencode.jsonc` with the installed TypeScript JSONC API to catch structural permission and delegation regressions. It is a cheap change detector, not proof of runtime enforcement; fresh OpenCode sessions validate actual behavior.

Automated tests check that BBcast represents the source contract and state transitions correctly; they cannot establish the accuracy of the meteorological model or replace live browser verification on every platform. Browser tests use Chromium only.

## Privacy and limitations

BBcast has no accounts, cookies, advertising, analytics or browser geolocation. The only external application request is the weather request to Open-Meteo, sent without credentials; its response is not rendered as HTML. Direct browser requests expose ordinary connection metadata to Open-Meteo, including IP address, browser information and requested coordinates. Open-Meteo acts as an independent data controller and states that webserver logs are kept for up to 90 days. This design provides no anonymity or absolute security guarantee.

The only value stored in the browser is the optional explicit appearance preference (`light` or `dark`) under the `localStorage` key `bbcast:appearance`, written only after the user toggles. Missing, invalid, legacy `system` or unreadable values resolve to dark and are never overwritten; system colour-scheme changes are not followed. The stored value is used only for theme rendering, is never sent over the network, and storage failures fall back to in-memory behaviour. Weather readings stay in memory only and are never persisted. The concise resident-facing privacy explanation is available under `O danych`, while technical request, storage and provenance details remain in this README and the [Weather data contract](docs/weather-contract.md).

Key limits:

- One fixed city reference point and one model snapshot: current conditions plus at most six strictly upcoming hourly points (instant temperature, apparent temperature and wind speed; preceding-hour probability, precipitation sum and maximum gusts; mixed-semantics WMO description). No multi-day/daily forecast, polling, service worker, offline mode, persistent weather cache, accounts or cross-tab sharing.
- Modelled output only; not station data, exact precipitation onset/cessation, or mountain-safety advice. Coordinate checks are plausibility bounds, not proof of model location or accuracy.
- Current precipitation is a backward-looking accumulation over the response's `current.interval`, shown together with its period; it is not an intensity, probability or forecast. Ordinary same-day ranges stay compact (`12:15–12:30`), while full-day, cross-midnight or missing-interval cases keep explicit context (`24 godz. przed odczytem`, `23:45–00:00 przed odczytem`, `w poprzednim okresie` plus `Długość okresu nieznana`). A precipitation-family condition and its amount share that one past window; cloud and fog conditions describe the instant, with the period shown only on `Opady`. Hourly probability is the preceding-hour chance of more than 0.1 mm, not intensity or a guarantee; hourly precipitation is a preceding-hour sum and gusts a preceding-hour maximum. Instantaneous wind and maximum gusts are independent measurements with no assumed ordering, and ongoing values are never prorated.
- Rows present interval facts and instant facts as one comparable disclosure row, expanded on demand into two groups. Collapsed ranges abbreviate whole hours (`19–20`) but keep full clock labels for non-aligned times and DST qualifiers; the full range and units remain in the accessible name and expanded details. The outlook uses the nearer-gust priority only when a later precipitation highlight would otherwise miss an immediate gust in the ongoing or next clock hour. Internal missing hourly entries are marked only between selected useful points at exact hourly jumps, naming the missing interval and endpoint values while leaving the following forecast intact. A leading coverage gap names the start of the first covered interval without inventing rows or dry weather; the outlook never bridges gaps. The displayed current timestamp is a model reading time, not the model's issuance time.
- The 30-minute freshness threshold describes the age of the current snapshot, not forecast accuracy or model age. A failed refresh retains the previous snapshot with one notice; a successful response replaces the whole snapshot, including an unavailable forecast.
- The free Open-Meteo API is rate-limited; BBcast honors an exposed valid `Retry-After` and never retries automatically. Provider availability and accuracy are outside BBcast's control. A successful refresh may still return stale source data; its temporary confirmation clears after about four seconds without dismissing stale, failure, partial or retry information.
- Browser verification uses Chromium only. Theme application is verified through the dark root fallback, the pre-React theme attribute and metadata, and rendered palette agreement, not by measuring the first painted frame. The warm light palette is a tuned paper-tone choice with contrast checked for text, warning and focus tokens.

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
| Mutator | Optional read-only mutation-experiment advisor: proposes one realistic fault and checks the evidence; Developer runs the experiment in a disposable copy and Tester independently confirms material results. |
| Reviewer | Independent read-only technical reviewer: examines the complete change, including tests, CI and docs, challenges assumptions and reports blocking findings separately from suggestions. |

The human sets milestones, authorizes publication and makes merge decisions. Deterministic fixtures, controlled clocks, risk-based tests, focused exploratory challenges, targeted mutation evidence and separate independent verification make results traceable to a specific commit. Routine changes stay on the developer–tester–reviewer path; specialists are optional and used only when an uncertainty justifies them. Detailed role triggers, permissions, limits, delegation examples and the optional pinned Hallmark design skill are in [AGENTS.md](AGENTS.md) and [docs/agent-harness.md](docs/agent-harness.md).

## CI and deployment

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs on pull requests targeting `main`, pushes to `main` and manual dispatch. The **Quality checks** job installs reproducibly with `npm ci`, runs `lint`, `typecheck`, `test:unit`, builds with `build:app`, installs Chromium and runs `test:e2e:built`. On `main`, it uploads the tested `dist/` output as the Pages artifact. Pull requests never deploy. A successful `main` run deploys with the official GitHub Pages actions, then runs a bounded `scripts/smoke-check.mjs` check of the page, bundles and favicon without calling the weather API. Actions are pinned to full commit SHAs.

Manual execution requires the workflow on `main` and write access:

```sh
gh workflow run ci.yml --ref main
```

For the first deployment, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**, then protect `main` and add **Quality checks** as a required status check (environment protection for `github-pages` is optional). No repository secrets are required.

## Under the hood

| Path | Purpose |
| --- | --- |
| [src/weather/](src/weather) | Data boundary, WMO condition mapping, location check, formatting, freshness, deterministic outlook, refresh outcome, presentation decisions, weather clock and request lifecycle. |
| [src/App.tsx](src/App.tsx) | Calm mobile-first composition, header, single appearance action and responsive layout. |
| [src/CurrentWeather.tsx](src/CurrentWeather.tsx) | Current-weather panel, shared precipitation window, status/refresh row and retained-data notice. |
| [src/HourlyForecast.tsx](src/HourlyForecast.tsx) | Comparable disclosure rows keyed by absolute endpoint, coverage warning, outlook and safe focus recovery. |
| [src/AboutData.tsx](src/AboutData.tsx) | Concise accessible `O danych` explanation and visible Open-Meteo/CC BY 4.0 attribution. |
| [src/Ridge.tsx](src/Ridge.tsx) | Original decorative Beskid foothill and header ridge marks. |
| [src/appearance.ts](src/appearance.ts) | Dark-first appearance, explicit light/dark storage, safe fallback and single toggle. |
| [src/WeatherIcon.tsx](src/WeatherIcon.tsx) | Original inline SVG weather-icon families. |
| [src/weather/forecastRow.ts](src/weather/forecastRow.ts) | Pure collapsed-row context cues and thresholds. |
| [src/test/](src/test) | Shared deterministic fixtures, HTTP and appearance helpers for Vitest. |
| [e2e/](e2e) | Playwright production-build scenarios and shared support helpers under [e2e/support/](e2e/support). |
| [docs/weather-contract.md](docs/weather-contract.md) | Detailed data validation, time-scope, coverage, outlook and refresh reference. |
| [src/harnessConfig.test.ts](src/harnessConfig.test.ts) | Structural guard for agent configuration invariants. |
| [.github/workflows/ci.yml](.github/workflows/ci.yml) | Quality checks and GitHub Pages deployment. |
| [scripts/smoke-check.mjs](scripts/smoke-check.mjs) | Bounded post-deployment static-asset check. |
| [opencode.jsonc](opencode.jsonc) | Agent roles, models and permissions. |
| [AGENTS.md](AGENTS.md) | Operational workflow, engineering standards and README guidance. |
| [Just Enough](.agents/skills/just-enough/SKILL.md) | Evaluating whether complexity is justified. |
| [Agent harness](docs/agent-harness.md) | Permission model, skills and limitations. |
| [PR template](.github/pull_request_template.md) | Reporting changes, evidence and risks. |

## License

Application code: [MIT](LICENSE). Weather data: Open-Meteo under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
