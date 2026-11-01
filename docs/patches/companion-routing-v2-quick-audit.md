# Companion routing v2 — quick audit after main-TUI integration

2026-11-01. **Verdict: keep PR #11 draft; two parser defects need correction before merge.** This is author self-review, not independent acceptance. Existing source and runtime regression suites remain green; new counterexamples demonstrate that their coverage is incomplete.

## Scope and claim boundary

- Task Type: Audit. Mode: Strict. Claim ceiling: descriptive observations and bounded inference.
- Goal: check the final routing/Auto delivery against its authority and lifetime contract, then report the Git publication state without creating a duplicate PR.
- Reviewed: canonical routing policy, versioned state parser, request-preparation/session seams, routing regressions, policy contract and delivery evidence.
- Source identity: main commit `2c0ddc853c1a1742e01a849328bfe1195bbc4c07`; adapter commit `838cf14a837d8c6283334d358fbc669cf48a2859`. Source policy bytes match the original checkout. All 51 published routing runtime artifacts still match the publication receipt.
- Success: surface reproducible contract violations, distinguish established behavior from test coverage, preserve unrelated work and make the remaining correction reviewable.
- Out of scope: fixes to routing behavior, deployment/restart, broad dirty-tree repair, native compositor/physical-input acceptance and live-model voice evaluation.

## Findings — severity ordered

### R1 — Medium / Fact: fenced examples can become durable companion controls

**Location:** `packages/coding-agent/src/core/companion/routing-policy.ts:48`; downstream override at lines 178–190.

The fence-removal regex only pairs exact triple-marker substrings. It does not treat an unclosed fenced block as extending to end-of-input, or respect the opening fence's length.

Read-only probes with manual Curious/current Solaris:

| Input class | Expected by contract | Observed in source and installed runtime |
| --- | --- | --- |
| Unclosed backtick block containing `Atoman mode` | Preserve Solaris; example is not control | Atoman / explicit_override / arc / high certainty |
| Unclosed tilde block containing `Atoman mode` | Preserve Solaris | Same false arc override |
| Four-backtick block containing a shorter triple marker and `Atoman mode` | Preserve Solaris; shorter marker does not close the outer fence | Same false arc override |

**Impact:** pasted source material can defeat deliberate Curious focus and establish a sticky explicit companion arc. This is an input-authority violation in the routing contract, **not evidence of tool, spend or execution authorization bypass**.

**Minimal correction:** replace substring fence pairing with bounded, line-oriented fence tracking that recognizes marker type/length, valid closing lines and end-of-input. Retain authored controls outside a genuinely closed block. Add regressions before changing the canonical policy; regenerate the adapter and deliberately refresh parity evidence afterward.

### R2 — Medium / Fact: affirmative companion commands after sentence punctuation are missed

**Location:** `packages/coding-agent/src/core/companion/routing-policy.ts:83–84`.

The `Solaris mode` / `Atoman mode` branch recognizes only beginning-of-input, semicolon and newline boundaries. It misses a new command sentence following `.` or `?`.

- `I do not want Solaris. Atoman mode.` → **Solaris / manual / default**, although the final affirmative command requests Atoman.
- `Can we fix this? Atoman mode.` → the same missed override.
- Controls: standalone `Atoman mode.` and `I do not want Solaris; Atoman mode.` correctly select Atoman.

Both misses reproduce in source and installed runtime. The first example is Solaris even after negation filtering; it is not an intended negation veto of the later sentence.

**Impact:** an explicit operator correction can silently lose to manual focus; behavior changes with punctuation rather than intent.

**Minimal correction:** recognize affirmative command clauses at sentence boundaries *after* source/quote/fence/negation filtering. Do not merely broaden the regex over raw text, which would worsen R1. Cover punctuation and retained negative/quoted controls together.

## Assumption register

| Assumption | Status | Consequence |
| --- | --- | --- |
| The audited source is the published PR implementation | Supported at audit start: implementation commit and GitHub head agree; policy bytes match. The follow-up changes only audit/evidence files | Findings apply to the implementation in PR #11, not an unrelated dirty implementation |
| The installed policy still matches the publication | Supported: 51 artifact hashes and direct installed probes | R1/R2 are current installed behavior, not source-only conjecture |
| Green existing suites establish universal input isolation | Contradicted by R1/R2 | Do not promote coverage into a completeness claim |
| Offline terminal acceptance proves native/live-model behavior | Unknown; not tested here | Keep those acceptance boundaries open |
| This audit is independent review | False: author stake declared | Obtain an unstaked review after correction |

## Overclaims, quality layers and smells

The contract's quoted/fenced-material exclusion remains the acceptance target; it must not be weakened to fit these results. The earlier passing tests establish their named cases, not arbitrary Markdown isolation or unrestricted semantic interpretation. No evidence of a tool-approval bypass was found in these probes.

Correctness/trust boundaries fail at the control parser as above. Existing ordering/lifetime tests pass for consumed input, queued/scoped restoration, retries and recovery. No additional lifecycle defect was established in this bounded pass. Error observability is materially misleading in R1: the false control is labeled explicit with high certainty. Maintainability smell: several regex filters compose a lightweight language parser while relying on different clause boundaries. Prefer one narrowly defined control grammar over adding unrelated keyword exceptions. No throughput or worst-case parsing benchmark was run; no performance or exhaustive security claim is made. Style is not the correction priority.

## Verification and reproducibility

Fresh checks, without implementation or runtime edits:

- Exact isolated source candidate: **108 files / 1,048 tests pass**.
- Agent source: **7 files / 28 tests pass**.
- Candidate root TypeScript and canonical/generated adapter drift check: pass.
- Installed routing + Plan/TUI with the **current original-checkout fixture cohort**: **18 files / 275 tests pass**; runtime loader still rejects workspace TypeScript fallback and the journal has zero such records.
- Direct audit probes: **nine cases**, five contract mismatches and four controls, with the same outcomes in source and installed policy. These are shared-policy results, not two independent implementations or independent review.

An initial replay used the isolated routing candidate's older fixture cohort against the newer combined Plan runtime. It ran only 15 files / 228 tests: 226 passed, two failed; three requested Plan/image files were absent. The old footer fixture lacked the new Plan-review state, and the old image fixture expected the earlier clear-screen behavior. This was not the retained 275-case integration cohort. The corrected replay changes only `--root` to the original checkout so current Plan/TUI fixtures are used; no assertions, snapshots, implementation, installed artifacts or loader checks were changed. Both logs and fixture identities are retained in the verification manifest. Do not quote the first replay as a new production regression or hide it as a green run.

- [Read-only probe runner](companion-routing-v2-quick-audit-evidence/probes.mts)
- [Observed source/installed results and hashes](companion-routing-v2-quick-audit-evidence/results.json)
- [Commands, fixture/log identities and gate results](companion-routing-v2-quick-audit-evidence/verification.json)

Run probes from the repository with `node_modules/.bin/tsx docs/patches/companion-routing-v2-quick-audit-evidence/probes.mts`. A successful process exit means observation completed; **read `contractMatches`**, which is false for the five unresolved cases. It is not a passing acceptance gate.

## Delivery and recommended next move

The implementation was already committed/pushed and its PR exists:

- Main: https://github.com/Lesz-Xi/twin-sparrow/pull/11 — draft, base `feat/tui-folio-quiet`.
- Adapter: https://github.com/Lesz-Xi/companion-stuff/pull/1 — draft, base `main`.

This follow-up is an audit/evidence-only update, not a code fix or runtime republish. Keep both PRs draft. Chief decides the corrective implementation; the smallest next change is a canonical parser correction with R1/R2 red/green regressions, regenerated adapter/parity evidence, full candidate and installed-runtime verification, then independent review. Do not restart the active conversation or roll back the concurrent Plan cohort to conceal these findings.
