# Agent harness

OpenCode agent roles are configured in `opencode.jsonc`.

## Permission model

- `permissions` are per-agent tool rules. They can `allow`, `ask` or `deny`.
- `policies` are hard rules evaluated after permissions; a `deny` never prompts and cannot be overridden by permissions or saved approvals.
- `policies` also restrict model providers to `opencode-go`.
- Shell commands run with the host user's authority. Configuration is a set of guardrails, not a sandbox.

Rules are evaluated in order and the last match wins. Global rules load before agent rules, so a broad agent allow such as `shell *` overrides an earlier global `ask`. Put the decisive `ask` rules at the end of the agent's permission list, and put safety rules that must survive overrides in `policies`.

## Roles

- `developer` has broad shell and edit access for daily work. `git push` and `gh pr create` ask for approval, as do `rm -rf`/`rm -fr`, `git reset --hard` and `git clean`. `sudo`, `doas`, `su`, Git `--output` writes, force-push and PR merges are hard-denied.
- `reviewer` is read-only with respect to source, tests, tooling, dependencies and Git state. It can inspect files and Git history, run non-mutating verification commands and use the web, but cannot edit files or use Code Mode.
- `tester` may edit test files and run test plus verification commands, but cannot edit production code, tooling, dependencies or Git state, and cannot use Code Mode.

Subagents may load the `just-enough` skill.

## Independent verification

The tester and reviewer may run the project's verification commands against the developer-prepared environment:

- `npm run lint`
- `npm run typecheck`
- `npm run test:unit`
- `npm run build`
- `npm run test:e2e`
- `npm audit`

The tester can additionally run targeted test commands with arguments. Lint and build permissions are exact: options such as `npm run lint -- --fix` are not allowed. Neither role runs `npm ci`, installs browsers or dependencies, or invokes `npm run dev` or `npm run preview` directly; the preview server started internally by `npm run test:e2e` is part of that verification command. Environment and tooling failures are reported as blockers instead of repaired.

`npm run build` and `npm run test:e2e` may write ignored artifacts such as `dist/`, `test-results/` and `playwright-report/`. They do not authorise changes to tracked files. CI remains the authoritative remote gate, and local results are evidence tied to the reviewed HEAD.

Git inspection rules match bare commands from the repository root; option-before-subcommand forms such as `git -C <path> status` are not allowlisted.

## Push and pull requests

Push and PR creation are approval-gated, not routine:

- Push only the milestone branch, never `main`, and only when the user explicitly requests it.
- Fill `.github/pull_request_template.md` with real content. Show the title and description in the session before creating the PR.
- Create the PR with `gh pr create --base main --head <branch> --title ... --body-file ...`. `gh` uses its own authentication and is not configured in this repository.
- Report the PR URL. Merging remains a human action.

## Limitations

Allowlists are not a security boundary. For example, `git diff` has options with side effects; blocking common `--output` forms is defense in depth, not isolation.

Force-push denies cover the common forms and intentionally catch `--force-with-lease`, but miss combined short flags (`-uf`), force refspecs (`+branch`) and option-before-subcommand forms such as `git -C <path> push --force`. The `gh pr merge` and REST `gh api .../pulls/*/merge*` routes are denied; the latter also catches synchronous and asynchronous merges and read-only merge-state checks. GraphQL mutations and `gh api` ref-update routes are not covered.

`ask` is an approval prompt, not a hard block. Choosing **Allow always** saves a project-scoped `allow` rule and may skip later prompts; choose **Allow once** when every push or PR must be confirmed. Indirection such as scripts, `sh -c` or variable expansion is not reliably recognized.

Each session stores the agent it started with; changing `default_agent` affects new sessions only. Start a new session after changing agent roles.

Use a container, VM or separate user when running untrusted code. If pushes must be impossible by accident, a pre-push hook is stronger than a policy pattern.
