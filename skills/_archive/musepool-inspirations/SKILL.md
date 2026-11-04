---
name: musepool-inspirations
description: >
  Curated design-inspiration reference pool — 37 records across 8 dimensions
  (concept/gist, layout, color, motion, typography, imagery, craft, narrative)
  sampled from the musepool design reference pool. Use when choosing or arguing
  a design direction, assembling a redesign brief, or grounding palette, type,
  layout, or motion decisions in observed references — and when the user runs
  /musepool-inspirations, @musepool-inspirations, or asks for design
  inspiration or references. These are anchors for direction decisions, never
  templates to clone.
---

# Musepool Design Inspirations

A portable reference pool: 37 curated inspiration records across 8 design dimensions, sampled from the **musepool** plugin's live design reference pool. Each record describes *what makes the reference notable* — the transferable idea, not the site.

**What this skill is — and is not.** It is the *evidence shelf* for direction conversations: when a direction, palette, type system, or motion temperament needs a concrete observed anchor, reach here. It is not a component library, not a set of mocks to reproduce, and not a substitute for the direction gate — a reference informs the user's choice, it never makes the choice for them.

## Enforcement gate

Use this skill when:

- A redesign, restyle, or new surface is being directed and the brief needs concrete reference anchors ("editorial like X", "a palette in the family of Y").
- The user asks for design inspiration, references, palettes, type pairings, or layout ideas.
- Two candidate directions need to be argued apart with observed examples.

Do **not** use it when:

- The direction is already chosen and the work is execution — open the technique/motion skills instead.
- The task is a narrow fix inside an established language.
- You would cite a record you haven't actually read below — the description *is* the evidence; never invent details beyond it.

## How to use

1. **Pick by dimension, not by taste.** Identify which dimension the decision actually lives in (gist, layout, color, motion, typography, imagery, craft, narrative), then pull the 1–2 records that speak to it. A build rarely needs anchors from more than three dimensions.
2. **Anchor, don't clone.** Extract the *transferable idea* named in the record (e.g. "section-specific theming via scroll-triggered data attributes") and re-express it in the project's own language. A page that could be mistaken for the reference has failed.
3. **Cite in the brief.** When a record grounds a decision, name it in the design brief so the choice is auditable (e.g. "Palette: Warm Cream & Olive family — paper-led, olive accent").
4. **Pair with the direction gate.** When `xi-frontend-design-pro` is in play, this pool feeds the §0 direction conversation — references sharpen the menu, the user still chooses.
5. **Respect the snapshot.** This is a broad sampling captured 2026-08, not a live query. Treat hex codes, font names, and pixel values as observed-at-capture facts; re-verify against the live pool only if the user asks.

---

## 1. Concept & Overall Direction (Gist)

### Speculative OS Concept
A speculative operating-system concept built on Söhne typography, a muted gray palette, and an editorial layout showcasing fluid interface modules. Good reference for product-concept pages that need to feel like a designed system rather than a marketing site.

### Fashion Accessories Brand Site
A fashion accessories brand site with an alternating editorial grid and a distinctive italicize-on-hover navigation effect. Useful for e-commerce or brand pages that want a fashion-editorial voice.

### Experimental Sound Arts Organization
An experimental sound-arts organization site with route-based color theming, fluid viewport-scaled typography, and parenthetical UI microcopy that creates an intimate editorial voice. A strong model for cultural/arts organizations.

### Dark Studio Portfolio with Card Stacks
A dark-themed product-design studio portfolio using sticky card-stack case studies, marquee animations, and a full-screen numbered navigation overlay. Reference for immersive portfolio case-study presentation.

### Interactive Documentary Companion
An interactive documentary companion featuring a split-screen constellation visualization, annotated archive cards, and dual-font editorial typography. Ideal for story-driven, archive-heavy experiences.

### Swiss Design Studio Homepage
A Swiss design studio homepage with oversized pill-shaped typographic navigation, a custom blend-mode cursor, and a strict monochrome palette punctuated by an electric-blue selection accent.

## 2. Layout

### 1px Border Editorial Grid
An asymmetric editorial grid where a strict 1px black border system defines every container. The hero slider occupies full viewport height with thumbnail navigation at bottom-left, and content sections run on a 24-column grid with generous asymmetric padding.

### Split-Composition Hero
An asymmetric editorial layout with overlapping elements. The hero splits between a massive left-aligned headline and a product name/version label offset to the right; feature sections alternate image-text placement with intentional imbalance.

### Scattered Spatial Composition
An asymmetric spatial composition with deliberate imbalance: a 120vh intro section contains absolutely positioned project thumbnails scattered across the viewport with randomized transforms, followed by a grouped main portfolio layout.

### Single-Column Gallery
A single-column centered layout with generous vertical rhythm. Each card is a fixed-width (~480px) container centered on a dark canvas, stacking into a scrolling gallery that prioritizes focus over density.

### Visible 12-Column Grid
A 12-column grid system shown as a visible overlay with numbered columns and markers. The hero is a full-bleed, dense mosaic of portfolio thumbnails at varying aspect ratios, with oversized headlines placed at grid extremes.

## 3. Color

### Warm Cream & Olive
A warm cream palette anchored by `#f4f3ec` as the main background with near-black `#101010` text. A secondary scheme uses olive/gold `#a99a20`, with inverted dark and warm-gray variants — a calm, paper-like system.

### Muted Sage Green
A muted sage-green system: `#85C093` theme color for hero backgrounds, `#007f24` as the primary action green, and deep `#09352e` text on an off-white `#f7f7f7` base with subtle gray secondary text.

### Near-Black with Forest Accent
A dark-led palette: near-black `#0c0c0c` background, white primary text, cool-gray `#95959f` muted text, a single deep forest-green `#165f49` accent for interactive states, and a yellow `#fee420` highlight.

### Festival Section Theming
A vibrant festival palette with section-specific theming — coral-red, cyan, lime, pink, and teal — where background colors transition via scroll-triggered data attributes. A model for multi-section pages that shift mood as you scroll.

### Charcoal with Inverted Selection
A dark-led palette on deep charcoal `#242424` with pure-white text and a warm gray-taupe `#979285` secondary surface. The text-selection highlight inverts to white-on-black — a small detail that reinforces the system.

## 4. Motion

### Framer Motion Product Transitions
Page transitions use a 300ms Framer Motion opacity fade, with a pulsing scroll indicator in the hero and autoplay ambient video backgrounds. A reference for smooth, restrained product-site motion.

### Scroll-Driven Horizontal Frames
Horizontal scroll drives frame translation and scale via CSS transforms, while a minimap's indicator lines scale vertically (`scaleY`) with scroll progress — lines grow taller toward the viewport center. Strong reference for scroll-choreographed galleries.

### Morphing Hero Text
Hero text morphs on scroll ("Online" → "Deceptive") through opacity crossfade. The preloader animates 12 vertical columns scaling 0→1→0 with staggered timing, and SplitText lines translate up on scroll trigger.

### Marquee & Mask Reveal
A horizontally looping marquee header, expanding/collapsing font cards via height transition, a dotted background with a mask reveal on hover, and a three-dot pulse loading state. Compact, purposeful micro-motion.

## 5. Typography

### Canela + Fakt Dual-Font System
A dual-font system pairing **Canela** (display serif, thin weight 100) for headings and editorial text with **Fakt** (geometric sans, 300–700) for UI and body copy — an elegant fashion-editorial voice with oversized display type.

### Octave Single-Family System
A single custom family, **Octave** — a high-contrast display serif with sharp terminals and distinctive italics. Body at 14px with −0.2px letter-spacing, H1 at 70px/1.0, H2 at 34px/1.2; tight tracking throughout.

### ABC Diatype Fluid Scale
**ABC Diatype** for body and headings with **Diatype Mono** accents, driven by a fluid type scale via CSS custom properties (`--fontSize`, `--fontSizeMedium`, `--fontSizeSmall`) and tight 1.1 line-heights.

### Monospace Technical Aesthetic
A monospace system-font stack (Menlo/Monaco/Consolas) at 13px/24px line-height with centered, non-selectable info text — a functional, technical aesthetic with no decorative type at all.

### Masuria Organic Serif
**Masuria** (by Blaze Type), a serif with organic, slightly irregular letterforms that complement a synthetic-nature theme. Text is used minimally — primarily in navigation — letting the typeface carry the tone.

## 6. Imagery

### Journal Cover Archive
Each journal entry features a cover image — photographs, graphic designs, scans, illustrations, or generative art — kept at original aspect ratio within 220px containers. A diverse, archival visual mix.

### SVG Line-Art System
Minimal stroke-based SVG line-art icons illustrating layout patterns ("The Stack", "The Box", "The Center", "The Cluster"), plus a bold-typography book-cover SVG and monochrome company logos. Proof that code-drawn imagery can carry a whole site.

### Bookshelf Photograph Grid
A single high-resolution photograph of white bookshelves packed with art books, arranged as a 3×3 grid of densely filled cubbies, serving as the central visual carrier. One strong image instead of many weak ones.

### Video + AVIF Thumbnail Mix
Project thumbnails mixing muted, looped autoplay video (UI animations, product mockups, brand motion) with static AVIF images at consistent corner radius; an archive modal holds 60+ images with scroll-driven parallax.

## 7. Craft & Micro-Interactions

### Custom Cursor & Obscured Font
A custom 120px cursor element layered at the top of the stacking order, a playfully renamed font file to obscure the typeface, and table borders creating spreadsheet-like precision.

### Blend-Mode Contrast
A custom SVG wordmark with precise path data, `mix-blend-mode: difference` on floating elements for dynamic contrast, consistent 4px corners, focus-visible accessibility states, and spacing driven by CSS custom properties.

### Halftone Consistency
A custom favicon set with an SVG mask icon, a skip-to-content link, a halftone texture applied consistently across all origami illustrations, and a script-style SVG wordmark.

### Accessibility-First Polish
Custom cursor behavior, focus-visible outlines, reduced-motion media-query support, a logo-animation preloader, a skip-to-content link, consistent 18px card radius, and an SVG sprite icon system.

## 8. Narrative & Voice

### Playful DTC Candy Brand
A low-sugar candy DTC landing page flowing from a bold lifestyle hero (person enjoying candy against saturated yellow) through product storytelling to social proof — playful, health-conscious, youth-oriented voice.

### Cultural Center Feed
A cultural center site presenting a chronological feed of exhibitions, performances, radio content, and events — from compact pill navigation into oversized typography, with programming as the narrative spine.

### Information-Dense Portfolio
A designer portfolio opening with a stark, information-dense hero: location timestamp, year range, and a concise right-anchored bio, flowing into selected work where each project gets room to breathe.

### Lucha Libre App Landing
A Mac utility app landing page with playful Mexican/Lucha Libre wrestling theming — from a hero with festive illustrations around the download CTA to an embedded reflex game that interactively demonstrates the product.

---

## Anti-patterns

- Cloning a reference wholesale — layout, palette, and copy structure lifted together. One transferable idea per record.
- Anchoring every dimension of one build to records from the same reference family — that is a skin, not a decision.
- Citing records as authority ("this palette is proven") — they are observations, not evidence of effectiveness.
- Quoting details not in the record (invented hex codes, fonts, or measurements).
- Shopping the pool for decoration after the direction is set — anchors belong in the direction conversation, not the garnish pass.

## Quality bar

A good use of this pool:

1. names the dimension the decision lives in before picking records,
2. pulls at most 1–2 records per decision,
3. restates the transferable idea in the project's own voice,
4. cites the chosen record in the design brief,
5. leaves the final direction choice with the user.

## Provenance

Snapshot captured 2026-08 from the musepool design reference pool (37 records, 8 dimensions; the source footer says 36 — the actual count is 37). The musepool plugin queries a live pool with no per-user history, so this file is a fixed broad sampling, not a retrieval log. Source document: `Musepool-Design-Inspirations.md` (xi_pro_lab).
