# Structured learning · critique layer and verdict

How a schematic judges its source fairly, states a verdict, and corrects it. Learned building the *AI Native* schematic (`~/.twin-sparrow/agent/memory/Book Schematics/AI_Native/`), where the errors ran in both directions: four times too hard on the author, twice too trusting of him. Two mechanisms explained them:
- the atlas was built to find breaks, not answers;
- caveats were lost on the way up into the verdict.

## 1. The gap atlas

**What it is.** One file per family of gaps, plus a README with:
- a hand-drawn schematic of where the argument breaks;
- a family list;
- a chapter × family matrix;
- the highest-load open gaps;
- a master register.

**Types:**
- **Contradiction:** the book asserts both sides.
- **Unsupported:** the evidence does not reach the claim.
- **Overreach:** the scope or strength goes beyond the mechanism.
- **Missing mechanism:** a step is asserted without a method.
- **Measurement:** the book's own instruments miss or distort.
- **Fidelity:** a figure, number, quotation or copy error.
- **Evidence quality:** interest, selection or analogy.

**Load:** how much of the argument rests on the gap — High, Medium or Low.

**Statuses:**
- **Open:** searched, and no answer found.
- **Partly answered by the author:** with the pages.
- **Conceded by the author.**
- **Reconcilable:** a careful reading resolves it; say how.
- **Resolved:** with the source that settled it.
- **Recorded correction:** ours, or the extraction's.
- **Decided by** the operator: for a choice that is theirs, not the evidence's.

**Rules:**
- **Searched (R1) before calling a gap.** For every Contradiction, Missing mechanism and Overreach entry, read the surrounding pages and any chapter the passage points to. Then record the author's answer, or the line "Searched pp. X–Y; no answer found". An entry without that line is *unsearched*, not *open*. On *AI Native*, the search found the author's own answer, at least in part, for 11 of 18 high-load open gaps. (an-7.13)
- **A count rewards finding.** A growing gap count looks like diligence and steers the reading. The atlas is a map of where to look, not a scorecard. A reflective pass must be able to reduce the count.
- **Never renumber.** Add `G<family>.<n>` at the end of a family. Close a gap only with evidence, keeping the entry and saying what closed it.
- **Regenerate, don't hand-count.** Generate the README's family list, matrix, high-load list and register from the family files with a script. The schematic diagram stays hand-drawn.
- **Run the author's own test on the author's own examples** (self-application). A test the author proposes is fair to apply to his best case. On *AI Native*, the earnings-call test failed on the book's own Fortune 500 story. (an-5.6)

## 2. The three reading rules

- **R1. Look for the author's answer before calling a gap.** See above.
- **R2. Retrieve before relying, in both directions.** A listed source, a named source or a remembered fact is a lead until its text is read. It can neither support the author nor count against him before then. On *AI Native*:
  - a source called evidence that "holds" was misreported by the book once retrieved;
  - our own correction of the author's dating was wrong once the dating source was read.
- **R3. Caveats travel with the claim.** "Listed, not retrieved", "abstract only", "secondary" and "from memory" move with a claim into every summary above it. A verdict may not be surer than its weakest layer. Lossy summaries, as Lee's own Chapter 7 describes, happen inside our synthesis too. (an-7.14)

## 3. The verdict

- **One current view on top, history below.** Each row links its gaps and its history in two clicks. A reader shouldn't have to stitch the present out of an append-only ledger. (an-6.17)
- **Rows state status in plain words:** survives · survives, narrowed · survives as discipline; incomplete · weakened · acknowledged, under-designed · unsupported as evidence. Give the strongest reason and its evidence status.
- **An evidence boundary under the table:** how many gaps carry a Searched line; which outside sources were checked, and how (abstract, full text, secondary); the copy's provenance.
- **Schedule a cold review before declaring the verdict,** not after ([cold-review.md](cold-review.md)).

## 4. Corrections and their propagation

- **Append only.** A correction states what was wrong and what is right now, with its evidence, and keeps the superseded wording (struck through or marked *Superseded*).
- **Correction propagation.** When a claim is corrected, search the whole schematic for every place that restates it — dossier syntheses, INDEX nodes and relations, the verdict paragraph, receipts — and amend each one with a dated note. On *AI Native*, eleven dossier passages still stated readings the verdict had replaced, because the bodies were fixed and the summaries weren't. (an-4.11)
- **Status comes from the current verdict and the gap register, never from a dossier's first wording.** When anything is promoted out of the schematic (into a skill, a memo, a decision), promote from the current status. (an-3.11)
- **A reflective pass,** when errors appear, asks how the reading went wrong, not only what was wrong. It looks at the direction of each error (too hard or too trusting) and at the mechanism behind it, then proposes rules for the operator to accept.

## 5. Fairness, in one line

**Fairness is a search, not a tone, and it leaves a record:** where you looked for the author's answer, and what each claim's evidence basis is. Protect the author from unfair readings (R1) and the reader from trusting either the author or the schematic too readily (R2, R3).
