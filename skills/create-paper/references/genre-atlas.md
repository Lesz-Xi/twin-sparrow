# Genre atlas: the institutional working paper and its relatives

*v1.0, 2026-10-28. Built from page images of eight documents. Each was downloaded or already held, rendered at 80 dpi and looked at. These are observations of **form only**: nothing here is a claim about the documents' findings, and none of them were read in full. The PDFs are not shipped; the register below says where they came from.*

Use this file to choose a genre (§1), to set the front matter (§2), and to build exhibits that a reader can trust on their own (§3). The visual form of our exhibits comes from [visual-system.md](visual-system.md); this file gives their **information anatomy**. We keep the genre's anatomy and change its look, and we never copy an institution's name, logo, colours or series title.

## 1. The family

| Genre | Seen in | What defines it | When to choose it |
|---|---|---|---|
| **Working / discussion paper** | IMF WP/25/43; World Bank PRWP 11057; World Bank Social Policy & Labor DP 2704; PIDS DP 2024-35 | A series number and date. Abstract, keywords and JEL codes. A disclaimer that the paper is preliminary or the authors' own view. Numbered sections. Exhibits in the text or at the end. A long reference list and annexes. | A research argument with data, circulated for comment before peer review. **This is the default for Chief's empirical and policy papers.** |
| **Flagship report chapter** | World Bank *South Asia Development Update*, Oct 2025, ch. 2; World Bank *Digital Progress and Trends Report 2025*, ch. 5 | A chapter opens with **Key messages**. A running head carries the chapter and report name. Dense exhibits, each with a one-sentence takeaway. Two-column text. | A synthesis for decision-makers built on several data sources |
| **Policy brief** | ILO, *Generative AI and Jobs in the Philippines* (Feb 2026, 12 pp.) | A cover with a **Key points** box. A running head with the series and title. Two columns. Many small exhibits, each with Note and Source. A few pages. | One finding and its policy implications, for a non-specialist reader |
| **Sector report** | APO, *AI in the Philippine IT-BPM Sector* (Apr 2025, 114 pp.) | A designed cover; data-source chapters; boxed exhibits. | Describing an industry. Its form is mostly a counterexample here (§4). |

## 2. Front matter and the frame of the paper

Observed in the working papers (IMF, World Bank DP 2704, PRWP 11057, PIDS):

1. **The series line:** series name and number, then the month and year. Examples: "Policy Research Working Paper 11057", "No. 2704 | July 2026", "Discussion Paper Series No. 2024-35, December 2024".
2. **The title.** A subtitle after a colon names the method or the cut, as in "…in Türkiye: Exposure and Complementarity".
3. **Authors,** with affiliations and acknowledgements in a first-page footnote (DP 2704).
4. **The abstract:** one paragraph, about 250 words, giving the finding with its numbers.
5. **Keywords and JEL codes** (DP 2704: "J21; J23; J24; O33; O47").
6. **A disclaimer about status.** PIDS: "preliminary and subject to further revisions … unedited and unreviewed". Keep this honest: Chief's drafts say *working draft* and give the version.
7. **A recommended citation,** in the IMF style.
8. **Running heads and feet** on every page after the first: the series or short title, and the page number. Our print stylesheet sets them with `@page` margin boxes; this was checked in Chrome 156 on 2026-10-28.
9. **Sections:** Roman numerals (IMF) or Arabic numbers. Annexes are lettered ("Appendix A. Data and Measurement", DP 2704).

A brief replaces items 3–5 with a **Key points** box on the cover. A report chapter opens with **Key messages**. In both, the opening is the claims in order, each a full sentence with its number.

## 3. Exhibit anatomy: the part that matters

The strongest exhibits seen were in the *South Asia Development Update*, chapter 2. The others vary. Build every exhibit from these parts, in this order:

| # | Part | What it does | Seen |
|---|---|---|---|
| 1 | **Label and number:** "Figure 2.7", "Table A1", "Box 1" | Lets the text point at it | All |
| 2 | **Title:** what is shown, where, when | The ILO puts place, period and units in the title: "…by occupation, Philippines, Q1-2024 (% of employment)" | All |
| 3 | **Takeaway sentence:** the claim, in one sentence, set under the title | Lets someone who reads only exhibits get the argument | World Bank SADU: "Finance and ICT are among the sectors expected to have the largest productivity gains from AI…" |
| 4 | **Panels:** A, B, C…, each with a panel title and a units line ("Percent", "US$, billions", "Number (in thousands)") | Small multiples, compared across the page | SADU: up to six panels; IMF: 2×2 with "(In percent)" |
| 5 | **The marks,** labelled on the data where possible | — | SADU and DPT label values on the bars; PIDS labels bar ends |
| 6 | **Sources:** every data source, named | Provenance | All the strong ones. *Missing* on some IMF panels (Figure 8 on p. 18) and on PRWP Figure 12. |
| 7 | **Note:** definitions, abbreviations and per-panel method notes ("A. Bars show…; B. Lines show…") | Lets the exhibit stand alone | SADU, ILO, APO |
| 8 | **Continuation:** "(Continued)" when an exhibit runs across pages | — | DPT Figure 5.2 |

**Rules we take from the genre:**
- **One exhibit, one claim.** If an exhibit needs two takeaway sentences, it is two exhibits.
- **The units line is not optional.** A number without its unit is a different claim.
- **Panels share scales** unless the units differ. Then each panel gets its own units line.
- **Every exhibit has a source line.** "Original figure for this publication" or "Authors' calculations based on…" is a valid source; silence is not.
- **Tables are exhibits too:** label, title, booktabs rules, a Note line (DP 2704, Table A1).
- **The text points to the exhibit** ("(figure 2.7)"), and the exhibit can be understood without the text.

## 4. Counterexamples observed (what our language refuses)

| Seen | Problem | Our rule |
|---|---|---|
| PRWP 11057, Figure 12: nine rainbow categories with a separate legend block | Readers must match colours; nothing is the point | Ink for context, **one accent for the claim**, labels on the data |
| PRWP 11057, Figure 12: a chart title repeating the caption, no source line | Redundant, and unverifiable | Title once, source always |
| DPT 2025, Figure 5.3: bars plus a line on a second y-axis | Dual axes invite false comparison of slopes | No dual axes. Use two panels with their own units. |
| APO, table p. 17: red and green cells with no text | Colour-only coding fails for colour-blind readers and in greyscale print | Status in words or symbols; colour only repeats it |
| APO, Figure 11: a beige filled box with a tab label | Decoration carrying no information | No fills or frames; hairlines and whitespace |
| PIDS DP 2024-35, Figures 4–6: spreadsheet defaults (a box around every chart, rotated category labels, several figures sharing one Source line) | Heavy and hard to read; provenance blurred | Horizontal bars for long labels; one source line per exhibit |
| ILO brief, Figures 2–3: four-segment stacked bars | Middle segments can't be compared | Stack only to 100% with at most three segments, or use dots or small multiples |
| arXiv HTML edition (2510.25137): figures are PNG images whose alt text is "Refer to caption" | The LaTeX→HTML conversion leaves charts unreadable to screen readers, with no data | Inline SVG, the claim in `<desc>`, a data table behind every chart |

## 5. HTML-first models (read as text only, 2026-10-28)

- **Stanford AI Index 2026** (hai.stanford.edu/ai-index/2026-ai-index-report): the landing page gives the headline findings first, then chapter pages, then "Access the Public Data" and a PDF download. Pattern: **findings → chapters → data → PDF**.
- **arXiv HTML editions:** `<figure id>` and `<figcaption>` with "Figure N:", and stable IDs per figure. A good skeleton, but weak exhibits (§4).
- **Anthropic Economic Index** (anthropic.com/economic-index): a data explorer that renders on the client. The fetch returned only "Loading data", so we have **not read** this page; we cite only its description: explore the data behind the research by state and occupation.

What our HTML edition takes from these:
- headline claims first;
- stable anchors for every exhibit;
- a data table behind every chart;
- the PDF as a printed view of the same page, not a separate document.

## 6. Exemplar register

All were retrieved on 2026-10-28 as public PDFs, except IMF, which Chief already held. The `sha256` prefixes identify the bytes looked at. "Pages viewed" are PDF page numbers.

| Key | Document | Source | sha256 (16) | Pages viewed | Coverage |
|---|---|---|---|---|---|
| imf-ref | Cucio & Hennig, *Artificial Intelligence and the Philippine Labor Market*, IMF WP/25/43, Feb 2025 | Chief's copy, `AI Native Philippine Framework/reference/AI-Labor-Market-Ph.pdf` | 4369723381790650 | 1–3 (text), 9–10, 17–18 | form only |
| ilo-brief | Huynh, *Generative AI and Jobs in the Philippines: Labour Market Exposure and Policy Implications*, ILO brief, Feb 2026 | ilo.org/sites/default/files/2026-02/brief-AI-youth-employment-updated-philippines.pdf | 3c7f4e8d11bbef2c | 1, 4, 8 | form only; already in Chief's bib |
| wb-prwp | Demombynes, Langbein & Weber, *The Exposure of Workers to Artificial Intelligence in Low- and Middle-Income Countries*, PRWP 11057, Feb 2025 | documents1.worldbank.org/curated/en/099629202052521198/pdf/IDU137d75e6614ee0145c919c7f1dc4831e7fa02.pdf | a8d8cc1f2084234d | 1, 11, 32 | form only |
| wb-dp2704 | Aşık, Hari, Nas Özen & Raju, *Artificial Intelligence and Labor Market Adjustment in Türkiye: Exposure and Complementarity*, Social Policy & Labor DP 2704, Jul 2026 | openknowledge.worldbank.org/bitstreams/94d35cf8-1785-44c7-9177-b98c72a84e15/download | a8eca3249ce438fd | 1, 3, 12, 52 | form only |
| wb-sadu | World Bank, *South Asia Development Update*, Oct 2025, ch. 2 "Artificial Intelligence, Real Impact" | openknowledge.worldbank.org/bitstreams/a6e15c66-daaa-4c9f-80d5-65951eea2cc5/download | f2fe59fb96dc50a6 | 4, 12, 14 | form only; chapter extract |
| wb-dpt | World Bank, *Digital Progress and Trends Report 2025*, ch. 5 "Competency: Digital Skills" | openknowledge.worldbank.org/bitstreams/99474f35-6a0c-48c3-9104-7b693e04313e/download | 9270a62c52dc7d36 | 3, 4, 8 | form only; 20-page chapter extract |
| apo | APO, *AI in the Philippine Information Technology and Business Process Management Sector*, Apr 2025 | apo-tokyo.org/wp-content/uploads/2025/04/AI-in-the-Philippine-Information-Technology-and-Business-Process-Management-Sector_PUB.pdf | 777b633a667c68f9 | 1, 29, 49 | form only |
| pids | Quimba, Moreno & Salazar, *Readiness for AI Adoption of Philippine Business and Industry*, PIDS DP 2024-35, Dec 2024 | pidswebs.pids.gov.ph/CDN/document/pidsdps2435.pdf | 9cc84c50bde33f96 | 1, 16, 52 | form only; already in Chief's bib |

**Gaps:**
- No ADB Economics Working Paper has been looked at yet. One targeted search would fill this if the ADB form matters.
- Using any of these as *evidence* in a paper needs its own read and a SOURCE_REGISTER entry. An atlas row is not a source record.
