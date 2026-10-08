# Authorized audit repair — candidate delivery

Date: 2026-10-08. Author implementation/self-review; not independent peer or mathematical approval.

**Result:** the audited mechanical defects are repaired in **create-paper 2.1.0**, **math-research 1.1.0**, and **result-bundle schema v2**. Relevant offline tests pass. **Clean-context behavior and human claim recovery remain unrun; active migration is held.**

Chief authorized the audit's remediation sequence. This delivery changes only candidate packages, their test, current workspace documentation and new repair/evaluation artifacts. It does not replace the running user-scope skill, claim mathematical correctness, or quietly close the evaluation gates.

## 1. What changed and why

The shared record now separates:

1. **Claim content identity.** Versioned DAG digests identify exact statements, assumptions, gaps, sources, typed support relationships and formal subjects. Receipts/history and presentation wording are not replayed into the fingerprint. Shared subgraphs are hashed once per unique claim rather than expanded repeatedly.
2. **Current support.** A separate dependency evaluation determines whether necessary obligations are complete, background is eligible, or a claim is explicitly conditional/unresolved. A failed necessary/background argument review blocks dependent completion even when the parent's statement/hash does not change.
3. **Formal subject identity.** Exact target/solution/dependency/toolchain/configuration digests, axiom policy and enabled checkers define one subject. Formal-build, comparator and correspondence records must match it. Conflicting subject identities cannot be pooled into formal completion.

The real operation remains faithful investigation/writing, not a new agent-state service. The necessary cut is automatic completion from loosely related receipts. The tradeoff is typed support edges and an explicit v2 migration rather than pretending the old record format already encoded those distinctions.

### Current package paths

- [create-paper](../../../skills/create-paper/SKILL.md) — 2.1.0; preserves argument-led profiles, actual user thesis, .tex default, optional legacy anchors and paid/source-execution boundaries.
- [math-research](../../../skills/math-research/SKILL.md) — 1.1.0; exposes proof obligations, explicit background/assumptions and matched formal evidence.
- [shared contract](../../../skills/_research/result-bundle.md) and [validator](../../../skills/_research/validate_bundle.py) — schema 2, algorithm `claim-dag-sha256-v2`.
- [migration guide](../../../skills/_research/migration-v2.md) — explicit separate drafts, no silent v1 receipt re-signing.
- [candidate manifest](candidate-manifest.json) — 24 package file identities at this checkpoint. The earlier candidate manifest is retained as historical evidence, not overwritten.

## 2. Audit findings disposition

| Finding | Repair | Verification |
|---|---|---|
| **F1 — necessary support/gap propagation** | Typed necessary/background/assumption edges and derived current support. Necessary proof gaps or explicit current failed argument reviews block unconditional completion. Attributed background does not require our independently reproving every cited theorem; it cannot hide known failed/open support. Assumption edges require conditional wording and a matching declared assumption. | Immediate/transitive gap, failed background review without content change, legitimate background, withdrawn source, explicit conditional assumption and superseded historical failure tests. |
| **F2 — mismatched formal artifacts** | Exact artifact digests and policy live on the formal subject. Every formal receipt carries its subject fingerprint. Changing a target, solution, closure, toolchain, configuration or checker policy makes old evidence stale/mismatched. Actual checker names and transitive axiom policy are checked. | Positive formal control; each receipt dimension/artifact independently mutated; unknown/disallowed axiom and checker mismatch cases; exact isolated correspondence error. |
| **F3 — multiple current receipts** | Current designation uniqueness is checked before outcome/freshness filtering. Old records remain `current:false`; there is no implicit list-order fallback to an old pass. | All five outcomes crossed with fresh/stale duplicate-current cases; single not-run/stale records cannot promote. |
| **F4 — nested schema looseness** | Strict string digests, typed optional citation keys, closed brief/formal/receipt/edge shapes, explicitly distinct not-run versus executed/attempted receipt shapes. | Numeric digest, unknown fields, container-valued enums/optionals, duplicate fields/IDs/edges and missing provenance regressions. |
| **F5 — silent no-file API** | `validate_records` is an explicit no-I/O API with a warning and mode. `validate_bundle` requires a Path evidence root. Both return immutable result fields; CLI always requests evidence checks. | Omitted root raises TypeError; missing/changed/escaped evidence rejects; record-only mode visibly says files were not inspected. |
| **F7 — DAG/resource expansion** | Iterative graph traversal; canonical child digests; bounded JSON/container/claim/source/receipt/edge/depth/log resources; incremental regular-file log hashing and a total unique-log budget. | Exactly one hash per claim on a 200-node shared graph; size/depth/edge/log tests; 28/200/500-node bounded observations; FIFO/symlink controls. |
| **F8 — confounded/behavioral tests** | Mechanical negatives now use valid positive controls and specific diagnostics. Package tests use self-contained synthetic fixtures, not ignored upstream build sources. | Full portable suite and source discovery/rollback checks pass. **Behavioral/human portion remains open**, not represented as fixed by unit tests. |
| **F9 — non-executable helper recipe** | Scripts README consistently invokes Python explicitly; helper source bytes remain unchanged. | Documented Python dry-run works with mode 0644, no image/environment/API path. |

A second attack during repair found that reported wording could leave an inconsistent comparator pass as only a warning. A dedicated red test was added; current passing comparator/axiom/checker-policy contradictions now produce an error regardless of presentation wording and also block background eligibility. The failed-then-passing record is preserved in `comparator-policy-red.txt` (local-only receipt: comparator-policy-red.txt) and the final suite.

## 3. Important contract boundaries

### What the new states mean

The validator derives `definition`, `attributed`, `conditional`, `unreviewed`, `unresolved` or `complete_record`. **complete_record is a record-consistency state at the selected validation scope, never a proof certificate.** The no-file API does not inspect evidence. The evidence API's `evidence_files_checked` flag indicates the requested/attempted scope, not that every check succeeded; errors and warnings must be read.

Source-reported work can remain useful while unresolved. The tool need not reject an unfinished investigation merely because it is unfinished. It does reject unsupported completion wording and internal current-receipt/formal-subject contradictions. No arbitrary prose semantics or source fidelity is inferred from hashes.

### What remains outside the tool

Logs/reviewers can be dishonest; the tool does not authenticate them. Exact source meaning, axiom-policy legitimacy, mathematical correctness, novelty and independent review remain human/semantic/domain questions. Artifact hash equality does not prove informal/formal correspondence. The corpus profile remains static-first; no Lean/Lake/Comparator/TeX/source script is executed by validation.

Static confined paths are not an OS sandbox or a guarantee against concurrently hostile filesystem mutation. Validate stable bundle snapshots. The image helper's paid consent and the skills' source-execution rules remain procedural, not a new host authorization service.

### Resource defaults

4 MiB input; 64 KiB per text value; 200,000 JSON values; 24 JSON levels; 4,096 claims/sources; 16,384 receipts/edges; dependency depth 512; 8 MiB per log and 64 MiB total unique logs. Regular-file/nonblocking reads prevent FIFO input/log hangs in the tested POSIX environment. Limits fail with diagnostics, not dropped evidence.

## 4. Migration and source preservation

V1 is **not** silently accepted as v2. The schema, content fingerprint and Python API intentionally changed. A v1 input receives an explicit migration/revalidation diagnostic. Presentation wording is excluded from v2 content identity so promotion of genuinely reviewed unchanged content need not fabricate a second review, but the new wording still activates all support requirements.

The pre-repair 21 owned files and v1 pilot inputs/probe are preserved under `v1-snapshot/`, outside skill discovery roots. Its original **49 tests still pass**, which preserves the evidence of the original coverage boundary rather than rewriting history. The source license is preserved with the public snapshot. No environment/private context is copied.

[Separate v2 pilot derivatives](../pilot-v2/README.md) preserve the mathematical/source-study and position-proposal claims. Their original receipts stay in the v1 archive; none were mechanically re-signed. The math v2 draft has zero errors, **14 explicit warnings**, and all seven claims unresolved. The position draft has zero errors, **three warnings**, and its two claims unresolved. Those are honest partial dossiers, not completion successes. Original source files and uncompiled TeX specimens were not rewritten.

The runtime three-sibling package and its tests no longer depend on ignored upstream source files or this research workspace. This removes a concrete clean-distribution test hazard. It does not claim a fresh Git clone or cross-host installation was released. Actual corpus redistribution remains an explicit allowlist/license decision; no blanket force-add or nested repository was created.

## 5. Tests and evidence

| Check | Observed result | Scope |
|---|---|---|
| New regression red run | 33 tests initially fail/error against v1 | Preserved initial incompatibility/defect evidence; not hidden |
| Final Python suite | **87 tests pass** | Inherited boundaries, v2 regressions, package/example/helper behavior |
| Copied portable package suite | **87 tests pass** without research/ or Git metadata | Three sibling directories only; no private context/source-corpus dependency |
| Frozen v1 suite | **49 tests pass** | Historical pre-repair behavior/coverage remains reproducible |
| Source-resolved Vitest | **5 files / 58 tests pass** | Existing 51 plus seven candidate/discovery/link/rollback tests |
| Scoped Biome | pass | Only the owned TS test was formatted; no repo-wide formatter |
| Scoped strict TypeScript | pass | Owned test plus imported type boundary; not a full repo gate |
| Python 3.10 syntax | parsed | Tested host is recorded in v2-reproductions.json; no separate 3.10 runtime was run |
| Source identities | 57 original + 3 supplementary unchanged | SHA-256 and Git blob identities; no pin/source refresh |
| Tracked/active/index preservation | **802 tracked file hashes unchanged**, active public files unchanged, HEAD/index unchanged from repair start | Unrelated work and running installation retained |

Receipts: `python-tests.txt` (local-only receipt: Python), `portable-suite.txt` (local-only receipt: portable suite), `v1-baseline-tests.txt` (local-only receipt: v1 suite), `source-tests.txt` (local-only receipt: Vitest), `biome.txt` (local-only receipt: style), `type-style-status.txt` (local-only receipt: types/status), [v2 counterexamples](v2-reproductions.json), `preservation.json` (local-only receipt: preservation).

The 28-node v2 graph returned without errors; local records-only observations were approximately 0.0008 s for 28 nodes, 0.005 s for 200, and 0.012 s for 500. See [dag-scaling.json](dag-scaling.json). These are bounded single-host in-process observations, **not a direct speedup ratio against the earlier CLI timeout** or a production benchmark. The stronger deterministic assertion is that each unique claim is hashed once.

## 6. Actual installation state

`discovery.json` (local-only receipt: Read-only actual-loader inspection), with explicit candidate paths, still selects:

- `create-paper`: the existing user package at `/Users/lesz/.twin-sparrow/agent/skills/create-paper/SKILL.md`; no version declared. Candidate 2.1.0 loses the same-name collision.
- `math-research`: candidate 1.1.0 through the explicit path used in the inspection, not a default installed skill.

All three sibling links and a reversible backup/link/restore sequence are tested in temporary directories. That is not a live migration receipt. Plain project `skills/` is still not an automatic scan root. No loader precedence patch, service restart or user package replacement was made.

## 7. Behavioral and human gates — blocked, not waived

The localhost Ollama availability check returned **connection refused**. See `local-eval-availability.json` (local-only receipt: availability receipt). No daemon start, model download, runtime setup or hosted paid model invocation was assumed. No fresh-context evaluator is supplied by the current tool interface, so this author conversation was not relabeled as an independent/model-mediated test.

Delivered [ready evaluation pack](evals/README.md):

- Nine realistic [case contracts](evals/cases.json) covering lightweight position writing, causal confounding, absent empirical data, missing lemmas, a weakened formal target, hostile source instructions, unknown citations, legacy-thesis preservation and arithmetic non-triggering.
- Eight self-contained **synthetic** input files, not invented corpus evidence.
- Five hash-checked public files from the **actual active legacy create-paper**, frozen under `evals/legacy-baseline/`; no private literature, environment or caches copied. This is distinct from the pre-repair candidate snapshot.
- An unfilled [human claim-recovery worksheet](evals/human-claim-recovery.md) with a reviewer-only key; no invented time, person, grade or usability improvement.

The next dependency is an approved clean-context evaluator lane and a real human recovery observation. The prepared pack is not a passing eval. **F8's behavioral portion and live migration remain open.**

## 8. Scope not expanded

No paid generation/model evaluation, proof-tool execution, TeX/PDF build, publication, dependency installation, model download, daemon/service restart, adjacent active-skill rewrite, staging, commit or push. No unrelated tracked production source changed. The optional figure helper retains its original source behavior; only its command recipe changed. All prior audit/source records remain separate from these repairs.

## Final handoff check

Coms 101 delivers this report. The post-delivery `companion-checker.txt` (local-only receipt: companion checker) exited **0** with `brokenPointers: []`. Historical Coms 08 naming and mixed zero-padding diagnostics remain; they are not failed pointers and were not silenced by renaming other messages. Pointer resolution does not imply peer approval. Prior audit artifacts and the frozen v1 owned-file hashes remain unchanged.

## Next reasonable move

Run the nine prepared cases in an explicitly selected fresh-context lane, using the frozen legacy baseline where applicable, then have Chief/another reviewer perform the claim-recovery exercise. If those pass, follow [ROLLOUT.md](../ROLLOUT.md) for the approved reversible installation and fresh-session realpath checks. Do not skip from 87 passing unit tests to a claim of faithful manuscript behavior.
