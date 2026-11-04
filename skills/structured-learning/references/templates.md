# Structured learning · templates

Shapes for the artifacts named in SKILL.md. Adapt each one to the source; don't fill it mechanically. A field that doesn't apply is left out, not padded.

## INDEX.md, the living index

```md
# <Title> — Living Schematic

Source · Coverage status · Canonical addressing (PDF positions or print pages; say which)

## Start here
One line per artifact: dossiers, receipts, the gap atlas, source records, the verdict, reviews.

## 1. Root thesis            marked [Text] or [Inference]
## 2. Concept / mechanism graph   stable node IDs (BOOK.NODE), meaning, source and owning claim; then relations
## 3. Tensions and rival readings
## 4. Reading and attachment operation
## 5. Completion and non-completion   what was read, how, and what was not
## 6. Current best synthesis   compact, revisable, coverage-aware
## 7. Verdict                 the current view on top, history below (see critique-and-verdict.md)
```

Keep a superseded next move in place, marked *Superseded*, with what replaced it.

## Chapter dossier

```md
# <Chapter title>

- **Source address:** original PDF pp. N–M (and print pages if they differ)
- **Unit type:** what the chapter actually is (argument, case study, story, forecast …)
- **Coverage:** what was read, how (text layer, OCR, visual checks by page), what was not
- **Status:** first dossier / reviewed / corrected; not independent acceptance unless it is
- **Interest:** the author's stake in what the chapter argues (products sold, investors, clients), as disclosed
- **Labels:** link to REPRESENTATION.md · claim IDs local to this dossier (one letter + two digits)

## Orientation          the chapter's actual problem and role, [Text] then [Inference]
## Source structure     movements with page ranges and what each does in the argument
## Key concepts and mechanisms   N1, N2 … each: [Text], then [Inference], then [Caution]
## Figures              each retained figure: [Source observation], correction IDs (F<fig>-NN)
## Claim ledger         | ID | claim in paraphrase | status label | PDF pages | boundary |
## Tensions and rival explanations
## Cross-unit links     structural relations only
## Lookup anchors       page plus a short phrase worth recovering
## Current best synthesis
## Coverage note
```

## Gap entry (one family file per family; entries never renumbered)

```md
### G<family>.<n> — <the gap in one line>
- **Type:** Contradiction | Unsupported | Overreach | Missing mechanism | Measurement | Fidelity | Evidence quality · **Load:** High | Medium | Low · **Status:** <one of the statuses in critique-and-verdict.md>
- **Where:** chapter, claim ID, PDF pages; links to the dossiers
- **Source:** the author's words, short, page-anchored
- **Gap:** what does not follow, and why it matters
- **Searched (R1):** pages and chapters read for the author's own answer, and the answer found, or "searched pp. X–Y; no answer found"
- **Author's answer:** when there is one, quoted with its page
- **What would close it:** the evidence, measurement or passage that would settle it
- **Corrections / addenda:** dated; superseded wording kept
```

## Verdict table (INDEX §7, on top)

```md
### Current verdict (read this first; as of <date>)
<one paragraph: what holds, what weakens it, what is unsolved>

| Link in the author's argument | Current status | Why, in brief | Gaps | History |
| --- | --- | --- | --- | --- |
| 1. <claim> | **Survives** / **Survives, narrowed** / **Weakened** / **Unsupported as evidence** … | the strongest reason, with its evidence status | G-IDs | → anchor of the history section |

**Evidence boundary:** how many gaps carry a "Searched (R1)" line; what outside checks covered; the copy's provenance.
```

## Attachment record (a later note, objection or correction)

```text
Book / source:            Location (PDF page):
Passage or paraphrase:
Primary node:             Secondary nodes:
Source status:            Evidence basis (book text, retrieved, listed only, memory):
Mechanism:                Related dossier / distillation:
Personal or research resonance:
Caution or rival reading:
Correction superseded, if any (keep the old wording):
Open question:
```

## Receipt (one per run that reads, extracts or measures)

```md
- What was read and how (tool, pages, dpi); what was visually checked
- Hashes of the source and of each retained figure
- Provider calls: tool, count, time (UTC and local), and the provider-reported usage exactly as reported (absent means unreported, not zero)
- Corrections found, with IDs
- What was not done
```

## Output formats

**Creation report:** what changed · what this means · coverage and evidence boundary · verification · one next move.

**Quick representation verdict:** verdict · why · learning object · main cut · tradeoff · acceptance test · next move.

**Pilot review:** pass / revise / do not scale · passed · failed or weak · source-boundary check · required revision · next move.

**Cold-review report:** see [cold-review.md](cold-review.md).

*Learned on* AI Native *(2026-10-27): an-7.10 (the Interest field), an-7.13 (the Searched line), an-6.17 (the current view on top).*
