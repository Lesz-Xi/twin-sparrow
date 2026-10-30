# Visual system: the exhibit language (minimal, thin/micro)

*v1.0, 2026-10-28, a draft for Chief's G2 review of the specimen (`examples/specimen/`). It applies the design-engineer doctrine (minimal; thin/micro; use the platform; layout grammar) to research exhibits. It uses the dataviz skill's method, with its validator run on every colour below. The tokens start from groundwork's (MIT, Chief's). The information anatomy of an exhibit comes from [genre-atlas.md](genre-atlas.md) §3; this file gives its look.*

**One rule underneath everything:** *the data is the only loud thing.* Rules are hairlines, separation is whitespace, and one accent colour marks the series that carries the claim. Nothing is filled, framed or shadowed to look designed.

## 1. Tokens

Colours live only in `templates/edition.css` as custom properties. `exhibits.py` writes role classes, never colours: `m-a` for the accent (the claim), `m-b` for a second series, `m-c` for context. The tests fail if a colour appears in the markup.

| Token | Light (screen paper) | Print (white) | Dark (night) | Use |
|---|---|---|---|---|
| surface | `#dde0e0` paper | `#fff` | `#211f1c` night | page and chart ground |
| text | `#122128` (12.4:1) | `#122128` | `#f4f3f0` (14.8:1) | prose, labels |
| text-2 | `#536167` (4.83:1) | `#536167` (6.4:1) | `#aaa6a0` (6.8:1) | micro type, ticks, notes |
| rule | ink 28% on paper | same, on white | night text 26% on night | exhibit hairlines |
| grid | ink 13% | same | `#403d38` (1.5:1) | gridlines (decorative, recessive) |
| **m-a, claim accent** | `#c36603` (3.03:1 paper, 4.02:1 white) | `#c36603` | `#da7306` (5.0:1) | the one series the claim is about |
| m-b, second series | `#067397` | `#067397` | `#3192b8` (4.7:1) | a second named series, or one-series charts with no highlight |
| m-c, context | `#788084` (3.03:1) | `#788084` (4.0:1) | `#788084` (4.1:1) | everything that is not the point |
| heat ramp, 4 steps, orange | `#e68101 #b55b03 #974001 #7b2901` | same | `#9a3501 #be5304 #e17200 #ff9c40` | counts by two attributes |
| focus | `#c36603` | — | `#fb923c` (7.3:1) | keyboard focus ring; in dark, also the theme switch's track |

**Why the accent isn't groundwork's `#ff9030`:** on paper it reaches only 1.70:1, below the 3:1 floor for data marks (WCAG 1.4.11). `#c36603` keeps its hue (55.9° OKLCH) and is darkened only until it passes on both paper and white. In dark mode the interface accent is the portfolio's `#fb923c` (7.3:1 on night): the focus ring and the theme switch's track. It fails the data-mark lightness band (L 0.758 > 0.67), so it never marks data.

**The dark theme is Chief's portfolio** (2026-10-28): the `quiet` theme of his site (`~/Developer/rhine-waves/templates/quiet/styles.css`), kept as `--night*` tokens: page `#211f1c`, text `#f4f3f0`, muted `#aaa6a0`, rule `#403d38`, raised `#2b2926`, accent `#fb923c`. The data colours stayed; they pass on the new ground (receipts below).

**The heat ramp is orange** (Chief, 2026-10-28), in the accent's hue, 56° OKLCH, drifting toward rust as it deepens (41°), as ColorBrewer's Oranges does, so the deepest steps read as burnt orange, not brown. Each step keeps the lightness of the blue step it replaced. A cell's count is ink on the lightest light step and white on the others; in dark, white on the two deep steps and night on the two bright ones: 4.7:1 or more everywhere.

**Validator receipts** (2026-10-28; dataviz `validate_palette.py`, OKLab ΔE ×100, Machado 2009 colour-vision simulation):
- **Categorical pair** `#c36603, #067397`, light, on paper and on white with `--pairs all`: every check passes. Worst colour-vision ΔE is 17.8; normal vision 26.4.
- **Dark pair** `#da7306, #3192b8` on night `#211f1c`: every check passes. Worst colour-vision ΔE is 19.8 (protan); normal vision 26.7. Earlier, `#df7500` failed the dark lightness band (0.671 > 0.67) and was stepped down.
- **Ramps** (`--ordinal`): the orange ramps pass on paper, white and night: hue spread 19°, light ends at 2.11:1 on paper, 2.80:1 on white and 2.26:1 on night (floor 2.0). The first ramp, blue and in 6 steps, failed light-end contrast (1.09:1) and was rebuilt as 4.
- **The portfolio accent** `#fb923c` alone, dark: contrast passes; the lightness band fails (0.758). Hence focus and the switch only.

**Adding a colour:** run `python3 -I <dataviz>/scripts/validate_palette.py "<hexes>" --mode light --surface "#dde0e0" --pairs all`, then again on `#ffffff`, and `--mode dark --surface "#211f1c"`. Never eyeball it.

## 2. Colour jobs

- **Emphasis is the default form.**
  - One series in the accent, the rest in context grey.
  - A bar chart with `highlight` colours the claim's bars and greys the rest. Without a highlight, every bar takes `m-b`.
- **At most two coloured series** (accent and second); everything else is context.
  - Three or more series that all matter → small multiples, or a table.
  - The spec check enforces the limit.
- **Ordered categories take the ramp, never categorical hues.**
- **The ramp is the accent's hue.** A heat table carries no highlight series, so inside it orange can only mean count.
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
9. Note and Source lines (mono 11.5px, the labels in the body colour), kept to the 760px text measure on screen, however wide the exhibit.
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
- **Scrollbars** (page, outline rail, wide tables) run in a lane of their own, 12px, behind a hairline: lighter than the paper in light (`--lane`, `#f0f1f1`, 1.15:1 from the page), the portfolio's raised surface in dark (`#2b2926`, 1.13:1). The thumb is 6px, square-ended, in the context grey, at 3.56:1 on the light lane and 3.60:1 on the dark, and darkens to the muted text colour on hover. No arrows, no rounding. Firefox cannot square the ends or draw the hairline, so it takes the colours through `scrollbar-color`.
- **The theme switch is one control, sun · track · moon** (Chief, 2026-10-28; it replaced three icon buttons, and "follow the system" left the bar). A `button` with `role="switch"`; `aria-checked` is true when the page is dark, and its name is "Dark theme".
  - **Light:** an open 34 × 18px hairline track, the 12px slate thumb at the sun.
  - **Dark:** the track fills with the portfolio's orange and the thumb, in the night, sits at the moon (7.3:1). The icon of the theme on reads in ink.
  - **The gesture:** the thumb slides 16px in 320ms and the track holds, the reference. It moves only when pressed, never on load; under reduced motion it jumps.
  - **Until the viewer presses it, the page follows the system** and the switch shows whichever theme is on. A press is remembered per viewer where storage allows (`cp-theme`).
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

## 10. The page: the paper's details top left, the cover, a key-findings strip, then the text on one measure (layout v2, 2026-10-28)

**The source:** Paper boards A to D, on the "Draft Research Layout" page of the "Layout Structures" file; the first shipped layout is the single board on its "V1 Layout" page.
- Chief chose D's structure with A's "Margin" hero, then replaced the full atlas under the hero with a key-findings strip. The full atlas listed every exhibit a second time, beside the rail, and outweighed the abstract.
- **Layout v2, the same day.** Chief found the hero's column "compacted on the center" and asked for prose that reads horizontally, with the version, source, files and evidence top left, in every part of the page. The details moved into the rail above the outline, and one measure replaced the 640px column and its 320px margin.

**The grid:** a 232px rail · 64px gap · the content, up to 1,016px, inside a 1,440px page with 64px margins. One measure, `--measure: 760px`, holds every text block: about 90 characters a line in Archivo at 17px on 27px (measured on the pilot at 1440px). Only the title runs the full content width.

| Part | Form |
|---|---|
| **Top bar** | A link to the strip, "Key findings" or "The argument" (only when the paper has one), and the theme switch (§8). Nothing else. |
| **Rail** | **Top: the paper's details:** the front matter's `side` items ("Cite as", "This version", "Source", "Files" and so on) and **Evidence**, the status counts over every exhibit, shown only here. **Under them, the outline,** sticky: every section with its exhibits nested in it, each with its status mark. The section in view lights its numeral in the claim accent and its heading turns ink, at the same weight, so no heading rewraps the rail; it has no mark of its own, because in this rail shapes are evidence statuses (in forced colours the heading is underlined); the exhibit in view turns ink. |
| **Cover** | The series line and date; the title (Archivo 700, up to 46px) across the content; then the byline, the abstract (16px on 25px), keywords and the opening note on the measure. |
| **Key findings** | Under the cover, across the content, after a single ink rule. **Only the exhibits marked `"key": true`, from three to five, in one row.** The head reads "Key findings · 4 of nine exhibits". Each tile has a label and status, a 44px thumbnail drawn from the same spec and data (`render_thumb`), the claim, and the section. |
| **Or the argument** | For a method or position paper ([exhibit-doctrine.md](exhibit-doctrine.md) §6), the same strip in steps: each tile numbers its step and names its exhibit and status, then a thumbnail, the step's line in the paper's words (14px, 600), the exhibit's claim in the muted ink, and "Section V ↓". The label row wraps its status onto a second line when the tile is too narrow, as five tiles are in print. |
| **Text** | Numbered sections (I., II.). Prose, lists, quotations and headings on the measure. Margin notes, 208px wide, float to the right of the measure, level with their line, each with a number, the text, and a line saying what kind of source it is and how much was read; a page with notes keeps its prose 256px clear of the content's right edge. Exhibits run across the content and clear the notes above them; their notes and source lines keep to the measure. Each exhibit appears once. Key exhibits link back to their tile ("↑ key finding 2"). |

**Rules for key findings:**
- **Key is a finding.** A schematic, whose claim is about method, cannot be key; the spec check rejects it.
- **More than five key exhibits stops the build,** because the strip is one row. Fewer than three is reported as an advisory.
- **A key claim over 110 characters is reported,** because it crowds its tile.
- **The table spec's row identifier is `row_key`,** so `key` means only "key finding".

**Narrower screens** (all width breakpoints are screen-only, so they never leak into print):
- **Below 1280px:** the outline drops; the details stay top left, as one row above the title.
- **Below 1100px:** notes fold into the text and open when their number is tapped; prose keeps the measure.
- **Below 760px:** one column, 16px gutters, in this order: the cover, the key findings (two tiles across), the details, the text.
- **At any width,** wide tables and heat tables scroll in their own lane with their row labels pinned (a phone wraps the heat table's labels), and a long URL breaks rather than widening the page.

**Print:**
- **Page 1:** the details in one row across the top, then the cover (title 22pt, the rest on a 118mm measure), then the key findings in one row.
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
