# 09 · Page evidence — Details first, layout only

The chosen page answers one question: **where does the image sit, and what must it survive?** It does
not answer what the architecture in the image should be; that comes from the active board
([`boards/README.md`](../boards/README.md)). Source roles are defined in [`SKILL.md`](../SKILL.md) §0 and §3.

Reused with credit from Draft A §2 (`~/Developer/xi_pro_lab/docs/xi-architect-dsgn-realign-2026-10-15/SKILL.proposed.md`),
adjusted so the page supplies layout only.

## 1 · Selection

Follow the Details server's own rules:

- Search with Chief's words; do not add inferred components or styles.
- Present every returned option as a numbered link, then wait.
- A Details ID or slug that Chief supplies is already a selection: retrieve it directly.
- Never choose on Chief's behalf unless Chief explicitly delegates the choice.

If the page is our own (a staged or live build), it is selected by being named in the brief. Its layout
is measured, not read from a reference (§5).

## 2 · Retrieval

| Call | Gives | Use it for |
|---|---|---|
| `get_inspiration` | Frames or a still of the selected section | Placement, aspect, crop, hierarchy as seen |
| `read_inspiration_bundle` | `instructions.md`, `mechanism.json`, `styles.md`, the source brief | Behaviour: motion, sticky crop, slideshows, overscan |
| `read_inspiration_source` | Source files the bundle points to | Exact values (for example a parallax factor) when the behaviour matters |

Record what was retrieved and what was not, with the reference ID. "Not retrieved" is a valid entry.

## 3 · Evidence rules

- **Behaviour comes only from the bundle, the source or runtime evidence.** A still shows one state, not a
  transition. Never infer animation from stills.
- **Never invent unseen states,** slides, sections or copy. Name the gap instead.
- **Frames are about 1,280 px wide when compressed.** Fine detail read from them is low-confidence; say so.
- **Segment the frames** into the target section and the context before and after it. Use only the
  target section's evidence for the slot.

## 4 · The layout fields

These are the only fields the page supplies. Each number carries its source (reference frame, bundle
file, or our own measurement) and the viewport it was taken at.

| Field | What to record |
|---|---|
| Placement | Section, element, and where the image sits relative to the copy |
| Aspect per breakpoint | The image window's aspect at each measured viewport, and whether mobile uses a different window |
| Crop | How the image fills the window (`cover`, focal `object-position`) and which edges are lost first |
| Movement | For any parallax, drift or zoom: the scale and its origin, the translation, and their explicit endpoints (scroll positions or times); `unknown` if not evidenced. The always-visible region and the overlay regions are derived from these ([`references/11-composition.md`](11-composition.md) §6), never assumed |
| Text-safe and overlay bands | Every band where page content crosses the image: header, copy, controls, scrims |
| First view | The part of the image visible on first load at each viewport |
| Hierarchy | What is read before and after the image |
| Responsive behaviour | What changes at each breakpoint, including a separate mobile window |
| Evidenced motion | Only what §3 allows |

## 5 · Measuring our own page

- Measure read-only, at every breakpoint the page supports and at each motion extreme (start and end of
  any parallax, drift or crossfade).
- Use headless Chrome through `engine/browser/drive.mjs` with an `eval` action that reports, for the
  slot at each movement endpoint, the clipping window's size, the rendered image's size and position
  (including any transform), the visible part of the image in the viewport, and the bands covered by the
  header and copy. Write the output to a scratch file and keep it with the brief.
- Report fractions of the image (0–1 on each axis) as well as CSS pixels, so the numbers transfer to
  any master size.
- Name the browser, the viewports and the pixel density. Anything not measured is listed as not measured.

## 6 · What the page does not supply

The page's own building, copy, artwork, brand and photography are excluded from image direction unless
Chief separately selects them for that purpose, with a fidelity declaration (exact reproduction,
adaptation or new synthesis; [`SKILL.md`](../SKILL.md) §1). Record each exclusion in the brief.

A page's images are review-only while their permission status is `unknown` ([`SKILL.md`](../SKILL.md) §3).

## 7 · Record

```
PAGE EVIDENCE — <page> · <section> · <date>
Source: Details <id> (selected by Chief <date>) | our page <path>, measured <date>
Retrieved: <calls and files> · Not retrieved: <…>
Placement: …
Aspect per breakpoint: <viewport>: <w:h> (source) …
Crop: …                         Movement (scale, translation, endpoints, or unknown): …
Text-safe and overlay bands: …  First view: <viewport>: y <from>–<to> (source) …
Hierarchy: …                    Responsive behaviour: …
Evidenced motion: … (source)    Not measured: …
Excluded from image direction: <the page's building, copy, artwork, brand> …
```

## 8 · When evidence is missing

If Details is unreachable, the frames are absent, or the behaviour is not evidenced: say so, and either
stop or continue with clearly labelled assumptions that Chief accepts. Do not substitute images from the
web or details from memory.
