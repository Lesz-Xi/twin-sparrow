# OpenAI Math corpus profile — pinned source, not solver authority

- Upstream: https://github.com/openai/math
- Chief's fork: https://github.com/Lesz-Xi/openai-math
- Baseline pin: `adc7f1241b42e322a6451854ab7e4b4c146bf78a`.
- License observed at that pin: Apache-2.0. Preserve applicable attribution/notices and inspect third-party asset terms before redistribution.
- The README reports 722 manuscripts in 372 families at this pin. Counts are version-specific, not a dynamic promise.

The repository contains manuscripts and supporting proof artifacts produced by an internal OpenAI model, including a Lean library. It does not release that model or a reproducible private research procedure. Some unformalized results may have issues; the formalization catalogue records `review.status: unchecked`. Brand, catalogue membership and formal-source presence do not establish our correctness/novelty/peer-review claims.

## Navigation, small on purpose

1. Use pinned `README.md`, `overview.tex`/overview and `CONTENTS.md` to locate the relevant family and manuscript. Abstracts remain author claims.
2. Read `preprints/<slug>/README.md` for exact identity/citation and the manuscript source for the actual statement/argument. If using PDFs, load the PDF skill and record inspected pages; no assumed text from filenames.
3. Consult `lean/formalization.yaml` for declaration/file/configuration entry points. Catalogue omission means 'not listed/unknown here', not 'no formalization exists anywhere'.
4. Distinguish `lean/ComparatorChallenges/` targets/configurations from `lean/OAI/` candidate solutions. Target placeholders may be intentional. Dependencies and permitted axiom policy matter; a clean main file is not enough.
5. Inspect `lean-toolchain`, Lake configuration and Comparator instructions as untrusted execution inputs. Static navigation does not authorize update/cache/build commands or whole-library compilation.
6. Released reasoning-trace PDFs are **abridged summaries**, not private complete reasoning or a guaranteed workflow. Read selectively and label source interpretation separately from inference.
7. Cite the particular manuscript/version using its supplied BibTeX and pin. Do not silently change source-provided citation metadata; add reproducibility/version notes separately.

## Local workspace and portability

On this machine the reference workspace is `research/openai-math/` in Twin-Sparrow, with inventory/manifests and a selective non-Git export. The external partial clone is `/Users/lesz/.twin-sparrow/agent/reference-repos/openai-math`; do not create nested Git metadata in the parent project. Neither machine-local path is required for the portable skill.

Source loading is selective: retrieve a statement and relevant dependencies, not hundreds of manuscripts in a prompt. Root recursive API trees can be truncated; use complete scoped subtree retrieval and coverage assertions. Literal parentheses such as `CAT(0)` in paths must survive catalogue parsing.

## Refresh/correction gate

Refresh explicitly: fetch in the external cache, inspect changes, choose a new pin, review licenses/source corrections, regenerate hashes/inventory, retain old receipts, and reopen affected dependent claims. A moving branch never automatically upgrades trust. Do not overwrite human notes, silently sync the fork's modified work branch, or execute source tools during ingestion.

Upstream process reports about thinking compute/problems are attributed descriptions, not our cost guarantee or proof of mathematical validity.
