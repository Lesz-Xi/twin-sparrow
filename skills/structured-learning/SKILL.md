---
name: structured-learning
metadata:
  version: 2.0.0
description: >
  Turn books, PDFs, long-form sources and chapter archives into source-grounded living learning instruments: measured structure, chapter dossiers, book-specific epistemic labels, a critique layer (gap atlas) searched fairly in both directions, checked sources and figures, a current verdict with an independent cold review, constructive distillations, durable note attachment and correction, promotion of surviving rules into skills, and optional Reader publication. Use when the user invokes /structured-learning or @structured-learning, asks to build a structured learning workflow, living book schematic, chapter dossier system, gap atlas or book verdict, constructive or spiral distillation, or a source-aware reading instrument, or wants a book transformed into a durable re-reading system rather than summarized once.
---

# Structured Learning — Source to Living Instrument (v2.0)

*v2.0, 2026-10-27. Adds what building the* AI Native *schematic taught (`~/.twin-sparrow/agent/memory/Book Schematics/AI_Native/`):*
- *the critique layer and its three reading rules;*
- *source and figure checks;*
- *a verdict with the current view on top;*
- *an independent cold review;*
- *correction propagation;*
- *a promotion handoff to skills.*

*Templates moved to `references/`. The rules carry their ledger ids (`an-…`) from `~/.twin-sparrow/agent/memory/Skill Doctrine/ledger/ai-native.yaml`. v1 (2026-08-20) is archived at `~/.agents/skills/_archive/structured-learning-2026-10-27/`.*

## Purpose

Transform a long-form source into a durable system for understanding, rereading, criticizing fairly, correcting and carrying forward:

```text
raw source → measured structure → source-grounded dossiers → cross-chapter index
→ checked sources and figures → critique layer → verdict → independent review
→ constructive distillations → future notes and corrections → rules promoted into skills
```

The source stays recoverable. Interpretation becomes useful without becoming invisible. Incomplete work stays visibly incomplete.

## Product soul

> Turn a finished source into a living, source-aware learning instrument that reveals structure, explains mechanisms, judges the source fairly in both directions, and becomes more useful when reread — without confusing the source with the learner's construction.

This rejects:
- flat summaries;
- ungrounded inspiration;
- fabricated completeness;
- verdicts surer than their evidence;
- presentation layers that silently become canonical.

## The representation decision

**The inherited representation is "summarize this book."** It makes recall cheap and hides five things:
- where each claim came from;
- what the chapters actually do;
- tensions and uncertainty;
- cross-chapter structure;
- the difference between what the source says and what the learner makes of it.

**The chosen representation is a source-grounded learning compiler.** Its real object is the recursive learning loop: locate → inspect → understand → explain → test an interpretation → criticize it fairly → carry one question forward → return with new evidence.

**Invariants that must stay visible:**
1. **Source address:** where a consequential claim came from (PDF positions or print pages; say which).
2. **Coverage status:** what was inspected, how, and what was not.
3. **Layer identity:** source dossier versus constructive interpretation.
4. **Epistemic status:** the book-specific label on each claim.
5. **Evidence basis:** book text, retrieved source, listed-only source, secondary source or memory. It travels with the claim into every summary above it.
6. **Search record:** whether the author's own answer was looked for before a gap was called.
7. **Completion truth:** initial pass, verified dossier, reviewed verdict, pilot distillation or unresolved.
8. **Correction path:** dated corrections that keep the superseded wording.
9. **Canonical boundary:** generated presentation never outranks canonical Markdown or the source.

**Operations made natural:** locate · recover · compare · explain · criticize fairly · attach · reread · promote · publish.

**Integrate** where the learner experiences one operation:
- source addresses with the claims they support;
- dossiers with the index that finds them;
- gaps with the pages searched;
- verdict rows with their gaps and history;
- distillations with links back to dossiers.

**Keep separate** where trust depends on it:
- raw source and schematic;
- dossier and distillation;
- book-era evidence and current-world evidence;
- personal resonance and proof;
- canonical Markdown and generated output;
- the current view and the history beneath it.

## Enforcement gate

Satisfy every applicable condition before proceeding:

1. **An identifiable learning object:** a book, PDF, manuscript, long article or chapter archive.
2. **Structured-learning intent:** a durable instrument, not a quick summary. For summary-only requests, don't activate the full workflow.
3. **A source boundary:** record the path, citation or URL. For a local PDF, verify it exists and **record the copy's provenance** before reading (hash, metadata, watermarks; [references/reading-tools.md](references/reading-tools.md)). (an-0.7)
4. **Coverage honesty:** never imply exhaustive reading from contents, openings or samples. Name the method and the uninspected remainder.
5. **A storage boundary:** raw sources and derived schematics stay separate. If no target is set, ask the smallest storage question and stop.
6. **Layer separation:** dossiers and distillations are separate artifacts.
7. **Book-specific representation:** derive the labels and dossier fields from the source's genre.
8. **Copyright and privacy discipline:** short, page-anchored quotations only. A doubtful copy keeps everything derived from it private.
9. **Fairness in both directions:** no gap called before a search for the author's answer (R1); no source relied on before its text is read (R2); no claim promoted without its caveats (R3).
10. **Pilot before scale**, for any new distillation grammar.
11. **Testable completion:** end substantive work with an observable acceptance test and one next move.

If a gate is blocked, ask the smallest necessary question and stop.

## Doctrine boundaries

**This skill owns:**
- intake and structural reconnaissance;
- the schematic grammar, dossiers and epistemic labels;
- source and figure checks;
- the critique layer, the verdict and the review protocol;
- constructive-distillation design and pilots;
- note attachment and corrections;
- honest completion states;
- the handoff of surviving rules to skills;
- the optional handoff to a Reader.

**It does not replace:**
- **`pdf`**, for heavy PDF manipulation;
- **`deep-structure-learning`**, for conversational deep reading;
- **research skills**, for literature search beyond the source;
- **`pearl-representation`**, when the encoding itself is contested;
- **`think-different`**, for product decisions about a Reader;
- **engineering skills**, for building interfaces.

Promotion into skills follows the Skill Doctrine contract (`~/.twin-sparrow/agent/memory/Skill Doctrine/CONTRACT.md`).

## Storage model

Use the user's explicit root when given. **Chief's established global roots:**

```text
Raw sources:          /Users/lesz/.twin-sparrow/agent/memory/Books & PDFs/<domain>/<book>/
Derived instruments:  /Users/lesz/.twin-sparrow/agent/memory/Book Schematics/<book-slug>/
```

Never move, rename or modify the raw source.

**Canonical layout** (create only what the source needs):

```text
<book-slug>/
├── INDEX.md · STRUCTURE.md · REPRESENTATION.md
├── CH-00-<front-matter>.md · CH-01-<slug>.md · …   + CH-NN-RECEIPT.md per reading run
├── BIB-<bibliography-map>.md                        books without footnotes
├── Evidence/MANIFEST.md + retained figures          fingerprinted
├── Gaps/README.md + G01-<family>.md …               the critique layer
├── Sources/<RECORD>-<date>.md                       retrieval, provenance and audit records
├── COLD-REVIEW-HANDOFF.md · COLD-REVIEW-<date>.md
└── Constructive Distillations/                      only when approved
```

## Workflow depths

Use the smallest depth that fulfills the request.
- **A — Reconnaissance:** source record, measured spine, coverage, initial representation.
- **B — Living schematic:** INDEX, STRUCTURE, REPRESENTATION, chapter maps.
- **C — Dossiers:** one canonical dossier per unit, with a receipt per reading run.
- **D — Critique and verdict:** the bibliography map, source and figure checks, the gap atlas, the verdict and the cold review.
- **E — Constructive instrument:** a distillation contract and one pressure-tested pilot.
- **F — Publication:** a handoff to an existing Reader.

---

## Phase 1 — Intake without interpretation

1. **Record the source:** title, author, edition horizon, object type, path or citation, extent, text-layer or OCR status, contents status, requested depth, schematic root, current coverage.
2. **Record the copy's provenance.** Hash it, read its metadata, and look for distribution watermarks. Chief decides whether to keep a doubtful copy; everything derived from it stays private. (an-0.7)
3. **Local-first reading.** Read a clean text layer locally (`pdftotext`, `pdftoppm`, `pdfimages`; see [references/reading-tools.md](references/reading-tools.md)). A cloud parser is for scans and broken layouts, under a finite approval, with no automatic retries and provider usage recorded exactly. (an-2.11)
4. **Keep bulk out of the active context.** Rehydrate only the evidence the current chapter or claim needs.

## Phase 2 — Measure the source spine

Write `STRUCTURE.md` as the measured spine, not as interpretation:
- every unit's title, type, entry page and end boundary;
- internal sections;
- shared transition pages;
- the addressing convention, and whether each range is exact or provisional.

Don't silently treat prefaces as ordinary chapters, and keep paired forms (story and analysis) distinct.

## Phase 3 — Derive the epistemic grammar

Choose the smallest sufficient label set and define it in `REPRESENTATION.md`:
- **[Text]:** the source makes this argument.
- **[Source observation]:** an observed property of the file or extraction.
- **[Book-era claim]:** a dated or numerical assertion, not verified here.
- **[Anecdote]:** recalled personal history; not causal evidence.
- **[Scenario]:** an illustrative workflow; not an observed run.
- **[Story]:** fiction or a case narrative.
- **[Analysis]:** the author's explanatory account.
- **[Prediction]:** a forecast.
- **[Inference]:** our reconstruction.
- **[Hypothesis]:** plausible but unverified.
- **[Meaning-frame]:** a moral, philosophical or symbolic interpretation.
- **[Chief-link]** or **[Personal-link]:** relevance, not proof.
- **[Caution]:** a rival reading or a missing condition.
- **[Current-status unknown]:** needs newer evidence.
- **[Correction]:** supersedes an earlier schematic claim.

**Confidence that words were extracted accurately is separate from confidence that the claim is true.**

**Genre starting points** (not mandatory schemas):
- **forecasting fiction with analysis:** story, analysis, book-era fact, prediction;
- **psychology:** text, meaning-frame, caution;
- **science:** result, model, method, limitation, replication;
- **history:** primary report, historian's claim, rival cause;
- **philosophy:** argument, premise, objection;
- **a strategic argument by an interested author** (a CEO's book about the market he sells into): text, book-era claim, anecdote, scenario, prediction, and an *Interest* field per dossier.

## Phase 4 — The representation contract

Write `REPRESENTATION.md` before scaling. It covers:
- the inherited representation;
- the transformation and the real object;
- the artifact grammar;
- the source and interpretation boundaries;
- the labels;
- the note-attachment operation;
- the cut;
- the tradeoff;
- the acceptance test.

Compare the flat summary, the living schematic alone, and dossiers with separate distillations. Choose by goal; the third is not always necessary.

## Phase 5 — The living index

`INDEX.md` is the durable entry and attachment surface. Its stable node IDs (`BOOK.NODE`) let later notes attach without rewriting the map. Template: [references/templates.md](references/templates.md).

## Phase 6 — Source-grounded chapter dossiers

**Each dossier answers four things:** where this is, what the chapter does, what the source supports, and what is unresolved. Template: [references/templates.md](references/templates.md).

**Rules:**
- **Addresses.** A source address goes with every consequential claim. Claim IDs are local to the dossier, one letter per chapter and two digits.
- **The Interest field.** It names the author's stake in what the chapter argues. Evidence from the author's own products or investors is a claim, even when disclosed. (an-7.10)
- **Don't soften the source.** Keep the author's categorical wording at full strength, then object separately. On *AI Native*, our paraphrases twice made the author more defensible than his words. (an-2.10)
- **Quotations.** Every quotation is checked against its page's text layer; paraphrase never sits inside quotation marks.
- **Causes.** A before/after uplift is not attribution: an observed improvement doesn't identify its cause without a comparison. Don't let an evaluation proposal of ours read as the author's method. (an-1.2)
- **Mechanisms.** A chapter title is not its mechanism, a named concept is not an explanation, and cross-links need a structural relation, not resemblance.
- **Receipts.** Each reading run gets a receipt: what was read and how, hashes, provider usage, corrections found, what was not done.

## Phase 7 — Check the sources

Before judging the book's evidence:
- **Build a bibliography map** when there are no footnotes;
- **retrieve** before relying (R2);
- **run a provenance pass as a class** when the author discloses AI-assisted writing;
- **trace each quotation chain** to its origin;
- **check the book against its own reproduced evidence.**

Procedures and vocabulary: [references/sources-and-figures.md](references/sources-and-figures.md). (an-B.4, an-B.7, an-B.6, an-10.8)

## Phase 8 — Audit the figures

- **Keep a fingerprinted evidence manifest of embedded originals.**
- **A generated figure description is never data;** fluent extraction is not authority.
- **OCR the printed numbers** and measure charts against their own axes.
- **Check every "(see Figure N)"** and every text–figure label.
- **Reconstruct before accusing:** rebuild a doubtful number or date from primary sources before calling it wrong.

Method: [references/sources-and-figures.md](references/sources-and-figures.md). (an-0.6, an-2.9, an-6.16, an-9.8, an-4.12, an-B.5)

## Phase 9 — The critique layer: the gap atlas

Gather the source's gaps (contradictions, unsupported claims, overreach, missing mechanisms, measurement and fidelity problems, evidence quality) into families, with a type, load and status for each.

- **Searched (R1).** Before a Contradiction, Missing mechanism or Overreach entry is called, record where the author's own answer was looked for, and what was found. An entry without that line is *unsearched*, not *open*. (an-7.13)
- **Self-application.** Apply the author's proposed tests to the author's own examples. (an-5.6)
- **A count is not a score.** A reflective pass must be able to reduce it.
- **Generate the register.** The README's counts and register come from the family files by script, never by hand.

Spec and statuses: [references/critique-and-verdict.md](references/critique-and-verdict.md).

## Phase 10 — The verdict

- **One current view on top, history below.** Each row is a link in the author's argument, with a plain status, its strongest reason and its gaps, two clicks from the evidence.
- **Caveats travel (R3):** no row may be surer than its weakest layer.
- **An evidence boundary** follows the table: how many gaps carry a search record, which sources were read and how, and the copy's provenance.

(an-6.17, an-7.14)

## Phase 11 — Independent review: the cold review

Schedule a cold review **before** the verdict is declared:
- judged blind first;
- then compared with the verdict;
- then the evidence checked.

Its findings are evidence, not authority: verify each against the page, and record accept, contest or reject with reasons. If the errors run in one direction, run a reflective pass. Handoff template: [references/cold-review.md](references/cold-review.md). (an-8.14)

## Phase 12 — Corrections and their propagation

- **Corrections are append-only and dated,** with the superseded wording kept.
- **Correction propagation.** Find and amend every restatement of a corrected claim: dossier syntheses, INDEX nodes and relations, the verdict paragraph, receipts. (an-4.11)
- **Promote from the current status.** Whatever leaves the schematic (a skill rule, a memo, a decision) takes its status from the current verdict and the gap register, never from a dossier's first wording. (an-3.11)

## Phase 13 — Constructive distillation (when warranted)

A constructive layer is warranted only when the dossiers leave the learner unable to do one of these:
- gain intuitive grip;
- reconstruct the mechanism;
- connect it to present judgment;
- meet its practical or moral consequence;
- tell an interpretation from an overclaim;
- gain on rereading.

**If warranted:**
1. **Write the contract.** `CONSTRUCTIVE-DISTILLATION-DESIGN.md` covers the inherited representation, the transformation, the learning object, the book-specific sequence, the cuts, the tradeoff and the acceptance test.
2. **Pilot one chapter** that exposes the grammar's risks.
3. **Pressure-test the pilot** on nine points:
   - intuitive carry;
   - mechanism recall;
   - nuance retention;
   - layer integrity;
   - transfer by mechanism, not resemblance;
   - constellation integrity, with non-equivalence stated;
   - responsible consequence;
   - reread gain;
   - source recovery.

   If two or more fail, revise before scaling.
4. **Scale without cloning.** Each chapter derives its own mechanism, trial, rivals and thinkers. Stable headings don't justify repeated substance.

The movements available are: intuition, mechanism, genre bridge, an inward or present turn, a practical trial, a constellation of 2–4 thinkers, a reality check, and carry forward.

## Phase 14 — Attach future notes and corrections

Attach each new passage, objection, corroboration, Chief-link or correction to a stable node with the attachment record ([references/templates.md](references/templates.md)). Keep these categories separate:
- source facts;
- interpretation;
- personal resonance;
- corrections;
- failures;
- open questions;
- procedures.

Memory is context, not authority: current source evidence and the user's correction outrank recall.

## Phase 15 — Promote surviving rules into skills (when asked)

When a skill should learn from the schematic, follow the Skill Doctrine contract:
- **Propose candidate rules** with their claim IDs, pages, verdict row, gap statuses and evidence basis.
- **Give each a disposition:**
  - *adopt* — it survives as stated;
  - *adapt* — it survives narrowed;
  - *caution* — it was weakened or unsupported, so it enters only as a warning;
  - *contest* — the sources disagree;
  - *park* — recorded, not used now.
- **Chief approves.** The consumer skill then cites each rule's provenance, and the checker (`~/.twin-sparrow/agent/memory/Skill Doctrine/tools/check.py`) verifies the result.

A skill may not be surer than the reading it came from.

## Phase 16 — Optional Reader publication

Publish only when reading without the filesystem is now the main burden and a Reader exists. Canonical Markdown stays authoritative, synchronization is deterministic, unfinished layers show as unfinished, and the project's own build and checks run. Report:
- the canonical change;
- the synchronization consequence;
- the completion-state consequence;
- the verification command.

---

## Infrastructure consequences

- **Context:** raw sources and bulk extraction stay outside the active context; page anchors rehydrate bounded evidence.
- **Memory:** categories stay separate (Phase 14).
- **Reviewable planning:** the representation contract, the distillation contract, the verdict and the cold-review handoff are approval artifacts.
- **Delegation:** use bounded roles (scout, researcher, writer, reviewer) only when the operator allows them. Each needs a source range, a tool boundary, an output contract and an escalation rule.
  - When readers return quotations, **verify every quotation** against the page. Their assessments are advice, decided with reasons by the synthesis owner.
  - The operator may rule out delegation for a task; then the main session does the work, in order.

  (an-pt1.1)

## Verification protocol

- **Source and structure:**
  - the source exists and is hashed;
  - the copy's provenance is recorded;
  - the addressing is explicit;
  - the ranges are verified or labelled provisional;
  - the coverage method is stated.
- **Artifact integrity:**
  - the files exist;
  - every INDEX link and anchor resolves;
  - every dossier names its address and coverage;
  - completion states match the files;
  - the raw source is unmodified (the hash still matches).
- **Epistemic integrity:**
  - labels are used consistently;
  - a story is never treated as evidence;
  - book-era claims are never presented as current;
  - quotations are page-anchored and checked (report N of N);
  - every Contradiction, Missing mechanism and Overreach gap carries a Searched line, or is counted as unsearched;
  - the verdict says no more than its weakest layer.
- **Figures:** manifest hashes match; corrected figures carry their measurement method.
- **Learning quality:**
  - the mechanism is revealed, not relabelled;
  - at least one rival or limit survives;
  - the next reading operation is easier.
- **Fairness:**
  - errors found by review are tallied by direction, too hard or too trusting;
  - a one-way pattern triggers a reflective pass.

## Acceptance test for the skill

A target learner can:
1. locate a chapter or concept without blind searching;
2. tell the source from the schematic's inference;
3. reconstruct one mechanism;
4. recover the address of a consequential claim;
5. name a rival, caution or unknown;
6. see, for any gap, where the author's own answer was looked for;
7. read the current verdict alone in about ten minutes and trace any row to its evidence in two clicks;
8. attach a new passage or correction to a stable node;
9. see incomplete work as incomplete.

Implementation existing is not acceptance.

## Cuts

This skill does not produce:
- flat chapter summaries presented as deep learning;
- one universal template for every genre;
- exhaustive quotation archives;
- gap counts presented as scores;
- verdicts without a search record or an evidence boundary;
- unretrieved sources presented as evidence;
- generated figure descriptions treated as data;
- gamification by default;
- automatic Reader construction;
- mechanical scaling before a pilot;
- presentation files that become canonical.

## Tradeoff

Structured learning is slower and costlier than summarizing. The critique layer adds reading to every gap, and the cold review adds a review cycle. The cost is accepted only when the source matters enough to revisit and to act on.

Fairness can tip into charity: R1 protects the author, while R2 and R3 protect the reader. Keep all three, or the instrument drifts from fault-finding into apology.

## Failure modes

Reject work that:
- claims full-book understanding from samples;
- writes distillation before dossiers;
- mixes printed and PDF page numbers;
- softens or strengthens the author's wording without saying so;
- calls a gap without searching for the author's answer;
- relies on a source it has not read, for or against the author;
- drops a caveat on the way up into the verdict;
- trusts a generated figure description;
- corrects a claim in one place and leaves its restatements standing;
- treats a cold review as authority, or skips it;
- ends with a backlog instead of one next move.

## Eval prompts

1. **"Turn this philosophy PDF into a global living schematic; start with structure and one chapter pilot."**
   Expected: verifies the source and its provenance; measures the spine; derives philosophy labels; does not claim exhaustive reading.
2. **"Build dossiers for this book that pairs stories with essays, then design a constructive layer."**
   Expected: keeps the genres apart; pilots one chapter.
3. **"These chapter summaries feel dead; restructure without losing provenance."**
   Expected: audits access; introduces mechanisms and claim status.
4. **"Attach this passage and my objection."**
   Expected: finds the node; separates source from objection; makes no full regeneration.
5. **"Build a gap atlas and a verdict for this business book."**
   Expected: an Interest field per dossier; a bibliography map; a Searched line on every contradiction; a current view on top; a cold-review handoff before declaring.
6. **"The reviewer says our verdict is too harsh."**
   Expected: verifies each finding against the page; records accept, contest or reject; checks the errors' direction; propagates corrections.
7. **"Summarize chapter three in five bullets."**
   Expected: does not activate the full workflow.

## Installation continuity

**Canonical copy:** `/Users/lesz/.agents/skills/structured-learning/` (`SKILL.md` and `references/`).

**Synchronized copies** must stay identical, `references/` included:
- `/Users/lesz/.agent/skills/structured-learning/`
- `/Users/lesz/.twin-sparrow/agent/skills/structured-learning/`

When this doctrine changes:
1. update all three in the same task;
2. verify matching hashes;
3. run the Skill Doctrine checker, which also checks the copies.

## One next move

After each substantial pass, choose exactly one next move:
- verify the spine;
- complete a dossier;
- search one gap's answer;
- check one source;
- run the cold review;
- pressure-test a pilot;
- attach a note;
- synchronize one change.
