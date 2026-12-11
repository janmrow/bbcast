# BBcast

A small weather app for Bielsko-Biała, built as an exploration of high-quality software engineering with AI agents.

BBcast shows the current model-based air temperature from [Open-Meteo](https://open-meteo.com/), the time the value applies to, and whether that value is still fresh. The interface is in Polish; code, tests and documentation are in English.

Production target: <https://janmrow.github.io/bbcast/>

The scope is deliberately narrow: one fixed location, one current temperature and manual refresh. It is not a weather platform, a local station measurement or a mountain-safety assessment.

## What it delivers

- Current 2 m air temperature in Celsius.
- The source timestamp shown in the Europe/Warsaw time zone, independent of the browser's time zone.
- Loading, unavailable-data, failure, retained-data and stale-data states.
- Manual refresh and retry, with one active request at a time and a 10-second timeout.
- A visible distinction between fresh data and data older than 30 minutes.
- Clear attribution to Open-Meteo and the CC BY 4.0 data licence.
- Responsive, semantic markup for mobile and desktop, keyboard access and accessible status messages.

There is no polling, persistent cache, service worker, account, analytics or backend.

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

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite development server. |
| `npm run lint` | ESLint over source, tests, configs and scripts. |
| `npm run typecheck` | Strict TypeScript checking without emitting files. |
| `npm run test:unit` | Vitest unit and integration tests, non-watch mode. |
| `npm run test:e2e` | Build the production bundle and run Playwright against it. |
| `npm run build` | Type-check and build to `dist/`. |
| `npm run preview` | Serve the built production bundle locally. |
| `npm run smoke -- <url>` | Check a deployed page and its static assets. |

`test:e2e` builds the same production output used in CI and serves it through Vite preview at the `/bbcast/` base path. The desktop and mobile Chromium projects intercept weather requests, so tests never call the live API.

## Weather data

The only application-initiated external data request goes directly from the browser to:

```text
https://api.open-meteo.com/v1/forecast
  ?latitude=49.82
  &longitude=19.04
  &current=temperature_2m
  &temperature_unit=celsius
  &timeformat=unixtime
  &timezone=Europe%2FWarsaw
```

The fixed reference point, 49.82 N / 19.04 E, is central Bielsko-Biała. Open-Meteo may answer with the nearest weather-model grid point, so its returned coordinates can differ slightly; that is expected and is not treated as an error.

Source documentation: <https://open-meteo.com/en/docs>. Terms and privacy: <https://open-meteo.com/en/terms>.

### Data flow and integrity

```text
Open-Meteo JSON
  -> boundary validation (src/weather/parse.ts)
  -> WeatherReading
  -> request lifecycle (src/weather/useWeather.ts)
  -> presentation and formatting
```

The external response is untrusted input. Before any value reaches the interface, the application verifies that:

- the required response structure exists;
- `current.temperature_2m` is a finite number, not a string or null;
- `current_units.temperature_2m` is exactly `°C`;
- `current.time` is integer Unix seconds, not milliseconds;
- the timestamp is representable and not materially in the future (a 10-minute clock-skew allowance).

Missing, invalid or unexpected values are rejected, never coerced or defaulted. Formatting preserves the source numeric value and its precision.

The source timestamp is kept separate from fetch time. It is formatted explicitly in `Europe/Warsaw`, including summer and winter offsets and daylight-saving transitions. Freshness is calculated from the source timestamp, not from when the response arrived. Data older than 30 minutes is marked stale; the indication updates while the page stays open without another request.

After a failed refresh, the last successfully validated reading remains visible with its original timestamp and a clear failure notice. If no valid reading exists, the app reports that data is unavailable instead of inventing a value.

### Architecture note: direct browser fetch

Fetching directly from the browser is the smallest viable design for this milestone. It avoids a backend, secrets and shared infrastructure. The trade-off is that requests are not shared across users, so each page load makes its own request and can be subject to Open-Meteo's per-IP rate limits. If request volume or response sharing becomes important, the retrieval layer can move without redesigning the presentation layer.

## Testing

Data integrity is the highest testing priority. Automated tests show that BBcast represents the source contract correctly; they cannot establish the accuracy of the meteorological model itself.

- **Vitest** covers response validation, numeric edge cases, units, Unix seconds versus milliseconds, future timestamps, formatting in Europe/Warsaw, daylight-saving transitions, freshness boundaries, Retry-After parsing, request construction, network/HTTP/invalid-JSON failures, timeouts and retained data.
- **Playwright** runs the production build at `/bbcast/` in desktop and mobile Chromium. It intercepts only the weather API and exercises the real parser, state transitions and rendering. Scenarios include loading, success, invalid and future data, retry, failed refresh with retained data, stale transitions, no polling, serialized repeated refresh interactions, responsive width, keyboard access and an assertion that no external host besides Open-Meteo is contacted.

Time-dependent tests use controlled clocks rather than arbitrary sleeps. CI never needs the live weather provider.

The test-only additions are React Testing Library for component integration, `user-event` for realistic interactions, `jest-dom` matchers, jsdom as the DOM environment and the React Hooks ESLint plugin. All are development dependencies; the shipped application has only React and React DOM at runtime.

## CI and deployment

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs automatically on pull requests targeting `main` and on pushes to `main`, and it can be started manually with `workflow_dispatch`.

The **Quality checks** job:

1. Installs dependencies reproducibly with `npm ci`.
2. Runs ESLint, TypeScript checking and Vitest.
3. Builds the production bundle.
4. Installs Chromium and runs Playwright against that production build.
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

Direct browser requests expose ordinary connection metadata to Open-Meteo, including the user's IP address, browser information and requested coordinates. Open-Meteo acts as an independent data controller and its privacy notice states that webserver logs are retained for up to 90 days. This design does not provide anonymity, and no absolute privacy or security guarantee is claimed.

Current limitations:

- Only one current model value for one fixed city reference point.
- The value is not a local station measurement and must not be used as a mountain-weather safety assessment.
- Forecast accuracy and availability belong to Open-Meteo; BBcast only validates and presents the response.
- No automatic refresh, offline mode, persistent cache or request sharing across tabs.
- The 30-minute freshness threshold describes the age of the displayed value, not the age or accuracy of the underlying model.
- The free API is for non-commercial use and is rate-limited. BBcast handles HTTP 429 and honours a valid `Retry-After` value, but cannot guarantee provider availability.
- Browser testing uses Chromium only.

## Keep it simple

Build what is needed today. Deliver small, working increments. Add complexity only when it brings meaningful value.

The project follows **KISS**, **YAGNI** and the [Just Enough](https://github.com/janmrow/just-enough) approach. Simplicity applies not only to application code, but also to tests, architecture, tooling and the development process itself.

## Working with agents

The project uses [OpenCode](https://opencode.ai/) with three specialized agents.

| Agent | Responsibility |
| --- | --- |
| Developer | Plans, implements, coordinates and integrates changes. Owns Git operations, documentation and the final handoff. |
| Tester | Designs and runs independent tests. Can edit test files, but not production code, tooling or Git state. |
| Reviewer | Examines the complete change, including tests, CI and documentation, without editing files. |

This follows the **Orchestrator–Worker** pattern: one agent coordinates the work while others provide specialized, independent perspectives.

Separating responsibilities reduces the risk of an agent validating its own mistakes.

## How it works

**Requirements → Plan → Build → Test → Review → Verify → Human approval**

When testing or review reveals a problem, the developer fixes it and the affected checks are repeated.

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

## When is a change ready?

A milestone is ready for a pull request when:

- Acceptance criteria are met.
- Required checks pass.
- Independent testing and review cover the final commit.
- No blocking findings remain.
- Changes are committed and the working tree is clean.
- Documentation reflects actual behavior, and the README has been assessed for reader value.
- A PR title and description summarize the change and its evidence.

Missing evidence is a reason to report a blocker, not to assume success.

## Try the workflow

Clone the repository and start a new OpenCode session in the project directory:

```sh
git clone https://github.com/janmrow/bbcast.git
cd bbcast
opencode
```

The configuration requires access to OpenCode Go. The developer is the default agent and coordinates the other roles.

Describe a small milestone, for example:

> Display the current temperature for Bielsko-Biała.
>
> - Show the temperature in Celsius.
> - Handle unavailable weather data without inventing values.
> - Keep the interface simple.

The agent workflow is defined in [AGENTS.md](AGENTS.md).

Pushing the branch and opening a pull request require an explicit request. Choose **Allow once** when approving these operations to retain confirmation for future actions. Merging remains a human responsibility.

## Guardrails, not guarantees

Agent permissions follow the **principle of least privilege** where practical.

Restricted roles, independent review and approval prompts reduce risk, but they do not guarantee correctness or provide full system isolation.

The workflow defines quality expectations. Its effectiveness must be demonstrated through actual development work.

## Under the hood

AGENTS.md is the operational source of truth for agents; this README is the human-oriented overview.

| Path | Purpose |
| --- | --- |
| [`src/weather/`](src/weather) | Data boundary, formatting, freshness and request lifecycle. |
| [`src/App.tsx`](src/App.tsx) | User interface and Polish copy. |
| [`e2e/`](e2e) | Playwright production-build scenarios. |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Quality checks and GitHub Pages deployment. |
| [`scripts/smoke-check.mjs`](scripts/smoke-check.mjs) | Bounded post-deployment static-asset check. |
| [opencode.jsonc](opencode.jsonc) | Agent roles, models and permissions. |
| [AGENTS.md](AGENTS.md) | Development workflow, engineering standards and README guidance. |
| [Just Enough](.agents/skills/just-enough/SKILL.md) | Evaluating whether complexity is justified. |
| [Agent harness](docs/agent-harness.md) | Permission model and its limitations. |
| [PR template](.github/pull_request_template.md) | Reporting changes, evidence and risks. |

## License

Application code: [MIT](LICENSE). Weather data: Open-Meteo under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
