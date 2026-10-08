# Planning and source-acquisition verification

Date: 2026-10-07. Author self-verification; not an independent mathematics review.

## Checks completed

- GitHub API confirms `Lesz-Xi/openai-math` is a fork with parent `openai/math`.
- Fork main and external clone HEAD resolve to `adc7f1241b42e322a6451854ab7e4b4c146bf78a`.
- External clone has fork `origin`, OpenAI `upstream`, a clean sparse worktree and no project-nested Git metadata.
- All 57 exported upstream source files match the pinned Git blob IDs and SHA-256 digests in `manifest.json`; total source size is 1,529,979 bytes.
- The complete preprints subtree, local catalogue links and family markers reconcile to 722 unique manuscript directories and 372 unique families; three manuscript directories are materialized.
- Every inventory manuscript has a valid family reference.
- The directory containing literal `CAT(0)` is represented correctly. An initial 721-link parse was rejected by the coverage assertion and corrected before delivery.
- The root recursive API tree was truncated; no completeness claim is based on it.
- The validation compares the upstream source allowlist, excluding incidental Finder `.DS_Store` files that appeared during workspace inspection. Those OS files are not source evidence or manifest entries.
- Local Markdown document links resolve; README, source assessment and plan are nonempty.
- No `.git`, `.env.local`, `.venv` or `__pycache__` was exported into the source workspace.
- Hash checks confirm the existing create-paper skill, its figure helper, theory-creation and think-different remained unchanged across artifact writing.
- The existing companion pointer checker returned exit 0 with no broken pointers before the handoff post. Its only diagnostic was the existing non-conforming Coms 08 filename; no historical mailbox entry was changed to silence it.

## Scope and limits

The plan contains 510 lines and approximately 5,745 whitespace-delimited words. Its implementation phases and evals are **proposed**, not executed. Catalogue indexing is not full-source reading. Selected README, manuscript entry points, catalogue fields, challenge/configuration and solution entry-point excerpts were inspected; no complete mathematical proof was validated.

No Lean/Lake/Comparator execution, theorem correspondence adjudication, TeX compilation, PDF reading/export, paid API calls, dependency installation, skill migration, Twin-Sparrow tests/builds, service restart, commit, push or paper publication ran. Repository-wide correctness and independent review are not claimed.

The task created public-source reference/planning files under `research/openai-math/`, the external reference clone, and a local collaboration handoff. It did not edit production code or the active skills. Other agents' unrelated work remains outside this task's scope.

## Recheck paths

- Source integrity and pin: `manifest.json` plus the external clone path recorded there.
- Inventory: `inventory.json` plus `upstream/CONTENTS.md` at the pin.
- Project handoff gate: `python3 /Users/lesz/Developer/companion_collab/companion-observatory/harness/check.py --root /Users/lesz/Developer/Twin-Sparrow`.

The checker proves delivered artifact pointers resolve. It does not prove source claims, peer consumption, plan approval or mathematical correctness.
