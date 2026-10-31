# Structured learning · sources and figures

How a schematic checks what a book cites and what it draws. Learned on *AI Native*, whose acknowledgments disclose AI help with fact-checking, diagrams, drafting and translation.

## 1. The bibliography map (books without footnotes)

When a book has a reference list but no in-text citations, build a bibliography map before judging its evidence. (an-B.4)

- **Match every entry to the claims it is used for:**
  - *named*: the author, title or source is named on that page;
  - *subject*: the study is described without being named.
- **Then list:**
  - sources **named in the text but missing from the list**;
  - claims with **no source at all**, usually the most quotable numbers;
  - institutional attributions the list doesn't carry ("a University of X review");
  - date mismatches, such as an arXiv identifier against the listed date.
- **A match says the source exists in the book's list. It does not say the source supports the claim as stated.** Write that sentence at the top of the map, and carry it upward (R3).

## 2. Retrieval

- **Read the web-tool routing policy before the first web call** of the task, and use the free route first. No paid or unknown-cost calls without a bounded approval. Never circumvent a block; record it.
- **Search results only locate pages.** Never quote a snippet as evidence.
- **Keep passages verbatim, with provenance:** URL, provider, time (UTC and local). Keep conversion artifacts as returned. Put interpretation under a separate *Finding*.
- **"No cost reported" is not "zero cost".** Record provider-reported usage exactly.
- **Say what was read:** full text, abstract only, a secondary source, or listed only. That basis travels with every claim built on it (R3).

## 3. The provenance pass

**When an author discloses AI-assisted drafting, translation or fact-checking, check fidelity as a class,** not as one-off slips. That means every quotation from a named outside source, and every figure's numbers against what is drawn. (an-B.7)

**Result vocabulary**, one per checked passage:

| Result | Meaning |
| --- | --- |
| misreported | the book's account contradicts the source |
| not the source's words | a paraphrase set as a quotation |
| faithful paraphrase | the gist matches |
| faithful, on secondary evidence | the gist matches, but only a secondary source was read |
| wording matches | the words match, with an attribution caveat |
| faithful, softened · faithful, strengthened | the gist matches, but the strength changed |
| count verified | a number matches |
| merged anecdote | two examples blended into one |
| dating holds · misdated | the date was checked against the source |

**Trace each quotation chain to its origin.** An author's quotation may be a second-hand paraphrase. On *AI Native*:
- the Sutton "quotation" was not Sutton's words;
- an anecdote merged two examples;
- an institutional attribution followed a magazine article's phrasing. (an-B.6)

**Check the book against its own reproduced evidence.** When a book reproduces a letter, chart or table, compare its quotations and numbers with that reproduction. *AI Native*'s closing "quotation" of the author's letter is a modernized paraphrase of the letter it prints. (an-10.8)

**Reconstruct before accusing.** Before calling a number, date or figure wrong, try to rebuild it from primary sources.
- On *AI Native*, a headline ratio that seemed to fail its own chart was reproduced to within 2% from archived list prices.
- Our "the book misdates this" was itself wrong once a dating source was read. (an-4.12, an-B.5)

## 4. Figures

- **The evidence manifest.** Extract each figure's embedded original byte-exact (`pdfimages -all`). Record its SHA-256, size and page. Keep correction crops and page renders as separate, fingerprinted files. A retained image proves what was printed, not that it is true.
- **A generated figure description is never data.** A model's or a parser's description of a chart can misassign values, as F3-01 on *AI Native* did. Read the image. Keep the source in the loop, because fluent extraction is not authority. (an-0.6, an-2.9)
- **OCR the printed numbers,** then compare them with the dossier's transcription.
- **Measure charts against their own axes.** Locate the axes and the plotted marks from a render (200 dpi or more) and compare plotted values with printed labels. A chart can be drawn away from its own labels.
- **Check every "(see Figure N)"** against the figure it cites. Text can cite a figure for something the figure does not show (F7-01). (an-6.16)
- **Compare text–figure labels.** A figure can narrow or widen the text: "Basic Coding" in the figure, "programming" in the text. (an-9.8)
- **Record each finding as F<figure>-NN,** with the measurement method in the chapter's receipt.
