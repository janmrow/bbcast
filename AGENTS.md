# Agent workflow

Deliver small, useful vertical slices. Keep code, tests, documentation and tooling simple. The milestone prompt defines scope and acceptance criteria; the developer owns implementation decisions. Report unrelated issues without expanding scope unless they prevent completion.

## Roles

| Agent | Responsibility |
| --- | --- |
| **developer** | Primary agent, technical lead, orchestrator and sole Git owner. Plans, implements, delegates, integrates, verifies and reports; owns tooling, fixes, branches, staging, commits and documentation. Consults the principal when architectural value justifies it. Pushes or opens PRs only on explicit request. |
| **principal** | Optional independent architectural advisor, read-only within the harness configuration. Assesses the actual need, trade-offs, complexity and cumulative maintenance cost before significant implementation decisions and suggests simpler viable alternatives. Advisory only: does not implement, approve changes, replace the tester or perform routine final review. |
| **designer** | Optional independent visual and UX advisor, read-only within the harness configuration. Reviews actual rendered UI for hierarchy, typography, spacing, composition, colour, iconography, responsiveness, accessibility, states and Polish interface copy, challenging unnecessary decoration and generic patterns. Does not implement, own Git, approve architecture, sign off tests or perform final technical review. |
| **tester** | Independent quality engineer. Advise on testability, independently derive expected behavior from original requirements and source contracts before accepting existing coverage, write and run risk-based tests in permitted paths, assess whether relevant protection detects plausible defects, and report evidence and defects. Keep ordinary counterexamples within this role; prefer improving a weak assertion at the lowest useful level over expanding the suite, and verify both intended failure and a nearby valid case where useful. Leave test edits unstaged; never edit production code, tooling or Git state, or weaken valid tests to make them pass. |
| **challenger** | Optional independent read-only exploratory testing advisor. Use when expected behavior or user interpretation may be wrong. Ask one risk-suited question, find the smallest realistic counterexample while keeping unrelated inputs valid, and report assumption, source, minimal case, expected and observed behavior, user consequence and evidence or missing evidence. No permanent tests, arbitrary commands, delegation or PR approval. |
| **mutator** | Optional independent read-only mutation-experiment advisor. Use when behavior is understood but whether a check detects a plausible defect is uncertain. Propose one realistic minimal fault with triggering input, observable change, nearby unaffected control, smallest discriminating test command and predicted assertion, then assess actual evidence and the strongest alternative explanation. Developer alone runs experiments in a disposable copy. Shares the developer model family, so independent tester confirmation matters. No edits, arbitrary commands, delegation or publication. |
| **reviewer** | Independent final reviewer and read-only technical advisor. Review the complete milestone diff, including tests, CI and documentation, against original requirements and contracts. Challenge requirement interpretation, plausible counterexamples and architectural decisions when warranted, including those discussed with the principal, and may disagree with both principal and developer. Report blocking findings separately from suggestions. Tester and reviewer remain separate sessions even when they share a model. |

## Delegation and specialist triggers

Only the developer may delegate. Default to developer, tester and reviewer; skip both optional specialists for routine changes with credible evidence.

- Use **challenger** when the expected behavior or user interpretation may be wrong. Give it one question, the original relevant requirement, fixed base and candidate SHA, relevant files or evidence, restrictions and a stopping condition. It explores through the contract, fixtures, code, supplied screenshots and observations; it returns the assumption, source, minimal case, expected and observed behavior, user consequence and evidence or missing evidence. A reproduced defect, protection gap, unresolved assumption, no counterexample found and an inconclusive investigation are valid outcomes. Never require it to produce a finding or approve a PR.
- Use **mutator** when the behavior is understood but the ability of a check to detect a plausible defect is uncertain. It designs one realistic fault and checks the evidence; developer owns and executes the temporary edit in a disposable copy of the exact committed candidate, never the shared checkout. It never runs arbitrary code, writes tests or edits repository files. Use it only when an experiment can change a decision; a direct, obvious experiment may stay with developer and tester.
- Use the cheapest experiment that answers the uncertainty. Invoke either specialist independently; invoke both only when the second resolves a distinct open question, never as sequential approvals. Give each one bounded exchange plus at most one focused follow-up for new evidence, without anchoring it with prior verdicts or transcripts. Stop when answered; no polling loops or repeated whole-suite runs.
- Across substantial work, tester carries most testing effort and challenger supplies a small focused exploratory share. Treat the ~70–90% / ~10–20% split as a directional workload estimate only, not a per-task quota, request count, token target or Go allowance rule. No automatic fan-out, model routing or recurring audit.
- Keep designer on rendered visual and UX questions. For decision-critical UX, challenger may receive one user task on the same screenshot or fixture; tester verifies observable behavior. Add no separate UX agent or extra design round.

Practical permissions, one short delegation example per specialist and the mutation evidence standard are in [docs/agent-harness.md](docs/agent-harness.md).

## Principal consultation

Consult the principal before substantial implementation when a decision is significant:

- application architecture or data contracts;
- infrastructure, services or major dependencies;
- persistence, caching, concurrency or external integrations;
- the agent permission or coordination model;
- growing complexity that may warrant a different design;
- high-impact choices with multiple credible alternatives.

Provide the requirements, constraints, context, open questions and relevant local files. Request a proportionate response on the recommendation, important trade-offs, key risks and any simpler viable alternative. Prefer one focused consultation per significant decision; repeat only when new evidence materially changes it. Do not consult it for routine fixes, small product changes, ordinary test additions, documentation updates or straightforward implementation choices.

The developer remains accountable for the final technical decision. Do not routinely involve both the principal and reviewer in the same pre-implementation design discussion; the reviewer remains independent and may disagree.

## Designer consultation

Consult the designer selectively for substantial UI work, new screens, redesigns, important interaction changes, data visualizations and meaningful changes to visual hierarchy. It is not required for routine fixes, backend or API changes, test maintenance, dependency updates or trivial copy edits.

For meaningful visual or interaction changes, the developer provides representative rendered evidence chosen to expose the relevant ambiguity or failure mode for the affected behavior and design question—when relevant, before, pending and completed interaction states, loading, failure, retry or partial data, constrained viewports, larger text or long content, relevant input methods or accessibility preferences, and measured geometry where screenshots cannot establish behavior. Store such artifacts in an ignored local directory rather than tracked files. Avoid unconditional screenshot matrices, fixed viewport or accessibility combinations, or repeated approval rounds.

Provide the designer with the product purpose, constraints, relevant source, that evidence and the explicit design question. Ask for an independent assessment and, where useful, a few meaningfully different visual directions. Where useful, ask the designer to assess what a user would reasonably understand from the interface before implementation choices are explained, and compare that interpretation with the underlying data contract and intended behavior. A visual assessment does not replace the tester's behavioral and regression verification or automated protection where risk warrants it. The developer remains accountable for implementation and integration, adopting a coherent direction autonomously when decisions are reversible and in scope.

The Hallmark design skill is optional. Install it repository-locally with `npm run setup:hallmark` when substantial visual work calls for it; see `docs/agent-harness.md`. Ordinary visual reviews and development work must remain usable without Hallmark, and missing Hallmark capabilities must be reported honestly rather than assumed.

## Subagent delegation and operations

Keep each delegation concise, self-contained and relevant: include a short operational reminder to work from the repository root, use bare permitted Git commands, inspect files with native read, glob and grep tools where available, run verification directly without pipelines or chaining, prefer local inspection over remote retrieval, use the supplied fixed base and candidate HEAD, and respect the role's paths and verification scope. Include the original requirements or a faithful reference, applicable constraints, fixed references, task-specific inputs and known limitations. Avoid priming subagents with developer conclusions, coverage assumptions or previous verdicts, while never withholding known findings, constraints, evidence or risks; the tester and reviewer must form independent views even when the implementation, tests and documentation are internally consistent.

Subagents use the narrowest permitted command and prefer native tools. Permissions are guardrails, not a sandbox: do not use shell redirection, command substitution, temporary scripts, alternative interpreters or other indirection to write files or execute code outside the role's permitted scope. If a command form is rejected, identify the specific form, try an explicitly permitted simpler command or native tool performing the same operation, or report the precise limitation. Do not retry equivalent forms or substitute remote retrieval for available local inspection. Do not generalize one rejection into a claim that all shell, npm or Git operations are unavailable; the developer reconciles conflicting capability reports before presenting an environment-wide limitation.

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

Consult the principal selectively for significant architectural decisions (see Principal consultation), the designer for substantial visual or interaction work (see Designer consultation), and the tester early when testability is uncertain or behavior is complex. Consultations are advisory and do not replace independent testing or final review.

State reasonable, reversible assumptions and proceed. Ask the user only when a missing decision prevents safe, correct or in-scope progress. Adapt the plan when evidence changes. No separate plan file or approval gate for routine changes; document enduring design decisions only when useful.

### 3. Implement

Implement the smallest complete slice using existing conventions. Keep existing regression protection intact unless the behavior intentionally changes. Prepare dependencies, test tooling and runnable test commands. Keep small, coherent commits with meaningful messages. Inspect staged changes; exclude secrets, generated build output and unrelated files.

### 4. Test and integrate

- Delegate to tester with the original requirements, fixed base SHA, clean committed candidate HEAD, permitted test paths, run commands and relevant known limitations. Include the operational reminder from Subagent delegation and operations. Before accepting the existing implementation or test suite as an adequate description of the problem, the tester independently identifies important expected behavior, material risks and plausible defects from the requirements and applicable source contracts. For material behavioral risks, ask the tester to identify a plausible competing interpretation or defect, select a scenario that distinguishes it—where useful varying one relevant input while keeping unrelated conditions valid—and state what should change and what must remain true; keep this proportionate for straightforward changes.
- The tester critically assesses regression protection for changed and relied-upon behavior, not only newly added tests, focusing on whether realistic defects would be detected. The tester improves tests within permitted paths and reports concrete concerns and expected failures when production changes or an experiment would be needed; see Test architecture.
- The developer assesses material tester proposals and resolves them with a proportionate experiment, sufficient alternative evidence or a reasoned determination that the proposed defect is irrelevant, already covered or outside scope. Specialists may help design or interpret one bounded experiment (see Delegation and specialist triggers); executing every suggested mutation is not mandatory. Material uncertainty must not silently disappear between delegation, integration and final review.
- Wait for tester to finish before editing shared files. Tester reports test changes, commands run, results, defects and blockers, connecting expected behavior and its source to the relevant observation, assertion or missing evidence.
- Inspect all test changes, including untracked files. Fix production or tooling defects, stage only accepted changes and commit. Do not bypass permissions; the developer handles any missing tooling.
- After material fixes or changes to test expectations, obtain independent re-verification. Once changes are committed, have tester verify the final candidate without editing files and tie verification evidence to its HEAD SHA. Retaining the existing tester context is appropriate for routine work and when continuity provides greater value, but the developer may choose a fresh tester session when a substantial or high-risk change—such as major test-suite refactoring, substantial data-contract changes or extensive prior involvement that could bias assessment—would materially benefit from independent reassessment. A fresh session serves this same final-verification responsibility and receives the original requirements, relevant evidence and known findings without priming it with prior approval conclusions; this is a judgment call, not an additional mandatory round.
- For important changed behavior, use credible evidence that checks detect a plausible defect rather than relying on test presence (see Test architecture). Temporary production-code mutations are developer-owned local experiments run in a disposable copy of the exact committed candidate; keep them isolated from official verification and shared resources, make results attributable, never commit mutants and restore the exact clean candidate before tester or reviewer evidence counts. Use the mutation evidence standard in [docs/agent-harness.md](docs/agent-harness.md): distinguish killed, survived selected checks, equivalent/invalid and inconclusive; a survivor is a possible protection gap, not by itself a defect in shipped code.

### Verification scope and evidence reuse

Match verification to the risk and scope of the change. Documentation-only changes primarily need accuracy and consistency checks; harness configuration changes need configuration validation, permission checks and role-behaviour verification; CI changes need workflow and command-path verification; test-only changes need the affected tests and an effectiveness assessment; runtime changes need appropriate regression testing and relevant full quality checks. For small changes, prefer the simplest technique that provides sufficient confidence; avoid elaborate temporary infrastructure when direct inspection or existing tools are adequate.

Before repeating verification, consider what additional evidence the repetition is expected to provide. Reuse reliable evidence under the existing candidate SHA and environment rules, and avoid redundant checks without compromising confidence in the final candidate. Prefer focused verification when resolving a specific uncertainty, and targeted repeated execution when interaction nondeterminism is credible. Evidence reuse does not replace independent assessment, final-candidate verification, required quality checks or mandatory CI.

Distinguish checks run against the current HEAD, checks from an earlier candidate whose results remain applicable after a verified non-impacting change, checks that must be repeated because relevant inputs changed, and checks that could not be performed. When a new commit changes only documentation or another demonstrably non-impacting area, inspect the delta and reuse earlier evidence where justified; record the original verified SHA, the final HEAD and why the evidence remains applicable. Never claim that a reused check was executed on a later SHA. Source, tests, dependencies, configuration, build inputs, tooling and environment changes normally invalidate affected evidence.

Coordinate operations that write shared artifacts or use the same local server resources. Do not run builds, Playwright suites or other operations that can interfere through `dist/`, test results, reports or preview ports concurrently; independent read-only work may proceed in parallel. Reuse an existing production build for E2E verification only when its provenance and applicability are established.

### 5. Review and resolve

Use a fresh reviewer session with the original requirements, fixed base SHA and clean candidate HEAD. Request an independent review of the full diff, not endorsement of the plan, implementation or earlier approval conclusions. The reviewer remains independent and may disagree with the principal or developer. A focused delta review may build on an earlier full review when the complete reviewed change remains accounted for.

Review against the original requirements and relevant contracts, not only the plan or existing tests, and actively look for plausible counterexamples. Where requirements distinguish related concepts, states or outcomes, consider whether they can vary independently and whether the implementation remains correct when they diverge; watch for conflated states or responsibilities, assumptions about external data, boundary or transition behavior, and documentation or code assumptions that quietly redefine a requirement. Consider meaningful defects that could survive existing checks. No exhaustive state matrix or formal modeling is required for routine work.

Review test quality as critically as production code, challenging both insufficient and unnecessary testing across architecture and individual assertions: missing or redundant protection, misplaced or over-specified checks, unnecessary abstraction, weak or tautological assertions, excessive mocking, implementation coupling, unrepresentative fixtures, nondeterminism and CI checks that do not execute the intended tests. Verify tests derive meaningful expectations from requirements and source contracts, cover material risks and edge cases, exercise real behavior and would fail for relevant defects; passing tests alone are insufficient evidence of correctness.

Even when implementation, tests and documentation agree, consider whether the underlying requirement or interpretation could still produce a misleading or undesirable user outcome. Report each finding with severity, file/line, impact and suggested fix, distinguishing demonstrated requirement violations, credible correctness or user-facing risks, ambiguous or incomplete requirements, and product decisions or optional improvements; surface ambiguity instead of resolving it implicitly. Base severity primarily on actual or credible impact: user-visible consequences, correctness and data integrity, explicit requirements and applicable contracts, likelihood and scope, and strength of evidence. A demonstrated in-scope requirement violation is blocking; never silently redefine requirements or downgrade a demonstrated defect to residual risk. When a credible correctness concern's severity is uncertain, seek a proportionate counterexample or focused verification before dismissing or escalating it; if it cannot be resolved within the reviewer's permissions, state the concrete scenario and observation needed so the developer can arrange proportionate verification through an existing permitted capability and return the evidence for the reviewer's assessment. Keep speculative hardening, optional improvements and unrelated concerns separate from blocking defects; cost or size may inform priority but does not determine severity. Identify unnecessary complexity in production code, tests, tooling and documentation. Reviewer concludes `PASS` if no blocking findings remain, otherwise `CHANGES REQUESTED`, and identifies the reviewed HEAD SHA.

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

- Use the `just-enough` skill (`.agents/skills/just-enough/SKILL.md`) when evaluating significant design decisions, new dependencies, abstractions, refactoring or growing complexity. Assess significant abstractions, refactoring or structural changes against the concrete problem being solved, simpler viable alternatives, overall comprehensibility and maintenance cost, and effects on behavior, contracts and regression guarantees. Keep complexity that earns its place through current needs, credible risks or meaningful benefits—including abstractions that materially improve correctness, cohesion, testability or maintainability—rather than convention, hypothetical future flexibility or superficial structural metrics. If the skill is unavailable, continue using the engineering standards defined here.
- Treat significant file growth as a design signal. When a change substantially expands an existing file, reassess its responsibilities, cohesion, duplication, readability and future maintenance cost, and consider cumulative codebase complexity rather than only local simplicity. Prefer extending or simplifying existing solutions where they remain appropriate. File length is a review signal, not a mandatory limit; avoid mechanical splitting and speculative abstractions.
- Ground performance work in an identified concern or credible bottleneck. Where practical, establish a relevant baseline and compare representative before-and-after results under comparable conditions when claiming meaningful improvements. Distinguish measured gains from expected benefits, consider measurement variability and weigh gains against implementation complexity, maintainability, correctness and regression risk. Avoid speculative optimization when meaningful benefits cannot be justified; obvious, low-risk improvements do not require elaborate benchmarking.
- Favor clear functions, semantic accessible HTML, responsive CSS and minimal dependencies. Avoid speculative abstractions, unnecessary services, broad refactors and arbitrary coverage targets.
- Validate external data at its boundary. Handle network failures, malformed data and missing fields. Preserve source values, units, timestamps and provenance; never invent weather data or silently present stale data as live.
- Use deterministic fixtures and risk-based tests. Keep real API calls bounded and separate from CI.
- No analytics, credentials in client code or unnecessary personal data. Use least privilege for CI. Do not bypass permissions or modify the harness to gain access.
- Keep README and run commands accurate. If a check cannot run, explain why; never claim it passed.

### Test architecture

- Select the lowest test level that can reliably detect a failure mode. Moving pure logic or redundant scenarios to lower levels is desirable where appropriate, but when consolidating or replacing coverage, preserve each distinct integration, browser or production-build guarantee at a level that can reliably verify it; individual test cases and counts need not be preserved.
- Derive scenarios from requirements, risks and source contracts, inspect existing coverage before adding tests and prefer strengthening a matching assertion over duplicating it. Consider whether a proposed test guards a realistic, behaviorally distinguishable defect relevant to the requirements, avoiding both missing protection and unnecessary expansion.
- Make tests verify meaningful observable outcomes—relationships between labels, values and units, actual interactions or state transitions, rendered behavior—not mere presence, metadata or implementation details. Check that scenarios exercise the intended transition or interaction and do not pass for an unintended reason.
- For negative tests, keep unrelated inputs valid and isolate the intended rejection condition so that condition is responsible for rejection. Where independent validation conditions apply, verify each can independently cause rejection and that new validation does not mask the loss of existing coverage. Where practical, confirm removing the target guard makes the test fail; prefer representative counterexamples and boundary cases over many similar scenarios.
- Treat shared fixtures and helpers as maintained first-party test code. Keep deterministic, minimal defaults with explicit overrides, avoid mutable shared state and derive expected outcomes independently rather than from production mappings or implementations. Check fixtures and expected-value derivation for conditions that could conceal a defect.
- Assess regression protection for important changed behavior across new or modified tests, existing tests relied upon to justify safety, and protection removed, consolidated or moved during refactoring. For material or non-obvious protection, identify a plausible behavioral defect and explain which check would detect it and why; treating existing coverage as adequate without that reasoning is insufficient. Where meaningful uncertainty remains, gather proportionate discriminating evidence such as a counterexample, focused experiment, reversible mutation or rendered-behavior check. Pay attention to overlapping validation or rejection paths, fixtures that could conceal defects, relationships and mappings, important state transitions, and replaced or consolidated protection; these are reasoning examples, not mandatory checklist items. For time-sensitive behavior, include representative non-aligned timestamps and boundary transitions.
- Report meaningful findings, experiments and remaining uncertainty concisely through the existing tester report and verification handoff. No separate report section, artifact, formal matrix, per-test explanation or fixed number of mutations is required; direct inspection or a simple counterexample may suffice, and simple unambiguous changes should remain simple.
- Prefer a targeted reversible implementation mutation when it gives materially stronger evidence than simpler checks, especially where multiple conditions can produce the same result. Establish that the relevant check fails for the intended behavioral reason, not an unrelated error or broken fixture; if a meaningful defect survives, check protection elsewhere and strengthen the smallest suitable check only when the gap is confirmed in scope. No mutation is required for every rule or change; do not introduce mutation quotas, coverage targets, a mutation framework or routine CI stage.
- The developer owns coherence of the combined suite, including tests contributed by the tester.

### Living README

Treat README.md as a concise, human-oriented guide to using, understanding and learning from the project, not as instructions for agents.

- Update it alongside meaningful changes to user-facing behavior, usage, architecture, testing, quality, security or delivery. Capture significant engineering decisions, practical lessons and non-obvious trade-offs.
- Explain what exists, why it matters and how it works. Name an engineering pattern only when it is actually applied and helps the reader understand the design. Favor short concrete examples, commands or simple diagrams when they improve understanding.
- Follow KISS, YAGNI and Just Enough: avoid speculative sections, generic claims, changelog-style entries and duplication of dedicated documentation. Distinguish implemented mechanisms from intentions and unverified claims. Refine or remove stale content rather than only adding more.
- The developer assesses README relevance during each milestone and commits warranted updates before final independent verification and review. The reviewer checks accuracy, clarity and proportionality as part of the existing review.
- No README edit is required when the change adds no meaningful reader value.
