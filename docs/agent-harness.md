# Agent harness

OpenCode agent roles are configured in `opencode.jsonc`; `AGENTS.md` is the operational workflow loaded into primary and child sessions.

## Permission model

- `permissions` are per-agent tool rules. They can `allow`, `ask` or `deny`.
- `policies` are hard rules evaluated after permissions; a `deny` never prompts and cannot be overridden by permissions or saved approvals.
- `policies` also restrict model providers to `opencode-go`.
- Shell commands run with the host user's authority. Configuration is a set of guardrails, not a sandbox.

Rules are evaluated in order and the last match wins. Global rules load before agent rules, so a broad agent allow such as `shell *` overrides an earlier global `ask`. Put the decisive `ask` rules at the end of the agent's permission list, and put safety rules that must survive overrides in `policies`.

A shell pattern ending in ` *` also matches the command without arguments, so `git status *` permits both `git status` and `git status --short`.

## Roles

- `developer` is the default primary agent, technical lead, orchestrator and sole owner of implementation and Git. It has broad shell and edit access. `git push` and `gh pr create` ask for approval, as do `rm -rf`/`rm -fr`, `git reset --hard` and `git clean`. `sudo`, `doas`, `su`, Git `--output` writes, force-push and PR merges are hard-denied. It is the only role that may launch subagents.
- `principal` is an optional, read-only architectural advisor. It can read and search project files, inspect Git history and the environment, use the web and load the Just Enough skill. It has no edit, build, test, install, Git-write, delegation or publication permissions. Consult it selectively for significant architectural decisions; it is not a mandatory stage or approval gate.
- `designer` is an optional, read-only visual and UX advisor configured with `opencode-go/hy4#high`. It can read and search project files, inspect actual screenshots and images through the read tool, inspect local Git history, use the web, and load the Just Enough skill plus the repository-local Hallmark skill when it is installed. It has no edit, build, test, install, Git-write, arbitrary shell, Code Mode or delegation permissions. Consult it selectively for substantial UI work, redesigns, important interaction changes, data visualizations and meaningful hierarchy changes, or reviews of implemented visual work; it is not a mandatory approval gate. Without Hallmark installed it can still review visual work; if a requested operation specifically requires Hallmark, it must report that limitation honestly.
- `reviewer` is read-only with respect to source, tests, tooling, dependencies and Git state. It can inspect files and Git history, run the exact verification commands and use the web, but cannot edit files, run targeted test variants or use Code Mode. It reviews the complete change independently and may question decisions discussed with the principal. It remains a separate fresh session from the tester even when both use the same model.
- `tester` may edit test files (`*.test.*`, `*.spec.*`, `tests/*`) and dedicated test-support paths (`src/test/*`, `e2e/support/*`), and run test plus verification commands, but cannot edit production code, tooling, dependencies or Git state, and cannot use Code Mode. Ordinary counterexamples stay with the tester; prefer strengthening a weak assertion at the lowest useful level over expanding the suite, and verify both the intended failure and a nearby valid case where useful.
- `challenger` is an optional read-only exploratory testing advisor configured with `opencode-go/mimo-v2.6-pro`. Installed OpenCode provider metadata exposes only native reasoning for this model (no selectable effort variants), so the configuration uses the bare model ID. It can read project files with the native read and glob tools and run the minimal local inspection commands, but has no grep tool (OpenCode matches grep permissions on the search expression rather than the path, so grep would bypass the sensitive-file read denies), edits, builds, tests, installs, Git writes, web or skill access, external-directory access, sensitive `.env` access, Code Mode, MCP or delegation. Use it for one focused question when expected behavior or user interpretation may be wrong; it reports evidence or missing evidence and writes no permanent tests or approvals.
- `mutator` is an optional read-only mutation-experiment advisor configured with `opencode-go/deepseek-v4.1-flash#max` (standard Flash, not the Fast endpoint). It has the same narrow project-only read/glob and inspection permissions as the challenger and no test or build execution. It proposes one realistic minimal fault and evaluates the resulting evidence; developer alone runs experiments in a disposable copy. Because it shares the developer's model family, independent tester confirmation matters for material results.

Read-only means the role has no configured edit or Git-write permissions. Shell commands still run with host authority, and allowlists are guardrails rather than a sandbox; see Limitations.

Only the developer may delegate, and only to `principal`, `designer`, `tester`, `reviewer`, `challenger` and `mutator`. The other roles cannot launch subagents. The principal, tester and reviewer may load the `just-enough` skill; the designer may load `just-enough` and, when installed, the repository-local `hallmark` skill. Challenger and mutator have no skill or web permissions. Design tooling remains separate from the deployed application.

The role description is used to choose a subagent; the operational guidance in `AGENTS.md` is loaded into the child session. Delegations should still repeat the short operational reminder relevant to the task.

## Focused exploratory testing and mutation evidence

Use the default developer–tester–reviewer path for routine changes with credible evidence. Use a specialist only for one bounded uncertainty; use the cheapest experiment that answers it and stop when answered. The two specialists may be invoked independently, or together only when the second resolves a distinct open question. Never require sequential specialist approvals or automatic fan-out. Across substantial work, tune effort directionally toward tester carrying most testing work and challenger a small focused exploratory share; ~70–90% / ~10–20% is a workload estimate, not a quota, request count, token target or Go-allowance rule.

### Challenger

Ask one question on the original requirement, fixed base and candidate SHA, with relevant files, constraints and a stopping condition. Pick one technique suited to the risk, not a checklist: for example, separate normally correlated signals, compare a boundary with its valid neighbor, distinguish retrieval time from observation time, or show how a correct value could mislead a person. Consider gaps, midnight, DST, freshness, incomplete fields, responsive labels or misleading green tests only where relevant.

Explore through the contract, fixtures, code, supplied screenshots and observations. If an executable probe is needed, request the smallest specific run from developer or tester through developer. Keep unrelated inputs valid and return: assumption, source, minimal case, expected and observed behavior, user consequence, and evidence or missing evidence. Label the result as a reproduced defect, protection gap, unresolved assumption, no counterexample found or an inconclusive investigation. No finding is a valid outcome; never issue PR approval or write permanent tests.

```text
Use the challenger role for one question at base <base> / candidate <head>.
Requirement: <original contract excerpt>.
Risk: <one uncertain interpretation>.
Files/evidence: <paths or fixture>. Restrictions: read-only; no edits or shell outside the permitted inspection list.
Stopping condition: stop after the smallest discriminating case or when evidence is missing.
Report assumption, source, minimal case, expected/observed, user consequence and evidence or missing evidence.
```

### Mutator

Developer owns every temporary production edit. Mutator proposes an exact minimal diff or edit location, a realistic fault, valid triggering input, observable behavior change, nearby unaffected control, smallest discriminating test command and predicted assertion. It must check whether the fault is equivalent, unreachable, already detected or changes multiple behaviors, and reject a bad experiment before execution. It has no arbitrary execution rights; if it cannot produce a concrete candidate fault, it says so and stops.

Run experiments only in a disposable copy of the exact committed candidate, never the shared checkout: a local `git clone` under `/tmp/opencode/` followed by a copy of `node_modules` (not a symlink, which can write caches into the shared checkout), without a new runner or worktree manager. Do not use `git worktree` (administrative state lives in the shared `.git`) or `git clone --shared` (borrowed objects depend on the shared repository). Record the candidate SHA, fixture, environment, actual test selection and assertion; run the clean baseline first and prove the intended tests executed. Apply one fault only, inspect its diff, and for browser experiments rebuild the mutated production bundle and verify the served build instead of reusing stale `dist/`, servers or Playwright projects. Run the same selection with the same inputs, identify the exact failure or observed behavior change, then remove the experiment, verify restoration and repeat the clean control. Keep the shared checkout clean and experiment results separate from official verification. Serialize builds, Playwright, reports and preview ports; never commit mutants, copy secrets, alter tests to manufacture a kill or weaken permissions.

Give mutator the actual diff, observations and relevant raw result excerpts without a suggested verdict; resume the same specialist session when supported and let it check its prediction and the strongest alternative explanation. Avoid a chain of extra delegations. Use these distinctions consistently:

- **Killed** requires a valid fault and a relevant failing assertion attributable to it, with passing clean controls.
- **Survived the selected checks** requires demonstrated behavior change and passing relevant executed checks; state the exact scope. A focused run cannot establish suite-wide survival.
- **Equivalent or invalid** covers demonstrated equivalence, an unrealistic fault or a broken experiment.
- **Inconclusive** covers missing activation evidence, skipped tests, flaky baselines, unrelated failures, timeouts, stale artifacts or uncertain restoration; never count these as detection or survival.

A survivor reveals a possible protection gap, not by itself a defect in the shipped application. A defect claim requires separate reproduction on clean code. Before acting on a material result, developer checks the evidence and tester independently validates the contract and decisive observation. If a gap is confirmed in scope, strengthen the smallest suitable check and demonstrate clean pass, intended mutant failure and restored pass. Preserve unresolved material risks through handoff and review.

```text
Use the mutator role for one decision-changing experiment at base <base> / candidate <head>.
Behavior: <contract and check> at <file:line>.
Question: would <plausible defect> be detected by <smallest test command>?
Restrictions: read-only proposal; do not edit or run code. Report the exact minimal diff, triggering input, observable change, nearby unaffected control, smallest discriminating command and predicted assertion, or stop if no concrete fault exists.
```

## Harness configuration checks

`src/harnessConfig.test.ts` runs in the existing Vitest suite and parses `opencode.jsonc` with the installed TypeScript JSONC API. It checks stable structure rather than model snapshots or prose: valid JSONC, expected agent modes, default developer ownership, developer-only delegation to the named roles, a final global delegation deny, no non-developer delegation rules, deny-first specialist allowlists without grep, safe inspection shell commands and sensitive-file deny ordering. It includes in-memory rejection cases for unsafe edits, grep or shell grants, delegation, ask rules and misordered or later-re-enabled sensitive-file denies.

This guard is a cheap change detector, not an OpenCode policy evaluator and not proof of runtime enforcement. Validate changed configuration with `opencode debug config` and `opencode debug agents`, then load it in a fresh session and inspect actual session metadata (agent, provider, model and variant where exposed) plus safe allowed/denied capability probes. Do not claim static checks prove runtime behavior.

## Skills

The repository-local [Just Enough](../.agents/skills/just-enough/SKILL.md) skill is tracked in the repository and discovered by OpenCode from `.agents/skills/`; no global skill installation is required.

[Hallmark](https://github.com/nutlope/hallmark/tree/04977e15f3dfd6ee4b74c887dac3eb52665d6c92/skills/hallmark) 2.0.0 is an optional design skill for substantial visual work. It is not tracked in this repository. Install it into the ignored repository-local directory `.agents/skills/hallmark/` with `npm run setup:hallmark`. The setup script uses Git partial and sparse checkout at the pinned full commit `04977e15f3dfd6ee4b74c887dac3eb52665d6c92`, verifies the complete upstream `skills/hallmark` tree digest, and atomically moves the verified directory into place. It does not run upstream scripts, modify global configuration or install anything globally. The upstream MIT license is preserved at `.agents/skills/hallmark/LICENSE` inside the installed directory. Repeated setup is a no-op when the pinned tree is already installed and aborts without changing anything if the target exists with local modifications or a different tree. It is never run by `npm ci`, normal builds, tests, CI or deployment, and the application works normally without Hallmark installed. If Hallmark is absent, the designer remains usable for visual work that does not require it and reports any missing Hallmark capability honestly.

Hallmark's installed scripts are design tooling only and never part of the application bundle. `sloplint.mjs` and `theme.mjs` have no dependencies; `capture.mjs` and the render tier require Puppeteer and Chrome/Chromium, and `imagegen.mjs` uses a paid external service and is not used here. Upstream's own `install.mjs` is not used because it targets global harness directories rather than this repository.

To update Hallmark:

1. Inspect the desired upstream commit, its changelog, license and scripts before running anything.
2. Move or remove the existing `.agents/skills/hallmark/` directory so setup will not risk local changes, and update the revision and version in `scripts/setup-hallmark.mjs`.
3. Run `npm run setup:hallmark`. If the extracted tree digest differs from the pinned digest, the command reports both digests and installs nothing; confirm the new upstream tree, update the digest in the script, and run the command again.
4. Update this section and any README references, then run `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run build` and `npm run test:e2e`.

## Local inspection

The `principal`, `designer`, `tester`, `reviewer`, `challenger` and `mutator` may run these commands from the repository root:

- `pwd`
- `ls` and common listing options
- `node --version`
- `npm --version`
- `git status`
- `git diff`
- `git log`
- `git show`
- `git rev-parse`
- `git merge-base`
- `git branch --show-current`
- `git ls-files`

Use native read, glob and grep tools for file inspection where available. Inspect a change with commands such as `git diff <base>..<head>`, `git diff <base> <head> -- <path>` and `git show <sha>:<path>`. Pipelines and option-before-subcommand forms such as `git -C <path> status` are rejected; use the repository root instead. A chained command is evaluated segment by segment, so every segment must be individually allowlisted; chaining does not grant extra capability, and one command per call is preferred. A rejected form does not mean the capability is unavailable: try an explicitly permitted simpler command or native tool, and report the precise limitation if none exists.

`challenger` and `mutator` have the same local inspection commands but no web, skill, external-directory or verification-command permissions. They also have no grep tool: OpenCode evaluates grep permission rules against the requested search expression, not the search path, so grep cannot be constrained by the `.env` read denies. If broad search is needed, ask developer for a targeted excerpt or listing. Developer supplies any external context or a concise diff; their project `read` access can still read screenshots or fixtures placed in an ignored project-local directory. They have no `ask` external-directory fallback, unlike the older read-only roles; leave that asymmetry intentional unless a concrete need justifies widening it.

## Independent verification

The tester and reviewer may run the project's verification commands against the developer-prepared environment:

- `npm run lint`
- `npm run typecheck`
- `npm run test:unit`
- `npm run build`
- `npm run build:app`
- `npm run test:e2e`
- `npm run test:e2e:built`
- `npm audit`

The tester can additionally run targeted test commands with arguments. The reviewer runs the exact commands only; targeted test execution and test edits remain the tester's responsibility. Lint and build permissions are exact: options such as `npm run lint -- --fix` and `npm run build -- ...` are not allowed. Neither role runs `npm ci`, installs browsers or dependencies, or invokes `npm run dev` or `npm run preview` directly; the preview server started internally by `npm run test:e2e` and `npm run test:e2e:built` is part of those commands. Tester and reviewer remain separate sessions and responsibilities even when configured with the same model; challenger and mutator do not run verification commands, and their evidence stays separate from official checks.

`npm run test:e2e` builds first and then runs Playwright; `npm run test:e2e:built` uses the existing `dist/` build. The build and E2E commands may write ignored artifacts such as `dist/`, `test-results/` and `playwright-report/`. They do not authorise changes to tracked files. Coordinate builds and Playwright runs to avoid concurrent writes to shared artifacts or the preview port; read-only work can proceed concurrently. CI remains the authoritative remote gate, and local results are evidence tied to the reviewed HEAD. `AGENTS.md` defines when earlier evidence can be reused.

## Push and pull requests

Push and PR creation are approval-gated, not routine:

- Push only the milestone branch, never `main`, and only when the user explicitly requests it.
- Fill `.github/pull_request_template.md` with real content. Show the title and description in the session before creating the PR.
- Create the PR with `gh pr create --base main --head <branch> --title ... --body-file ...`. `gh` uses its own authentication and is not configured in this repository.
- Report the PR URL. Merging remains a human action.

## Limitations

Allowlists are not a security boundary. For example, `git diff` has options with side effects; blocking common `--output` forms is defense in depth, not isolation. Shell redirection, command substitution, scripts, `sh -c` and variable expansion are not reliably recognized, so an allowlisted command can still write a file or execute other code. Prefer native tools and narrow commands.

Force-push denies cover the common forms and intentionally catch `--force-with-lease`, but miss combined short flags (`-uf`), force refspecs (`+branch`) and option-before-subcommand forms such as `git -C <path> push --force`. The `gh pr merge` and REST `gh api .../pulls/*/merge*` routes are denied; the latter also catches synchronous and asynchronous merges and read-only merge-state checks. GraphQL mutations and `gh api` ref-update routes are not covered.

`ask` is an approval prompt, not a hard block. Choosing **Allow always** saves a project-scoped `allow` rule and may skip later prompts; choose **Allow once** when every push or PR must be confirmed.

The static harness guard in `src/harnessConfig.test.ts` checks configuration structure only. It does not execute OpenCode's rule matcher and cannot prove runtime enforcement, model resolution or fresh-session behavior; use OpenCode tooling and observed session metadata for those claims.

OpenCode's `grep` permission resource is the requested regular expression, not the search path. A `read` deny for `.env` files therefore does not block grep content from them, which is why challenger and mutator have no grep tool. The older read-only roles retain their existing grep permission to keep this change scoped; do not assume a broad `grep *` allow is a path-sensitive control.

Mutation experiments in a disposable clone are isolated from the shared checkout only by the developer's procedure. They share the host, network, dependencies and environment; use the host/user boundary when stronger isolation is needed. Mutator shares developer's model family and can share its blind spots; it adds procedure and a separate context, not model diversity. Challenger is the independent exploratory check across a different model family.

Each session stores the agent it started with; changing `default_agent` or agent roles, permissions and model settings affects new sessions only. Start a fresh session after changing agent configuration and verify its observed metadata before relying on it. Never silently substitute an unsupported model variant; for example `opencode-go/mimo-v2.6-pro` exposes native reasoning only and must stay bare.

Use a container, VM or separate user when running untrusted code. If pushes must be impossible by accident, a pre-push hook is stronger than a policy pattern.
