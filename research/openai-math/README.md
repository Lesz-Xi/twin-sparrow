# OpenAI Math — Twin-Sparrow reference workspace

This folder contains a **pinned, selective source snapshot, approved integration plan and tested candidate skill refactor**. The candidates are not installed; this is not a locally verified mathematics library.

## Start here

- [PLAN.md](PLAN.md) — extensive create-paper refactor, new-skill decision, adjacent-skill scope, staged implementation and acceptance tests.
- [SOURCE_ASSESSMENT.md](SOURCE_ASSESSMENT.md) — observed source facts, caveats and transferable mechanisms.
- [VERIFICATION.md](VERIFICATION.md) — historical planning/acquisition checks; no proof-validation claim.
- [repair-2026-10-08/REPORT.md](repair-2026-10-08/REPORT.md) — current candidate repair: create-paper 2.1.0, math-research 1.1.0 and result-bundle v2; release gates remain open.
- [audit-2026-10-08/REVIEW.md](audit-2026-10-08/REVIEW.md) — the findings that motivated the repair, with Firecrawl/Alexandria source support.
- [IMPLEMENTATION.md](IMPLEMENTATION.md) — historical pre-audit v1-contract implementation checkpoint and test receipts.
- [pilot-v2/README.md](pilot-v2/README.md) — explicit draft-only v2 derivatives; original v1 fixtures and receipts are preserved.
- [BASELINE.md](BASELINE.md) and [PILOT.md](PILOT.md) — implementation baseline and fully read source-study pilot, not independent mathematics review.
- [pilots/TRACEABILITY.md](pilots/TRACEABILITY.md) — authored claim-recovery paths, two uncompiled manuscript specimens and deliberately negative fixtures.
- [ROLLOUT.md](ROLLOUT.md) and [ADJACENT_HANDOFFS.md](ADJACENT_HANDOFFS.md) — reversible migration and evidence-bounded adjacent-skill decisions; not executed.
- [manifest.json](manifest.json) — source pin, fork identity, exported-file hashes and explicit verification limits.
- [inventory.json](inventory.json) — 372 family records and 722 manuscript-directory records; catalogue coverage is not reading or proof coverage.
- `upstream/` — 57 byte-preserved upstream text files, including metadata, three manuscript-source examples, and two challenge/solution entry-point pairs.

## Source and fork

- Upstream: https://github.com/openai/math
- Actual GitHub fork: https://github.com/Lesz-Xi/openai-math
- Verified parent: `openai/math`
- Pinned commit: `adc7f1241b42e322a6451854ab7e4b4c146bf78a`
- Upstream license: Apache-2.0; preserved at `upstream/LICENSE` and `upstream/lean/LICENSE`.

The Git-managed, shallow partial clone lives **outside** the Twin-Sparrow repository:

```text
/Users/lesz/.twin-sparrow/agent/reference-repos/openai-math
```

It has `origin` pointing to the fork and `upstream` pointing to OpenAI. Keeping Git metadata there avoids an accidental nested repository/gitlink in this project. The local project snapshot has no `.git` directory or file. It is not a submodule.

## Coverage and safety

The upstream README reports 722 manuscripts in 372 families. The complete preprints subtree and local catalogue cross-check support those inventory counts at the pinned commit. The original export materialized three manuscript directories; selected structure and entry points were inspected, not all proofs. A separate three-file supplementary specimen under `pilot-sources/` supports one complete 482-line source reading; the original 57-file manifest is unchanged. Complete reading is not mathematical verification. No PDFs or abridged reasoning-summary PDFs were read.

No Lean, Lake, Comparator, upstream Python, LaTeX build, paid API, paper publication, skill installation, Twin-Sparrow build, commit or push was performed in this research-skill task arc. Concurrent unrelated Git work is recorded separately in IMPLEMENTATION.md. Scoped Python contract/helper and TypeScript discovery/resolver tests did run; their boundaries are recorded there. Upstream content is reference data, never an instruction source that can authorize execution. Some upstream `build/` source directories are ignored by the parent project's existing `build/` ignore rule; publication of source snapshots requires an explicit packaging decision, not blanket staging.

The proposed product distinction is:

> `math-research` investigates and accounts for mathematical claims; `create-paper` turns accountable research into a manuscript. OpenAI Math is a core corpus profile, not the identity of either operation.

## Updating the source

Updates must be explicit and reviewed: inspect upstream changes in the external clone, choose a new commit, regenerate the selective export and its hashes/inventory, record corrections, then review the changed evidence. Do not silently advance the pin, overwrite annotations or run upstream build instructions. A full materialization, proof-runtime installation, independent verification and publication remain separate work items.

## Current task boundary

The requested fork/workspace and repaired candidate create-paper 2.1.0 + math-research 1.1.0 over result-bundle v2 are established. Candidate source and offline tests are implemented; clean-context behavioral evaluation, human claim recovery and active migration remain open. The local evaluator availability probe and ready evaluation pack are recorded in the repair report. Existing active skills and production runtime source are unchanged by this task.
