# 04 · Sheets and boards

*Drawing mode ([`references/drawing-mode.md`](drawing-mode.md)), plus reasoning vocabulary. Nothing here is a default or a limit for page imagery; §"Sequencing and white space" can also inform how images are sequenced across a page.*

Sources: Paper › Boards Design (*Design boards page*, *Text design element*, *Grid layout strategies*, *Design sample document*), Fundamentals (*Drawing navigation*, *Paper size chart*). Specimen: S-08; every specimen sheet is itself an example.

"Design boards set up a sequential and ordered structure in which the intent of the proposal is illustrated… elements should be paced to allow for further discovery the longer they are examined."

## Parts of a sheet (`sheet()`)

```
┌──────────────────────────────────────────────┬────────────┐
│ field area                                    │ title block│
│  ┌ cells (grid) ───────────────────────────┐  │ Project    │
│  │ drawing svg                drawing svg   │  │ Drawing    │
│  │ (n) NAME ─────────        (n) NAME ───── │  │ Scale      │
│  │     scale                     scale      │  │ Date       │
│  └──────────────────────────────────────────┘  │ Status     │
│  notes: key list · live control · caption     │ Drawn      │
│                                               │   …        │
│                                               │ SHEET A-201│
└──────────────────────────────────────────────┴────────────┘
```

- **Drawing title** (`drawing({ n, name, scale })`): a number bubble, the name in title type underlined, the scale under it (`1:50`, `NTS`, `NTS · 43° / 31°`). Every drawing has one.
- **Title block** (`titleBlock({ project, title, sheet, scale, date, status, extra })`): a right strip on desktop. Below 900 px it drops under the drawings as a two-column grid. The sheet number is the biggest type on the sheet.
- **Notes:** the key list (`legend()`), the live control and readout, the truth caption. Never more than two short paragraphs.
- `data-sheet="ID"` addresses a sheet for capture and lint; `data-palette` declares a material plate (05).

## Grids (`data-grid`)

| Grid | Columns | Use |
|---|---|---|
| `single` | 1 | One drawing carries the board: a hero plan, a large section |
| `multi` | 2 equal | Two drawings of equal weight |
| `anchored` | 5 : 7 | A dominant drawing anchors a smaller one: plan + axo, detail + library |
| `modular` | 3 | Families of studies; `span: 2` and `rows: 2` place larger modules |

Cells align to their top. Below 640 px every grid becomes one column, and spans and rows reset.

## Sequencing and white space

- A board has an internal hierarchy (what is read first) and a place in a sequence (what came before, what comes next). Number sheets like a set (S-, A-, D-) and number drawings within a sheet.
- "White space can be used to increase the relative importance of any drawing… Adding another board is always an option." If a sheet crowds, split it.
- Pace for discovery: the plate reads at a glance (view, subject, accent), and rewards the long look (keys, details, the 4× junctions).

## Sheet navigation (for sets)

Cells are numbered across (1, 2, 3…) and lettered up (A, B, C…) from the **bottom left**, so a drawing is cited as `B2/A-201`. Use this when a set has many drawings per sheet. A section marker's lower half names the sheet that holds the section.

## Paper sizes (proportion only, on the web)

| ISO | mm | ARCH | in |
|---|---|---|---|
| A0 | 841 × 1189 | E | 36 × 48 |
| A1 | 594 × 841 | D | 24 × 36 |
| A2 | 420 × 594 | C | 18 × 24 |
| A3 | 297 × 420 | B | 12 × 18 |
| A4 | 210 × 297 | A | 9 × 12 |

ISO sizes halve across the long side (√2), so a sheet keeps its proportion at every size. On the web a sheet is fluid; use these ratios only when a plate must print or match a physical board.

## A plate on a web page

- A plate in an XI page is still a sheet: drawing titles and a title block. The block can be short (project, drawing, sheet, scale), but it is never replaced by corner labels.
- The page's own grid hosts the sheet. Don't nest the sheet inside a second card or shadowed panel: the sheet's 1 px ink frame *is* the frame.
- Check at 1440 and 390: no horizontal overflow, the text floor met, the title block legible.
