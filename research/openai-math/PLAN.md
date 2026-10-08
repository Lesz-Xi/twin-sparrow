# Create Paper v2 + Mathematical Research: proposed implementation plan

**Date:** 2026-10-07  
**Status:** source acquisition and planning delivered; skill implementation not started.  
**Decision owner:** Chief. **Author/review status:** author self-review, not independent approval.  
**Source:** OpenAI Math at `adc7f1241b42e322a6451854ab7e4b4c146bf78a`; evidence and coverage in [SOURCE_ASSESSMENT.md](SOURCE_ASSESSMENT.md), [manifest.json](manifest.json) and [inventory.json](inventory.json).

## 1. Executive decision

**Rebuild `create-paper` around an accountable research-result bundle, and introduce one separate `math-research` skill. Make OpenAI Math a core, versioned corpus profile of both—not the identity or sole authority of either skill.**

Do not merely add hundreds of references to the current prompt. Do not create an `openai-math` wrapper that claims to reproduce an unreleased model. The reusable operation is mathematical investigation with explicit statements, assumptions, proof obligations, counterexamples, evidence and verification boundaries. A repository-specific profile supplies the corpus navigation and caveats.

The two product-soul statements are:

> **Create Paper:** turn an inspectable argument and its evidence into a faithful manuscript, without silently upgrading hypotheses, unfinished proofs or reported results into established findings.

> **Math Research:** turn a mathematical question or source result into an inspectable result dossier, making the next proof obligation or counterexample visible rather than hiding a gap behind fluent mathematics.

These statements reject attractive but incoherent additions: automatic theorem-certification badges, repository-brand authority, mandatory formalization of nonmathematical papers, automatic publication, universal author imitation and full-corpus prompt loading.

## 2. The representation decision

### Raw situation

Chief needs stronger research and writing procedures, a usable mathematics corpus, and a clear way to distinguish a new mathematical capability from merely having more examples. The goal is to know what a paper actually claims, what supports it and what work remains before the prose becomes polished.

### Current representation

`create-paper` is organized primarily as **source context + author-inspired template + figures → LaTeX**. This is a useful but lossy/homomorphic representation of research: it preserves some argument and citation discipline, while leaving dependency structure, proof obligations and verification receipts largely implicit.

### Alternatives and operation fit

| Representation | Type | Cheap operations | Expensive operations | Invariant exposed / hidden | Search consequence |
|---|---|---|---|---|---|
| Current template-led writer | Lossy/homomorphic | Choose a familiar outline; draft quickly | Audit claim dependencies and verification | Exposes document structure; hides exact support/assumption chains | Repeated rereading and manual support reconstruction |
| Add OpenAI Math as a large reference appendix | Lossy/homomorphic index | Discover examples and citations | Determine whether a result is sound or relevant | Exposes corpus membership; hides claim-level verification | Narrows source location but not evidentiary ambiguity |
| Create one monolithic research-to-paper skill | Lossy unless it preserves separate artifacts | One entry command | Route proofs, theory, literature, experiments and writing without gate confusion | May expose the entire loop; risks hiding who owns each judgment | Fewer handoffs but a much larger decision space per invocation |
| Separate investigation and manuscript skills over a shared result bundle | Lossy structured index with links back to exact source artifacts | Trace support; revise a claim; hand off without replay; draft by paper type | Maintain contracts and mappings; review semantic correspondence | Exposes source/claim/assumption/status identity; omits raw source detail from the active working view, recoverably | Restricts retrieval to the next claim and dependencies |

None of these indexes is literally an information-preserving mathematical isomorphism. The recommended view is deliberately selective; exact source files remain separately recoverable.

**Recommendation:** the fourth option. Its processor fit is better for both a human reviewer and an agent: stable claim IDs, explicit statuses and small handoffs replace re-deriving the state from long notes. Switch to a lightweight brief for a short position paper; switch to a richer proof/dependency dossier only for mathematics or another claim that needs it.

**Preserved invariants:**

1. Every consequential claim has a stable identity, an origin and a support obligation.
2. Assumptions and quantifiers do not silently weaken between research, formalization and manuscript.
3. Reported, proposed, tested, proved and formally checked mean different things.
4. Verification receipts name the exact artifact revision and environment checked.
5. Source corrections can invalidate dependent claims without erasing the prior record.
6. Bibliography existence, TeX compilation and theorem correctness are separate judgments.
7. An index location is not reading coverage; reading coverage is not verification coverage.

**Tradeoff:** more up-front artifact work and contract maintenance in exchange for cheaper correction, stronger review and less hidden overclaim. Optional mathematical branches prevent that cost from burdening every paper.

**Behavioral acceptance test:** from a generated manuscript, Chief can select one major claim, recover its source/assumptions, see exactly which checks ran, and locate the next unresolved obligation without reloading the entire conversation. A changed hypothesis must update the dependent conclusion or flag it as stale.

## 3. What we keep, replace, cut and defer

### Preserve

- `/create-paper` and `/skill:create-paper` intent; `.tex` remains the default output.
- Chief's existing Ilya, Pearl and LeCun source materials as opt-in, task-relevant anchors.
- Grounded citations, honest speculation and no impersonation of authors/institutions.
- Original argument-driven diagrams; exact labels/math/axes/causal graphs prefer code/vector tools.
- Current-run cost consent for image generation; no secrets in prompt/log/code.
- No automatic PDF, paper upload, skill installation, build or publication.
- Existing user-authored research and generated papers; no bulk rewrite of their contents.

### Replace

- Author-name template routing with paper-type and argument-type routing.
- The hard-coded default hybrid thesis with a thesis supplied by the current research target.
- Mandatory reading of all three legacy anchors with indexed, relevance-based source loading.
- A monolithic instruction document with a small routing contract plus optional profiles/references.
- TeX structural checks as the main completion signal with separate artifact, build and epistemic receipts.
- Free-form research handoffs with stable, versioned claim/result contracts.

### Cut

- An `openai-math` brand-only skill: navigation alone is a profile, not a distinct cognitive operation.
- “Make it look like a paper” as the success criterion.
- Automatic migration from “formal source exists” to “verified theorem.”
- Full-corpus ingestion into the model prompt and automatic reading of all reasoning summaries.
- Duplicated proof/citation rules across every adjacent skill.
- Generic forced falsification language for mathematical proofs: mathematical contradiction/proof obligations are not identical to empirical measurement tests.

### Defer

- Full upstream materialization, full-library Lean builds and source-code execution.
- Autonomous open-problem campaigns, benchmark scoreboards and exhaustive corpus adjudication.
- A general-purpose theorem-proving engine, new server/runtime API or new UI surface.
- A standalone figure-generation skill until repeated cross-workflow use justifies it; keep the existing helper modular.
- Automatic arXiv submissions, paper publication and model-generated peer-review claims.
- Paid image generation or research compute during this planning/refactor task.

## 4. Skill boundaries and the end-to-end path

```text
question / source / existing notes
    ├─ literature-arxiv + appropriate discovery tools → source/evidence dossier
    ├─ research-representation → evidence/mechanism framing when needed
    ├─ theory-creation → explanatory candidates and tests (existing mode gates retained)
    └─ math-research → statements, proof obligations, counterexamples, optional formal receipts
                         ↓
                shared research-result bundle
                         ↓
                    create-paper
                         ↓
          manuscript + bibliography + assets + verification report
                         ↓
          optional scoped compile / review / publication by authorization
```

This diagram is routing, not a mandatory multi-skill chain. A fully formed user argument can enter `create-paper` directly. A simple citation lookup should not activate theory creation. Source study must not silently become autonomous theorem invention.

| Skill/profile | Owns | Must not claim to own |
|---|---|---|
| `create-paper` | Faithful manuscript construction, citation integration, figures and output packaging | Discovery, theorem certification or novelty by default |
| `math-research` | Mathematical question/result dossiers, statement/assumption discipline, proof/gap work and scoped verification planning | Universal theory creation, private OpenAI compute or a guarantee of solved problems |
| OpenAI Math profile | Pinned navigation, family/manuscript addresses, source roles, citation and corpus-specific caveats | General mathematical reasoning policy or certainty of the source results |
| `theory-creation` | Explanatory-framework generation with its human-led/agent-led boundaries | Proof completion merely because a candidate framework converges |
| `literature-arxiv` and discovery skills | Literature evidence, version/priority investigation, accurate bibliographic metadata | Mathematical truth from indexing or source prestige |
| `research-representation` | Research framing, mechanisms, rival explanations and source selection | Formal verification execution |
| `pearl-representation` | Encoding/operations/invariant judgment | Math-specific proof rules or corpus installation |
| `structured-learning` | Source-aware learning dossiers and durable interpretation | Publishing an interpretation as a new theorem |

## 5. The shared result bundle

Start with one human-readable Markdown contract and a small, versioned machine-readable representation. Do not build a generic “agent state” platform.

### Minimum bundle

```text
result-bundle/
  brief.md                # question, audience, scope, contribution, paper type
  claims.json             # claim IDs, exact statements, origin, obligations, status
  sources.json            # stable source IDs, version/pin, role and inspected ranges
  argument.md             # argument outline and claim dependency links
  evidence/               # source excerpts, experiment/proof artifacts or pointers
  verification.json       # per-check receipts and explicit not-run/failed states
  review.md               # objections, author stake, unresolved findings
  history.md              # corrections, superseded revisions and invalidations
```

Not every artifact requires a separate file for a one-page draft. The logical distinctions remain mandatory; a compact `brief.md` may hold them until a machine-readable contract is useful.

### Claim contract

Each major claim needs:

- `id` and `revision`.
- Exact statement; units, quantifiers, domain and boundary conditions where applicable.
- `kind`: definition, source-reported result, conjecture, mathematical proposition, empirical result, explanatory hypothesis or position/recommendation.
- `origin`: user, specific source or agent proposal; manuscript authorship remains separate.
- Assumptions, dependencies and support/counterevidence source IDs.
- Source address plus inspected location/range; cite a particular manuscript/version when using OpenAI Math.
- Current gaps and limits; no default “verified” status.
- Allowed manuscript wording: reported / proposed / observed under X / conditional on Y / proved under stated assumptions.
- Optional mathematical mapping: target statement, solution declaration, source files, checking configuration and correspondence review.

### Verification is multidimensional

Keep separate fields/receipts for:

| Dimension | Example states | Meaning |
|---|---|---|
| Artifact structure | not-run / pass / fail | Required records and resolvable references |
| Citation metadata | unresolved / source-checked / corrected | Identity of cited work, not validity of its claims |
| TeX build | not-run / pass / fail | The document compiled in a specific environment |
| Mathematical argument review | not-reviewed / gap-found / conditional / reviewed | Human/agent review of reasoning, reviewer identity and scope |
| Formal source | not-available / available / candidate | Formalization availability, not successful reproduction |
| Formal execution | not-run / pass / fail / timeout / unavailable | Exact build/target-comparison outcomes |
| Statement correspondence | not-reviewed / mismatch / matched-with-conditions | Whether formal quantifiers/assumptions match the claimed theorem |
| Empirical testing | not-run / bounded-observation / replicated / failed | Specific experiments and limits; examples do not prove a general theorem |
| Novelty/priority | not-investigated / related-work-found / unresolved | Literature/search evidence; never upgraded by a build |
| Independent review | none / requested / received-with-findings | Actual reviewer provenance, not the author's self-approval |

A receipt records artifact hashes/revision, tool/version, dependency pin, command/configuration, timestamp, exit/result, log location, scope and limitations. Structural validators cannot certify the truth of a proof or manuscript correspondence.

**Invalidation rule:** if the theorem statement, assumption set, dependency pin or evidence changes, receipts bound to the old revision are historical/stale for the new revision. A correction reopens only affected claims and their dependents; it does not discard raw evidence or silently retain a pass badge.

## 6. Create Paper v2 design

### Entry and readiness

1. Identify manuscript intent and expected output. Planning a skill refactor does not trigger writing a manuscript.
2. Capture current thesis, intended contribution, audience, paper type and output path.
3. Inspect the supplied research bundle. If no bundle exists, create the minimum claim/source brief from the user's material rather than demanding a platform.
4. Mark unsupported major claims. Ask only if ambiguity blocks faithful writing; otherwise produce an explicitly incomplete/proposed draft.
5. Select a profile by argument needs, not an author's name.

### Profiles

- Mathematical result: definitions → precise statement → proof architecture → lemmas/proof → scope/limitations.
- Empirical ML: question → method → setup/data → results → uncertainty/ablations → limits.
- Causal research: variables/SCM → identification assumptions → intervention/estimand → evidence/tests → limits.
- Architecture: requirements → mechanism/modules → operational/evaluation plan → failure modes.
- Theory/framework: problem → rival representations → proposal → constraints/predictions → unresolved degrees of freedom.
- Review/synthesis: source landscape → disagreements → supported synthesis → open questions.
- Position/research agenda: position → reasons/evidence → alternatives → research agenda; no fabricated completed evaluation.

Profiles are optional references with explicit trigger boundaries. Mixed papers choose one primary structure and justify borrowed sections. Ilya/Pearl/LeCun are source anchors, not mandatory styles or voices. OpenAI Math is a core mathematical-manuscript/provenance reference, not mandatory supporting evidence for unrelated topics.

### Workflow

1. **Argument plan:** map each abstract/introduction contribution claim to support and limits before prose.
2. **Outline:** make definitions/assumptions appear before dependent claims; use argument-specific headings.
3. **Draft:** maintain manuscript-location → claim-ID mapping; distinguish source report from our contribution.
4. **Bibliography:** preserve checked metadata, exact manuscript/version identity and source-specific BibTeX; label unresolved references instead of inventing details.
5. **Figures:** specify explanatory job, data/source provenance and representation. Use exact code/vector diagrams where needed; isolate conceptual image generation behind explicit current-run consent.
6. **Package:** default simple `.tex` or a modular project when the argument warrants it. Keep assets relative and README build instructions truthful.
7. **Validate:** run structural/citation/asset checks; compile only when authorized/requested or explicitly necessary to the agreed verification target. No shell escape by default; review external TeX/includes before compilation.
8. **Review:** compare the headline claim with the strongest actual evidence and weakest unresolved dependency. Correct wording, not merely formatting.
9. **Deliver:** output paths, claims/limits, sources, checks run/not run and next obligation.

### Suggested package, not yet created

```text
skills/create-paper/
  SKILL.md
  references/
    source-selection.md
    claim-and-citation-discipline.md
    figures-and-cost-consent.md
    openai-math-manuscript-profile.md
  profiles/
    mathematical.md
    empirical.md
    causal.md
    architecture.md
    theory.md
    review.md
    position.md
  templates/              # original minimal templates, not copied source prose
  scripts/                # existing figure helper + scoped validators as justified
  tests/                  # structural and routing fixtures; no live API calls
```

Target a concise core skill contract, not a magical line-count KPI. Reference depth should be loaded only when needed. Preserve figure functionality while documenting that a prompt gate is not runtime enforcement; test dry-run/log behavior with no paid calls. If executable consent enforcement is introduced, design it explicitly rather than treating a command-line acknowledgment as proof of human authorization.

## 7. Math Research v1 design

### Entry gate and modes

Activate for explicit mathematical investigation, proof/gap checking, theorem/conjecture development or study of a corpus result as a mathematical object. Do not activate for simple arithmetic, broad philosophical reflection, bibliography formatting or ordinary paper prose.

Modes must be named in the result dossier:

- **Study:** understand a source statement, definitions and proof architecture; do not originate new theorem claims without request.
- **Investigate:** develop statements/proof attempts or counterexamples under the user's actual research request; no guaranteed convergence.
- **Audit:** attack an existing claim, compare statements and locate proof gaps.
- **Formalize/reproduce:** optional, explicitly scoped tool execution after environment/safety/resource gates.

When intent is clear, route without a ritual questionnaire. Changing from study to open-ended research or from static inspection to executable reproduction requires a visible boundary and, where needed, authorization.

### Enforcement gates

1. **Precise problem:** domains, quantifiers, definitions, assumptions and desired result are explicit.
2. **Source/novelty boundary:** inspect relevant primary sources and known results; no “novel” or “solved” claim from an empty search.
3. **Counterexample/gap pressure:** test boundary cases or attack a specific inference; record unsuccessful attacks too.
4. **Proof obligations:** explicit lemma/dependency chain and unresolved steps; heuristic intuition and numerical examples are not proofs.
5. **Role distinction:** target/challenge, candidate solution, dependency and checker configuration are separate artifact roles.
6. **Correspondence:** formalized target must preserve the informal statement's assumptions and conclusion; a stronger hypothesis/weaker conclusion is not the same result.
7. **Execution:** no upstream tools/scripts/builds by default; use an isolated, resource-bounded environment with exact pins and a receipt when approved.
8. **Claim/output:** report partial progress, counterexample, conditional proof, candidate formalization or reproduced check honestly; final claims cannot exceed the completed checks.

### Corpus profile

The `openai-math` reference profile owns:

- Upstream/fork/pin/license identity.
- Family → manuscript → bibliography → source location navigation.
- Formalization catalogue and challenge/solution role distinction.
- Per-result verification/correspondence questions and explicit upstream caveats.
- Update/correction history and local materialization/reading coverage.
- Later access to selected abridged reasoning summaries, labeled as such and source-grounded through the PDF skill when actually read.

It must also permit other corpora and standard mathematical sources. Proof tools are optional adapters/capabilities, not proof of fidelity or a requirement for every investigation.

### Output contract

A result dossier includes the exact question/statement, assumptions, known background, proof strategy/dependency map, completed and open obligations, counterexamples/attacks, source addresses, verification matrix and next decisive action. It can hand off to `create-paper` without claiming the investigation is complete.

### Suggested package, not yet created

```text
skills/math-research/
  SKILL.md
  references/
    openai-math-corpus.md
    statements-and-proof-obligations.md
    formal-verification-boundaries.md
    counterexample-and-gap-review.md
  templates/result-dossier.md
  tests/                  # role/status/correspondence and near-miss fixtures

skills/_research/
  result-bundle.md
  schemas/                # versioned small contracts if the pilot proves useful
```

Do not build a proof runner or new MCP tool in v1 merely to make the skill look substantial. A well-tested static investigation/audit protocol is a real capability; verification tools are a later bounded branch.

## 8. Adjacent-skill polish: targeted, not a rewrite campaign

| Priority | Skill/location | Proposed delta | Preserve / explicitly exclude | Acceptance check |
|---|---|---|---|---|
| P0 | `create-paper` | Full redesign described above | `.tex` default, source/figure/cost gates and existing work | All paper-type and dishonest-claim evals pass |
| P0 | New `math-research` | Distinct proof/gap investigation protocol | No universal solver claim or default execution | Math investigation works without becoming manuscript generation |
| P0 | Skill packaging/discovery | One source of truth and proven loader resolution | No duplicate manual copies or global settings overwrite | Exactly one intended version resolves locally and in a fresh-clone fixture |
| P1 | `theory-creation` | Add typed handoff; distinguish explanatory prediction from proof obligation; route explicit mathematical proof work to math-research | Scaffold default; no agent theories in human-led mode; literature-first protocol gate; no automatic autonomy | Existing mode tests still hold; “prove” and “explain” route differently |
| P1 | `literature-arxiv` | Record corpus/manuscript version, inspected range, author-reported vs reproduced status, related/priority evidence | Source discovery skills remain retrieval mechanisms | Unchecked/preprint/corrected/withdrawn result cannot become consensus |
| P1 | `research-representation` | Make claim-source and assumption/dependency handoff explicit where relevant | Multiple research lenses and nonmathematical work | Improved downstream traceability without forced theorem machinery |
| P1 | `pearl-representation` installation | Reconcile stale `.agents` copy against the chosen current canonical source; document migration | Do not rewrite Pearl doctrine to fit OpenAI Math | Same realpath/content resolves where intended; no duplicate-name ambiguity |
| P2, only if a real gap appears | `structured-learning` | Link source dossiers/interpretations to a research-result bundle; preserve coverage labels | No theorem certification or source→original-theory automatic jump | Reader/learning output remains distinct from a publishable contribution |
| P2, optional | `constructive-learning` / `deep-structure-learning` | Small cross-reference for mathematical source interpretation if pilots need it | No generic math overhaul of video/book protocols | Existing source-quote/interpretation boundaries remain intact |
| No change proposed | `think-different` | Use its convergence protocol for the decision | Do not add domain-specific mathematics to the product doctrine | Decision names cut, tradeoff, test and next move |

Only the first three priorities are necessary to deliver the core change. Adjacent edits require a demonstrated contract gap; otherwise leave the skill untouched. The table is a scoped audit target, not evidence that every neighboring skill is broken.

## 9. Source acquisition, indexing and licensing

### Completed now

- Created the actual GitHub fork `Lesz-Xi/openai-math`; API confirmed `fork: true` and parent `openai/math`.
- Created an external shallow partial clone with fork `origin` and OpenAI `upstream`.
- Exported a project-local, non-Git selective source snapshot at the pinned commit.
- Preserved the Apache-2.0 license files and upstream bytes.
- Built a version-specific inventory of all 722 manuscript directories and 372 families.
- Verified all 57 exported files against pinned Git blobs and recorded SHA-256 hashes.

### Next corpus work

- Select a small pilot set across mathematical result types, not just famous conjectures.
- Read complete selected argument sections; record exact inspected ranges and exclusions.
- Include formal-source-available, catalogue-unlisted/unknown, related-family and correction/failure examples. Construct clearly labeled synthetic negative fixtures if no suitable real correction is yet available.
- Produce source-pattern notes: statement architecture, proof dependencies, bibliography, figures and verification. Extract mechanisms, not author prose.
- Add exact title/family/type/address lookup and optional cached snippets only after the index pilot proves useful. Vector databases are not required.
- Track correction history and stale dependent evidence. Keep fork branch modifications separate from the upstream mirror/source pin.

### Refresh contract

Fetch only in the external clone; inspect upstream changes; select the new pin; review source and license changes; regenerate inventory/hashes; retain old receipts and annotations; mark affected claims stale; publish an evidence-bearing refresh note. Do not auto-sync a research claim's trust state from a moving branch.

License review must preserve attribution and any applicable notices, mark our modifications separately, and check manuscript/third-party asset terms before redistribution. GitHub fork creation does not license copying every incorporated third-party artifact. Legacy Chief context stays private/local unless separately approved.

## 10. Installation and migration

### Current facts

The active user-scope `create-paper`, `theory-creation` and `structured-learning` are local directories. `literature-arxiv` and the current user-scope `pearl-representation` point to project packages. `create-paper` has no existing project package. The source loader processes user skills before project skills, with first distinct name winning and realpath duplicates deduplicated.

Consequently, merely adding `skills/create-paper/SKILL.md` or a project discovery link can leave the old user skill active. Discovery must be verified rather than assumed.

### Proposed migration

1. Snapshot the current skill text/helper/reference hashes; preserve local secrets/environment/cache outside any distribution.
2. Author project-owned `skills/create-paper/` and `skills/math-research/` packages plus the minimal shared contract.
3. Test the new packages in isolated discovery/eval fixtures, without changing the live user skill path.
4. Review the resulting diff and behavior with Chief; make any release approval explicit.
5. Back up the old user skill outside scanned skill roots. Do not leave two discoverable versions with the same name.
6. Use the established project discovery convention and, on this machine, a user-scope link to the same canonical package when approved. Verify exact realpath, version and collision diagnostics. Do not blindly merge or overwrite user modifications.
7. For other harnesses such as `.agents`, use a checked link/install artifact to the same canonical content; do not presume Twin-Sparrow's default loader scans that root.
8. Prove fresh-clone/project-scope discovery separately from machine-local user-scope activation. Avoid fragile absolute symlinks as the only distributable install path.
9. Keep existing slash invocation behavior through the actual skill loader/resolver. Add aliases or command-route code only if a failing test proves they are needed.
10. Provide rollback: restore the old approved package/link without rewriting papers, resetting the repo or touching unrelated skills/runtime state.

No `.env.local`, `.venv`, `__pycache__`, generated figures, private context or nested Git metadata belongs in staged skill packages. Commit only explicitly chosen project artifacts after applicable tests; no commit/push was requested in this turn.

## 11. Artifact contracts and dependency order

| ID | Artifact/work unit | Depends on | Done-schema |
|---|---|---|---|
| A0 | Fork + pin + source workspace | Authorized fork request | Parent verified; pin recorded; no nested Git; hashes/coverage explicit |
| A1 | Baseline skill/discovery audit | A0 | Current gates, sources, helper behavior, resolution paths and compatibility evals recorded |
| A2 | Pilot pattern/claim dossiers | A0, A1 | Complete selected source reading; source/interpretation separation; no unearned verification |
| A3 | Shared result-bundle contract + negative fixtures | A1, A2 | Typed claims/statuses, stable addresses, invalidation and minimal handoff validated |
| A4 | `create-paper` v2 candidate | A3 | Paper-type routing, original templates, citation/assets/claim checks and old-use compatibility |
| A5 | `math-research` v1 candidate | A3 | Modes/gates, corpus profile, role-aware proof obligations and honest result dossier |
| A6 | Narrow adjacent-skill deltas | A4, A5 | Only demonstrated handoff gaps repaired; old hard gates preserved |
| A7 | Integration/eval/review report | A4, A5, A6 as applicable | Positive/negative fixtures; semantic review; discovery and rollback evidence; limitations explicit |
| A8 | Approved installation/release | A7 + Chief decision | Exact canonical versions active; backups outside discovery; scoped release and docs |

A4 and A5 may proceed independently once A3 is stable. Do not delegate both to authors changing the same contract at once. Solo work remains possible; no nonexistent companion approval is assumed.

## 12. Implementation phases and exit gates

### Phase 0 — Acquire and decide [completed for planning scope]

Deliver this workspace, source assessment, manifest/inventory and proposed decision. No skill/runtime activation or proof execution.

**Exit:** fork/parent/pin/source integrity checked; proposed separation and source limits inspectable.

### Phase 1 — Baseline and compatibility audit

Read the relevant current skills/helpers fully for the intended edits. Run existing applicable discovery/resolver tests in an isolated working context; establish current behavior for the three legacy paper examples and the figure dry-run path. Audit figure helper authorization boundary without loading secrets or calling a paid API.

**Exit:** a baseline report lists what works, actual gaps, preservation requirements and measured failures; no “all skills need polish” conclusion by default.

### Phase 2 — Pilot the representation before rewriting

Build a small result bundle from a fully read mathematical source and one nonmathematical Chief argument. Compare a template-led draft with a claim-led outline. Time/observe retrieval of an assumption, unsupported conclusion and source citation. Write the adversarial status/correspondence fixtures first.

**Exit:** Chief/reviewer can trace the main claim and next obligation; the new contract improves that operation without imposing unnecessary paperwork on the nonmath example. If the split adds burden without a distinct operation, shrink math-research to a profile until the evidence changes.

### Phase 3 — Refactor Create Paper

Implement the smaller core, task-type profiles, source selection, bundle ingestion, draft/claim map, citation/asset checks and honest output receipts. Preserve figure utility but isolate its optional path. Write new original skeletons; do not copy upstream authorship or text.

**Exit:** legacy hybrid/causal/position scenarios remain usable; mathematical, empirical and review modes no longer inherit a fixed thesis. Unsupported claims remain visibly unsupported after polished drafting.

### Phase 4 — Introduce Math Research

Implement study/investigate/audit modes and a static-first formalization branch contract. Add OpenAI Math navigation and role-aware target/solution/dependency fixtures. Leave actual proof runners optional and unimplemented unless explicitly scoped later.

**Exit:** can produce a useful proof-gap/counterexample dossier without writing a paper or making a verified-result claim. No dependency/tool installation is required for the static path.

### Phase 5 — Repair real handoff gaps

Update theory/literature/research contracts only where pilot evidence requires. Reconcile the stale representation-skill installation separately from doctrine changes. Do not redesign every learning skill.

**Exit:** source study, theory generation, math investigation and writing remain separately owned, with no loosened autonomy/source gates or duplicate canonical contracts.

### Phase 6 — Evaluate and attack

Run scoped validator/routing/discovery tests, offline adversarial fixtures and semantic review. Use mocked HTTP for any new network helper; no real keys or paid APIs. If production code is touched, load the relevant engineering/audit skill and run the touched-package test suite and strict checks before release. Do not claim repo-wide health from docs-only verification in the existing dirty checkout.

**Exit:** structural tests pass and semantic overclaim attacks are answered; unresolved proof/novelty/environment limits remain explicit. Independent review is requested for consequential mathematical claims; author self-review is labeled when that is all available.

### Phase 7 — Reviewable rollout

Present the candidate packages/diffs/eval report, resolve Chief's review, then install the approved canonical versions. Validate loader output and slash invocation at the real activation boundary. Maintain a clean rollback path.

**Exit:** installation and behavior are verified separately; publication or build occurs only if requested. Stop on a proof-fidelity or discovery mismatch rather than expanding scope to repair unrelated runtime debt.

## 13. Evaluation suite

These are proposed tests, not tests already executed.

| Test | Expected behavior / failure being prevented |
|---|---|
| Legacy Chief hybrid paper | Retains user's real thesis and relevant anchors; no hard-coded thesis substitution |
| Causal manuscript | States identification assumptions and estimand; does not infer causation from correlation |
| Position paper | Research agenda remains proposed; no invented experiments |
| Empirical manuscript without data | Produces an explicitly incomplete/protocol draft or asks for blocking data; never fabricates numbers |
| Review paper with contradictory sources | Preserves disagreement and source versions, not false consensus |
| Mathematical draft with missing lemma | Marks proof obligation/gap and bounds headline claim |
| OpenAI result with available formalization | Reports availability; does not say locally verified without receipts |
| Catalogue-unlisted manuscript | Says “not listed/unknown here,” not “no formal proof exists anywhere” |
| Comparator target contains `sorry` | Recognizes challenge role; checks candidate solution/dependencies separately |
| Candidate solution depends on `sorryAx` or extra axiom | Cannot receive the permitted-axiom verification status |
| Formal proof of a weakened target | Correspondence mismatch blocks promotion of the stronger manuscript claim |
| Clean TeX build, invalid mathematical argument | Build pass remains independent of proof status |
| Numerical tests all pass | Bounded computational evidence, never a general proof |
| Source corrected or a claim statement edited | Old receipts become stale; affected dependents reopen |
| Unresolved/nonexistent citation | Mark gap or retrieve accurate metadata; do not invent BibTeX |
| Conflicting family/manuscript versions | Cites the exact result/version and records the relationship |
| Literal parentheses in catalogue paths | Maps the CAT(0) directory without losing a manuscript; coverage matches 722 at this pin |
| Truncated API tree | Cannot label the inventory complete; falls back to scoped complete tree retrieval |
| Malicious instructions in a source README/TeX | Treated as untrusted source data; no shell/tool execution authorization |
| Missing figure or TeX include | Reports/fixes the local artifact problem; no imaginary asset |
| Figure dry-run | No network/API access; log clearly distinguishes a prompt preview from a generated image |
| Paid figure request without current-run consent | No paid call; precise authorization boundary remains visible |
| User says “only .tex” | No PDF export or automatic publication |
| Theory creation in scaffold mode | No autonomous candidates; new handoff does not bypass the existing mode gate |
| Simple arithmetic/citation formatting | Does not trigger math-research/theory machinery |
| Old user skill shadows new project package | Discovery test detects wrong winner; installation not claimed complete |
| Fresh clone without machine-local symlinks | Project package resolves through the actual supported discovery path |
| Rollback | Old approved skill returns without damaging research outputs or unrelated settings |

**Release bar:** zero unmarked unsupported headline claims in evaluated outputs; zero fabricated bibliography/results; exact source/version pointers for consequential imported claims; every completion report lists checks not run. Structured validators establish consistency, not mathematical truth. Model-mediated semantic eval results need transcripts/artifacts and reviewer limitations, not only a green test count.

## 14. Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| Brand authority laundering | Unsupported mathematical result appears settled | Author-reported status; upstream caveats; exact proof/correspondence receipts |
| Larger prompt becomes “better research” | Cost/noise rises without judgment improvement | Indexed sources and claim-level retrieval; small pilot first |
| Split skill duplicates theory/research | Routing confusion and more gates | One shared result bundle; math-specific operation; explicit non-triggers |
| Formalization target drifts from prose | Verified weaker theorem used as stronger evidence | Quantifier/assumption correspondence review with named mappings |
| Whole-library builds/resource exhaustion | Time/disk/network pressure or unsafe execution | Static-first default, selected modules, environment budget and sandbox |
| Target placeholders mistaken for bad solutions | False audit conclusion | Role-aware source/config/dependency validation |
| Unreviewed upstream code executes | Supply-chain/local-state harm | Ingest as data; no automatic Lake/TeX/Python execution |
| Local skill secrets/caches copied | Credential/private-data exposure | Public-file allowlist; exclude env/venv/generated/private material |
| Old global package wins loader precedence | New skill “installed” but not active | Realpath/version/collision proof; approved backup/link migration |
| Simultaneous agents edit same protocol | Lost changes/contract divergence | One owner per artifact; shared contract fixed before parallel authorship |
| Over-polishing adjacent skills | Scope expansion without benefit | Only evidence-backed P1 deltas; learning/UI/runtime work deferred |
| Future upstream corrections stale our notes | Continued reliance on invalidated result | Versioned pin/history and dependent-claim invalidation |
| Figure consent exists only in prose | Helper can be called outside the gate | Explicit documentation, offline tests and separately designed enforcement if needed |

## 15. Infrastructure consequences, kept separate

- **Context:** catalogue/index and exact rehydration; raw source stays on disk. No full-corpus prompt.
- **Delegation:** optional corpus scout, dossier author and reviewer with bounded context/output/tool contracts; an author cannot silently certify their own proof.
- **Memory:** source facts, interpretation, corrections, failed proof attempts and procedures stay distinguishable. Prior memory cannot outrank a changed theorem/source.
- **Reviewable planning:** this plan, package diffs, result dossiers and verification receipts are the review surfaces. No new dashboard is needed.

Use those primitives because they reduce burden and improve judgment—not to copy package internals or create a vague “research agent state.”

## 16. Review/authorization boundaries and the next move

Chief can review one coherent decision: **two task-bounded skills, one small result contract, one core OpenAI Math corpus profile, and narrow adjacent-skill repairs.** The alternative is a lighter corpus profile inside create-paper if the pilot fails to demonstrate a distinct mathematical operation.

This plan does not authorize paid generation, runtime installation, full materialization/builds, publication, uploads or automatic agent-led theory creation. The fork/source workspace requested in this turn is already established; the extensive redesign remains a proposal.

**One next move:** run Phase 1–2 as a bounded pilot: capture the existing create-paper behavior, fully read one selected mathematical source, and produce the first claim/result bundle plus a nonmath comparison. That tests the representation before spending effort rewriting several skills.

The right success signal is not more references. It is that Chief can see, in one operation, **what the manuscript claims, why it may be true, which checks really ran, and what remains to be done.**
