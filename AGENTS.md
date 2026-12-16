# Agent workflow

Deliver small, useful vertical slices. Keep code, tests, documentation and tooling simple. The milestone prompt defines scope and acceptance criteria; the developer owns implementation decisions. Report unrelated issues without expanding scope unless they prevent completion.

## Roles

| Agent | Responsibility |
| --- | --- |
| **developer** | Primary agent, technical lead, orchestrator and sole Git owner. Plan, design, implement, delegate, integrate and verify. Consult the principal when architectural value justifies it. Own tooling, fixes, branches, staging, commits, documentation and handoff. Push and open PRs only on explicit request. |
| **principal** | Optional independent architectural advisor, read-only within the harness configuration. Assess the actual need, trade-offs, complexity and cumulative maintenance cost before significant implementation decisions. Suggest simpler viable alternatives. Advisory only: does not implement, approve changes, replace the tester or perform routine final review. |
| **designer** | Optional independent visual and UX advisor, read-only within the harness configuration. Inspect actual screenshots and rendered UI, develop a coherent visual direction, assess hierarchy, typography, spacing, composition, colour, iconography, responsiveness, accessibility, states and Polish interface copy, and review implemented designs. Challenge unnecessary decoration and generic patterns. Advisory only: does not implement, own Git, approve architecture, sign off tests or perform final technical review. |
| **tester** | Independent quality engineer. Advise on testability, independently derive expected behavior from original requirements and source contracts before accepting existing coverage, write and run risk-based tests in permitted paths, assess whether relevant protection detects plausible defects, and report evidence and defects. Leave test edits unstaged; never edit production code, tooling or Git state, or weaken valid tests to make them pass. |
| **reviewer** | Independent final reviewer and read-only technical advisor. Review the complete milestone diff, including tests, CI and documentation, against original requirements and contracts. Challenge requirement interpretation, plausible counterexamples and architectural decisions when warranted, including those discussed with the principal, and may disagree with both principal and developer. Report blocking findings separately from suggestions. |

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

For meaningful visual or interaction changes, the developer provides representative rendered evidence chosen according to the affected behavior and design question. When relevant, this may include before, pending and completed interaction states, loading, failure, retry or partial-data states, constrained viewports, larger text or long content, relevant input methods or accessibility preferences, and geometry or measured evidence where static screenshots cannot establish the behavior. Store such artifacts in an ignored local directory rather than tracked files. Avoid an unconditional screenshot matrix, fixed sets of viewports or accessibility combinations, or repeated approval rounds.

Provide the designer with the product purpose, constraints, relevant source, that evidence and the explicit design question. Ask for an independent assessment and, where useful, a small number of meaningfully different visual directions. The designer does not implement changes, own Git, approve architecture, sign off tests or replace final review; a visual assessment does not replace the tester's behavioral and regression verification or automated protection where risk warrants it. The developer remains accountable for implementation and integration, and adopts a coherent direction autonomously when decisions are reversible and in scope.

The Hallmark design skill is optional. Install it repository-locally with `npm run setup:hallmark` when substantial visual work calls for it; see `docs/agent-harness.md`. Ordinary visual reviews and development work must remain usable without Hallmark, and missing Hallmark capabilities must be reported honestly rather than assumed.

## Subagent delegation and operations

The developer includes a short operational reminder in each delegation: work from the repository root; use bare permitted Git commands; use the native read, glob and grep tools for file inspection; run verification commands directly without pipelines or command chaining; prefer local repository inspection over remote retrieval; use the supplied fixed base and candidate HEAD; and respect the role's permitted paths and verification scope. Keep delegations concise, self-contained and relevant to the task, including the original requirements or a faithful reference, applicable constraints, fixed references, task-specific inputs and relevant known limitations. Avoid priming subagents with developer conclusions, assumptions of adequate coverage or earlier approval outcomes, while never withholding known defects, constraints, evidence or risks. The tester and reviewer must be able to form an independent view even when the implementation, tests and documentation are internally consistent.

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
- **Testability:** map acceptance criteria to checks; identify test levels, fixtures and ways to verify important behavior deterministically, including how effectiveness of important regression protection will be assessed.

Run relevant existing checks on the unchanged baseline when available. On resume, reuse reliable baseline evidence or state what is unknown. Distinguish pre-existing failures from regressions.

Consult the principal selectively for significant architectural decisions, complex integrations or high-risk changes where the architectural value justifies it (see Principal consultation). Consult the tester early when testability is uncertain or behavior is complex. The reviewer is normally engaged for independent final review; do not routinely involve both principal and reviewer in the same pre-implementation design discussion. Consultations are advisory and read-only; they do not replace independent testing or final review.

State reasonable, reversible assumptions and proceed. Ask the user only when a missing decision prevents safe, correct or in-scope progress. Adapt the plan when evidence changes. No separate plan file or approval gate for routine changes; document enduring design decisions only when useful.

### 3. Implement

Implement the smallest complete slice using existing conventions. Keep existing regression protection intact unless the behavior intentionally changes, and assess whether the checks for important changed behavior would detect a plausible defect (see Test architecture). Prepare dependencies, test tooling and runnable test commands. Keep small, coherent commits with meaningful messages. Inspect staged changes; exclude secrets, generated build output and unrelated files.

### 4. Test and integrate

- Delegate to tester with the original requirements, fixed base SHA, clean committed candidate HEAD, permitted test paths, run commands and relevant known limitations. Include the operational reminder from Subagent delegation and operations. Before accepting the existing implementation or test suite as an adequate description of the problem, the tester independently identifies important expected behavior, material risks and plausible defects from the requirements and applicable source contracts.
- The tester critically assesses regression protection for changed and relied-upon behavior, not only newly added tests, focusing on whether realistic defects in the claimed behavior would be detected. The tester improves tests within permitted paths and reports concrete counterexamples or proposed implementation mutations to the developer when production edits are required; see Test architecture.
- Wait for tester to finish before editing shared files. Tester reports test changes, commands run, results, defects and blockers.
- Inspect all test changes, including untracked files. Fix production or tooling defects, stage only accepted changes and commit. Do not bypass permissions; the developer handles any missing tooling.
- After material fixes or changes to test expectations, obtain independent re-verification. Once changes are committed, have tester verify the final candidate without editing files. Tie verification evidence to its HEAD SHA.
- Reuse reliable verification evidence for the same HEAD when relevant conditions have not changed. Avoid redundant checks without compromising confidence in the final candidate.
- For important changed behavior, ensure the combined checks provide a credible basis to detect a plausible defect instead of relying on test presence; when confidence is uncertain, use a proportionate concrete effectiveness check. Temporary production-code mutations are developer-owned local experiments between verification runs: run them one at a time, keep each isolated from the committed candidate, never commit one, never cite it as verification of the candidate HEAD, and restore the exact committed candidate (clean status and diff) before tester or reviewer evidence counts.

### Verification scope and evidence reuse

Match verification to the risk and scope of the change. Documentation-only changes primarily need accuracy and consistency checks; harness configuration changes need configuration validation, permission checks and role-behaviour verification; CI changes need workflow and command-path verification; test-only changes need the affected tests and an effectiveness assessment; runtime changes need appropriate regression testing and relevant full quality checks. For small changes, prefer the simplest technique that provides sufficient confidence; avoid elaborate temporary infrastructure when direct inspection or existing tools are adequate.

Distinguish checks run against the current HEAD, checks from an earlier candidate whose results remain applicable after a verified non-impacting change, checks that must be repeated because relevant inputs changed, and checks that could not be performed. When a new commit changes only documentation or another demonstrably non-impacting area, inspect the delta and reuse earlier evidence where justified; record the original verified SHA, the final HEAD and why the evidence remains applicable. Never claim that a reused check was executed on a later SHA. Source, tests, dependencies, configuration, build inputs, tooling and environment changes normally invalidate affected evidence.

Coordinate operations that write shared artifacts or use the same local server resources. Do not run builds, Playwright suites or other operations that can interfere through `dist/`, test results, reports or preview ports concurrently; independent read-only work may proceed in parallel. Reuse an existing production build for E2E verification only when its provenance and applicability are established.

### 5. Review and resolve

Use a fresh reviewer session with the original requirements, fixed base SHA and clean candidate HEAD. Request an independent review of the full diff, not endorsement of the plan, implementation or earlier approval conclusions. The reviewer remains independent and may disagree with the principal or developer. A focused delta review may build on an earlier full review when the complete reviewed change remains accounted for.

Review the change against the original requirements and relevant contracts, not only the plan or existing tests. Actively look for plausible counterexamples to correctness. Where requirements distinguish related concepts, states or outcomes, consider whether they can vary independently and whether the implementation remains correct when they diverge; pay particular attention to conflated states or responsibilities, assumptions about external data, and behavior at boundaries or during transitions. Check that documentation or implementation assumptions do not quietly redefine a requirement, and consider meaningful defects that could survive the existing checks. No exhaustive state matrix or formal modeling is required for routine work.

Review test quality as critically as production code, challenging both insufficient and unnecessary testing. Review test architecture as well as individual assertions: challenge missing or redundant protection, misplaced or over-specified checks, unnecessary abstraction, weak or tautological assertions, excessive mocking, implementation coupling, unrepresentative fixtures, nondeterminism and CI checks that do not execute the intended tests. Verify tests derive meaningful expectations from requirements and source contracts, cover material risks and edge cases, exercise real behavior and would fail for relevant defects; passing tests alone are not sufficient evidence of correctness.

Report each finding with severity, file/line, impact and suggested fix, and distinguish concrete findings from optional preferences. Base severity primarily on actual or credible impact: user-visible consequences, correctness and data integrity, explicit requirements and applicable contracts, likelihood and scope, and strength of evidence. A demonstrated in-scope requirement violation is blocking; documenting it as a residual risk does not downgrade it. When a credible concern could materially affect correctness and severity is uncertain, seek a proportionate counterexample or focused verification before dismissing or escalating it. Keep speculative hardening, optional improvements and unrelated concerns separate from blocking defects, and do not make every cheap validation improvement a blocker; cost or size may inform priority but does not determine severity. Identify unnecessary complexity in production code, tests, tooling and documentation. Reviewer concludes `PASS` if no blocking findings remain, otherwise `CHANGES REQUESTED`, and identifies the reviewed HEAD SHA.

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

- Select the lowest test level that can reliably detect a failure mode; repeat coverage at a higher level only when it verifies a distinct integration boundary, browser behavior or production-build risk. When replacing or consolidating higher-level coverage, confirm a lower-level test preserves the distinct integration or browser guarantee.
- Derive scenarios from requirements, risks and source contracts, inspect existing coverage before adding tests and prefer strengthening a matching assertion over duplicating it. Consider whether a proposed test guards a realistic, behaviorally distinguishable defect relevant to the requirements, and avoid both missing protection and unnecessary expansion.
- Make tests verify meaningful observable outcomes—relationships between labels, values and units, actual interactions or state transitions, rendered behavior—not mere presence, metadata or implementation details. Check that scenarios actually exercise their intended transition or interaction, and watch for tests that pass for an unintended reason.
- For negative tests, keep unrelated inputs valid and isolate the intended rejection condition so that condition is responsible for rejection. Where independent validation conditions apply, verify that each can independently cause rejection and that new validation does not mask the loss of existing coverage. Where practical, confirm that removing the target guard makes the test fail; prefer a few representative counterexamples and boundary cases over many similar scenarios.
- Treat shared fixtures and helpers as maintained first-party test code. Keep deterministic, minimal defaults with explicit overrides, avoid mutable shared state and derive expected outcomes independently rather than from production mappings or implementations. Check fixtures and expected-value derivation for conditions that could conceal a defect.
- Assess regression protection for important changed behavior across new or modified tests, existing tests relied upon to justify safety, and protection removed, consolidated or moved during refactoring. For time-sensitive behavior, include representative non-aligned timestamps and boundary transitions. When confidence that a plausible defect would be detected is uncertain, use a proportionate concrete check: a discriminating counterexample or valid control paired with isolated invalid input, an actual state transition or interaction, inspection of rendered behavior, or a focused comparison preserving existing coverage. Direct inspection or a simple counterexample may be sufficient; no mutation is required for every rule or change.
- Prefer a targeted reversible implementation mutation when it provides materially stronger evidence than simpler checks, especially where multiple conditions can produce the same result. Establish that the relevant check fails for the intended behavioral reason, not an unrelated error or broken fixture; if a meaningful defect survives the relevant tests, assess the gap and strengthen the most appropriate existing protection. The developer owns temporary production-code mutations and clean integration; experiments stay isolated from the committed candidate (see Test and integrate). Do not introduce mutation quotas, coverage targets, a mutation framework or a routine CI stage.
- The developer owns coherence of the combined suite, including tests contributed by the tester.

### Living README

Treat README.md as a concise, human-oriented guide to using, understanding and learning from the project, not as instructions for agents.

- Update it alongside meaningful changes to user-facing behavior, usage, architecture, testing, quality, security or delivery. Capture significant engineering decisions, practical lessons and non-obvious trade-offs.
- Explain what exists, why it matters and how it works. Name an engineering pattern only when it is actually applied and helps the reader understand the design. Favor short concrete examples, commands or simple diagrams when they improve understanding.
- Follow KISS, YAGNI and Just Enough: avoid speculative sections, generic claims, changelog-style entries and duplication of dedicated documentation. Distinguish implemented mechanisms from intentions and unverified claims. Refine or remove stale content rather than only adding more.
- The developer assesses README relevance during each milestone and commits warranted updates before final independent verification and review. The reviewer checks accuracy, clarity and proportionality as part of the existing review.
- No README edit is required when the change adds no meaningful reader value.
