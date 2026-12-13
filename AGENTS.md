# Agent workflow

Deliver small, useful vertical slices. Keep code, tests, documentation and tooling simple. The milestone prompt defines scope and acceptance criteria; the developer owns implementation decisions. Report unrelated issues without expanding scope unless they prevent completion.

## Roles

| Agent | Responsibility |
| --- | --- |
| **developer** | Primary agent, technical lead, orchestrator and sole Git owner. Plan, design, implement, delegate, integrate and verify. Own tooling, fixes, branches, staging, commits, documentation and handoff. Push and open PRs only on explicit request. |
| **tester** | Independent quality engineer. Advise on testability, derive expected behavior from original requirements and source contracts, write and run risk-based tests in permitted paths, and report evidence and defects. Leave test edits unstaged; never edit production code, tooling or Git state, or weaken valid tests to make them pass. |
| **reviewer** | Read-only technical advisor and independent reviewer. Assess design when consulted; review the complete milestone diff, including tests, CI and documentation. Report blocking findings separately from suggestions. |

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

Consult the reviewer for significant design decisions, complex integrations or high-risk changes. Consult the tester early when testability is uncertain or behavior is complex. These consultations are advisory and read-only; they do not replace independent testing or final review.

State reasonable, reversible assumptions and proceed. Ask the user only when a missing decision prevents safe, correct or in-scope progress. Adapt the plan when evidence changes. No separate plan file or approval gate for routine changes; document enduring design decisions only when useful.

### 3. Implement

Implement the smallest complete slice using existing conventions. Prepare dependencies, test tooling and runnable test commands. Keep small, coherent commits with meaningful messages. Inspect staged changes; exclude secrets, generated build output and unrelated files.

### 4. Test and integrate

- Delegate to tester with the original requirements, fixed base SHA, clean committed candidate HEAD, permitted test paths and run commands. Tester derives expectations independently, not merely from current behavior.
- Wait for tester to finish before editing shared files. Tester reports test changes, commands run, results, defects and blockers.
- Inspect all test changes, including untracked files. Fix production or tooling defects, stage only accepted changes and commit. Do not bypass permissions; the developer handles any missing tooling.
- After material fixes or changes to test expectations, obtain independent re-verification. Once changes are committed, have tester verify the final candidate without editing files. Tie verification evidence to its HEAD SHA.
- Reuse reliable verification evidence for the same HEAD when relevant conditions have not changed. Avoid redundant checks without compromising confidence in the final candidate.
- Prefer behavioral assertions over implementation details. For important validation rules with independent conditions, verify that each condition can independently cause rejection. For time-sensitive behavior, include representative non-aligned timestamps and boundary transitions. Prefer a few representative counterexamples over many similar scenarios.
- When a critical test's effectiveness is uncertain, consider a small, plausible implementation defect and whether the tests would detect it. Use lightweight counterexamples or temporary local mutations when they provide meaningful evidence. The developer owns any temporary production-code mutation; isolate it, remove it fully and never commit it. Do not require mutation testing or introduce mutation infrastructure.

### 5. Review and resolve

Use a fresh reviewer session with the original requirements, fixed base SHA and clean candidate HEAD. Request an independent review of the full diff, not endorsement of the plan or implementation.

Review test quality as critically as production code, challenging both insufficient and unnecessary testing. Verify that tests derive meaningful expectations from requirements and source contracts, exercise real behavior, cover material risks and edge cases, and would fail for relevant defects. Look for weak assertions, tautological tests, excessive mocking, implementation coupling, unrepresentative fixtures, nondeterminism and CI checks that do not actually execute the intended tests. Consider plausible defects that could survive the suite and independently significant conditions that are never isolated. Passing tests alone are not sufficient evidence of correctness.

For each finding, request severity, file/line, impact and suggested fix. Identify unnecessary complexity in production code, tests, tooling and documentation, and distinguish concrete findings from optional preferences. Reviewer concludes `PASS` if no blocking findings remain, otherwise `CHANGES REQUESTED`, and identifies the reviewed HEAD SHA.

Resolve blockers; treat non-blocking suggestions as optional and keep scope intact. After any new commit, obtain review of the new HEAD and repeat affected independent tests; ensure tester verification covers the final candidate. No self-approval or fabricated reports. Stop and report blockers if further attempts do not make meaningful progress.

### 6. Verify and hand off

Run required checks on the final reviewed candidate. Confirm HEAD still matches the reviewed SHA and the working tree is clean. If a check fails or changes files, resolve it and repeat affected verification and review as needed.

Fetch the latest remote references and check whether `origin/main` has advanced since the fixed base. Report any integration risk. Do not automatically rebase or rewrite history. If the branch is subsequently rebased, revalidate the resulting candidate and renew independent verification and review for the new HEAD.

Leave the committed feature branch ready for PR. Do not push, open a PR, merge or change remote settings unless the user explicitly asks for push or PR creation in the current session. Production deploys after human merge, not from feature branches.

Report status, branch, base/HEAD SHA, commits, checks actually run and outcomes, tester/reviewer conclusions and verified SHA, residual risks, and any manual setup or unverified deployment. Include the PR title and description following the pull request conventions, or the PR URL if one was created. If blocked, identify the next required action.

## Definition of Done

Report `READY FOR PR` only when:

- All acceptance criteria are satisfied and required checks pass on the final candidate.
- Independent testing is complete and verified for the final HEAD.
- Independent review reports `PASS` for that HEAD; no blocking findings remain.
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

### Living README

Treat README.md as a concise, human-oriented guide to using, understanding and learning from the project, not as instructions for agents.

- Update it alongside meaningful changes to user-facing behavior, usage, architecture, testing, quality, security or delivery. Capture significant engineering decisions, practical lessons and non-obvious trade-offs.
- Explain what exists, why it matters and how it works. Name an engineering pattern only when it is actually applied and helps the reader understand the design. Favor short concrete examples, commands or simple diagrams when they improve understanding.
- Follow KISS, YAGNI and Just Enough: avoid speculative sections, generic claims, changelog-style entries and duplication of dedicated documentation. Distinguish implemented mechanisms from intentions and unverified claims. Refine or remove stale content rather than only adding more.
- The developer assesses README relevance during each milestone and commits warranted updates before final independent verification and review. The reviewer checks accuracy, clarity and proportionality as part of the existing review.
- No README edit is required when the change adds no meaningful reader value.
