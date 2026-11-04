# 11 · The four choices — menus, page fit and the arithmetic

A brief makes four separate choices: **spatial organisation, camera and composition, scale, material and
light**. Each choice names its basis: a board image, Chief's dated words, a layout constraint, or the
brief's purpose ([`SKILL.md`](../SKILL.md) §4). The menus below list options. None is required, none is
capped, and none is a house default.

## 1 · Start from the page

Before choosing, settle from the page evidence ([`references/09-page-evidence.md`](09-page-evidence.md)):

- the window's aspect at each breakpoint, and whether mobile has its own window;
- what crosses the image (header, copy, controls, scrims);
- what moves it (scale, translation, or both) and between which explicit endpoints, or `unknown`;
- what the image must say for this section's copy;
- what is visible on first load.

## 2 · Spatial organisation

| Option | Gives | Typical basis on the active board (examples, not limits) |
|---|---|---|
| Threshold or overhang | Shelter, a defined edge between inside and out | B-08, B-09, B-13, B-16 |
| Through-view | Depth without a diagonal; the eye passes through the building | B-10, B-16 |
| Enclosure or court | Calm, containment, an inner landscape | B-06, B-15, B-16 |
| Long low volume | Horizon, calm, fits wide slots | B-02, B-10, B-16 |
| Stacked or cantilevered volumes | Mass, tension, legible structure | B-01, B-07, B-21 |
| Tall interior | Ceremony, vertical scale | B-05, B-15, B-24 |
| Rhythmic structure (ribs, fins, slats, columns) | Order and time; survives most crops | B-15, B-20, B-25 |
| Sculptural or curved mass | Object presence, softness | B-14, B-22, B-26 |
| Water or ground datum | A reflective or quiet base band | B-02, B-06, B-16, B-21 |
| Urban frontage | Street scale, address | B-07, B-19, B-20 |

Any other form the selected images show is equally available.

## 3 · Camera and composition

Chief's composition list (2026-10-15), with page-fit notes reused with credit from Draft A §4
(`~/Developer/xi_pro_lab/docs/xi-architect-dsgn-realign-2026-10-15/SKILL.proposed.md`):

| Approach | Gives | Needs from the page | Under crop, parallax and mobile | Room for text over it |
|---|---|---|---|---|
| Axial / symmetrical | Calm, ceremony | A centred or symmetric layout | Brittle: off-centre crops break it | A central band only |
| Asymmetrical / negative space | Breathing room, tension | Copy or calm on the open side | Robust if the subject stays in the safe area | Yes, on the open side |
| Rhythmic / repetitive | Order, time, scale | Anything; strong with grids | Most robust: any crop is still the rhythm | Needs a quiet register in the rhythm |
| Diagonal / converging | Depth, movement | A layout that tolerates a strong vector | The vanishing point must stay in the safe area | Weak |
| Framed / layered | Depth, threshold, intimacy | Room for a dark or busy foreground | Foreground frames clip first on mobile | Weak, because the edges are busy |
| Panoramic / landscape-integrated | Place, scale, calm | Wide slots | Weak in portrait; art-direct a mobile variant | Yes, in sky or ground |
| Sculptural / isolated mass | Object presence | A quiet field around the subject | Robust if centred | Yes, in the field |
| Material / detail | Touch, craft | Secondary slots, sequences | Robust | Yes, on smooth surfaces |

Also choose and state: camera height, distance, focal-length equivalent, level or tilted, frontal or oblique.

- **Recommend one primary approach.** Offer one alternative only where the evidence leaves a real
  tradeoff (for example calm against depth, or fidelity to a reference against fitness for the slot).
- **Adapting a reference:** list what is taken from each selected image and what is changed, with the
  reason for each change.

## 4 · Scale

Detail · room · building · building in landscape · urban. State the scale cue the image relies on
(people, furniture, doors, steps, trees) and its basis. The active board shows no people; a brief may
still include them if its purpose or Chief's direction calls for it.

## 5 · Material and light

Choose palette, value key (high, mid, low), contrast, light source, direction and time, weather and
surface qualities from the brief and its selected images.

**Optional techniques, when they serve the brief:**
- a contrast pair (rough/smooth, opaque/translucent, matte/reflective, from the *Interior Design* library);
- a single colour moment;
- a restricted palette.

None is required. Several accents, a full palette, low or high contrast are equally valid when the brief
and its references support them. Choose the value key with the page in mind: if text or a header sits on
the image, the band behind it must give readable contrast, measured later on the actual pixels
([`references/13-returned-image.md`](13-returned-image.md)).

## 6 · Crop and motion arithmetic

Every number here comes from a stated model, measured on the page or labelled invented for a dry brief.

**Inputs, per breakpoint**
- The **clipping window**: the element that clips the image, with its width and height in CSS px.
- The **image**: its aspect (width ÷ height), how it fills the window (`cover` fills and crops one axis;
  `contain` fits and leaves gaps), and its `object-position`.
- Any **transform**: a scale with its origin (the window centre unless measured otherwise) and a translation.
- The **movement's explicit endpoints** (for example the scroll positions where it starts and ends), and
  whether it is linear between them.

**Assumptions to state, never to hide**
- Under `cover`, the crop falls on one axis only. If the window is narrower than the image (window aspect
  below image aspect), the full height shows and the visible width is window aspect ÷ image aspect. If the
  window is wider, the full width shows and the visible height is image aspect ÷ window aspect. Neither
  fraction can exceed 1.
- A centred scale *s* on its own, with no translation, shows the central 1/*s* of what `cover` already
  shows, on both axes. That holds for a static scale and for a zoom that only changes *s* about the centre.
- Translation is different: it moves the window across the image, so the part that stays visible
  throughout is smaller. Never apply the 1/s rule to translated motion.
- When the movement is not measured or not specified, write `unknown` and give no guaranteed band.

**Derive, for each axis (x and y)**
1. Rendered image size = the `cover` (or `contain`) size × scale.
2. Image position at each endpoint: object-position first, then the scale about its origin, then the translation.
3. Visible region in image fractions = (window edge − image edge) ÷ rendered size, at each endpoint.
4. **Always-visible region** = the **intersection** of the visible regions over the whole movement. For
   linear translation at a constant scale the two endpoints suffice; when the scale changes too, or the
   movement is not linear, sample between them. Subjects that must always read go inside it.
5. **Overlay region** = the **union** of each overlay's rectangle (header, caption, controls, scrim)
   mapped into image fractions at every state of the movement. All of it must stay suitable for text,
   and its contrast is measured later on the actual pixels.
6. **Gaps.** If the image fails to cover the window at any state, report it.

**First view.** The part of the image visible on load at each viewport: from the measurement, or from
this model at the start state. Put what must be seen on load inside the smallest first-view band across
the supported viewports.

**Masters.** For each breakpoint, required pixels = rendered image size (CSS px, including the largest
scale) × the device pixel ratio, on **both axes**, rounded **up** to whole pixels. The master must meet the
largest requirement on each axis. If the generated master's aspect differs from the rendered aspect, check
width and height separately.

**Post-crop acceptance.** A generated output is cropped to the declared target aspect before use. Accept it
only on the actual numbers:
1. the output's actual width and height in pixels, as returned;
2. the crop rectangle (x, y, width, height) in whole pixels, inside the output. Its aspect must be within
   0.1% of the target; when one side is derived from the other, it is rounded to the nearest pixel, and the
   rounding is recorded;
3. the crop's width and height each meet the largest requirement above, at every supported breakpoint
   and pixel ratio, with no upscaling;
4. the subject regions and text-safe regions land where the package placed them, located on the actual
   pixels and mapped through the crop.

The output's height alone, its width alone, its aspect alone ("taller" or "wider") or the target aspect
alone proves nothing. An upscale is never implicit: it is a separate step Chief approves, recorded in the
generation record, after which this check is re-run on the upscaled file and detail quality is reviewed again.

**Post-crop worked cases.** These are arithmetic regression cases for T3's synthetic requirement of 2048 ×
4046 px (target aspect 0.50625), not measurements. Centred crops, nearest-pixel rounding.

| Case | Output | Crop kept | Result | Why |
|---|---|---|---|---|
| PC1 | 1024 × 4096 (aspect 0.25) | 1024 × 2023 | Fails | It is "taller" and over 4,050 px high, but the crop keeps 1024 × 2023, short on both axes. No automatic upscale |
| PC2 | 2304 × 4608 | 2304 × 4551 | Passes | Both axes meet 2048 × 4046 |
| PC3 | 2560 × 4096 | 2074 × 4096 | Passes | A wider output, cropped on width; both axes meet the requirement |
| PC4 | 2048 × 4096 | 2048 × 4045 | Fails | Rounding boundary: 2048 ÷ 0.50625 = 4045.43, which rounds to 4045, one pixel short of 4046 |
| PC5 | 2050 × 4096 | 2050 × 4049 | Passes | 2050 ÷ 0.50625 = 4049.38, which rounds to 4049 |

**Worked cases.** These are arithmetic regression cases, not measurements of any page. The candidate's
review folder recomputes them with its geometry check, which also holds negative and boundary cases.

| Case | Inputs | Always visible x | Always visible y | Notes |
|---|---|---|---|---|
| W1 | Window 1000 high (aspect 1); `cover` image rendered 1200 high, centred; translated vertically from −100 to +100 px | 0–100% | 16.67–83.33% | Not 8.33–91.67%: the 1/s rule ignores the translation |
| W2 | Image aspect 0.5 in a centred window of aspect 0.75; scale 1; static | 0–100% | 16.67–83.33% | Full width and two-thirds of the height, not "150% width" |
| W3 | Image and window both aspect 1.6; scale 1; static | 0–100% | 0–100% | Same aspect: nothing cropped |
| W4 | As W3, scale 1.25 about the centre, static (or a zoom from 1.0 to 1.25 about the centre) | 10–90% | 10–90% | Where the 1/s rule holds |
| W5 | Image aspect 2.39 in a window of aspect 0.8; centred; scale 1 | 33.26–66.74% | 0–100% | Opposing aspects: width cropped |
| W6 | Image aspect 0.5 in a window of aspect 2.0; centred; scale 1 | 0–100% | 37.5–62.5% | Opposing aspects: height cropped |
| W7 | Window shows 0.9 of the image height and moves from image y 0 to 0.1 (top-aligned, then translated); a caption covers the window's top 12% and left 45% | 0–100% | 10–90% | The caption sweeps image x 0–45%, y 0–20.8%: that whole region must suit text. Sky only to y 12.5% is not enough |
| W8 | W1 with a subject at image y 15–85% | — | — | Fails: the subject leaves the always-visible 16.67–83.33% |

## 7 · Mobile

If the mobile window's visible region (§6, on both axes) does not hold the composition, **art-direct a
separate mobile image** rather than hoping a crop survives. Generate it after the desktop image is
approved, so light, materials and grade match. Attaching the approved desktop to an image tool is an
upload of a generated output. It follows [`SKILL.md`](../SKILL.md) §3 like any other file; otherwise,
describe the desktop image in words.

## 8 · The library as vocabulary

The *Interior Design* file and the drawing-mode specimen (`standard/specimen.html`) teach reasoning; they are not a look, and they are not opened as a step of image direction. The
*Library page* and *Teaches* columns below are reused with credit from Draft A §8. Its former third
column set caps ("one contrast pair per image", "at most one accent in an image", "one focal element");
those are replaced by optional techniques.

| Library page | Teaches | Optional technique, when a brief needs it |
|---|---|---|
| Fundamentals | Hierarchy by weight; proportion; pattern scale; one patterned object as the focal point | Tonal hierarchy in an image (a dominant mass, a supporting layer, a quiet field); repeat scale; a focal element |
| Three-Dimension | Choose the view by what must be revealed | Choose the camera the same way: frontal for proportion, oblique for depth, eye level for experience, high for organisation |
| Boards Design | Boards as storyboards; hierarchy inside, sequence across; white space raises importance | Sequence images across a page (establishing, closer, detail); give the hero room |
| Texture Design System | Contrast pairs; palettes by value (white, neutral, dark) | A contrast pair; a palette chosen by value to sit with the page |
| Inspirations | A decisive colour moment; ghosted context; human scale; mass reads as weight | A colour moment; atmospheric depth for context; a scale cue; mass and shadow carrying form |
