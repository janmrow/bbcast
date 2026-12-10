# Agent harness

OpenCode agent roles are configured in `opencode.jsonc`.

## Permission model

- `permissions` are per-agent tool rules. They can `allow`, `ask` or `deny`.
- `policies` are hard denies. They never prompt and cannot be overridden by permissions or saved approvals.
- Shell commands run with the host user's authority. Configuration is a set of guardrails, not a sandbox.

Rules are evaluated in order and the last match wins. Global rules load before agent rules, so a broad agent allow such as `shell *` overrides an earlier global `ask`. Put the decisive `ask` rules at the end of the agent's permission list, and put safety rules that must survive overrides in `policies`.

## Roles

- `developer` has broad shell and edit access for daily work. `git push` and `gh pr create` ask for approval; destructive Git commands ask as well. `sudo`, `su`, Git `--output` writes, force-push and `gh pr merge` are hard-denied.
- `reviewer` is read-only. It can inspect files and Git history but cannot edit files or use Code Mode.
- `tester` may edit tests and run test commands, but cannot edit production code or use Code Mode.

Subagents may load the `just-enough` skill.

## Push and pull requests

Push and PR creation are approval-gated, not routine:

- Push only the milestone branch, never `main`, and only when the user explicitly requests it.
- Fill `.github/pull_request_template.md` with real content. Show the title and description in the session before creating the PR.
- Create the PR with `gh pr create --base main --head <branch> --title ... --body-file ...`. `gh` uses its own authentication and is not configured in this repository.
- Report the PR URL. Merging remains a human action.

## Limitations

Allowlists are not a security boundary. For example, `git diff` has options with side effects; blocking common `--output` forms is defense in depth, not isolation. Force-push deny patterns miss variants such as combined short flags (`-uf`) and force refspecs (`+branch`).

`ask` is an approval prompt, not a hard block. Choosing **Allow always** saves a project-scoped `allow` rule and may skip later prompts; choose **Allow once** when every push or PR must be confirmed. Indirection such as scripts, `sh -c` or variable expansion is not reliably recognized.

Each session stores the agent it started with; changing `default_agent` affects new sessions only. Start a new session after changing agent roles.

Use a container, VM or separate user when running untrusted code. If pushes must be impossible by accident, a pre-push hook is stronger than a policy pattern.
