---
name: xi-cosmic
version: 1.1.0
description: "XI Cosmic (v1.1): answer a brief with a one-file house page on the house kit (xi_pro_lab/house/), one page per answer, edited in place and reviewed after each turn (kept, missed, next), before it plays in the Lab's Cosmic · XI. Use for @xi-cosmic, \"answer this brief\", \"a house page\", or a study page in the Lab's own language. Not for the Lab's chrome, Odysxi pages, a Lab technique demo, or polishing a finished surface (xi-motion-polish)."
---

# XI Cosmic (v1.1)

*v1.1, 2026-10-20: one page per answer, edited in place; the separate versions read as copies of one page and were folded together at the operator's request.*

*v1.0, 2026-10-20 (named xi-house until the same day). Distilled from Cosmic · fx0, fx0's five answers to the Lab's brief and their review, and from Mesh, the first answer built this way.*

*Ownership is shared through the [shared craft contract](../_craft/craft-contract.md).*

A house page answers one brief in the Lab's own language. The loop is fx0's, run here: the style lives apart from the request (the kit), a follow-up is a small exact edit to the one page, and a review says what came through. fx0's five answers showed why: given the same few tokens and pieces, five different briefs came back as one house; what they all missed was what the brief left unsaid, so the kit's rules say it.

## 1. Gate

**It fires** for a brief to answer as a page: a prompt the operator writes, or one already in Cosmic (Brief view, or a unit's snippet).

**It doesn't fire for:**

| Request | Goes to |
|---|---|
| A new direction or palette for a site | `xi-frontend-design-pro` §0 |
| A technique demo in the Lab (a `mount(stage)` unit) | `AGENTS.md` › Where to put new work |
| A finished surface that feels off | `xi-motion-polish` |
| An Odysxi page | `templates/odysxi/` and its own identity |

## 2. Read first

1. `xi_pro_lab/house/HOUSE.md`: the kit's tokens, pieces and rules. Every rule applies to every page; this skill doesn't restate them.
2. The brief, word for word. List its asks, one line each: they become the page's contracts and the review's checklist.
3. When the brief names scroll mechanics (a pin, a reveal, a scrub), the mechanism comes from [xi-base-motion-system](../xi-base-motion-system/SKILL.md); the page's scroller is its `.h-stage`.

## 3. The loop

1. **Place it.** A slug from the brief's name; the folder `cosmic/xi/<slug>/`. Keep the prompt verbatim for the registry.
2. **Build the page** (`index.html`) on the kit: link `../../../house/house.css` and `house.js`; `.h-frame` with an `.h-bar` and an `.h-stage`; colours only from the kit's tokens and plate tones; readable code with short comments. Done when every ask has a place in the page.
3. **Prove it in a browser**, never by screenshot alone: 1440×900 and 390×664 with touch, both exposures, by scroll, click, keyboard and reduced motion. Measure the brief's numbers (positions, ratios, timings) and read them back. Done when every ask has a reading, every rule in `HOUSE.md` has been checked, and nothing errors in the console.
4. **Review it** in three lists: **Kept** (what holds, with its reading), **Missed** (what doesn't, including what the brief's own numbers force), and **Next** (the one edit-sized turn worth taking).
5. **Take the next turn** when a miss is worth it: apply exact edits to `index.html` for the misses, nothing regenerated, and bring the review up to date; git keeps the earlier page. A turn that changes what the page is (the operator's follow-up) is recorded in the answer's `rebuilt`, saying what changed and why. Don't keep versions side by side: turns that fix small misses read as copies of one page. Repeat 3–5 until no miss is worth a turn.
6. **Register it in Cosmic · XI**: add the answer to `XI_ANSWERS` in `xi-demos-cosmic.js` (prompt, asks, kept, missed, `rebuilt` when a turn changed the page, next), then `npm run manifest`, `npm run check:house` and `npm run check:lab`, and open it in the Lab on desktop and phone. The answer becomes one technique in the Cosmic · XI section, filling the stage as the other domains' techniques do, and the page follows the Lab's exposure.

## 4. Growing the kit

- A value or piece that a second page needs goes into `house/house.css` and the Pieces table in `HOUSE.md`. A colour comes from the Lab's chrome and passes `npm run check:house`. What one page alone needs stays in that page's `<style>`.
- A rule a review found missing goes into `HOUSE.md` › Rules, its single home, and applies from the next page on.
- The kit belongs to house pages. The Lab's chrome (`xi-lab-material.css`) and Odysxi keep their own languages.
