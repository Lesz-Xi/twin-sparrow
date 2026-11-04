# 13 · Reviewing a returned image

A prompt is not an approval, and an attractive picture is not a fit. This review starts only when an
actual image file has come back, and it ends with an integration **proposal**, not an integration.
Statuses are the ones defined in [`SKILL.md`](../SKILL.md) §3.

## 1 · Before reviewing

- Open the actual file. Record its path, pixel size, file size and sha256, and the filled generation
  record ([`references/12-image-package.md`](12-image-package.md) §2, part 10). Without the file, there is nothing to review.
- The package's work status becomes `generated` only with that path and record.
- Record the returned image's origin (`generated`) and its permission status ([`SKILL.md`](../SKILL.md) §3).
  The generation tool's terms decide what can be done with its output. Until they are checked and recorded,
  the status is `unknown`, and it stays `unknown` through review and approval. A visual approval, a local
  copy or "we made it" does not change it; only the recorded terms (`documented`) or Chief's recorded
  statement (`asserted`) do. List the files that were uploaded to produce it, with their own statuses.

## 2 · Place it in the real layout

Use a scratch build of the page with the image in its slot. Never change the live page, its artwork folder
or its packages for a review. Capture at every breakpoint the page evidence measured, and at each motion
extreme (start and end of parallax, drift or crossfade). Read every capture.

## 3 · Checks

| Check | Pass when |
|---|---|
| Crop | Measured at each movement endpoint ([`references/11-composition.md`](11-composition.md) §6): the subject stays inside the always-visible region (the intersection over the movement); the swept overlay regions (the union over the movement) stay suitable for text; the first view shows what the package promised at every viewport; the mobile image is composed for its window, not salvaged. If the movement is `unknown`, say so and do not pass this check |
| Geometry plausibility | Verticals upright where intended; roof and slab lines consistent; openings and frames continuous and aligned; structure that could stand (spans and cantilevers have visible support); one light logic, with shadows and reflections agreeing; what is seen through glass matches what is beside it; building and landscape not fused; no melted frames, railings or garbled marks |
| Detail quality | At 100% of the master: surfaces hold their grain; repeated elements (slats, mullions, tiles) are regular; foliage and edges are not smeared; no tiling or upscaling artefacts |
| Text readability | Contrast measured on the actual pixels behind any page text or header, at rest and at each motion extreme, against the page's contrast requirement |
| Mobile | The mobile image (or the shared image in the mobile window) holds the composition, focal point and readable bands |
| Continuity | With other approved images on the page: compatible light, lens and grade, when the brief asks for a family |
| Delivery | The post-crop acceptance check ([`references/11-composition.md`](11-composition.md) §6) run on the actual file: its real size, the crop rectangle and rounding, both axes against every breakpoint and pixel ratio, subject and text-safe regions preserved, no implicit upscale. Then a plan for sizes, formats and focal `object-position` per breakpoint; bytes and loading measured on the page, not assumed |
| Fit to the package | The image delivers the package's choices on the four axes, and any departure is listed |

**Visual coherence is not dimensional accuracy.** A plausible-looking building is not a validated design,
and captions and alt text describe it as illustrative.

## 4 · Outcome

Choose one, with reasons:

- **Fits:** propose integration.
- **Fits with a crop or position change:** propose the change and re-check.
- **Regenerate:** list exactly what to change in the prompt or attachments, and why.
- **Reject:** say why.

## 5 · Review record

```
RETURNED-IMAGE REVIEW — <slot> · <date>
File: <path> · <w × h> · <bytes> · sha256 <…> · generation record: <present | missing>
Origin: generated · Permission status of the returned image: <unknown | asserted … | documented …>
Files uploaded to produce it, with their statuses: …
Captures read: <viewport and motion state>, …
Crop: … · Geometry plausibility: … · Detail quality: … · Text readability: <measured values> ·
Mobile: … · Continuity: … · Delivery: … · Fit to the package: …
Outcome: <fits | crop change | regenerate | reject> — because …
Work status after this review: reviewed
```

## 6 · Integration proposal (then stop)

List the renditions and names the page's loader expects, the `<picture>` or `srcset` plan, focal
positions per breakpoint, alt text marked illustrative, the image's permission status as it stands, and the
checks to run after integration. Putting a generated image on a page is a use of it: if its status is
`unknown`, the proposal says so, and integration waits for the terms to be recorded or for Chief's recorded
statement. The work status stays `reviewed` until Chief approves (`approved`, with Chief's words and the
date). Approval does not change the permission status. Integration
itself is a separate step under `xi-frontend-design-pro`, and only then can the status become `integrated`.
