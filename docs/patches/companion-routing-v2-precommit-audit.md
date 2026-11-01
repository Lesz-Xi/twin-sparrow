# Companion routing v2 — bounded pre-commit deep audit

Date: 2026-11-01. Author self-review; stake declared. No independent review or native acceptance is claimed.

**Historical checkpoint — superseded:** [main TUI integration](companion-routing-v2-main-integration.md) identifies the inherited host-flag cause of the six frame failures, isolates the fixtures without changing snapshots, verifies the task-only candidate and publishes the installed runtime. The blocked-publication verdict below records this earlier audit, not the latest status.

## Verdict

**Main-runtime commit blocked. Adapter committed and pushed for draft review.** A clean task-only source worktree has 1,039 passing coding-agent tests and six failing golden frames. The same six failures reproduce with HEAD routing/footer control sources in that worktree. The no-failing-tests commit rule was not bypassed, tests were not skipped, and snapshots were not refreshed.

## Findings, severity ordered

### High — cross-repository import breaks a normal clone — corrected locally

- Source: code-quality-skill; expert-engineer (review/type boundaries).
- File: `packages/coding-agent/test/routing-adapter-parity.test.ts`, former import at line 3.
- Fact: without the untracked nested adapter checkout, Vitest failed collection with `Cannot find module '../../../twin-sparrow-claude-adapter/src/routing/companion-router.js'`.
- Impact: the proposed main commit was not portable and would require an accidental nested-repository dependency.
- Correction: the test now consumes a checked-in, deduplicated whole-decision fixture. `scripts/capture-routing-parity.mts` explicitly captures the adapter's actual source results, with canonical source/router hashes and adapter commit provenance. Ordinary main tests no longer require that separate checkout. Capture remains a deliberate development operation, not a provider call or automatic expected-result refresh.
- Verification: both parity tests pass in the isolated worktree with no adapter directory; 1,440 cases compare full decisions. The source hash check requires a new deliberate capture when canonical policy bytes change.
- Boundary: retained parity evidence is not a fresh live-adapter execution on every CI run; generation freshness is explicit.

### High — main full-source verification remains red — blocks commit

- Source: code-quality-skill; expert-engineer (verification/release).
- Fact: isolated candidate: **6 failed, 1,039 passed** across 108 files (107 passed files). All six failures are `frame-proof.test.ts` golden frames at 60/100/160 columns, thinking shown/hidden.
- Fact: an isolated HEAD-source control returns **6 failed, 5 passed** in that file. Its assertion diffs match the candidate failures; count/timing differences are the only differences in the retained failure sections.
- Impact: the current full test gate is not satisfied, regardless of baseline attribution.
- Recommendation: resolve frame-proof expectations versus the actual rendered source frames in a separately reviewed correction, then rerun the full candidate suite before committing the main change. Do not silently accept changed snapshots, weaken assertions or skip the file.

### Medium — whole-file staging would include unrelated work — prevented

- Source: expert-engineer (review/devops).
- Fact: `packages/ai/src/types.ts`, `packages/coding-agent/src/core/extensions/types.ts`, and the large `interactive-mode.ts` contain pre-existing unrelated changes.
- Correction: isolated the task in a detached worktree from `3c273b2043fd186b08acc57568772c23f69ec5e6`. Copied task-clean files only; applied routing-specific hunks to the three mixed files. Removed the now-obsolete local focus predicate in that isolated candidate because the new selection schema replaces it. No personal files, runtime state, dependency lock changes or gitlinks were staged. Main index remains empty.
- Verification: isolated root TypeScript passes; agent source suite **28/28** passes. This result does not incorporate the unrelated dirty tree's extra test files/features.

## Bounded architecture/security review

Inspected the canonical resolver and persisted-state validator, Agent provider-request preparation seam, session raw/expanded-input separation, queued intent handling, frozen decision/stamp provenance, response-scoped restoration, focus-selection UI hooks and adapter state/capsule diffs. Existing tests exercise continuation/retry, cancellation, shared response restoration, malformed records, approval context and branch/fork/compaction recovery. No additional critical routing or permission-escalation defect was reproduced in these bounded checks; this is not exhaustive assurance.

Supported assumptions: manual focus authority and opt-in Auto were approved; the two repositories have separate ownership/remotes; the main tree is heavily modified. Unknown: installed plugin/cache identity, native presentation acceptance and independent reviewer judgment. Conservative text parsing is a heuristic, not general intent understanding. Focus does not authorize tools, spend or implementation.

Residual presentation risk for follow-up: transcript rhythm is held in a module-global mode and refreshed by initialization/settings paths, whereas Auto can change effective mode at consumed-input boundaries. The footer reads session state directly. An event-level/native acceptance check should verify that transcript presentation also follows the effective mode across Auto turns; current footer proofs alone do not establish that. This is an inference from the update paths, not a reproduced production failure.

## Adapter publication

- Canonical remote after GitHub's repository redirect: `https://github.com/Lesz-Xi/companion-stuff`.
- Branch: `fix/companion-routing-v2`.
- Commit: `838cf14a837d8c6283334d358fbc669cf48a2859` (`fix: align companion routing with focus policy v2`).
- Draft PR: https://github.com/Lesz-Xi/companion-stuff/pull/1
- Before commit: source tests **134/134 pass**, TypeScript passes, owned-source hashes match the verified state, and staged whitespace check passes.
- Remote branch SHA was read back and matches the local commit. The nested repository is clean; it was not added as a gitlink in the main repository.
- No merge, build, installation, plugin cache refresh, paid operation or real model call. The draft records the main-runtime blocker and review limitations.

## Evidence and next action

- [Latest candidate/publication identity record](companion-routing-v2-evidence/precommit-audit.json)
- [Prior implementation checkpoint](companion-routing-v2.md)
- The source-manifest/test logs in the prior checkpoint are historical author-stage evidence, not the final post-audit candidate. The pre-commit identity record supersedes them for this audit.

**Final freshness boundary:** after capture, `agent-session.ts` and `interactive-mode.ts` changed in the live checkout. The isolated candidate bytes remained unchanged. The newer live edits were not overwritten, integrated or covered by these test results; their observed identities are recorded under `postAuditObservedDrift`. Reconcile that work before any main publication.

The disposable task-only worktree and local logs are retained at the paths in the identity record. It reuses installed dependencies without installing or building packages; a declared `js-tiktoken` dependency normally resolved above the original checkout was linked into the disposable worktree explicitly. No main commit/branch push/PR was created while its full test gate was red. The next action is the separate frame-proof gate correction, then re-verification and the main task-only commit/PR.
