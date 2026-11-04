# 03 · Symbols and annotation

Sources: Paper › Fundamentals (*Kitchen technical drawing*: grid bubbles, section markers, room tags, dimension strings, revision cloud; *Interior elevation drawing*: elevation markers, leaders; *Drawing navigation*), Three-Dimension (*Technical cabinet drawing*, *Ceiling assembly diagram*: rust leaders with dot terminals), Boards Design (*Laminate diagram*). Specimen: S-04, S-05.

"Symbols on a plan drawing are keyed to other drawings in the set… elements needed to implement a design are thus easily read from drawing to drawing."

## Symbols (screen / SVG user units)

| Symbol | Call | Notes |
|---|---|---|
| Grid line and bubble | `gridLine(from, to, { label, r, bubble: "start" \| "end" \| "both" })` | Chain line; the bubble end touches the ring; the other end is free (`role: "grid"`) |
| Section marker | `sectionMarker(c, r, { num, sheet, angle })` | Split bubble, number over sheet, a solid pointer toward the view. Pair it with a `cut` tail: `pen(d, "cut", { role: "cutline", free: "end" })` |
| Elevation tag | `elevationTag(c, r, { num, dirs })` | One pointer per view direction |
| Room tag | `roomTag(c, { number, name, w, h })` | Number over name, in caps |
| North arrow | `northArrow(c, r, angle)` | Plans only, and only when north means something |
| Scale bar | `scaleBar([x, y], unitPx, marks, { units })` | Only when the units are real. Otherwise write NTS in the drawing title |
| Dimension | `V.dim(a, b, offset, label)` | Slash ticks are glyphs; extension lines float by convention (`role: "ext"`). The dimension line ends on them |
| Door | `V.door(hinge, width, closedDeg, openDeg)` | Leaf open; the swing arc returns to the closed position |
| Break line | `breakLine(a, b)` | Where a drawing stops but the thing continues |
| Keyed leader | `leader({ from, via, key, n, target, r })` | A dot inside the part, a straight run, the end on the key's rim |
| Keys in columns | `keyedLeaders(items, { width, cols, r })` | The default way to annotate; returns `{ svg, legend, placed }`. See below |

Sizes: bubbles r 10–14 in a 360-wide drawing. The sheet text inside a section marker is 0.56 r. Every glyph and text must still clear the text floor at 390 px.

**Lines that may end in air:** extension, break, grid, section-cut tail, ground (elevation/section) and sun ray (`ray`, light arriving from outside the drawing). Their `role` says which. Anything else marked `data-free` fails arch-lint. A tick needs one rooted end (the engine's line check allows a short mark one free end).

## Leaders and keys

- **Keys, not labels.** The drawing carries numbers; the words live in the sheet's key list (`legend()`). This keeps the drawing quiet and the labels legible at any width. It is the convention of the reference sample boards and the laminate plate.
- **At most six keys per drawing.** More means the drawing is doing too much: split the plate.
- **A dot inside the part it names.** arch-lint checks that the dot's centre is inside a fill of `[data-part=target]` (`.iso-fill`, `.arch-solid-2d`, `.arch-face`, `.arch-poche-2d`, `.arch-tone-2d`, `.arch-hatch`, `.arch-zone`). It cannot see occlusion, so check the capture.
- **Aligned columns close to the object.** `keyedLeaders(items, { width, cols: { left, right } })` puts each key level with its dot, so leaders are horizontal unless keys would crowd. Pass `cols` from the object's own bounds (A-201 takes them from the room's projected corners, 30 px out), never the drawing's edge: long leaders across the drawing are noise.
- **Never crossing.** arch-lint counts crossings. A diagonal shift to avoid crowding is the only thing that can create one, so re-check after any move.
- **Numbering.** Use reading order within a drawing. When several drawings on a sheet share parts, give items a fixed `n` from one sheet-wide keynote list, so the same number names the same part in plan, section and axo.
- **The accent belongs to the leader.** Leaders and keys are the accent at detail weight. They are a second use of the plate's one colour, not a second colour.

## Type roles (three, and only three)

| Role | Face | Use |
|---|---|---|
| Title | Avenir Next Condensed 600, caps, +0.06em (fallbacks: DIN Condensed, Arial Narrow) | Drawing names, the title-block project and drawing, the sheet number |
| Label | Helvetica Neue 400, 12.5 / 18 | Key list, notes, table cells |
| Caption | Helvetica Neue 400, 12, ink 3 | The truth caption, the model disclosure |

Numbers use tabular figures. Small caps labels (title-block field names) are 9.5 px, +0.12em, ink 3. Monospace corner labels are retired. Inside XI pages, map these onto the page's display, label and caption roles.

## A leader on something that moves

When the part a key names moves with the input (A-201's sunlit patch), keep the key fixed in its column and recompute only the dot and the leader from the same geometry function that moves the part (`live.mjs`). Mark both with `data-live`, and check lint and line ends at the input's extremes, not only at rest.
