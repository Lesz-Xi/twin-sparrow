# The HTML edition: one folder, one build, one page

*v1.0, 2026-10-28. How a paper becomes an offline HTML page and its printed PDF. The page's look is in [visual-system.md](visual-system.md), its motion in [motion.md](motion.md), and its exhibits in [exhibit-doctrine.md](exhibit-doctrine.md). The specimen in `examples/specimen/` is built this way and is the working example of every convention below.*

## 1. The folder and the commands

```
papers/<slug>/
  paper.md             the text and its front matter (start from templates/paper.md)
  references.bib       if the paper cites (BibTeX or CSL JSON)
  exhibits/<id>.json   one spec per exhibit
  data/<name>.csv      the data behind them
  build/               written by the build: paper.html, build-info.json, then the QA receipt and the PDF
```

Scripts never ship in the plugin copy. Run them by absolute path from the runnable home:

```bash
SK=~/.twin-sparrow/agent/skills/create-paper
python3 -I "$SK/scripts/build_edition.py" papers/<slug>                 # page + receipt, or a refusal
python3 -I "$SK/scripts/build_edition.py" papers/<slug> --strip key --out papers/<slug>/build/key/paper.html   # the other strip, to compare
node "$SK/scripts/qa_motion.mjs" papers/<slug>/build/paper.html --out papers/<slug>/build/qa-motion.json
node "$SK/scripts/print_pdf.mjs" papers/<slug>/build/paper.html papers/<slug>/build/paper.pdf
pdfinfo papers/<slug>/build/paper.pdf && pdftoppm -r 80 -png papers/<slug>/build/paper.pdf papers/<slug>/build/page
```

**Needs:**
- pandoc 3.1 or later;
- Python 3.10 or later, stdlib only;
- for QA and print, Node 22 and Chrome (`CHROME_BIN`, or the default macOS install);
- `pdfinfo` and `pdftoppm` (poppler) to look at the pages.

Use `--out <file.html>` to write the page elsewhere; `build-info.json` is written beside it.

## 2. Writing `paper.md`

**Front matter** is a YAML block at the very top. It is read on its own, as plain text.

| Field | Required | Use |
|---|---|---|
| `title`, `byline`, `date`, `abstract` | yes | The cover |
| `series` | — | Follows the date on the cover's first line, and appears in the running head ("Working draft v0.4") |
| `jel`, `keywords` | — | The line under the abstract |
| `note` | — | A boxed note under the abstract, for example "Synthetic data throughout." |
| `description` | — | The page's meta description. Defaults to the abstract. |
| `argument` | — | For a method or position paper: three to five steps, each `step` (a line in the paper's own words) and `exhibit` (an id). The strip under the cover becomes the argument ([exhibit-doctrine.md](exhibit-doctrine.md) §6). |
| `side` | — | The paper's details, top left above the outline (one row on narrower screens and in print): a list of `label` and `text`. The build adds **Evidence**, the counts of exhibit statuses. |
| `running-head` | — | `left` and `right` for printed pages. Defaults to the title, and the series with the date. |
| `bibliography`, `csl`, `lang` | — | Citations, their style (default: pandoc's Chicago author–date) and the page language |

**The text:**
- **Sections:** `# Heading {#id}` is a numbered section (I., II.). `# References {.unnumbered #references}` has no numeral. `##` subsections render as `h3` and stay out of the outline. Every paragraph belongs to a section; text before the first `#` stops the build.
- **Citations:** write `[@key, p. 4]` or `@key`, and place the reference list with an empty `::: {#refs}` block. They are formatted offline and link to their entries. An unknown key stops the build.
- **Notes:** `[^name]` becomes a margin note, numbered in order of use. A `[claimed · read in full · p. 12]{.meta}` span at the end of a note becomes its small second line: the source's status and how much of it was read.
- **Exhibits:** an empty `::: {.exhibit #ex-id}` block. Its spec is `exhibits/ex-id.json`. Place each exhibit once, where the argument needs it.
- **Cross-references:** `[](#ex-id)` becomes "Figure 3", "Table 1" or the exhibit's own label. `[](#section-id)` becomes "Section II". A reference to nothing stops the build.
- **Named items:** a definition list (`Term.` on one line, then `:   its text`), such as a set of outcomes, keeps the reading column.
- **Maths:** `$…$` and `$$…$$` become MathML. Pandoc's converter covers ordinary LaTeX maths, not every package's macros.
- **Not allowed:**
  - raw HTML, which stays visible text, so a paper cannot inject markup;
  - Markdown tables and images in the text: they are exhibits.

## 3. What the build does

1. **Reads the front matter** and checks the required fields and the shapes of `side` and `running-head`.
2. **Runs pandoc** over `paper.md`: the Markdown reader with raw HTML off, then citeproc, then `edition_filter.lua`, which marks sections, exhibits, notes and cross-references. Any pandoc warning stops the build.
3. **Checks the exhibits.** It loads and validates every placed exhibit's spec, numbers figures and tables in reading order, and resolves cross-references and key findings.
4. **Draws the page** with `layout.py` and `exhibits.py`. `assemble.py` then inlines the fonts (checked against their pinned hashes), the stylesheet and the script into one file.
5. **Runs `check_edition.py`.** A page that fails is not written.
6. **Writes the page and `build-info.json`.** The receipt records:
   - the hash of every source (text, bibliography, specs, CSVs) and every tool;
   - the exhibits and their statuses;
   - the note count;
   - every check;
   - the advisories.

   It has no timestamp, so a rebuild of unchanged sources is byte-identical.

## 4. Refusals: what they mean and what to do

| The build says | Cause | Fix |
|---|---|---|
| `Citeproc: citation <key> not found` | The key is not in the bibliography | Add the entry from the source's inspected metadata. Never write one from memory. |
| `Could not convert TeX math` | The converter cannot read that LaTeX | Rewrite it in plain LaTeX maths. If the paper is mainly mathematics, use the LaTeX path. |
| `text before the first section heading` | A paragraph above the first `#` | Move it into a section, or into the abstract |
| `exhibits/<id>.json not found`, or a spec error | The exhibit is placed but has no spec, or the spec breaks a rule | Write or fix the spec ([exhibit-doctrine.md](exhibit-doctrine.md)) |
| `placed twice` | One exhibit in two places | Keep one; cite it elsewhere with `[](#id)` |
| `cross-references to nothing` | A typo, or an exhibit not yet placed | Fix the id |
| `tables are exhibits`, or `pictures of data are exhibits` | A Markdown table or image in the text | Make it a table or figure exhibit, with a claim, data, units, a source and a status |
| `the block stays empty` | Text inside an exhibit block | Move it into the spec (`claim`, `notes`) |
| `a section and an exhibit share an id` | The same id used twice | Rename one |
| `<n> exhibits are marked key` | More than five key findings | Choose five at most |
| `argument: …` | Fewer than three steps or more than five, an exhibit not in the text, or one used twice | Fix the front matter's steps |
| `--strip argument: the front matter has no argument` | The argument strip was asked for, but none is written | Write the `argument`, or build the key findings |
| `front matter needs …`, `side: …`, `running-head: …` | Missing or misshapen front matter | Fix the YAML |
| `the page failed its checks` | A rendering defect, not an author error | Report it with the check's message. Don't hand-edit the HTML. |
| `font … does not match its manifest` | A font file changed | Restore it; the fonts are pinned by hash |

**Advisories** don't stop the build. They report fewer than three key exhibits, a long key claim, a long outline name, and specs not placed in the text.

## 5. The checks, and what they cannot show

- **`check_edition.py`** (run by the build; also usable alone):
  - nothing is loaded from the web;
  - the fonts are embedded;
  - the HTML is balanced;
  - ids are unique, and links and ARIA references resolve;
  - every exhibit has its label, title, claim, source line, a known status and named charts;
  - every value printed on a chart is in its data table;
  - the reduced-motion and print rules are present;
  - no build marker is left.
- **`qa_motion.mjs`**, in headless Chrome: hover, keyboard, view changes, sorting and filtering; reduced motion; margin notes on a phone; the outline marking the section in view; print media; overflow and console errors. A check whose feature the paper lacks is skipped, and the receipt lists the skip.
- **The printed pages:** look at the cover, a prose page and every exhibit page as images. Check:
  - the running head and the page numbers;
  - that no exhibit splits across pages;
  - that the margin notes sit in the 45 mm margin.

**None of these checks** proves that a claim is true, that the argument holds, that the page looks right, or that it works in Safari or Firefox. Those need a reader.

## 6. Rules for the edition

- **The page is the paper.** The PDF is printed from it and never edited apart from it. Change the source and rebuild; never hand-edit `build/`.
- **The look belongs to the skill, not the paper.** Don't restyle a paper's page. Change [visual-system.md](visual-system.md) and the template, and re-check the specimen.
- **Nothing leaves the machine** unless the user asks: no upload, publication or hosted copy.
- **LaTeX:** the pipeline has no LaTeX export. A paper that must be LaTeX (mathematics, or a journal's rule) is written from `templates/article.tex` by the LaTeX path in SKILL.md, with its exhibits redrawn for LaTeX. A LaTeX manuscript can stay the master of its edition instead (§7).

## 7. A LaTeX master and its regenerated edition

*Added 2026-10-28, after the first pilot.* When the author keeps writing in LaTeX, the `.tex` stays the master and the edition is regenerated from it after every change. The author never edits `paper.md`.

**How it is set up:** a small script in the edition folder (the pilot's is `edition/tools/regenerate.py`) calls `scripts/latex_master.py` and holds only what the `.tex` cannot say:
- which exhibit each table becomes, by `label:` or by `caption:` (the caption's opening words);
- where any extra exhibit goes, after a named sentence;
- annexes;
- how each citation reads inside a table cell.

`latex_master.py` does the rest:
- **Front matter:** the title, date line, abstract and the note before the abstract.
- **The text,** with these corrections made in the LaTeX before pandoc runs:
  - tables become markers, then exhibit blocks;
  - list options are dropped, so description terms survive;
  - centring is unwrapped.

  After pandoc, ids become slugs, `Section~\ref` and `Table~\ref` become cross-references, and citation locators get their comma.
- **Table rows** as plain text, for the exhibits' CSVs.
- **A word-level comparison** of the edition's text with the `.tex`.

**What stops a run:** each of these stops it, with a message, before anything is built:
- a table with no mapping;
- a bare `\ref`;
- a citation in a cell with no display name;
- an insertion sentence that has left the text;
- a cross-reference form it does not know;
- any difference in words.

The paper's script adds its own checks:
- every exhibit claim is still a sentence of the `.tex`;
- hand-kept data still matches the text it came from.

In the pilot, changing the master's copy five ways showed each guard working: a reworded claim, a changed figure, a moved anchor and a new table each stopped the run, and an edited table cell flowed into the regenerated CSV.

