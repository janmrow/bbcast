# Agent harness

OpenCode agent roles are configured in `opencode.jsonc`.

## Permission model

- `permissions` are per-agent tool rules. They can `allow`, `ask` or `deny`.
- `policies` are hard denies. They never prompt and cannot be overridden by agent permissions.
- Shell commands run with the host user's authority. Configuration is a set of guardrails, not a sandbox.

Rules are evaluated in order and the last match wins. A broad later rule such as `shell * allow` overrides an earlier, more specific rule from another configuration source. Put safety rules that must survive agent-level overrides in `policies`.

## Roles

- `developer` has broad shell and edit access for daily work. Destructive Git commands ask for approval, while `sudo`, `su`, literal `git push` and Git `--output` writes are hard-denied.
- `reviewer` is read-only. It can inspect files and Git history but cannot edit files or use Code Mode.
- `tester` may edit tests and run test commands, but cannot edit production code or use Code Mode.

Subagents may load the `just-enough` skill.

## Limitations

Allowlists are not a security boundary. For example, `git diff` has options with side effects; blocking common `--output` forms is defense in depth, not isolation.

Use a container, VM or separate user when running untrusted code. If pushes must be impossible by accident, a pre-push hook is stronger than a policy pattern.
