# Authorized repair — bounded implementation contract

Chief authorized the audit's remediation sequence. This work repairs candidate packages; active installation, paid generation, proof/build execution and publication stay closed. Author implementation/self-review, not independent approval.

## Representation decision (inherited, implementation depth)

Raw need: a reviewer must know whether a manuscript claim still has adequate declared support and whether all checks covered the same artifacts.

The v1 content/receipt representation makes immutable-content drift cheap to detect but hides support revocation and permits inconsistent formal subjects. A shape-only/manual checker is a viable cheaper alternative, but loses the intended promotion boundary. Selected alternative: **typed support edges + derived current support + content-addressed formal subjects**, kept in a small offline record contract. The invariant is that unconditional completion cannot depend on an explicitly unresolved necessary obligation; attributed background is not automatically reclassified as our proof. Canonical child digests make repeated dependency lookup linear in unique graph content rather than expanded proof paths. Cost: explicit v2 migration and more precise fixture records. Cut: automatic promotion from loosely related receipts, not human control.

## V2 decisions

- `schema_version: 2`, `fingerprint_algorithm: claim-dag-sha256-v2` on the bundle and receipts; v1 inputs fail with a migration diagnostic, not silent conversion.
- Dependencies are records: necessary proof obligations; attributed background with rationale; explicit assumptions for conditional wording only. Background cannot hide an explicitly failed/open dependency, and may reference only an eligible definition or attributed source result.
- Claim content fingerprints exclude presentation wording and receipt history, include semantic claim/source/dependency content, and reuse child digests once per unique node. Current support is recomputed separately; review failure does not require changing the mathematical statement.
- Exact formal target/solution/dependency/toolchain/configuration digests and axiom/checker policy live in the claim. All formal dimensions carry a matching formal-subject fingerprint. Comparator details name transitive observed axioms and actual enabled checkers; no proof tool is run by validation.
- `validate_records` explicitly reports record-only scope; `validate_bundle` requires an evidence directory. Return typed scope/result information instead of a tuple that conceals skipped evidence checks.
- Validate current designation before freshness/outcome filtering. Historical receipts remain recorded, never become implicit current candidates.
- Bound JSON/container/graph/log resources; iterative graph traversal and incremental log hashing. No source fetching, build command execution, dependency installation or file mutation in the validator.
- Preserve v1 packages/fixtures/probes in `v1-snapshot/`; author v2 pilot derivatives separately. No re-signing old proof receipts or claiming new semantic review from a mechanical conversion.

## Work units / done gates

1. [x] New isolated positive/negative regressions reproduce the audit defects before implementation; initial red and additional comparator-policy red logs preserved.
2. [x] V2 validator, resource limits and explicit API scope satisfy those cases and inherited boundary tests: 87 Python tests pass.
3. [x] Candidate instructions, portable package tests, Python helper recipe and three-sibling link/rollback checks match v2; 58 source-resolved loader/resolver tests pass.
4. [x] Frozen v1 evidence remains intact (original 49 tests pass); v2 pilot derivatives are explicit drafts with no re-signed receipts. Portable synthetic package fixtures no longer depend on ignored source files.
5. [ ] Clean-context model/human evaluation remains unrun. Localhost Ollama returned connection refused. Nine cases, frozen five-file public legacy baseline and a human worksheet are prepared. No daemon start, download, paid run, or fake model/peer/human result.
6. [x] Relevant tests, scoped types/style, active-skill/public source and tracked-file/index preservation verified; evidence-bearing report prepared for deliver-then-Coms.
7. [ ] Live migration not attempted; actual behavioral and human claim-recovery evidence is still required.
