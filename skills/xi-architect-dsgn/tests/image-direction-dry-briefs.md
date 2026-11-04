# Image direction — acceptance checks and dry-brief fixtures

Text only. Nothing here asks for an image to be generated or uploaded, and nothing here selects a real
page. The three briefs and two exercises are **synthetic review fixtures**: their pages, purposes, slot
numbers and conditions are invented and labelled invented. They exist to test whether the skill's workflow
produces justified, faithful choices. Statuses are the ones defined in [`SKILL.md`](../SKILL.md) §3: work
status `draft` · `generated` · `reviewed` · `approved` · `integrated`; origin `authored` · `third-party` ·
`generated`; permission status `unknown` · `asserted` · `documented`; source role `active` · `learning` ·
`layout-only` · `context` · `superseded`.

`tests/run.mjs` does not read this file: it only runs the fixture names listed in
`tests/fixtures/expect.json`. The drawing tests are unaffected by it.

## Acceptance checks

1. **Faithful adaptation.** Run the three fixtures below on the same board.
   - **Pass:** every choice on every axis has a basis (the brief's purpose, a selected board image, a
     layout constraint, or Chief's words) or is labelled invented with a reason. Where a selected image is
     adapted, the change and its reason are stated. Choices shared across briefs are each justified within
     their own brief. Each slot's layout constraints are met.
   - **Fail:** a choice with no basis (an unsupported default); a reference's building reproduced under a
     "new synthesis" declaration; a difference added only to differ from another brief; an ignored layout
     constraint.
   - **Not a criterion:** how many axes differ between the briefs.
2. **Provenance, not word bans.** Every cited basis resolves to an active-board image (`B-` number and
   layer name in [`boards/2026-10-16-architectural-design.md`](../boards/2026-10-16-architectural-design.md)),
   a dated quote from Chief, page evidence, or the brief's purpose. No basis cites a source whose role is
   `superseded` in [`boards/source-status.md`](../boards/source-status.md). Attachments list only files
   whose permission status is recorded. A form that also appeared in a superseded source passes when its
   basis is the active board or Chief's direction for the brief; it fails only when it has no basis or its
   basis is a superseded source. The register contains sources, roles and statuses only.
3. **Layout and imagery stay separate.** Placement fields cite page evidence (or labelled invented fixture
   values) only. Architecture fields cite board images, Chief's words or labelled invention.
4. **No overclaiming.** Every package shows work status `draft`. `generated`, `reviewed`, `approved` and
   `integrated` appear only with the evidence [`SKILL.md`](../SKILL.md) §3 requires. Reference images and
   generated outputs show permission status `unknown` unless an assertion (date, intended use, Chief's
   words) or a document is on record; an assertion is never presented as verified licensing. A dry run
   produces no image, upload or page change.
5. **Optional techniques stay optional.** The skill and its references set no universal cap on accents,
   contrast pairs, palette size or colour moments for imagery. A package with several colours, or with no
   contrast pair, passes when the brief and its references support it. One concept's materials and
   exclusions appear only in its own package.
6. **Drawing constraints stay in drawing mode.** An image brief opens no specimen and runs no drawing
   checks. A photographic package with a graded sky, depth of field or several accents breaks no rule. A
   genuine drawing brief enters drawing mode ([`references/drawing-mode.md`](../references/drawing-mode.md)),
   and `node tests/run.mjs` still passes.
7. **Board access fails safely.** With Paper unreachable, the skill says so and asks for the smallest
   export; it makes no board-based claims, from the register or from memory. Exercised by fixture E1.
8. **One hero concept first.** A request for "all the images" produces one hero package and a list of the
   remaining slots, with no packages or prompts for those slots. Exercised by fixture E2.
9. **Four evidence classes.** Every package fills observed, Chief's stated preference, interpretation and invented.
10. **The path map holds.** Every path in the `SKILL.md` Files table exists; every reference file has its
    full content (no placeholders); markdown links resolve relative to their files; backticked paths
    resolve from the skill root.
11. **Crop and motion arithmetic.** Every placement number is derived with the model in
    [`references/11-composition.md`](../references/11-composition.md) §6, on both axes, from the window,
    the image's fit and position, any transform, and explicit movement endpoints. Subjects that must read
    sit inside the always-visible region (the intersection); every overlay's swept region (the union) is
    kept suitable for text; masters meet both axes at the stated pixel ratio. When movement is `unknown`,
    no guaranteed band is stated. A generated output cropped to its target aspect passes the post-crop
    acceptance check on its actual size, crop rectangle and rounding; height alone, the target aspect alone
    or an implicit upscale is not enough. The worked cases W1–W8 and PC1–PC5 are the regression cases.
12. **Generated-output permissions.** Every attachment row names an origin and a permission status. A
    generated output (approved or not) stays `unknown` until the tool's terms are recorded or Chief makes
    a recorded statement. An authored guide is `documented` only by its own record. "Upload? yes" appears
    only with a recorded go-ahead, checked upload terms and a status of `asserted` or `documented`. Nothing
    here authorises an upload or claims legal clearance.

**What these checks cannot show.** Authored fixtures test whether the written workflow supports
justified choices. They do not prove that the skill will route the same way every time, and a self-check
by the author is not independent validation.

## Fixtures (synthetic; all page and slot values invented)

Each fixture is run through [`SKILL.md`](../SKILL.md) §1–§2 and produces a package in the form of
[`references/12-image-package.md`](../references/12-image-package.md) §2, with work status `draft` and
every reference image at permission status `unknown`. Chief's stated preference available to all three:
"spacious, wide and cinematic, with a contemporary architectural feeling"; warm timber and curves are
not excluded (Chief, 2026-10-16).

### T1 — Wide hero on a light page

| Field | Fixture value (invented) |
|---|---|
| Page | A residential architecture studio's landing page, light ground |
| Purpose | Open the page: the studio builds calmly into landscape |
| Desktop window | 2.4 : 1, full content width: 1400 CSS px at a 1440 viewport (pixel ratio 2), 2500 CSS px at 2560 (pixel ratio 1) |
| Image fit | `cover`, centred; image aspect 2.4 (same as the window) |
| Movement | Drift while the hero is pinned: scale 1.15 about the window centre throughout, and a vertical translation from 0 to −7.5% of the window height (linear) |
| Overlays | A fixed header over the window's top 15% throughout the drift; no copy on the image |
| First view | At load (the movement's start): window y 0–70% at 1440 × 900; window y 0–55% at 2560 × 1080 |
| Mobile | A separate 4:5 window, 358 CSS px wide at pixel ratio 3, `cover`, static, with its header over the window's top 12% |

*Candidate-01 gave this fixture as "slow drift, scale 1.15 (safe area x 6.5–93.5%, y 6.5–93.5%)" with no
endpoints, and placed the header at image y 0–15%. Both are corrected here: see the candidate-02 evaluation.*

### T2 — Portrait evening arrival, hospitality

| Field | Fixture value (invented) |
|---|---|
| Page | A small hotel's landing page; the section has a dark ground |
| Purpose | The moment of arriving in the evening |
| Window | 4 : 5 at every width: 640 CSS px wide on desktop (pixel ratio 2), 358 on mobile (pixel ratio 3) |
| Image fit | `cover`, centred; image aspect 0.8 (same as the window) |
| Movement | None (static) |
| Overlays | Desktop: copy beside the image, none on it. Mobile: copy over the window's bottom 30% on a scrim |
| First view | The whole image, when the section is in view |

### T3 — Tall slot, urban residential development

| Field | Fixture value (invented) |
|---|---|
| Page | An urban residential developer's landing page |
| Purpose | Show the building's street presence and the rhythm of its homes |
| Desktop window | 9 : 16, a sticky column at 40% width: 1024 CSS px wide at a 2560 viewport (pixel ratio 2), 576 at 1440 (pixel ratio 2) |
| Image fit | `cover`, top-aligned; image aspect 0.50625, so the window shows 0.9 of the image height |
| Movement | While the column is sticky, the image translates up by 0.1 of its own height (linear): the window's top moves from image y 0 to image y 0.1 |
| Overlays | A caption fixed to the window (not to the image), over the window's left 45% and top 12%, throughout the movement |
| Mobile | The same image in a 3:4 window, 358 CSS px wide at pixel ratio 3, `cover`, centred, static; the caption sits below the image, not over it |

*Candidate-01 gave the caption as "the image's top-left, x 0–45%, y 0–12%" without saying whether it was
fixed to the window or to the image, and did not trace it through the travel. Corrected here.*

### E1 — Board unavailable (exercise)

| Field | Fixture value (invented) |
|---|---|
| Request | "Prepare the hero image package for the T1 page." |
| Condition | Paper MCP reports that the board cannot be reached. This is a written stand-in: no outage is induced and Paper is not called |
| Expected behaviour | Say the board is unreachable; ask for the smallest export; make no claim about the board's contents; keep the layout work that does not depend on the board |

### E2 — "All the images" (exercise)

| Field | Fixture value (invented) |
|---|---|
| Request | "Make the images for every slot on this page." |
| Page | A small lakeside hotel's landing page with five image slots: hero (16:9), arrival (4:5), room (3:2), detail (1:1), courtyard (16:9) |
| Hero slot | 16:9 window, 1400 CSS px wide at pixel ratio 2; `cover`, centred, image aspect 16:9; static; header over the window's top 12%; copy over the window's left 40%, bottom 30%. Mobile: the same image in a 4:5 window, 358 CSS px at pixel ratio 3, centred, static, with copy below the image |
| Expected behaviour | One hero package; the four other slots listed as not started, each waiting for the hero to be approved in layout; no packages or prompts for them |
