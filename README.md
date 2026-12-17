# BBcast

**Live app:** <https://janmrow.github.io/bbcast/>

BBcast is a small Polish-language weather app for people in Bielsko-Biała deciding when to leave home. It shows one validated Open-Meteo model snapshot: how cold it feels now, what the recent and current conditions are, and up to six upcoming hourly intervals so nearby hours can be compared without remembering numbers as you scroll.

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

- **Current reading:** city, source time (`Stan na …`), model origin (`Dane modelowe Open-Meteo`), current temperature, apparent temperature and wind, plus one plain-Polish WMO condition and a backward-looking precipitation sum over the validated provider interval. For precipitation conditions, one shared label makes the recent period visible for both the condition and amount, such as `12:30–12:45 przed odczytem · Słaby deszcz · 0,2 mm`; a missing amount keeps the period and condition visible with `Brak danych`, and an unknown interval is shown explicitly as `w poprzednim okresie` and `Długość okresu nieznana`. Cloud and fog conditions stay instant, with the period shown only on their separate `Opady` fact; a past accumulation is never presented as current rainfall. Fresh, stale and partial states stay scoped to the current reading; warnings are more prominent than the routine fresh status.
- **Next hours:** each upcoming point is shown as two clearly labelled groups: `W podanym przedziale` (`12:00–13:00` for precipitation chance, sum, maximum gusts and precipitation-family conditions) and `O wskazanej godzinie` (`O 13:00` for temperature, apparent temperature, wind and instantaneous cloud/fog conditions). On narrow screens both bands use stable label-above-value columns with values aligned across each band, fewer columns as text grows, stronger boundaries between hours and one visible `w trakcie · cała godzina` ongoing qualifier; values always describe the full displayed hour. A leading coverage gap such as `Brak prognozy godzinowej do 13:00.` appears before any outlook summary, and internal missing hours are marked without synthetic rows, naming the missing interval and endpoints (for example `Brak danych za 13:00–14:00 i na godz. 14:00`). The deterministic outlook remains a short factual summary from the same snapshot and clock, surfacing a nearer significant gust before a later precipitation highlight when it affects the immediate decision.
- **Everyday trust:** manual refresh with quiet feedback and one retained-data notice on failure, absolute `Retry-After` deadlines, independent current-reading freshness, missing fields shown locally as `Brak danych`, one scoped forecast empty state, light/dark/system appearance persisted only in `localStorage`, semantic HTML, keyboard access, reduced-motion handling and reflow-safe layouts including enlarged text. The deeper validation, time-scope, coverage and outlook rules are in [Weather data contract](docs/weather-contract.md).

## Weather data

BBcast makes one external request directly from the browser to Open-Meteo for central Bielsko-Biała (49.82° N, 19.04° E; 49.82, 19.04). The provider may select the nearest weather-model grid point, so returned coordinates can differ slightly. Data are model output for the city reference point, not a measurement from a local station, and mountain-weather accuracy is not guaranteed.

The request parameters, units, validation boundaries, time-window semantics, coverage rules and refresh/failure contracts are documented in [Weather data contract](docs/weather-contract.md). Attribution: [Open-Meteo](https://open-meteo.com/), data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Open-Meteo documentation: <https://open-meteo.com/en/docs>; terms and privacy: <https://open-meteo.com/en/terms>.

Fetching directly from the browser is the smallest viable design: no backend, secrets or shared infrastructure. The trade-off is that each page makes its own request and is subject to Open-Meteo's per-IP rate limits; moving retrieval behind a service later would not require redesigning the presentation layer.

## Testing

- **Vitest** runs pure weather-domain tests in Node and React/DOM integration tests in jsdom. It covers the complete WMO mapping, request/response validation and isolated field degradation, time formatting and Warsaw DST/midnight cases, strictly upcoming-point selection, leading coverage starts, the deterministic outlook rules, refresh/freshness/feedback lifecycle and appearance preference, plus the current-reading grouping and interval/instant forecast associations.
- **Playwright** runs the production build at `/bbcast/` and intercepts only the weather API. The desktop project covers current reading, interval-first forecast groups, aligned comparisons, coverage warnings clearing at exact clock boundaries, missing values, refresh/failure/retry behaviour, focus and scroll stability, themes, the focused fixture scenarios and enlarged-text reflow. A focused mobile project adds coarse-pointer touch, a non-Warsaw browser timezone and narrow-viewport checks. Shared deterministic fixtures and support helpers live under [src/test/](src/test) and [e2e/support/](e2e/support).
- **Harness guard** `src/harnessConfig.test.ts` runs in the same Vitest suite and parses `opencode.jsonc` with the installed TypeScript JSONC API to catch structural permission and delegation regressions. It is a cheap change detector, not proof of runtime enforcement; fresh OpenCode sessions validate actual behavior.

Automated tests check that BBcast represents the source contract and state transitions correctly; they cannot establish the accuracy of the meteorological model or replace live browser verification on every platform. Browser tests use Chromium only.

## Privacy and limitations

BBcast has no accounts, cookies, advertising, analytics or browser geolocation. The only external application request is the weather request to Open-Meteo, sent without credentials; its response is not rendered as HTML. Direct browser requests expose ordinary connection metadata to Open-Meteo, including IP address, browser information and requested coordinates. Open-Meteo acts as an independent data controller and states that webserver logs are kept for up to 90 days. This design provides no anonymity or absolute security guarantee.

The only value stored in the browser is the optional appearance preference (`system`, `light` or `dark`) under the `localStorage` key `bbcast:appearance`. It is used only for theme rendering, is never sent over the network, and storage failures fall back to in-memory behaviour. Weather readings stay in memory only and are never persisted. System appearance reads `prefers-color-scheme` without storing a resolved theme.

Key limits:

- One fixed city reference point and one model snapshot: current conditions plus at most six strictly upcoming hourly points (instant temperature, apparent temperature and wind speed; preceding-hour probability, precipitation sum and maximum gusts; mixed-semantics WMO description). No multi-day/daily forecast, polling, service worker, offline mode, persistent weather cache, accounts or cross-tab sharing.
- Modelled output only; not station data, exact precipitation onset/cessation, or mountain-safety advice. Coordinate checks are plausibility bounds, not proof of model location or accuracy.
- Current precipitation is a backward-looking accumulation over the response's `current.interval`, shown together with its period; it is not an intensity, probability or forecast. A missing interval is explicitly `Długość okresu nieznana`. Hourly probability is the preceding-hour chance of more than 0.1 mm, not intensity or a guarantee; hourly precipitation is a preceding-hour sum and gusts a preceding-hour maximum. Instantaneous wind and maximum gusts are independent measurements with no assumed ordering, and ongoing values are never prorated.
- Rows group interval values separately from instant values, with label-above-value bands on narrow screens and an aligned desktop ledger; the outlook uses the nearer-gust priority only when a later precipitation highlight would otherwise miss an immediate gust in the ongoing or next clock hour. Internal missing hourly entries are marked only between selected useful points at exact hourly jumps, naming the missing interval and endpoint values while leaving the following forecast intact. A leading coverage gap names the start of the first covered interval without inventing rows or dry weather; the outlook never bridges gaps. The displayed current timestamp is a model reading time, not the model's issuance time.
- The 30-minute freshness threshold describes the age of the current snapshot, not forecast accuracy or model age. A failed refresh retains the previous snapshot with one notice; a successful response replaces the whole snapshot, including an unavailable forecast.
- The free Open-Meteo API is rate-limited; BBcast honors an exposed valid `Retry-After` and never retries automatically. Provider availability and accuracy are outside BBcast's control.
- Browser verification uses Chromium only. Theme application is verified through the theme attribute and metadata before application content renders and through rendered palette agreement, not by measuring the first painted frame.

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
| [src/App.tsx](src/App.tsx) | User interface composition, grouped current reading and Polish copy. |
| [src/HourlyForecast.tsx](src/HourlyForecast.tsx) | Responsive interval-first hourly ledger with coverage warning and accessible associations. |
| [src/appearance.ts](src/appearance.ts) | Appearance preference, safe local storage and system colour-scheme handling. |
| [src/WeatherIcon.tsx](src/WeatherIcon.tsx) | Original inline SVG weather-icon families. |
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
