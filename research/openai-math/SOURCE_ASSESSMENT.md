# OpenAI Math: source assessment for the skill redesign

Date: 2026-10-07. Source pin: `adc7f1241b42e322a6451854ab7e4b4c146bf78a`.

**Scope:** repository structure, catalogue metadata, selected manuscript structure and verification interfaces. This is not a mathematical correctness audit, literature adjudication or reproduction of OpenAI's research process. Author self-review; independent review is not claimed.

## 1. What the source actually is

[Observed] `upstream/README.md:3–9` describes mathematical manuscripts and supporting proof artifacts produced by an internal OpenAI model, with differing verification stages and possible issues in unformalized results. It does not release that model, its weights or an executable end-to-end research agent.

[Observed] `upstream/README.md:14–19` reports 722 manuscripts organized into 372 families and routes readers through the overview, manuscript map, preprints, Lean catalogue and Comparator instructions. Local inventory independently matches 722 top-level preprint directories to 722 catalogue PDF links and 372 family markers. These counts are version-specific.

[Observed] The README says the released reasoning materials are **abridged summaries**. They are not a complete recoverable internal research procedure. They were not read in this pass, so no reasoning-method claims are extracted from them.

[Observed / attributed] The README reports an average of three hours of thinking compute per result and approximately 4,000 posed problems, with exceptions. These are upstream process reports, not our reproducible cost model, acceptance target or evidence of result correctness.

## 2. Source map

| Object | Observed role | Integration lesson | Boundary |
|---|---|---|---|
| `README.md` | Purpose, caveats, navigation and citation policy | Preserve explicit uncertainty and source identity | Not theorem-level verification |
| `CONTENTS.md` | Family descriptions, manuscript links and abstracts | Retrieve by family/result instead of replaying a corpus | Abstract claims remain author claims |
| `overview.tex` | Source of the collection overview | Retain discipline/family context | Not imported as a universal paper outline |
| `preprints/<slug>/README.md` | Manuscript identity and BibTeX | Cite the particular manuscript, not just the repository | Readme presence does not establish peer review |
| `preprints/<slug>/build/` | Modular TeX, bibliographies and exact diagrams | Argument-driven modular writing and reproducible assets | Do not copy prose, authorship or mathematical assertions |
| `lean/formalization.yaml` | Catalogue of formalized main results and entry points | Keep declarations, source paths and checking configurations inspectable | Catalogue membership is not our reproduction |
| `lean/ComparatorChallenges/` | Target statements and verification configurations | Check the result against the intended target and allowed axioms | Challenge placeholders are not solution proofs |
| `lean/OAI/` | Solution-side formalization files | Link theorem claims to exact declarations and dependencies | Imported proof closure was not materialized or compiled here |
| `lean/lean-toolchain`, Lake files | Environment and dependency specifications | Pin the toolchain/dependency context | A configuration is executable input, not harmless install advice |
| `reasoning_traces/` | Selected abridged reasoning-summary PDFs | Possible later source-aware learning corpus | Not read; do not infer a proprietary workflow |

## 3. Verification distinctions the redesign must preserve

### Formalization is not one badge

[Observed] `upstream/lean/formalization.yaml:914–918` marks scope as partial progress and opens the main-result catalogue. `:1658–1663` declares agent automation and `review.status: unchecked`.

We must keep separate:

1. The author reports a result.
2. Formal source is available and catalogued.
3. The exact solution declaration has been built under a recorded environment.
4. A target-comparison check has succeeded under explicit permitted axioms.
5. Someone has checked that the target statement faithfully represents the manuscript's claim and assumptions.
6. A mathematically competent reviewer has assessed the argument or correspondence.
7. Novelty/priority and external review have been investigated independently.

These are independent dimensions, not a single confidence ladder. Compilation, correspondence, mathematical review and novelty cannot upgrade one another automatically.

### Challenge placeholders must not be confused with solutions

[Observed] `upstream/lean/ComparatorChallenges/BoundedTreewidthL1.lean:36–44` gives the intended quantified statement and a `sorry` placeholder. Its JSON configuration separately names `OAI.Combinatorics.TreewidthL1.Main` as the solution module and `OAI.BoundedTreewidthL1.main_theorem` as the theorem.

[Observed] The two sampled configurations list `propext`, `Quot.sound` and `Classical.choice` as permitted axioms and set `enable_nanoda` to false. They do not authorize `sorryAx`. No Comparator run was performed; these are observed configuration values, not verification outcomes.

[Recommendation] Role-aware validation must inspect the solution and its transitive dependency/axiom closure. A string search for `sorry` across all target/challenge files would generate false accusations, while a clean main file alone would miss unsound dependencies. Do not imply an additional checker ran when its configuration disables it.

### Builds are scoped operations

[Observed] `upstream/lean/README.md` recommends compiling small portions rather than the whole library and notes Linux mmap limits. `upstream/lean/ComparatorChallenges/README.md` names Comparator, landrun and lean4export and shows Lake update/cache/check commands.

[Recommendation] Treat those as external instructions to review, not commands to run during ingestion. Later proof reproduction needs a separate authorization/sandbox/resources step, exact versions, selected target, dependency closure, timeout and receipt. No machine-wide settings should be altered to reproduce a source by default.

## 4. Sample selection and actual reading coverage

All `.md`, `.tex` and `.bib` source files from these three manuscript directories are materialized. Not every section was read and no complete argument was adjudicated.

| Sample | Selection reason | Observations made | What remains unverified |
|---|---|---|---|
| `$L_1$ Embeddings of Graphs of Bounded Treewidth` | Result-first manuscript with catalogue/formalization interfaces | Citation README, TeX main/preamble/section layout, challenge statement/configuration and solution entry-point excerpt | Proof correctness; dependency closure; correspondence; compilation |
| `Memory and precision in noiseless Gaussian regression` | Mathematical result with relevance to learning/memory | Citation README, manuscript abstract/section structure, comparator configuration and solution entry-point excerpt | All theorem details, proof and experiment/model assumptions, correspondence and compilation |
| `A Low-Space Algorithm for Worst-Case Subset Sum` | Algorithmic manuscript not named as a source in the formalization catalogue at this pin | Citation README and source-file inventory | Absence of any formalization elsewhere, argument correctness and novelty; catalogue omission does not establish those |

[Observed] The sampled TeX entry points use theorem environments, explicit definitions, multiple argument-specific sections, exact TikZ assets and manuscript-specific bibliographies. These are useful writing mechanisms, not evidence for theorems.

## 5. Limits discovered by acquisition checks

- GitHub reports repository size as 798,943 KiB, approximately 780 MiB. A full clone/export was deliberately not materialized.
- A root recursive GitHub tree response was truncated. It was not used as a complete inventory.
- A separate preprints subtree response was not truncated and contained 722 manuscript directories. Catalogue-family/link counts were cross-checked against it.
- An initial catalogue parser matched only 721 links because one directory contains literal parentheses: `Sharp-integral-fillings-in-CAT(0)-spaces-September-23-2026`. The coverage assertion caught the mismatch. Parsing was corrected and all 722 directories now map to catalogue links. This exact path becomes a regression case for a future ingester.
- The export contains 57 upstream files totaling 1,529,979 bytes; each was compared to its pinned Git blob and recorded with a SHA-256 digest in `manifest.json`.
- No PDFs, proof-tool dependencies, upstream code executions or repository-wide mathematical reviews were performed.

## 6. What transfers, and what does not

### Transfer as Twin-Sparrow-native practices

- Result/family indexing and exact source addresses.
- Claim → assumptions → dependencies → proof/evidence → verification receipt linkage.
- Distinction between target statements, solution artifacts and checking configuration.
- Per-manuscript citation and environment provenance.
- Modular manuscript organization driven by an argument.
- Explicit correction/version history and visible partial verification.
- Targeted retrieval: inspect the relevant result and dependencies, not hundreds of papers in a prompt.

### Do not adopt by inference

- The unreleased model or its private research workflow.
- A guarantee that any open problem is solved.
- A guarantee of correctness, novelty or peer review from the OpenAI name.
- A universal three-hour runtime budget.
- All theorem source as trusted code to execute.
- Author voice, prose, figures, affiliations or a fixed mathematical outline for every Chief paper.
- A manuscript compilation result as proof of scientific or mathematical truth.

## 7. Local baseline findings

[Observed] The active `create-paper` resides in `/Users/lesz/.twin-sparrow/agent/skills/create-paper/`, not a project-owned `skills/create-paper/` package. Its three named Ilya/Pearl/LeCun source anchors exist locally. Their full contents were not re-audited here.

[Observed] The skill has strong initial safeguards for grounded claims, original figures and no unrequested PDF production, but defaults to author-derived template choices, mandatory reading of all three anchors, a fixed hybrid theory thesis/outline and mostly structural TeX checks. Its three eval descriptions cover hybrid/causal/position writing, not proof-artifact distinctions or falsified claims.

[Observed] Its figure helper has dry-run support, environment-key handling and a figure log; paid authorization is currently a skill instruction, not an executable authorization check in that helper. `.env.local`, `.venv` and caches exist in the local skill directory and must never be copied into a distributable skill package.

[Observed] The current source skill loader reads user skills before project skills and keeps the first distinct skill name; realpath-equivalent links are deduplicated. A new project copy alone can remain shadowed by the old user copy. See `packages/coding-agent/src/core/skills.ts:452–501`.

[Observed] `.agents/skills/pearl-representation/SKILL.md` differs from the current project/user-linked `skills/pearl-representation/SKILL.md`. Reconciliation requires an explicit canonical source, not another manual copy. This is installation drift, not grounds to rewrite the representation doctrine.

## Stable upstream pointers

All links below pin this assessment rather than floating with `main`:

- [Repository README](https://github.com/openai/math/blob/adc7f1241b42e322a6451854ab7e4b4c146bf78a/README.md)
- [Manuscript map](https://github.com/openai/math/blob/adc7f1241b42e322a6451854ab7e4b4c146bf78a/CONTENTS.md)
- [Formalization catalogue](https://github.com/openai/math/blob/adc7f1241b42e322a6451854ab7e4b4c146bf78a/lean/formalization.yaml)
- [Comparator instructions](https://github.com/openai/math/blob/adc7f1241b42e322a6451854ab7e4b4c146bf78a/lean/ComparatorChallenges/README.md)
- [Sample target configuration](https://github.com/openai/math/blob/adc7f1241b42e322a6451854ab7e4b4c146bf78a/lean/ComparatorChallenges/BoundedTreewidthL1.json)

See `PLAN.md` for the proposed product decision, artifact contracts, cuts, migration, evaluation and rollout.
