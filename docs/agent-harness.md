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
- `reviewer` is read-only with respect to source, tests, tooling, dependencies and Git state. It can inspect files and Git history, run the exact verification commands and use the web, but cannot edit files, run targeted test variants or use Code Mode. It reviews the complete change independently and may question decisions discussed with the principal.
- `tester` may edit test files (`*.test.*`, `*.spec.*`, `tests/*`) and dedicated test-support paths (`src/test/*`, `e2e/support/*`), and run test plus verification commands, but cannot edit production code, tooling, dependencies or Git state, and cannot use Code Mode.

Read-only means the role has no configured edit or Git-write permissions. Shell commands still run with host authority, and allowlists are guardrails rather than a sandbox; see Limitations.

Only the developer may delegate, and only to `principal`, `designer`, `tester` and `reviewer`. The other roles cannot launch subagents. The principal, tester and reviewer may load the `just-enough` skill; the designer may load `just-enough` and, when installed, the repository-local `hallmark` skill. Design tooling remains separate from the deployed application.

The role description is used to choose a subagent; the operational guidance in `AGENTS.md` is loaded into the child session. Delegations should still repeat the short operational reminder relevant to the task.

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

The `principal`, `designer`, `tester` and `reviewer` may run these commands from the repository root:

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

Use native read, glob and grep tools for file inspection. Inspect a change with commands such as `git diff <base>..<head>`, `git diff <base> <head> -- <path>` and `git show <sha>:<path>`. Pipelines and option-before-subcommand forms such as `git -C <path> status` are rejected; use the repository root instead. A chained command is evaluated segment by segment, so every segment must be individually allowlisted; chaining does not grant extra capability, and one command per call is preferred. A rejected form does not mean the capability is unavailable: try an explicitly permitted simpler command or native tool, and report the precise limitation if none exists.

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

The tester can additionally run targeted test commands with arguments. The reviewer runs the exact commands only; targeted test execution and test edits remain the tester's responsibility. Lint and build permissions are exact: options such as `npm run lint -- --fix` and `npm run build -- ...` are not allowed. Neither role runs `npm ci`, installs browsers or dependencies, or invokes `npm run dev` or `npm run preview` directly; the preview server started internally by `npm run test:e2e` and `npm run test:e2e:built` is part of those commands.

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

Each session stores the agent it started with; changing `default_agent` affects new sessions only. Start a new session after changing agent roles or permissions, and do not assume a freshly added subagent or permission is active in an existing session until the configuration has been reloaded and the role has been verified.

Use a container, VM or separate user when running untrusted code. If pushes must be impossible by accident, a pre-push hook is stronger than a policy pattern.
