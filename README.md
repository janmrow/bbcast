# BBcast

A little weather app with a focus on software quality.

This project explores how to build a simple, useful application with AI agents while keeping the code understandable, the development process reliable, and quality a shared responsibility.

The agent workflow is in place. The weather application itself is yet to be built.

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

| File | Purpose |
| --- | --- |
| [opencode.jsonc](opencode.jsonc) | Agent roles, models and permissions |
| [AGENTS.md](AGENTS.md) | Development workflow, engineering standards and README guidance |
| [Just Enough](.agents/skills/just-enough/SKILL.md) | Evaluating whether complexity is justified |
| [Agent harness](docs/agent-harness.md) | Permission model and its limitations |
| [PR template](.github/pull_request_template.md) | Reporting changes, evidence and risks |

## License

[MIT](LICENSE).
