# 12 · The portable image package

When no image tool is available (or Chief generates elsewhere), the skill's output is a package that
another tool and person can use without this session. **One hero concept first;** further slots only
after the hero is approved in layout.

The statuses used here are the ones defined once in [`SKILL.md`](../SKILL.md) §3:
work status `draft` · `generated` · `reviewed` · `approved` · `integrated`; origin `authored` ·
`third-party` · `generated`; and permission status `unknown` · `asserted` · `documented`.

## 1 · Rules

- Every package starts as `draft`. A package never claims a later status without the evidence §3 requires.
- **Nothing is uploaded by a package.** The attachment checklist (§3 below) records, for each file, its
  origin, its permission status, Chief's go-ahead (for that file, that tool and that use) and whether the
  receiving tool's upload terms were checked. One rule covers every origin ([`SKILL.md`](../SKILL.md) §3):
  - **Reference images** from the board or a Details page (`third-party`) stay review-only while their
    status is `unknown`.
  - **Generated outputs**, including an approved desktop image that a mobile variant would build on, are
    `unknown` until the generation tool's terms for its outputs are checked and recorded, or Chief makes a
    recorded statement. Approval does not change that.
  - **Our composition guides** (`authored`) are `documented` only by their own record: the file, and how,
    when and from what it was made. A guide traced from a reference image is `third-party`.

  An `asserted` status is recorded with date, intended use and Chief's words; it is not verified
  licensing. Whatever the origin, an upload needs Chief's recorded go-ahead, the receiving tool's terms
  checked, and a status of `asserted` or `documented`.
- **A local path or a link attaches nothing.** Only files actually uploaded count, and they are listed.
- **Two kinds of exclusion, kept apart.** *Standing* exclusions come from Chief's instructions and apply to
  every package. *Concept-local* exclusions belong to this concept only and each states its basis. They never
  become skill rules.
- **Placement and architecture are separate sections with separate sources:** placement cites page evidence
  only; architecture cites board images, Chief's words or labelled invention.

## 2 · Template

```
IMAGE PACKAGE — <slot> · <concept name> · <date>
Work status: draft          Fidelity: <exact reproduction | adaptation | new synthesis>
Page: <page and section>    Board images (proposed | confirmed by Chief <date>): B-.. <layer name>, …

1 ROLE
  What the image must do in this section, and what is read before and after it.

2 PLACEMENT  (page evidence only; each number with its source and viewport)
  Window aspect per breakpoint · fit and object-position · movement (scale, translation, explicit
  endpoints, or unknown) · always-visible region (intersection over the movement) · overlay regions
  (union over the movement, both axes) · first-view band per viewport · mobile window and the mobile
  decision · invented values labelled invented. Derivation: references/11-composition.md §6

3 ARCHITECTURE  (each choice with its basis)
  Spatial organisation: <choice> — basis: <B-.. | Chief's words | layout | purpose | invented: reason>
  Camera and composition: <approach; height, distance, focal length, level or tilt> — basis: …
  Scale: <scale and cue> — basis: …
  Material and light: <palette, value key, contrast, light, time, weather; any optional technique> — basis: …
  Taken from each selected image / changed, and why: …
  Alternative (only if a real tradeoff): …

4 EVIDENCE CLASSES
  Observed (with source) | Chief's stated preference | Interpretation | Invented

5 SIZE AND DELIVERY
  Desktop master <w × h, aspect> · mobile master <w × h> or "same image" · required pixels per breakpoint
  and pixel ratio, both axes, rounded up · any crop to the target aspect passes the post-crop acceptance
  check (references/11-composition.md §6) on the actual output; never stretch; no implicit upscale; record
  the real output size, the crop rectangle, the rounding and any approved upscaling

6 PROMPTS  (complete and copyable; one per variant)
  Desktop: …
  Mobile (generated after the desktop is approved; the approved desktop is attached only if the
  checklist allows that upload, otherwise it is described in words): …

7 EXCLUSIONS
  Standing (Chief's instructions): no website text, logos, UI or watermarks baked in unless Chief asks;
    not presented as a real completed project; not a copy of any reference image under a synthesis declaration
  This concept only, each with its basis: …

8 ATTACHMENT CHECKLIST
  | File | Role | Origin | Permission status | Chief's go-ahead (file, tool, use) | Upload terms checked | Upload? |

9 COMPOSITION GUIDE  ("GUIDE — NOT ARTWORK")
  Overlay regions (swept) · always-visible region · first-view lines · focal point · datum lines · mobile frame

10 GENERATION RECORD  (filled by whoever generates)
  Tool and model · date · prompt version · files actually uploaded, each with its origin and permission
  status · settings or seed · output size · upscaling · edits · the tool's terms for its outputs: checked
  and recorded where, or not checked

11 EVALUATION
  Follows references/13-returned-image.md once a real file returns.

12 NOT MEASURED OR NOT TESTED
  …
```

## 3 · The attachment checklist

| Column | Allowed values |
|---|---|
| Origin | `authored`, `third-party` or `generated` ([`SKILL.md`](../SKILL.md) §3) |
| Permission status | `unknown`, `asserted by Chief, <date>, for <use>: "<words>"`, or `documented: <where>, <what it allows>`, for every origin. A file that does not exist yet (a guide not drawn, an output not generated) has no status: write "no file yet" |
| Chief's go-ahead (file, tool, use) | `none`, or Chief's words with the date, naming the file, the tool and the use |
| Upload terms checked | `no`, or where the receiving tool's upload terms are recorded |
| Upload? | `no`, unless all three hold: a go-ahead is recorded, the upload terms are checked, and the permission status is `asserted` or `documented`. "We made it", an approval or a local file never makes it `yes` |

Even with a go-ahead, a reference image is used as a style reference only, never as a base to
reproduce, unless exact reproduction is declared.

## 4 · Completeness check before handing a package to Chief

- Every placement number has a source or is labelled invented.
- Every architecture choice has a basis, and each concept-local exclusion states one.
- The four evidence classes are filled.
- Each prompt is complete, with no references to local paths or to "the attached reference" unless
  that file is in the checklist with `Upload? yes`.
- The work status is `draft`, and nothing claims generation, review, approval or integration.
