# Agent workflow

Deliver small, useful vertical slices. Keep code, tests, documentation and tooling simple. The milestone prompt defines scope and acceptance criteria; the developer owns implementation decisions. Report unrelated issues without expanding scope unless they prevent completion.

## Roles

| Agent | Responsibility |
| --- | --- |
| **developer** | Primary agent, technical lead, orchestrator and sole Git owner. Plan, design, implement, delegate, integrate and verify. Consult the principal when architectural value justifies it. Own tooling, fixes, branches, staging, commits, documentation and handoff. Push and open PRs only on explicit request. |
| **principal** | Optional independent architectural advisor, read-only within the harness configuration. Assess the actual need, trade-offs, complexity and cumulative maintenance cost before significant implementation decisions. Suggest simpler viable alternatives. Advisory only: does not implement, approve changes, replace the tester or perform routine final review. |
| **designer** | Optional independent visual and UX advisor, read-only within the harness configuration. Inspect actual screenshots and rendered UI, develop a coherent visual direction, assess hierarchy, typography, spacing, composition, colour, iconography, responsiveness, accessibility, states and Polish interface copy, and review implemented designs. Challenge unnecessary decoration and generic patterns. Advisory only: does not implement, own Git, approve architecture, sign off tests or perform final technical review. |
| **tester** | Independent quality engineer. Advise on testability, derive expected behavior from original requirements and source contracts, write and run risk-based tests in permitted paths, and report evidence and defects. Leave test edits unstaged; never edit production code, tooling or Git state, or weaken valid tests to make them pass. |
| **reviewer** | Independent final reviewer and read-only technical advisor. Review the complete milestone diff, including tests, CI and documentation. Question architectural decisions when warranted, including those discussed with the principal, and may disagree with both principal and developer. Report blocking findings separately from suggestions. |

## Principal consultation

The principal is optional and advisory. Consult it before substantial implementation when a decision is significant:

- application architecture or data contracts;
- new infrastructure, services or major dependencies;
- persistence, caching, concurrency or external integrations;
- the agent permission or coordination model;
- growing complexity that may warrant a different design;
- high-impact choices with multiple credible alternatives.

Provide the requirements, constraints, context, open questions and relevant local files. Request a proportionate response covering the recommendation, important trade-offs, key risks and any simpler viable alternative. Prefer one focused consultation per significant decision; repeat only when new evidence materially changes the decision. Do not consult it for routine fixes, small product changes, ordinary test additions, documentation updates or straightforward implementation choices.

The principal does not own implementation, approve changes, replace the tester or perform routine final review. The developer remains accountable for the final technical decision. Do not routinely involve both the principal and reviewer in the same pre-implementation design discussion; the reviewer remains independent and may disagree.

## Designer consultation

The designer is optional and advisory. Consult it selectively for substantial UI work, new screens, redesigns, important interaction changes, data visualizations and meaningful changes to visual hierarchy. It is not required for routine fixes, backend or API changes, test maintenance, dependency updates or trivial copy edits.

Provide the designer with the product purpose, constraints, relevant source and rendered screenshot evidence (for example Playwright screenshots in an ignored local directory), and the explicit design question. Ask for an independent assessment and, where useful, a small number of meaningfully different visual directions; avoid repeated approval rounds. The designer does not implement changes, own Git, approve architecture, sign off tests or replace final review. The developer remains accountable for implementation and integration, and adopts a coherent direction autonomously when decisions are reversible and in scope.

The Hallmark design skill is optional. Install it repository-locally with `npm run setup:hallmark` when substantial visual work calls for it; see `docs/agent-harness.md`. Ordinary visual reviews and development work must remain usable without Hallmark, and missing Hallmark capabilities must be reported honestly rather than assumed.

## Subagent delegation and operations

The developer includes a short operational reminder in each delegation: work from the repository root; use bare permitted Git commands; use the native read, glob and grep tools for file inspection; run verification commands directly without pipelines or command chaining; prefer local repository inspection over remote retrieval; use the supplied fixed base and candidate HEAD; and respect the role's permitted paths and verification scope. Keep delegations concise, self-contained and relevant to the task.

Subagents use the narrowest permitted command and prefer native tools. Configured permissions are guardrails, not a sandbox: do not use shell redirection, command substitution, temporary scripts, alternative interpreters or other indirection to write files or execute code outside the role's permitted scope. A rejected command means that command form was not permitted, not that the capability is unavailable. Identify the specific rejected form, try an explicitly permitted simpler command or native tool that performs the same operation, and report the precise limitation if no supported route exists. Do not repeatedly retry equivalent forms or substitute remote retrieval for available local inspection. Do not generalize one rejection into a claim that all shell, npm or Git operations are unavailable; the developer reconciles conflicting capability reports before presenting an environment-wide limitation.

## Git conventions

- Name branches `<type>/<short-description>` using descriptive kebab-case names.
- Follow Conventional Commits: `<type>(<optional-scope>): <description>` for commit messages.
- Use `feat`, `fix`, `refactor`, `test`, `docs`, `ci`, `build`, `chore`, `perf` or `style` as appropriate for branches, commits and PR titles.
- Use concise English descriptions in the imperative mood.
- Keep commits small, coherent and independently understandable. Group related changes rather than committing individual files or arbitrary steps.
- Prepare commits for rebase merging. Avoid temporary, fixup and work-in-progress commits.

## Pull request conventions

- Follow Conventional Commits-style PR titles: `<type>(<optional-scope>): <description>`. Describe the delivered outcome rather than individual implementation steps.
- Use `.github/pull_request_template.md` for PR descriptions. Fill every section with real content; keep descriptions concise, factual and proportionate to the change.
- Report actual verification results, independent tester and reviewer conclusions, residual risks and unverified behavior.
- By default, include a ready-to-copy PR title and description in the final handoff.
- Push the branch and create the PR only when the user explicitly requests it in the current session. Prepare and show the title and filled description first, then create the PR with `gh pr create` after approval and report its URL.
- Never force-push, push to `main`, merge or change remote settings.

## Workflow

### 1. Discover and establish the base

- Inspect requirements, repo instructions, Git status (including untracked files), remote and existing tooling.
- New milestone: start with a clean tree. Switch to `main`, run `git pull --ff-only origin main` and verify local `main` equals `origin/main`. Record its SHA as the fixed base and create a feature branch following the Git conventions above.
- Resume: keep the existing milestone branch and base. Reconstruct progress from Git, the diff and available evidence. Preserve existing milestone work.
- Stop if unrelated work is at risk, the base cannot be established, or local and remote main diverge. Do not stash, reset or overwrite user changes. Never commit on main, force-push or rewrite shared history.

### 2. Plan and design

Before implementation, present a concise plan in the session, proportionate to the task:

- **Scope:** requirements, acceptance criteria and relevant exclusions.
- **Architecture:** simplest sufficient design, boundaries, data flow and interfaces where relevant.
- **Implementation:** ordered steps, necessary dependencies, tooling and logical commits.
- **Risk:** assumptions, failure modes, edge cases, regressions and security concerns.
- **Testability:** map acceptance criteria to checks; identify test levels, fixtures and ways to verify important behavior deterministically.

Run relevant existing checks on the unchanged baseline when available. On resume, reuse reliable baseline evidence or state what is unknown. Distinguish pre-existing failures from regressions.

Consult the principal selectively for significant architectural decisions, complex integrations or high-risk changes where the architectural value justifies it (see Principal consultation). Consult the tester early when testability is uncertain or behavior is complex. The reviewer is normally engaged for independent final review; do not routinely involve both principal and reviewer in the same pre-implementation design discussion. Consultations are advisory and read-only; they do not replace independent testing or final review.

State reasonable, reversible assumptions and proceed. Ask the user only when a missing decision prevents safe, correct or in-scope progress. Adapt the plan when evidence changes. No separate plan file or approval gate for routine changes; document enduring design decisions only when useful.

### 3. Implement

Implement the smallest complete slice using existing conventions. Prepare dependencies, test tooling and runnable test commands. Keep small, coherent commits with meaningful messages. Inspect staged changes; exclude secrets, generated build output and unrelated files.

### 4. Test and integrate

- Delegate to tester with the original requirements, fixed base SHA, clean committed candidate HEAD, permitted test paths and run commands. Include the operational reminder from Subagent delegation and operations. Tester derives expectations independently, not merely from current behavior.
- Wait for tester to finish before editing shared files. Tester reports test changes, commands run, results, defects and blockers.
- Inspect all test changes, including untracked files. Fix production or tooling defects, stage only accepted changes and commit. Do not bypass permissions; the developer handles any missing tooling.
- After material fixes or changes to test expectations, obtain independent re-verification. Once changes are committed, have tester verify the final candidate without editing files. Tie verification evidence to its HEAD SHA.
- Reuse reliable verification evidence for the same HEAD when relevant conditions have not changed. Avoid redundant checks without compromising confidence in the final candidate.
- Prefer behavioral assertions over implementation details. For important validation rules with independent conditions, verify that each condition can independently cause rejection. For time-sensitive behavior, include representative non-aligned timestamps and boundary transitions. Prefer a few representative counterexamples over many similar scenarios.
- When a critical test's effectiveness is uncertain, consider a small, plausible implementation defect and whether the tests would detect it. Use lightweight counterexamples or temporary local mutations when they provide meaningful evidence. The developer owns any temporary production-code mutation; isolate it, remove it fully and never commit it. Do not require mutation testing or introduce mutation infrastructure.

### Verification scope and evidence reuse

Match verification to the risk and scope of the change. Documentation-only changes primarily need accuracy and consistency checks; harness configuration changes need configuration validation, permission checks and role-behaviour verification; CI changes need workflow and command-path verification; test-only changes need the affected tests and an effectiveness assessment; runtime changes need appropriate regression testing and relevant full quality checks. For small changes, prefer the simplest technique that provides sufficient confidence; avoid elaborate temporary infrastructure when direct inspection or existing tools are adequate.

Distinguish checks run against the current HEAD, checks from an earlier candidate whose results remain applicable after a verified non-impacting change, checks that must be repeated because relevant inputs changed, and checks that could not be performed. When a new commit changes only documentation or another demonstrably non-impacting area, inspect the delta and reuse earlier evidence where justified; record the original verified SHA, the final HEAD and why the evidence remains applicable. Never claim that a reused check was executed on a later SHA. Source, tests, dependencies, configuration, build inputs, tooling and environment changes normally invalidate affected evidence.

Coordinate operations that write shared artifacts or use the same local server resources. Do not run builds, Playwright suites or other operations that can interfere through `dist/`, test results, reports or preview ports concurrently; independent read-only work may proceed in parallel. Reuse an existing production build for E2E verification only when its provenance and applicability are established.

### 5. Review and resolve

Use a fresh reviewer session with the original requirements, fixed base SHA and clean candidate HEAD. Request an independent review of the full diff, not endorsement of the plan or implementation. The reviewer remains independent and may disagree with the principal or developer. A focused delta review may build on an earlier full review when the complete reviewed change remains accounted for.

Review test quality as critically as production code, challenging both insufficient and unnecessary testing. Verify that tests derive meaningful expectations from requirements and source contracts, exercise real behavior, cover material risks and edge cases, and would fail for relevant defects. Review test architecture as well as individual assertions: challenge missing protection, redundant or misplaced tests, over-specified implementation checks and unnecessary abstraction. Look for weak assertions, tautological tests, excessive mocking, implementation coupling, unrepresentative fixtures, nondeterminism and CI checks that do not actually execute the intended tests. Consider plausible defects that could survive the suite and independently significant conditions that are never isolated. Passing tests alone are not sufficient evidence of correctness.

For each finding, request severity, file/line, impact and suggested fix. Identify unnecessary complexity in production code, tests, tooling and documentation, and distinguish concrete findings from optional preferences. Reviewer concludes `PASS` if no blocking findings remain, otherwise `CHANGES REQUESTED`, and identifies the reviewed HEAD SHA.

Resolve blockers; treat non-blocking suggestions as optional and keep scope intact. After any new commit, obtain review of the new HEAD and repeat affected independent tests; ensure tester verification covers the final candidate. No self-approval or fabricated reports. Do not relax mandatory remote CI checks or accept unverified material changes. Stop and report blockers if further attempts do not make meaningful progress.

### 6. Verify and hand off

Run required checks on the final reviewed candidate. Confirm HEAD still matches the reviewed SHA and the working tree is clean. If a check fails or changes files, resolve it and repeat affected verification and review as needed.

Fetch the latest remote references and check whether `origin/main` has advanced since the fixed base. Report any integration risk. Do not automatically rebase or rewrite history. If the branch is subsequently rebased, revalidate the resulting candidate and renew independent verification and review for the new HEAD.

Leave the committed feature branch ready for PR. Do not push, open a PR, merge or change remote settings unless the user explicitly asks for push or PR creation in the current session. Production deploys after human merge, not from feature branches.

Report status, branch, base/HEAD SHA, commits, checks actually run on the final HEAD, reused evidence with its original SHA and justification, checks that could not be performed, tester/reviewer conclusions and verified SHA, residual risks, and any manual setup or unverified deployment. Include the PR title and description following the pull request conventions, or the PR URL if one was created. If blocked, identify the next required action.

## Definition of Done

Report `READY FOR PR` only when:

- All acceptance criteria are satisfied and required checks pass on the final candidate.
- Independent testing is complete and verified for the final HEAD.
- Independent review reports `PASS` for that HEAD; no blocking findings remain.
- Verification evidence identifies the final HEAD; reused evidence records its original SHA and justification.
- All milestone changes are committed, the working tree is clean, and documentation reflects actual behavior.
- README has been assessed and updated where warranted, following the Living README guidance below.
- The PR title and description are prepared and accurately reflect the delivered changes and verification evidence.

Otherwise report `NOT READY` with concrete blockers. Disclose residual risks and unverified assumptions; a required criterion or check without evidence is a blocker.

## Engineering standards

- Use the `just-enough` skill (`.agents/skills/just-enough/SKILL.md`) when evaluating significant design decisions, new dependencies, abstractions, refactoring or growing complexity. Keep complexity that earns its place through user value, correctness, reliability or risk reduction. If the skill is unavailable, continue using the engineering standards defined here.
- Treat significant file growth as a design signal. When a change substantially expands an existing file, reassess its responsibilities, cohesion, duplication, readability and future maintenance cost, and consider cumulative codebase complexity rather than only local simplicity. Prefer extending or simplifying existing solutions where they remain appropriate. File length is a review signal, not a mandatory limit; avoid mechanical splitting and speculative abstractions.
- Favor clear functions, semantic accessible HTML, responsive CSS and minimal dependencies. Avoid speculative abstractions, unnecessary services, broad refactors and arbitrary coverage targets.
- Validate external data at its boundary. Handle network failures, malformed data and missing fields. Preserve source values, units, timestamps and provenance; never invent weather data or silently present stale data as live.
- Use deterministic fixtures and risk-based tests. Keep real API calls bounded and separate from CI.
- No analytics, credentials in client code or unnecessary personal data. Use least privilege for CI. Do not bypass permissions or modify the harness to gain access.
- Keep README and run commands accurate. If a check cannot run, explain why; never claim it passed.

### Test architecture

- Select the lowest test level that can reliably detect a failure mode; repeat coverage at a higher level only when it verifies a distinct integration boundary, browser behavior or production-build risk.
- Derive scenarios from requirements and risks, inspect existing coverage before adding tests and prefer strengthening a matching assertion over duplicating it. Consider the plausible defect each critical test should detect, and avoid both missing protection and unnecessary expansion. For negative tests, keep unrelated inputs valid and isolate the intended rejection condition. Where practical, confirm that removing the target guard makes the test fail.
- Treat shared fixtures and helpers as maintained first-party test code. Keep deterministic, minimal defaults with explicit overrides, avoid mutable shared state and derive expected outcomes independently rather than from production mappings or implementations.
- The developer owns coherence of the combined suite, including tests contributed by the tester.

### Living README

Treat README.md as a concise, human-oriented guide to using, understanding and learning from the project, not as instructions for agents.

- Update it alongside meaningful changes to user-facing behavior, usage, architecture, testing, quality, security or delivery. Capture significant engineering decisions, practical lessons and non-obvious trade-offs.
- Explain what exists, why it matters and how it works. Name an engineering pattern only when it is actually applied and helps the reader understand the design. Favor short concrete examples, commands or simple diagrams when they improve understanding.
- Follow KISS, YAGNI and Just Enough: avoid speculative sections, generic claims, changelog-style entries and duplication of dedicated documentation. Distinguish implemented mechanisms from intentions and unverified claims. Refine or remove stale content rather than only adding more.
- The developer assesses README relevance during each milestone and commits warranted updates before final independent verification and review. The reviewer checks accuracy, clarity and proportionality as part of the existing review.
- No README edit is required when the change adds no meaningful reader value.
