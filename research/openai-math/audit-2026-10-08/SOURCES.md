# Audit source ledger — 2026-10-08

Purpose: external primary-source checks for the research-skill audit, not a literature review proving a mathematical theorem. Local code and reproductions establish code defects; web sources supply independent criteria. This file is a curated record of observed tool outputs, not a raw response archive. No private context, keys or manuscript material was sent to search providers.

## Retrieval method and limitations

- Initial TinyFish search located Lean's official validation documentation, respecting the connected search default.
- Chief's requested Firecrawl Alexandria discovery was attempted explicitly. Broad proof-verification discovery returned `tools: []`; a narrower GitHub query returned `github-com/repositories/repo`, including its contract.
- That Alexandria capability was **executed**, not merely listed, for both `openai/math` and `Lesz-Xi/openai-math`. Both returned HTTP 200 typed records and workflow version 1.0.7. The workflow observations are saved selectively in [alexandria-provenance.json](alexandria-provenance.json).
- Firecrawl web search/read supplied Lean, ACM, Python, Agent Skills, OWASP and in-toto references. Long search results were truncated by the connector; the audit did not treat invisible truncated content as read. Targeted extraction followed.
- Three custom JSON-schema scrape requests were rejected by the tool argument validator before execution (`schema: must NOT have additional properties`). JSON extraction without an explicit schema succeeded. No connector or configuration was changed.
- Extraction-generated JSON is not equivalent to literal source text. In particular, in-toto extraction returned a paraphrase as a quote and invented illustrative subject values. Those examples were **not used**; the actual raw primary document was subsequently read using TinyFish. Agent Skills evaluation guidance was also read in full to verify the extraction.
- Cached pages are marked below. These are criteria observed on this audit date, not a claim that moving `latest`/`main` URLs are immutable. No upstream pin was advanced.

## S1 — Lean: Validating a Lean Proof

URL: https://lean-lang.org/doc/reference/latest/ValidatingProofs/

Firecrawl scrape ID: `01a11b27-a138-7119-ae1a-bc2055115b76`. HTTP 200; cache hit from 2026-10-07T15:51:12.882Z. Relevant sections read through targeted source quotes: blue check marks, printing axioms, lean4checker, comparator/external checkers, remaining trust issues and native evaluation.

- A check mark can coexist with incomplete dependency proofs.
- `#print axioms` includes dependency axioms; `sorryAx` indicates incompleteness. Standard axioms, custom axioms and native-evaluation trust have different meanings.
- The strongest described pipeline starts with a challenge in a **trusted environment**, compares the proposed proof against that challenge, and uses enabled checkers outside the untrusted execution boundary.
- Meaning correspondence remains an assumption/review question, not something a file hash establishes.

Application: supports role-aware checking and independent verification dimensions; motivates binding all receipts to the same target, solution, configuration and trust policy. It does not certify the local validator, any OpenAI theorem or the actual execution of a checker here. None ran.

## S2 — ACM: Artifact Review and Badging v1.1

URL: https://www.acm.org/publications/policies/artifact-review-and-badging-current

Firecrawl scrape ID: `01a11b27-a141-7395-a178-eebdd8e1a70a`. HTTP 200, cache miss. Page states Version 1.1, August 24, 2020. Search first returned obsolete v1.0; the audit explicitly followed the current-version link.

ACM distinguishes **Artifacts Evaluated**, **Artifacts Available**, and **Results Validated** as independent badges. Functional artifacts are documented, consistent, complete and exercisable; results validation requires a person/team other than the authors to obtain the main results. Reproduction and replication are further distinguished.

Application: unit-test execution and artifact availability cannot be upgraded into independent result validation. The audit uses this distinction as a criterion; it awards no ACM badge and does not impose experimental reproducibility as a replacement for mathematical proof.

## S3 — Python JSON documentation

URL: https://docs.python.org/3/library/json.html

Firecrawl scrape ID: `01a11b2a-f86f-747f-9fc5-69abf41c1fd4`. HTTP 200; cache hit from 2026-10-08T00:22:13.337Z. Selected warning only, not the entire documentation.

> A malicious JSON string may cause the decoder to consume considerable CPU and memory resources.

> Limiting the size of data to be parsed is recommended.

Application: the local 28-node/5.8 KB probe shows that **post-parse graph expansion**, not just raw JSON size, must also be bounded. Python's warning motivates resource discipline; the local reproducer establishes this implementation's defect. No claim of a remotely exposed service is made.

## S4 — in-toto Statement layer v1

Primary source: https://github.com/in-toto/attestation/blob/main/spec/v1/statement.md

Verified source text: https://raw.githubusercontent.com/in-toto/attestation/main/spec/v1/statement.md

Firecrawl scrape ID `01a11b2b-dc83-70d8-b54d-b3e725344c9c`, HTTP 200/cache miss; then complete raw Markdown read through TinyFish to check extraction fidelity.

The Statement binds an attestation to a particular subject and identifies its predicate type. Each subject artifact must have a digest; subjects are assumed immutable. The source states:

> Subject artifacts are matched purely by digest, regardless of content type.

Application: borrow **explicit evidence-to-subject binding**, not a new supply-chain infrastructure stack. The proposed fix needs typed artifact identity and policy consistency; signatures, certificate infrastructure or a hosted attestation service are not required for this local v1. Digest consistency still does not authenticate authors or prove mathematical truth.

## S5 — Agent Skills format specification

URL: https://agentskills.io/specification

Firecrawl scrape ID `01a11b2a-f86e-73b1-ad25-2ef048335b53`. HTTP 200/cache hit from 2026-10-08T06:30:39.900Z. Relevant extracted sections: directory/frontmatter, compatibility, relative references and progressive disclosure.

The format requires name/description, supports metadata/compatibility, and recommends small main instructions with task-specific references loaded when needed. Search excerpt recommends keeping SKILL.md below 500 lines. The two candidates meet the size/progressive-disclosure intent. Their three-sibling dependency layout is an explicit Twin-Sparrow packaging contract, not evidence of stand-alone installation portability in every host. Top-level `version` is accepted by this local loader but should not be assumed universally portable; standardized metadata/compatibility should be reviewed for cross-host distribution.

Application: supports the compact skill cores and reference profiles. Local actual-loader tests, not the public standard, determine Twin-Sparrow activation/precedence.

## S6 — Agent Skills: Evaluating skill output quality

URL: https://agentskills.io/skill-creation/evaluating-skills

Firecrawl scrape ID `01a11b2b-dc82-7727-9045-32046ba73b83`. HTTP 200/cache hit from 2026-10-08T05:01:45.095Z; subsequently read complete page text with TinyFish.

The guidance recommends realistic prompt/input/output cases, clean contexts, comparison with no skill or the previous version, evidence-bearing grading, and human review. It warns against checks that pass regardless of the skill's value. Multiple runs are needed before interpreting variance statistics.

Application: a matrix of intended behaviors and author-written specimens is not an executed semantic evaluation. Do not relabel the 49+57 infrastructure tests as manuscript fidelity, trigger reliability, legacy compatibility or user benefit.

## S7 — OWASP LLM Prompt Injection Prevention

URL: https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html

Firecrawl search excerpt plus scrape ID `01a11b2a-f86f-776e-a382-a1548ccd66ba`. HTTP 200/cache hit from 2026-10-08T04:36:02.277Z. Selected authorization/least-privilege guidance, not a full security standard audit.

The search excerpt says to keep authorization and least-privilege controls outside the model; extracted text recommends minimal permissions and tool-specific parameter validation.

Application: the candidates are correct to label paid-consent and source-execution gates procedural. Their prose cannot become a host-enforced security claim. No prompt-injection attack or paid-generation path was executed; the inherited helper was inspected and dry-run behavior tested only.

## S8 — OpenAI Math and fork provenance via Alexandria

URLs: https://github.com/openai/math and https://github.com/Lesz-Xi/openai-math

Observed workflow: `github-com/repositories/repo` v1.0.7, digest `sha256:f2e291c93449ffba119df330b50681f39a45d60e8b8f331e9e41cdf5c9678909`.

- Upstream: public, Apache-2.0, primary language Lean, last push reported 2026-10-08T05:20:00Z, repository size 822061 KB.
- Fork: `is_fork: true`, `parent_full_name: openai/math`, Apache-2.0; reported push 2026-10-06T22:01:11Z, size 798943 KB.

Repository metadata establishes repository/fork provenance, **not mathematical validity, complete source coverage or the immutable commit identity**. The separately rechecked local snapshot is pinned at `adc7f1241b42e322a6451854ab7e4b4c146bf78a`: all 60 source files were compared by SHA-256, Git blob identity and the external clone's pinned tree. See [source-integrity.json](source-integrity.json). Current upstream metadata differs from the acquisition baseline; that is not permission to silently refresh.

## S9 — Pinned local primary corpus

- `../upstream/README.md`: mixed verification stages, potential unformalized-result issues, version history, manuscript-specific citations, abridged reasoning summaries.
- `../upstream/lean/ComparatorChallenges/BoundedTreewidthL1.json`: named challenge/solution, three permitted standard axioms, `enable_nanoda: false`.
- `../pilot-sources/.../build/source/main.tex`: main statement excludes a uniform positive Hessian lower bound and affine-metric completeness; final construction restricts to `sqrt(1+t^2)` on the t-axis.

These support the profile's caution and the pilot's bounded interpretation. No independent proof, bibliography, novelty or whole-corpus review was completed in this audit.
