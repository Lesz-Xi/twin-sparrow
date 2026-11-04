---
name: xi-frontend-design-pro
version: 2.4.0
description: "XI Frontend Design Pro (v2.4): doctrine and judgment for high-production frontend craft. Direction-gated redesigns, seven-line brief, type/colour/composition budgets, technique routing, anti-patterns, and ship checklist — including Bellevoire polish (luxury type measure, cardless ridge, seam discipline). Contains NO animation mechanics; those live in xi-base-motion-system. Use when designing or redesigning any landing page/UI (motion and feedback polish on an existing XI surface goes to xi-motion-polish); when the user says luxury/refined, editorial, XI Pro, high-production, or @xi-frontend-design-pro. Pair with xi-base-motion-system for scroll/reveal/hover engineering."
---

# XI Frontend Design Pro (v2.4)

*v2.4 — 2026-10-18: the XI Lab named as the live technique catalogue (§3); polish passes on existing surfaces routed to `xi-motion-polish`; paired-skill table updated. Direction gates and budgets unchanged.*

*v2.3 — 2026-10-01: shared brief, exact-reference lanes, role-based type/feedback, runtime and delivery ownership. Prior technique contracts and source lineage retained.*

Read the [shared craft contract](../_craft/craft-contract.md) when coordinating layers. This skill owns the chosen XI direction and budgets, not product function or a second engineering stack. One approved brief survives the handoff. Narrow fixes inherit it; no repeated direction interview.

**Installation delivery profile: served-local.** This is a fallback only when the task/repository has no approved delivery. Other installations may explicitly select served-local; neither overrides the active brief. No auto-started server or deployment.

*v2.2 — drafting dash frames: three dialects (Dashed / Dashed .5x / Dash-dot-dash) as semantic instrument card borders. Earlier: v2.1 Bellevoire polish pass — luxury type measure, cardless ridge HUD, sticky-reveal seam rules, production chrome (hidden scrollbars).*

A template is a behaviour, not a skin. Two pages can share a font, a palette, and a grid and still be different products — the difference is how they move, how sections hand off, and what they do when touched. Colour and type are the accent; **motion is the voice.** The first decision on any build is never "what does it look like" but **"how does this thing behave when a person arrives, scrolls, hovers, and leaves."**

**What this file is — and is not.** This is the judgment layer: direction, doctrine, budgets, routing, and quality gates. It deliberately contains **no transition, reveal, or animation mechanics.** Those live in the applicable mechanics source below:

- **The technique files in this directory** (`xi_pro_skills/*.md`) — each is a self-contained, integration-ready implementation prompt for one effect.
- **`xi-base-motion-system`** (skill / sibling file) — the shared engineering substrate: the persistent-shell scroller architecture, the core reveal/hover/page-transition systems, resilience rules, and the shipped-bug ledger.
- **`xi-three-system`** — conditional 3D mechanics for a subject or traversal; admitted through §3.2. It does not own page-level aesthetic direction or a second page scroller.

Read this file first. Choose. Then open only the technique files the choice demands. When both skills are installed under `~/.agents/skills/`, invoke by name: `@xi-frontend-design-pro` then `@xi-base-motion-system` (or `@xi-pro` for the paired entry). For an admitted spatial scene, also load `xi-three-system`; its availability does not bypass the direction gate.

### Runtime portability — Claude Code AND Claude Design

This skill runs in two homes, and must behave correctly in both:

- **Claude Code** (filesystem present): sibling technique files are read directly from this directory; output is integrated code in the user's real project — real files, real installs, reused GSAP/Swup setups.
- **Claude Design / claude.ai** (no filesystem): technique files exist only if attached or pasted into the conversation. **Never improvise or approximate a technique whose file is not in context** — name the exact file (e.g. `strip_text_reveal.md`) and ask for it. The composition budget, doctrine, and checklists apply from this file alone; the mechanics require the named file. A no-filesystem demonstration may disclose CDN dependencies with timeout/fail-open; it is not a self-contained offline claim. Preserve the technique's contract surface (attributes, classes, initializers, ARIA). Filesystem delivery uses the approved vendored route below.

The §0 direction gate is chat-native and fires identically in both runtimes.

### Delivery format — inherit the approved contract

Use the task/repository's approved delivery; only otherwise use the installation profile above. Do not change a served app into an offline file or the XI Lab's no-live-reload server into another server. If unresolved profiles conflict, ask the one delivery question before building. For standalone-first, the deliverable is a **single self-contained HTML file the user can double-click**; apply the following workflow:

- Build the source files (`index.html`, `styles.css`, `app.js`, `assets/`) as usual, then ship a `build-standalone.py` alongside them that emits `<name>-standalone.html`: CSS and JS inlined, **GSAP/ScrollTrigger vendored locally** (no CDN — the file must work offline), and images/fonts/video embedded as data URIs. Base64 weight (~+33%) is accepted; that is the price of a file that opens from `file://` with zero setup.
- **Verify the standalone file itself** over `file://` (headless browser, screenshots at entry / mid / end), not just the served source — a build that only works through the server is not done.
- A local server is a development convenience only, never the deliverable. Never leave "run `python3 -m http.server`" as the way the user views the work.
- Rebuild the standalone after every source change affecting that output; keep the build script so the user can regenerate it.

For **served-local**, preserve the existing server first. A new stdlib `serve.py` with loopback binding, optional live reload, `--port` and `--no-open` is the inherited global recipe only when the project permits and needs it. Never start it unasked. Vendor libraries/fonts, verify the served route and provide its entry instructions; build a standalone only when requested. An approved app-native route follows its own build system, not either static recipe.

### Reference captures — evidence, not a runnable starter

Do not ship captured `source.html`, origin scripts/modulepreloads/analytics, or auto-fetched origin CSS/fonts. Inspect tokens/stills/source as evidence; independently build the approved design. Use local `assets/vendor/` dependencies in filesystem projects. A click-through link to the origin is different from executing its runtime. Record source selection, rights and named exclusions for corpus synthesis; preserve the filled ship checklist. Actual multi-seat synthesis belongs to grounded-collaboration and its canonical 03/05 protocol, not a second local workflow.

---

## 0. Redesign Direction — HARD STOP, ASK FIRST

**Non-negotiable.** Before implementing any redesign, restyle, or new surface whose aesthetic direction the user has not explicitly chosen in this conversation, **stop and ask for the direction.** Do not scaffold, do not write tokens, do not open a technique file. A design is only as strong as its commitment — and the commitment belongs to the user, not to a default.

### When the gate fires

- The request says *redesign*, *restyle*, *rebrand*, *make it look better/modern/premium*, or equivalent.
- A new page, section, or component is requested and no direction has been named.
- The stated direction is vague enough to fork the build ("clean", "nice", "professional", "award-winning", "cutting-edge" and "high-production" are not directions).

### When it does not fire

- The user has already named a direction, or a reference language, in this arc.
- The work is a narrow fix, bug repair, or extension **inside** an existing page's established language — match the language; changing it would be the violation.
- The user explicitly says "you choose" — then choose ONE, name it, and state it in the preface.

### How to ask

One question, one menu, then **stop and wait**. Offer a recommendation with a one-line reason, but the choice is theirs. Each direction is a complete voice — type posture and motion temperament included — so the answer configures every routing decision in §3:

| Direction | Voice in one line | Type posture | Motion temperament |
|---|---|---|---|
| **Brutalist / raw** | Loud on purpose; the grid shows its bones | Grotesk + hard mono, oversized | Hard wipes, scramble, accent inversion |
| **Editorial / magazine** | Unhurried print logic; type is the image | Serif or grotesk display, generous measure | Quiet threshold reveals, strips that set like type |
| **Luxury / refined minimal** | Restraint, contrast, atmosphere; space as subject | Expressive display + instrumental mono | Veil entries, masked reveals, warm lift |
| **Retro-futuristic / instrument** | Machine status, not decoration | Geometric sans + mono | Telemetry: scramble, counters, color waves |
| **Industrial / spec-sheet** | Measured, hatched, legible at a glance | Grotesk + mono | Shutters, columns, stepped handoffs |
| **Architectural / material** | One curve for the entire building | Characterful sans + mono | Clip and mask reveals, structural panels |
| **Engineered depth** | Nothing moves unless the user caused it | Restrained pairing, narrow range | Scroll- and pointer-bound only; zero idle loops |
| **Product-surface calm** | Earns trust rather than attention | Mono-led, tight scale | Low-amplitude, delay-ladder reveals |
| **Handcrafted / organic / still** | A strong language that animates nothing | Serif + mono on paper | Deliberately motionless; energy from scale and colour |

Also valid on request: **Art-deco / geometric**, **Cyber / neon**, or a hybrid the user defines — but a hybrid still commits to ONE primary voice; the second ingredient is seasoning, not a co-author. (Fuller reference languages with named palettes live in v1, `xi-frontend-design.md` §6.)

**Avoid generic AI aesthetics.** No default fonts, no stock hero-plus-three-cards, no purple-to-pink on white. If the chosen direction would produce these, the direction still governs — execute it with craft, not with the template graveyard.

After the answer: restate the chosen direction in one sentence at the top of the brief (§1), and audit every subsequent decision against it.

---

## 0.5 Scroll Weight — HARD STOP, ASK FIRST

**Non-negotiable choice ownership, same discipline as §0.** Scrolling follows the approved project's actual owner. Lenis is an optional selected behavior, not required on every page; native/off is valid, especially for Read/Operate surfaces. The choice and amount belong to the user, not an installed recipe. For a new unresolved scroll choice, ask once with the direction question. Preserve an already approved weight/native mode; do not ask again on a narrow refinement. The knob is `SCROLL_WEIGHT`, Lenis `duration` in seconds of glide:

| Weight | `SCROLL_WEIGHT` | Feel |
|---|---|---|
| **House default (recommended)** | `2.0` | Heavy, ceremonial glide — chosen by full-ladder audit (0.8 → 2.0). The page keeps coasting after input stops, yet answers reversals instantly |
| **Interfere (source)** | `1.1` | The original Interfere template weight (`smooth: 1.1`) — weighted but quick to answer |
| **Feather** | `0.8` | A whisper of smoothing over native; refinement without drag |
| **Weightless** | off | Native scroll. Engineered-depth and spec-sheet directions often want this |

Rules:

- **Ask once when unresolved**, alongside the direction question. If delegated, choose against the mode and input task and state why; `2.0` is a historical cinematic starting point, not the default for utility or an override of existing approval.
- Record the choice in brief line 5 (scroll instrument) as e.g. *"scroll weight: house default (Lenis 2.0), drift on media"*.
- The weight is page-wide and singular — never per-section easing of the scroll itself. One weight, one voice.
- Wheel/trackpad only; touch and keyboard stay native; reduced motion turns it off entirely (System F owns these mechanics).
- **Auditing:** judge weight on a *flick-and-lift* — one sharp gesture, fingers off, watch the coast. macOS trackpad momentum keeps firing after lift-off and masks the weight during continuous scrolling. Know that Lenis's default easing covers ~95% of the distance in the first ~40% of the duration: differences below `0.8` are crisp, above `1.2` they live mostly in the tail.
- If the direction is **Handcrafted / still** or the page is a tool/dashboard, recommend Weightless — weight is a luxury gesture, not a tax on utility.

---

## 0.6 Trail Line — HARD STOP, ASK FIRST

**Non-negotiable, same discipline as §0 and §0.5.** The 2px accent progress hairline (base skill §4.2) is *instrumentation* — it tells the reader their scroll is being measured. That belongs on instrument/industrial builds by default and on refined/editorial builds only by explicit choice. Before adding a trail line to any page, **ask** — bundle the question with the §0 direction + §0.5 weight asks so the user answers once. Default when delegated: **OFF** for editorial, luxury, architectural, and handcrafted directions; **ON** for instrument, industrial, and retro-futuristic. Record the choice in brief line 5. When it ships, it obeys §4.2 exactly: 2px, accent, scrub 0.3, origin left, no flip logic of its own — it inherits the page's colour bands.

---

## 0.7 House Brand — the XI mark

When the project is an XI redesign (this house's own work), the brand mark is **always the XI {X} monogram** — the dithered source (`xi-icon.svg` family), never the captured site's logo and never a text stand-in. Rules:

- **Recolor to the page's ink dialect**, don't ship it raw: the source is near-black on transparency; on dark editorial builds it becomes the page's paper/beige ink (alpha preserved, RGB replaced). On light sections it flips via CSS `invert(1)` — one asset, both contexts.
- **Aspect is 199:147 — never force it square.** Width with `height: auto`; it reads small, so size it bolder than instinct says (header ≈ 44px wide, entry veil ≈ 64px).
- Companion marks (section glyphs like the dithered @ `voice.svg`) get the same recolor treatment and live in art plates with `object-fit: contain`, never cropped by `cover`.
- The favicon is rebuilt from the same asset, baked as a data-URI so the standalone stays offline-clean.

---

## 0.8 Wireframe Card Motion — HARD STOP, ASK FIRST *(conditional gate)*

**Fires only when the captured source — or the planned design — contains a wireframe card**: a card whose content is a technical line-drawing object (iso stack, terrain field, assembly grid, schematic, blueprint figure). When it fires, this gate is as non-negotiable as §0.

1. **Observe first, menu second.** Never ship a preset wireframe motion. During recon, document the card's dialect *from the source template*: line weight and cap, projection (isometric / orthographic / flat), ink and ground colours, grid or edge furniture, whether it animates in the source, and above all its **semantic** — what the object means (layers, signal, assembly, measurement, structure). The motion grows out of the semantic; a card that means "layers" should move like layers.
2. **Author at least 3 motion directions from that observation** and present them as a menu, same discipline as §0 — one question, then stop and wait. Each direction is a complete temperament: what moves, whether it loops (and at what period) or is scroll/scrub-driven, and what its rest state is. Directions must differ in *behaviour*, not in adjectives. Always include at least one scroll-driven (non-looping) option.
3. **The house proof-of-concept is not a preset.** A feasibility study exists (three archetypes — rising iso stack, sine-field terrain, scanning assembly grid — rendered in 2D canvas on the System W substrate). Its archetypes are *examples of what observation can yield*, never the default menu. Shipping its modes without a fresh observation of the actual template is a violation of this gate.
4. **Direction fit:** wireframe cards are native to instrument, industrial, and retro-futuristic directions. On editorial, luxury, or handcrafted builds their presence itself must be argued in one sentence — if it can't be, the card becomes a still figure, not an animated one.

Record the chosen direction in brief line 5 (scroll instrument) or line 2 (if the card motion *is* the signature gesture — permitted, once).

---

## 1. Doctrine — the seven-line brief

For a new page, use these behavior fields within the [one working brief](../_craft/craft-contract.md). Preserve existing approvals and update only changed fields for refinement. The rest of the shared brief records mode, fidelity, roles, ownership, budget/delivery and proof; do not create a competing document. A narrow fix can carry a source-linked delta.

1. **Thesis** — the behaviour in one sentence, in plain words.
2. **Signature gesture** — one primary focal idea, or none when the task is better served by stillness. Protect it from competing spectacle.
3. **Page entry** — the readiness, legibility and handoff on first load/refresh. The 900–1400ms band is a reference, not permission to override a selected timing or impose a loader.
4. **Section transition** — how one idea hands off to the next. Silence is a valid answer; a marquee usually isn't.
5. **Scroll instrument** — the ONE mechanism scroll drives. One primary, at most one secondary.
6. **Feedback grammar** — one coherent language, with semantic families for links, controls, reading and manipulation. Preserve native targets and keyboard/touch meaning; exact selected variants remain distinct.
7. **Rest state** — what the page is when nothing happens. Most builds fail here, not in motion.

Every page owns a coherent motion language; coordinated roles need not use identical mechanics. References are not reuse licenses. In exact-reference work preserve the selected gesture/variant with permitted source or independent implementation; adaptation/synthesis records its changes and exclusions. Original Waterline's curve is not the v2 plate.

---

## 2. Design principles & voice tokens

### 2.1 Motion policy (policy only — mechanics live elsewhere)

- **One primary easing curve per page, used relentlessly.** Repetition IS the personality; mixed easing per component reads as no decision at all. A second curve is permitted only for reversals or as a declared structural voice — declared once, then obeyed.
- **Duration bands:** hover `.24–.45s` · state change `.4–.6s` · reveal `.6–1s` · page veil `.8–1.2s` · scroll-scrubbed = **no duration** (position-driven, never timed).
- **Asymmetry:** out is faster than in. Things arrive with intention and leave without ceremony.
- **One primary signature idea, if needed.** Entrance reveals play once; deliberate interactions may repeat and settle. Admitted ambient behavior follows §3.2's purpose, bounded-resource, suspension and reduced-motion contract, not an automatic loop ban or license.
- **The still page must be complete.** Rest state, reduced motion, and JS-failure states are the same discipline seen three ways.
- **Polish is a separate pass.** When an approved surface works but feels off (stutter, hover, receipts, icon state, GPU cost), `xi-motion-polish` owns the fix and its proof. This file keeps the direction it must honour.

### 2.2 Typography

- Assign **roles** first: expressive display, sustained reading, annotation, control and script coverage. Display + instrumental is the house instrument baseline, not a universal two-face limit. Reading/Experience directions may choose other roles explicitly; record a justified font/resource budget. Do not inherit handwriting into a long article just because its companion page uses it.
- No Inter, Roboto, Arial, or system stacks as the display face. Self-host what matters.
- Scale with `clamp()`; tracking per size: display negative (`-0.03` to `-0.05em`), mono positive (`0.08` to `0.14em`), uppercase micro-labels wider still.
- `text-wrap: pretty` on paragraphs; explicit `max-width` on every text block.
- **Statement measure (v2.1 polish):** headlines break into **2–3 soft lines**, never a one-word vertical poem stack — unless the direction is explicitly **Editorial / magazine** and the section is a manifesto that earns it. Prefer `max-width` in `rem` (≈14–20rem for display) over ultra-tight `ch` that forces one word per line. Body/lede: ~36–48ch mono or quiet serif.
- **Hybrids do not re-author type.** If primary is Luxury / refined and seasoning is editorial, seasoning may touch *one* section (warm-lift manifesto); it must not turn every headline into a poem column.
- Type at rest can be dimmed. Type in motion should not also change weight — pick one variable.

### 2.3 Colour

- One background, one foreground, one accent, one warm/secondary. **Four.** Anything beyond is a component-level exception, not a palette.
- Define as CSS variables at the root; never inline a raw hex twice.
- The accent has ONE job (usually action + index marks). An accent in five contexts has stopped meaning anything.
- Scrims and overlays are tinted **to the page surface**, never raw black — an untinted black scrim over a near-black page always shows a seam.
- **Rest state is readable on purpose.** Dimmed metadata is optional and measured against the actual surface, not prescribed alpha. Essential prose, terminal copy and controls must not require hover to become legible.

### 2.4 Composition

- Asymmetry, scale contrast, deliberate negative space. A statement can occupy a quarter of the viewport and say more than a full-bleed grid.
- Grid with `gap` — never inline flow, never margin-stacked siblings.
- Full-bleed and edge-anchored elements earn their place by carrying the thesis (a horizon line, a rail, an index).
- Empty space is a component. Give the page places to breathe *before* filling them with copy.
- **Buttons and cards are square by default** — `border-radius: 0`, and the global button reset must also clear UA `appearance` (Chromium paints its own radius on `<button>` otherwise; "we never declared one" is not the same as "there isn't one"). Corner radius is a declared exception that argues for itself against the direction, never a default.

### 2.6 Ridge / section index HUD (v2.1)

The right-edge altimeter is part of composition, not a widget dump.

| Direction family | Ridge form |
|---|---|
| **Luxury / refined, editorial, architectural** | **Tick rail** (Impeccable grammar): short 1px hairlines; active tick longer (≈16px) + ink; no mono numerals as the primary mark |
| **Instrument / industrial / retro-futuristic** | Mono numerals `00–07` with optional accent tick (original Base Habitation form) |

**Cardless hover (default for refined builds):** on hover/focus of a tick, show section **number + title + one-line desc** as plain type to the left of the rail — **no card, no fill, no border, no shadow**. Opacity + small translate only. Panels are product-UI seasoning, not the luxury default.

Dark sections flip idle ticks to light via `on-dark` (same ScrollTrigger band as the base system). Desktop ≥1100px only; hidden below.

### 2.5 Texture & depth

Grain, hatch, noise, masks, and `mix-blend-mode` are how a flat palette gains atmosphere. Use them structurally (a hatch that means "spec sheet", a mask that means "architectural cut") rather than as garnish. Shadows only when something is genuinely above something else; glow only when something genuinely emits light.

### 2.7 Drafting dash frames (v2.2)

On instrument, industrial, and retro-futuristic builds, thin/micro cards and figure cells may carry **drafting dash dialects** instead of solid hairlines. Three dialects exist, each with exactly one semantic — assign by meaning, never decoratively:

| Dialect | Pattern (1px `stroke-dasharray`) | Drafting meaning | Use it on |
|---|---|---|---|
| **Dashed** | `9 5` | Hidden edge | Structure cards — the machine you can't see |
| **Dashed .5x** | `4.5 3.5` | Fine hidden detail | Glyph cells, small instruments |
| **Dash-dot-dash** | `11 3.5 1.5 3.5` | Cutting plane | The signature figure's frame — a literal section cut; caption it `SECTION A–A` |

Rules:

- **One dialect per section.** Mixed dialects on one surface read as noise, not craft.
- Ink inherits the band at ~0.4 alpha — frames sit at the same rest-state dimness as the hairline system, and dark/paper flips come for free.
- Solid hairlines remain for *visible* edges (metric cells, spec rows, section separators). Dashes mean *hidden* or *cut* — if everything is dashed, nothing means anything.
- On luxury / editorial / handcrafted directions a dash frame needs a one-sentence argument, else solid hairlines stay.
- Mechanics (inset SVG rect, content-box measurement) live in `xi-base-motion-system` §4.5.

---

## 3. The technique library — routing & composition budget

Technique names below identify an à-la-carte library, not a promise that every prompt is a sibling of this skill. In a filesystem home, first use the runtime-supplied source location or an existing sibling; the XI authoring corpus is `/Users/lesz/Developer/xi_pro_lab/uploads/mitsuhiko_skills/xi_pro_skills/`, with later sources in `/Users/lesz/Developer/xi_pro_lab/new_assets/`. If the exact required prompt is absent, request it rather than inventing content. The doctrine that keeps the library from becoming a buffet:

**The Lab is the live catalogue (v2.4).** Every technique on these shelves runs as a unit in the XI Lab (`/Users/lesz/Developer/xi_pro_lab/`). See it live before choosing: `XI Pro Motion Lab.dc.html?collection=<id>&unit=<id>`, or the Component Lab. The Lab also carries newer corpora:
- Details.so August and Vault ports (hero, accordion, stacks, flying media, orbital and depth cards);
- 78 Annnimate techniques, each as original, XI surface and XI mechanism (`ann-<technique>`);
- Ma Water (six collections);
- open-source ports and concept-only XI reconstructions (`oss-*`);
- Type Motion (`tm-*`).

A unit's contracts and notes are its spec. Lab-only values (Zug palette, domain pigments, the one-unit stage) are evidence, not direction.

### 3.1 The composition budget (per page)

- **ONE page transition.** Pick a single file from the page-transition shelf; the whole site uses it.
- **Section transitions used sparingly** — at most one *cover* handoff and one *reveal* handoff per page, and only where a section change carries meaning. Four section-transition systems exist; a page uses at most two, each once.
- **TWO text-reveal registers, maximum** — one for statements (loud), one for body/captions (quiet). Not five.
- **ONE coherent feedback language**, with declared semantic families. A navigation label, drag target and form field need not share deformation; no ambiguous competing owners.
- **ONE navigation pattern.**
- **Optional atmosphere pieces are gated** (see §3.3) — they enter only when the direction and content genuinely call for them.

If two technique files would each fire on the same scroll span, one of them is wrong.

### 3.2 The shelves

**Page transitions** *(Swup-based; multipage / server-rendered / Astro-style targets — NOT framework-native SPA routers; every file says so and means it)*

| File | Character |
|---|---|
| `overlap_page_transition.md` | Outgoing page sinks, scales, and dims; incoming rises under a clip. Cinematic, warm. |
| `overlap_page_transition_v2.md` | Same family, two parallel containers (`#swup` + `.overlay`). Tiered A/B integration. |
| `blinds_page_transition.md` | Outgoing surface shredded by mask-image blinds. Architectural. |
| `shutter_page_transition.md` | Persistent shutter overlay closes, swap, opens opposite. Mechanical, deliberate. |
| `horizontal_shutter_page_transition.md` | Generated horizontal panels; no parallel plugin. Simpler, robust. |
| `clip_reveal_page_transition.md` | Incoming page grows from a clipped band while a dark overlay wipes up. Editorial-dramatic. |
| `aperture_iris_page_transition.md` | The house aperture glyph IS the wipe: blooms over the page, spins through, eye opens past the frame. GSAP, no parallel plugin. |
| `aperture_hex_iris_page_transition.md` | Incoming page pours out of a hexagonal clip-path iris (the glyph's eye); glyph rides as centre badge. CSS-only, parallel plugin. |
| `aperture_blades_page_transition.md` | Six radial blade wedges tile shut with rotational stagger, assembled mark at cover, blades sweep through. CSS-only, no parallel plugin. |

**Section transitions** *(GSAP + ScrollTrigger; data-attribute opt-in; each supports cover/reveal thinking)*

| File | Attribute | Character |
|---|---|---|
| `parallax_transition.md` | `data-st-01` | Parallax / pin / reveal between siblings — the quiet, foundational handoff. |
| `column_transition.md` | `data-st-02` | Stepped columns grow from a bottom strip, colour sampled from the neighbour. Rhythmic. |
| `pixelated_page_transition.md` | `data-st-03` | Pixel-grid fill/dissolve, colour sampled from the neighbour. Digital, playful. |
| `shutter_section_transition.md` | `data-st-04` | Roller-shutter slats close/open. Industrial. |

**Text reveals** *(GSAP SplitText; load / threshold / scrub modes; re-runnable for injected content)*

| File | Attribute | Character |
|---|---|---|
| `color_wave_text_reveal.md` | `data-reveal-03` | Per-character colour wave. Warm, atmospheric. |
| `strip_text_reveal.md` | `data-reveal-04` | Coloured strip slides in, shrinks away, line by line. Editorial. |
| `scramble_text_reveal.md` | `data-reveal-05` | Characters shuffle into place. Instrument-panel. |

*(`data-reveal-01` slide-up masks and `data-reveal-02` fade-in — the statement and quiet registers — live in [xi-base-motion-system](../xi-base-motion-system/SKILL.md). The numbering is one shared namespace; never let two systems claim the same attribute.)*

**Hero** — `reveal_hero.md`: full-viewport media clip-path expansion + delayed text reveal. One per site, on the page that carries the thesis.

**Buttons & hover** — `arrow_shift_button.md` (CSS-only glass pill, arrow exits/enters through a clipped edge) · `scramble_button_hover.md` (`data-btn-03`, GSAP char shuffle). The chosen variant supplies the declared text-control family's feedback. Do not stack it with label-roll by default or apply it to unrelated semantic targets.

**Navigation** — `navigation_dropdown.md` (flyout desktop / accordion mobile, scroll-aware header) · `navigation_menu_drawer.md` (right drawer, clip-path inset, CSS-led) · `liquid_popover.md` (SVG liquid-morph popover; a signature piece — if used, it may BE the signature gesture).

**Spatial subjects & traversals** — `xi-three-system` owns the observer–world response contract and Three.js/WebGL mechanics for `subject` (inspect, perturb, reveal one form) or `traverse` (move through one place). Load it only after the direction and brief establish why spatial depth improves the operation, or why a bounded material-image manipulation under T3b earns its cost over the still/DOM alternative; a material image remains a subject, not a third scene shape. Use the existing 2D technique/base-motion path when it is sufficient. A wireframe illustration does not by itself require WebGL or bypass §0.8.

**3D admission — conditional.** For a scene admitted through this shelf, record its shape, primary operation, rest state, essential information, fallback, and input owner in the existing brief. Our chosen **Material + real instrument** voice means restrained material response; instrumentation appears only for a named, runtime-backed quantity with its basis/denominator disclosed. Label authored, stylized and simulated behavior: “reveal progress” must not masquerade as construction, loading or physical measurement. Reference visibility is not a reuse license.

The scene counts against the existing signature/scroll/hover budgets; it does not add a second spectacle layer. The selected primary interaction may respond repeatedly to user input; this is one interaction language, not a new entry reveal on every event. Replayed entrance reveals and automatic re-firing on scroll passes remain forbidden. Continuous ambient behavior (for example wind or water) is optional: admit it only when the brief states its semantic purpose, labels it as authored or model-based, bounds its amplitude and resource cost, suspends it while hidden/offscreen, and stills nonessential motion under reduced motion. Calling a loop “natural” does not establish physical accuracy or necessity. Default idle spectacle remains excluded. The page shell owns scrolling; a scene consumes its progress rather than installing a competing scroller. Inspection/traversal explicitly hand off camera authority; controls are not simultaneously active owners. Scheduling must join the page's existing owner; no parallel uncoordinated frame loops.

Admission also requires the scene's documented resource budget and tested no-WebGL/context-loss, keyboard/touch, reduced-motion and JS-failure paths. For traversal, a final camera pose alone is not information parity: provide static/DOM access to essential waypoints/content. Keep the approved delivery profile: if it requires `file://` and a dependency needs HTTP, resolve packaging or explicit operator approval before changing the route. An already approved served route does not require repeated permission. If the skill is unavailable, request it—do not improvise its mechanics.

### 3.3 Gated / optional pieces

- `cursor_trail_image.md` — **only** for image-led directions (studio, photography, portfolio, image-rich product). No images in the final design → this file stays closed. (Chief's own gate, written into the file — honour it.)
- `optional/aurora_glow.md` — WebGL glow frame; **dark UIs only**, opaque canvas, "AI is active" semantics. Never as generic decoration.
- `optional/product_architecture_system_loader_design.md` — Thinking Orbs canvas loader; only where a product genuinely has thinking/working states to signal.

### 3.4 Routing by direction (from the §0 answer)

- **Brutalist / raw** → horizontal shutter or blinds; scramble reveal + scramble button; drawer nav.
- **Editorial / magazine** → clip reveal page transition; strip reveal; parallax `data-st-01` only; dropdown nav.
- **Luxury / refined minimal** → aperture or overlap entry; base-system slide-up + fade registers; one parallax handoff; label-roll hover; **tick ridge + cardless tips**; soft 2–3 line statements; sparse everything.
- **Retro-futuristic / instrument** → shutter transition; scramble + colour-wave reveals; pixel grid once; aurora glow if dark.
- **Industrial / spec-sheet** → shutter page + shutter section transitions; strip reveal; column handoff once.
- **Product-surface calm** → overlap v2 or nothing; fade register; thinking orbs if the product thinks.
- **Handcrafted / still** → no page transition, no section transition; typography and colour carry everything. The strongest proof of taste in the library is choosing zero files.

These are defaults, not law — but a deviation should be arguable in one sentence against the direction.

---

## 4. Integration doctrine

The technique files share one contract. It applies to every integration, always:

1. **Inspect the target project first** — stack, routing, where client JS lives, which files own the sections, existing GSAP/Swup setup. Reuse what exists; never double-bundle.
2. **Ship integrated code, not descriptions.** No demo pages, no pseudo-code, no "here's the concept."
3. **Preserve the contract surface:** data attributes, class names, wrapper relationships, initializer function names, and ARIA/state models are load-bearing. Rename only under a project-wide convention, and then update every matching selector.
4. **No demo-only baggage.** Smooth-scroll libraries, showcase backgrounds, preview switchers, and hosted demo assets do not cross into the target unless the project already uses them or explicitly asks.
5. **Stop and explain on incompatibility.** Framework-native SPA routers (Next App Router, React/Vue Router, Nuxt) do not take Swup on top; targets without client JS, WebGL, or required CSS features get an honest limitation statement — never a silently substituted, materially different effect.
6. **Ask one clear question when placement is ambiguous** (which sections get a handoff, which pages get the hero); choose sensible defaults and say so when it's obvious.
7. **Re-initialize after content swaps.** Any page-swap or injected-content architecture re-runs the relevant helpers scoped to the new container, once.
8. **Accessibility is part of the effect.** Preserve `aria-*`, `inert`, `hidden`, focus management, `@media (hover: hover)` guards, and reduced-motion branches exactly as the technique files define them.

---

## 5. Performance & accessibility contract

Non-negotiable on every build:

- DOM animation uses `transform` and `opacity`; declared, bounded exceptions come from the selected technique. Admitted 3D scenes use the camera/material/geometry updates and measured budgets specified by `xi-three-system`; this exception does not authorize layout-triggering DOM animation or unbounded shader work.
- `prefers-reduced-motion: reduce` → reveals become visible, veils are skipped, nonessential loops stop, and scrubbed effects resolve without animated travel. Essential information remains accessible. A traversal must expose its essential waypoints/content without requiring camera motion; its last frame alone is not a complete fallback.
- Every interactive element is keyboard-reachable with a visible, designed focus state — never `outline: none` alone.
- Contrast checked at the *rest* state.
- One `rAF` loop for the whole page, not one per section; scroll work never writes layout-triggering properties.
- A JS failure (missing local library, script error, or disclosed no-filesystem CDN failure) must degrade to a fully usable, fully visible page. Engineering specifics live in `xi-base-motion-system` §5.
- **Production chrome (v2.1):** hide scrollbars on the nested scroller (and `html`/`body` belt-and-braces) while scroll remains fully usable — unless the direction *is* instrument/spec and a visible bar is intentional.

---

## 6. Anti-patterns

- Skipping the §0 gate — implementing a redesign against an assumed direction.
- Opening technique files before the direction and brief exist ("shopping" the library for effects to justify).
- Blowing the composition budget: two page transitions, three reveal styles, section handoffs on every seam.
- Hero + three cards + testimonial + CTA, in that order, with a fade-up on each.
- Mixed easing — a different curve per component reads as no decision.
- Motion that fires on every scroll pass instead of settling once.
- Dimming essential resting content merely to create a hover delta; a fully opaque still page can be the correct endpoint.
- Black scrims over near-black pages, untinted gradients, purple→pink on white.
- Entry animations slower than the content is interesting.
- Marquees on pages whose thesis isn't rhythm; more than one marquee anywhere.
- Decoration that carries no meaning — glow, shadow, blur without a light source or a plane; aurora effects on light pages; cursor trails without images.
- Forcing Swup onto a framework-native router, or substituting a "similar" effect when the real one is incompatible.
- **One-word poem stacks** on luxury/refined pages (tight `ch` measure forcing a vertical ladder of single words).
- **Card chrome on ridge tips** when the direction is refined — if it needs a panel, it's not a ridge tip.
- **Translating the outer sticky plate** on `data-st-01="reveal"` (creates paper-white negative space above the footer). Rise the **inner** wrapper only.
- **`data-reveal-*` on containers** that hold `[data-roll]`, multi-column service rows, or nested media — split flattens the DOM. Reveal only leaf text nodes.
- Visible OS scrollbars on a polished production shell when nothing in the direction asks for them.

---

## 7. Ship checklist

- [ ] The direction was explicitly chosen by the user (or explicitly delegated), and is named in the brief.
- [ ] The shared working brief carries the relevant behavior fields and existing approvals; the build matches it without a duplicate brief.
- [ ] The thesis is describable in one sentence by someone who scrolled once.
- [ ] At most one primary signature gesture; entrance plays once, deliberate interactions may repeat and settle. No gesture is required for its own sake.
- [ ] Composition budget respected: at most one page transition, ≤2 meaningful handoffs and reveal registers by default, coherent semantic-family feedback and navigation. Any selected exception is justified in the brief; type roles are not reveal-register counts.
- [ ] Every integrated technique kept its contract surface (attributes, classes, initializers, ARIA) and dropped its demo baggage.
- [ ] One primary easing voice; duration bands respected; out faster than in.
- [ ] Rest state legible, contrast-checked, and interesting without motion.
- [ ] Reduced-motion page complete and correct; JS-failure page fully usable.
- [ ] Refresh/fast scroll/interruption recover correctly. Finite effects retire work; any admitted ambient behavior is bounded, suspended offscreen and reduced-motion safe.
- [ ] Gated pieces (cursor trail, aurora, orbs) are present only if their gate condition is true.
- [ ] **Type measure:** statements read as 2–3 soft lines (or intentional editorial verse) — no accidental one-word columns.
- [ ] **Ridge:** tick vs numeral form matches direction; hover tips are cardless unless product UI requires panels.
- [ ] **Seams:** no paper-white gap on dark sticky reveals; scroller base colour won't flash through handoffs.
- [ ] **Chrome:** scrollbar hidden on the production scroller (unless direction keeps it).
- [ ] **Delivery:** the approved profile is verified at its actual route: standalone over `file://`, served-local over loopback, or app-native through its existing build. No remote/captured-origin runtime sneaks into an offline claim.
- [ ] **Scroll weight:** existing approved choice preserved, or §0.5 asked once if unresolved; any delegated default is identified as local. One actual scroller/weight owner; native/off is valid.
- [ ] **Trail line:** the §0.6 gate was asked (or explicitly delegated → direction default), and the page ships a progress hairline only on an explicit yes.
- [ ] **House brand (XI work):** the mark is the XI {X} monogram recolored to the page's ink dialect — no source-site logo, no text stand-in, aspect 199:147 preserved.
- [ ] **Geometry:** buttons and cards at 0 radius with UA `appearance` cleared, unless the direction declared a radius.
- [ ] **Wireframe cards:** if any are present, the §0.8 gate fired — the card's dialect was observed from the source, ≥3 motion directions were offered and one chosen, and no proof-of-concept preset was shipped without fresh observation.
- [ ] Nothing in the build could be swapped into a different direction without immediately looking wrong. *That's* the bar.

---

## 8. Paired skill contract

| Skill | Role |
|---|---|
| **`xi-frontend-design-pro`** (this file) | *What* and *why* — direction, brief, budgets, taste |
| **`xi-base-motion-system`** | *How* — shell, GSAP systems, resilience, bug ledger |
| **`xi-three-system`** | Conditional *how* — subject/traverse 3D contracts, observer/material response, scene lifecycle and proof; frontend-pro retains judgment and base-motion retains the page shell. |
| **`xi-motion-polish`** | *Finish* — the polish pass on an existing surface: gesture meaning, receipts and hover grammar, render cost, measured proof. It inherits this file's direction and base-motion's substrate. |

Never implement motion mechanics from memory when the base skill is available — open it. Never skip the direction gate because the motion skill is open.
