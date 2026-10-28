# Visual system: the exhibit language (minimal, thin/micro)

*v1.0, 2026-10-28, a draft for Chief's G2 review of the specimen (`examples/specimen/`). It applies the design-engineer doctrine (minimal; thin/micro; use the platform; layout grammar) to research exhibits. It uses the dataviz skill's method, with its validator run on every colour below. The tokens start from groundwork's (MIT, Chief's). The information anatomy of an exhibit comes from [genre-atlas.md](genre-atlas.md) §3; this file gives its look.*

**One rule underneath everything:** *the data is the only loud thing.* Rules are hairlines, separation is whitespace, and one accent colour marks the series that carries the claim. Nothing is filled, framed or shadowed to look designed.

## 1. Tokens

Colours live only in `templates/edition.css` as custom properties. `exhibits.py` writes role classes, never colours: `m-a` for the accent (the claim), `m-b` for a second series, `m-c` for context. The tests fail if a colour appears in the markup.

| Token | Light (screen paper) | Print (white) | Dark (ink) | Use |
|---|---|---|---|---|
| surface | `#dde0e0` paper | `#fff` | `#122128` ink | page and chart ground |
| text | `#122128` (12.4:1) | `#122128` | `#dde0e0` | prose, labels |
| text-2 | `#536167` (4.83:1) | `#536167` (6.4:1) | `#8c9496` (5.3:1) | micro type, ticks, notes |
| rule | ink 28% on paper | same, on white | paper 26% on ink | exhibit hairlines |
| grid | ink 13% | same | paper 13% | gridlines (decorative, recessive) |
| **m-a, claim accent** | `#c36603` (3.03:1 paper, 4.02:1 white) | `#c36603` | `#da7306` | the one series the claim is about |
| m-b, second series | `#067397` | `#067397` | `#3192b8` | a second named series, or one-series charts with no highlight |
| m-c, context | `#788084` (3.03:1) | `#788084` (4.0:1) | `#788084` (4.1:1) | everything that is not the point |
| heat ramp, 4 steps | `#5ca2c2 #39819f #11607e #004157` | same | `#0b5e7b #367e9c #599fbf #7bc2e3` | counts by two attributes |
| focus | `#c36603` | — | `#ff9030` | keyboard focus ring |

**Why the accent isn't groundwork's `#ff9030`:** on paper it reaches only 1.70:1, below the 3:1 floor for data marks (WCAG 1.4.11). `#c36603` keeps its hue (55.9° OKLCH) and is darkened only until it passes on both paper and white. `#ff9030` stays the interface accent in dark mode, where it reaches 7.3:1.

**Validator receipts** (2026-10-28; dataviz `validate_palette.py`, OKLab ΔE ×100, Machado 2009 colour-vision simulation):
- **Categorical pair** `#c36603, #067397`, light, on paper and on white with `--pairs all`: every check passes. Worst colour-vision ΔE is 17.8; normal vision 26.4.
- **Dark pair** `#da7306, #3192b8` on ink: every check passes. `#df7500` failed the dark lightness band (0.671 > 0.67) and was stepped down.
- **Ramps** (`--ordinal`): all pass on paper, white and ink. The first 6-step ramp failed light-end contrast (1.09:1) and was rebuilt as 4 steps.

**Adding a colour:** run `python3 -I <dataviz>/scripts/validate_palette.py "<hexes>" --mode light --surface "#dde0e0" --pairs all`, then again on `#ffffff`, and `--mode dark --surface "#122128"`. Never eyeball it.

## 2. Colour jobs

- **Emphasis is the default form.**
  - One series in the accent, the rest in context grey.
  - A bar chart with `highlight` colours the claim's bars and greys the rest. Without a highlight, every bar takes `m-b`.
- **At most two coloured series** (accent and second); everything else is context.
  - Three or more series that all matter → small multiples, or a table.
  - The spec check enforces the limit.
- **Ordered categories take the ramp, never categorical hues.**
- **The ramp's direction flips in dark mode**, as the dataviz method requires. So **text never names a colour direction** ("darker means more"); it points to the key ("Cell shade follows the key"). The heat key draws its swatches in the current mode.
- **Status is words and shape, never colour.** Each mark has a filled, half-filled, open-triangle, open or diamond icon and says what it is: `verified`, `claimed`, `proposed`, `illustrative` or `schematic`.

## 3. The exhibit box

From top to bottom:
1. A hairline rule.
2. The label row: "Figure 3" on the left and the status on the right, in Commit Mono, 11px, uppercase, muted.
3. The title: Archivo 600, 17px, at most about 44 characters per line.
4. The claim: 15.5px, the body colour, one sentence.
5. View buttons (only if there are views): mono 12px, underline on the active one.
6. The meta row: the units line (mono 11px, muted), the key (≥2 series), and the hover readout, aligned right.
7. The panels.
8. The "Data" disclosure.
9. Note and Source lines (mono 11.5px, the labels in the body colour), kept to the 640px text column on screen, about 90 characters a line, however wide the exhibit.
10. A hairline rule.

There are no boxes, fills or shadows. Whitespace (48px) separates exhibits.

## 4. Marks

| Mark | Spec | Note |
|---|---|---|
| Bar | 12px thick, **square ends**, grows from a 1px ink baseline | Taste choice: square, like groundwork's square controls. dataviz's reference uses a 4px rounded end; this is a named parameter change. |
| Line | 1.5px; the accent line 2px; round joins and caps | The claim line is a touch heavier |
| Dot | r 4.5, with a 2px ring in the surface colour | The ring keeps overlapping marks legible |
| Open ring | r 4.5, 1.5px stroke, surface fill | Dumbbell "from" value: direction without relying on colour |
| Stacked segment | 14px, with a **2px surface gap** between segments | At most three segments; a value inside only if it fits with padding |
| Gridline | 1px solid, `grid`, value axis only | Never dashed, never on both axes |
| Annotation | a 1px muted rule and mono 11px text | At most one per chart |
| Node (schematic) | a 1px `rule` stroke, no fill; the emphasised step stroked in the accent | Arrows are 1px with a small filled head |

**Labels:**
- Category labels: Archivo 12.5px. Ticks and values: Commit Mono 11px with tabular figures.
- **Every label carries a surface-coloured halo** (`paint-order: stroke`), so it sits cleanly over gridlines in any mode.
- **Line ends are labelled directly.** If two end labels would collide (closer than 15px), they drop to the key.
- **Bars carry their values at the tip.** The axis is drawn only when values are not all labelled.

**Axes:** domains round out to whole ticks, choosing the step that wastes the least space (3–7 ticks), so a 41 maximum gets 0–50, not 0–60. Narrow charts label every other tick when there are more than five. A **log axis** rounds out to whole decades (1, 10, 100…), marks 2 and 5 as well when it spans two decades or fewer, and is named in the units line ("Minutes, log scale").

## 5. Three widths, chosen by the exhibit's own width

Every chart is drawn three times, and a container query shows the one that fits:
- **960 wide:** a wide exhibit across the reading column and the margin.
- **640 wide:** the column alone; also the printed page.
- **360 wide:** phones; also panel grids, at any width.

SVG is drawn at its design size and scales only slightly, so micro type stays at its size.

The 360 layout:
- puts category labels above their bars or dots, never in a squeezed left column;
- gives each bar row its own baseline, so no line crosses a label;
- stacks schematic steps vertically.

Small multiples stay a 2 × 2 grid of 360px panels rather than stretching. Sortable tables keep their columns on narrow screens: they scroll sideways with the first column fixed, under a "More columns →" hint.

## 6. Tables

- **Booktabs logic:** an ink rule under the header and at the foot, faint rules between rows, and **no vertical rules**.
- **Headers:** mono 10.5px, uppercase, muted.
- **Numbers:** right-aligned, mono, tabular, in a fixed width, so the in-cell bars line up.
- **Grouping by space, not zebra stripes.**
- **Sort buttons sit in the header cells** (`aria-sort` shows the direction). Filter controls are mono text buttons, the active one underlined.
- **Heat tables** are real HTML tables: 2px surface gaps between cells, counts in mono, a dash for none. Text colour follows the cell's luminance, set per mode in the tokens.

## 7. Type and space

- **Fonts:** Archivo (text, variable 100–900) and Commit Mono (data and micro type). Both are embedded from `templates/fonts/`, checked against groundwork's pinned hashes, with their OFL licences beside them.
- **Body:** 17px/1.6 on screen, in a column of about 680px; 9.6pt/1.45 in print. Ragged-right, with no hyphenation on screen; print may hyphenate prose, never titles or claims.
- **Line breaks:** headings, exhibit titles and claims, and key-finding claims are balanced (`text-wrap: balance`), so no line ends on a lone word such as "data". Prose and notes avoid a one-word last line (`text-wrap: pretty`). Both are CSS only; a browser without them breaks lines greedily and loses nothing else.
- **Spacing** on a 4/8 scale. Micro type is never below 11px on screen or 7.5pt in print.

## 8. Accessibility (kept even when the look changes)

- **Every chart:**
  - has `role="img"`, labelled by the exhibit's title and its claim (`aria-labelledby`);
  - has a "Data" disclosure with its CSV as a real table, so no value hides behind hover.
- **Keyboard focus on a data or table row** does what hover does.
- **Controls are real buttons** with `aria-pressed`, with hit areas of at least 28px.
- **Scrollbars** (page, outline rail, wide tables) run in a lane of their own, 12px, behind a hairline: lighter than the paper in light (`--lane`, `#f0f1f1`), lifted off the ink in dark (`#1e2c33`), about 1.15:1 from the page either way. The thumb is 6px, square-ended, in the context grey, at 3.56:1 on the lane in both themes, and darkens to the muted text colour on hover. No arrows, no rounding. Firefox cannot square the ends or draw the hairline, so it takes the colours through `scrollbar-color`.
- **The theme switch is three icons, not words:** a half disc (follow the system), a sun and a moon, 15px with a 1.25 stroke, and a hairline under the active one. Each button carries its name in `aria-label` and `title`.
- **Identity never rests on colour alone:** labels, a key, ring versus fill, status words.
- **Reduced motion and print** have complete static end states ([motion.md](motion.md)).

**Readout:** every hover target carries a value and a sentence; see [motion.md](motion.md).

## 9. Print

- **Page:** A4; margins of 24, 20, 22 and 20 mm.
- **Running head and page numbers** use `@page` margin boxes (checked in Chrome 156); the build writes the head text.
- **Light tokens on white,** with colours forced to print exactly.
- **Wide charts,** except panel grids, which print their narrow charts so their type stays legible.
- **Controls, data toggles, filters and readouts are hidden.**
- **Exhibits** don't break across pages. Tables over 20 rows may, with their header repeated; shorter tables move whole to the next page.
- **`print: "all-states"`** prints every view of an exhibit, each labelled with its units.

## 10. The page: the Margin hero, a key-findings strip, then the annotated text (chosen 2026-10-28)

**The source:** Paper boards A to D, on the "Draft Research Layout" page of the "Layout Structures" file. The shipped layout is the single board on its "V1 Layout" page.
- Chief chose D's structure with A's hero.
- He then replaced the full atlas under the hero with a key-findings strip. The full atlas listed every exhibit a second time, beside the rail, and outweighed the abstract.

The grid is 232px rail · 64px gap · 640px column · 56px gap · 320px margin, for 1,312px inside 64px page margins.

| Part | Form |
|---|---|
| **Hero** | On A's grid from the top: the rail at left; series, title (Archivo 700, 46px), byline, abstract and keywords in the column; "Cite as", "This version", "Files" and "Evidence" counts (over every exhibit) in the margin. The counts appear only here. |
| **Key findings** | Under the hero, across column and margin, after a single ink rule. **Only the exhibits marked `"key": true`, from three to five, in one row.** The head reads "Key findings · 4 of nine exhibits". Each tile has a label and status, a 44px thumbnail drawn from the same spec and data (`render_thumb`), the claim, and the section. |
| **Rail** | The complete index: every section, with its exhibits nested in it, each with its status mark. The section in view takes a thin square in the gutter (6px, a 1px accent outline) and its heading turns ink; the exhibit in view turns ink. |
| **Text** | Numbered sections (I., II.). Prose in the 640px column. Margin notes float into the 320px margin, level with their line, each with a number, the text, and a line saying what kind of source it is and how much was read. Exhibits run across column and margin and clear the notes above them. Each appears once. Key exhibits link back to their tile ("↑ key finding 2"). |

**Rules for key findings:**
- **Key is a finding.** A schematic, whose claim is about method, cannot be key; the spec check rejects it.
- **More than five key exhibits stops the build,** because the strip is one row. Fewer than three is reported as an advisory.
- **A key claim over 110 characters is reported,** because it crowds its tile.
- **The table spec's row identifier is `row_key`,** so `key` means only "key finding".

**Narrower screens** (all width breakpoints are screen-only, so they never leak into print):
- **Below 1280px:** the rail drops; the margin stays.
- **Below 1100px:** the hero's details fold under the abstract, and notes open when their number is tapped.
- **Below 760px:** one column, 16px gutters. The key findings move above the paper's details, two tiles across.

**Print:**
- **Page 1:** the hero with its details in a 45mm margin, then the key findings in one row; the text follows.
- **The text:** a 118mm column with a 45mm note margin; exhibits use the full 170mm.

## 11. What this language refuses

Everything in [genre-atlas.md](genre-atlas.md) §4:
- rainbow legends;
- dual axes;
- colour-only cells;
- spreadsheet defaults;
- four-segment stacks;
- a chart title repeating the caption;
- missing source lines;
- images of data.

It also refuses:
- dashed gridlines;
- a number on every point of a line;
- 3D, pies, and gradients on marks;
- decorative motion ([motion.md](motion.md)).
