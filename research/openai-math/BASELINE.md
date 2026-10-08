# Implementation baseline — 2026-10-08

Task Type: Implementation / Audit
Goal: build candidate create-paper v2 and math-research v1 packages over a small result-bundle contract.
Relevant Context: PLAN.md, SOURCE_ASSESSMENT.md, active create-paper, source skill loader and pinned OpenAI Math.
Known Constraints: preserve active skills, running processes, staging and unrelated work; no paid API, proof/build execution or publication.
Expected Artifact: tested candidates, source-backed and nonmath pilot dossiers, scoped evaluation and migration handoff.
Claim Boundary: descriptive/inferential; no mathematical correctness or independently proven usability claim.
Mode: Strict.

## Established baseline

- Active create-paper has three source anchors, author-derived routing, mandatory three-anchor reading, a hard-coded hybrid thesis/outline, three described evals and structural TeX/figure safeguards. All 487 lines and the 150-line helper were read for this task.
- Existing loader/resolver tests: 4 files / 51 tests passed using the installed Vitest runner. Log: `/tmp/twin-paper-implementation/baseline-tests.txt`.
- Existing figure helper dry-run produced the doctrine-wrapped prompt and a dry-run log, with no image and no network/API path. Outputs stayed under `/tmp/twin-paper-implementation/figure-dry-run/`. No environment file was read. This characterizes a dry-run, not a paid-generation authorization mechanism.
- Source loader reads user skills before project skills and deduplicates equal realpaths. A project candidate is not active until the winning source is established.
- Current repository has extensive unrelated dirty source and runtime work. Root `npm run check` includes `--write`; it is not a safe read-only gate for this scoped task. No repo-wide formatting, build, dependency installation or reset will run.
- Coms 71 (this task), peer Kimi 85 (unrelated native-layout review), and current runtime disposition 97 were read in full. New mailbox filenames concern other TUI/native work, not skill artifacts. No peer is assigned to this skill implementation; no fabricated peer approval is used.

## Preservation evidence

`/tmp/twin-paper-implementation/` holds starting tracked-file hashes, Git index hash and a public-file hash allowlist for the active skill. Secret/environment files are excluded from copying and inspection. New candidate files are separate from scanned user/project discovery roots until rollout.

## Architecture review, author stake declared

1. Supported: the plan's separate investigation/writing operations and existing loader precedence are observable.
2. Plausible: structured claims reduce reconstruction burden; the pilot is an authored traceability test, not a human usability experiment.
3. Unknown: mathematical validity, independent review and general agent behavior under adversarial prompts.
4. Irreducible contract: exact claim + assumptions + dependencies + source revisions + revision-bound check records.
5. Choice: static offline JSON/Markdown contract with stdlib tooling, not a new runtime service or database. Tradeoff: small record-keeping overhead.
6. Main risks: stale passes, malformed/unsupported data, circular dependencies, challenge/solution confusion, source instruction execution and global-copy shadowing. Tests precede implementation.

## Scope of completion

Candidate creation and offline tests may be completed in this turn. Human pilot observation, independent mathematics review, model-mediated evals and live installation are separate gates. A structurally valid fixture must never be advertised as a valid proof or as measured end-user improvement.
