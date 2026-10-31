---
name: xi-base-motion-system
version: 2.4.0
description: "XI Base Motion System (v2.4): engineering substrate for high-production scroll pages — persistent-shell nested scroller, GSAP 3.13 lifecycle + verified toolkit (references/gsap-3.13.md: SplitText, Flip, Observer, Draggable/Inertia, MotionPath, DrawSVG, MorphSVG, ScrambleText, CustomEase), GSAP section transitions (parallax/pin/reveal with inner-rise seam fix), slide-up/fade text reveals, label-roll hover, aperture/trail/depth-drift/ridge (tick or numeral), scrollbar hide, resilience contract, and shipped-bug ledger. Pair with xi-frontend-design-pro for doctrine. Use when building scroll motion, fixing reveals/ScrollTrigger, sticky footer gaps, or when the user references @xi-base-motion-system / XI motion / GSAP shell."
---

# XI Base Motion System (v2.4)

*v2.4 — 2026-10-18: GSAP 3.13 baseline (native SplitText with mask and the hidden-copy pattern, matchMedia reduced motion, 3.15 boundary), porting into a nested scroller, ledger ⑨–⑳, toolkit checked against the 3.13.0 source: [references/gsap-3.13.md](references/gsap-3.13.md). Polish passes on finished surfaces route to `xi-motion-polish`.*

*v2.3 — 2026-10-01: explicit incumbent runtime ownership, conditional defaults and lifecycle proof. Existing Systems A–F and W and shipped-bug evidence retained.*

## Runtime ownership — before mechanics

Use the [shared craft contract](../_craft/craft-contract.md) and the active brief. Identify the actual scroller, scheduler, input owner and delivery before wiring a technique. XI Lab's stage remains a nested scroller. An existing document-scrolling page remains document-scrolling; adapt triggers to that owner, never install a parallel shell/smoother to satisfy an example. Inherit the approved weight, including native/off.

Integrate into the existing frame authority (for example MA.frame or the existing GSAP ticker). The sample ticker below is for a fresh compatible shell only; do not add it alongside another owner. On-demand hosts must wake, bound elapsed advancement after idle/hidden gaps, and retire finite work. Keep simulation time, pointer samples and render cadence distinct. Caption/overlay state follows the actual visible transition progress, including interruptions, not an independent wall timer.

An exact named effect requires its actual variant/source; original Waterline curve and v2 shaded plate are not equivalent. Bind the stable projected composition where optical response is admitted; protect selection and native control ownership. Frame feathering is not blanket image opacity. Restore exact native pixels only where the comparison actually measures that claim.

For corpus synthesis choose one compatible page-transition system across sources, not one per source. Inspect entry, input response, reversal/interruption, rest, resize, failure, reduced motion, touch/keyboard and repeated disposal; name which paths were actually tested.

*v2.2 — System W gains the drafting dash-frame contract (SVG rect dialects, content-box measurement). Earlier: v2.1 Bellevoire polish — sticky-reveal inner-rise (no paper gap), tick ridge + cardless tips, hidden scrollbars, safer line-split, reveal-on-leaf rule.*

The engineering substrate of the XI Pro library. **`xi-frontend-design-pro`** decides *what* a page should do; this file is *how* the core motion machinery works — the shell every technique file assumes, the two foundational text registers, the default hover grammar, the page crossfade, and the failure modes we have already paid for.

**Premise, in one line:** commit to ONE behaviour and execute it with precision. The reference build's thesis: *"A slow drift through terrain — sections pass over each other like ridgelines, and the frame holds still."*

**Runtime portability:** mechanics use vanilla CSS + GSAP. Filesystem delivery vendors dependencies; offline artifacts inline them. A no-filesystem design surface may use an explicitly disclosed CDN demonstration with timeout/fail-open, but that is not an offline deliverable. Sibling-file references (e.g. `parallax_transition.md`) are pointers by *name*: in Claude Code, read them from this directory; in design-surface runtimes, ask for the named file rather than improvising its contents.

### House rules (the voice this machinery speaks)

- **One primary easing curve, used relentlessly.** This system's voice: cubic-out `cubic-bezier(0.215, 0.61, 0.355, 1)` for CSS state changes, `expo.out` for GSAP text arrivals, `power4.inOut` for structural panels. Declared once, then obeyed — mixed easing per component reads as no decision at all.
- **Duration bands:** hover `.24–.45s` · state change `.4–.6s` · reveal `.6–1s` · page veil `.8–1.2s` · scroll-scrubbed = **no duration** (position-driven, never timed).
- **Asymmetry:** out is faster than in.
- **Prefer `transform` and `opacity` for ordinary DOM motion.** Declared masks, SVG paths, filters and material fields are allowed through the chosen technique/`xi-three-system` contract with measured extent, input safety and bounded cost. This is not permission for layout thrashing or unbounded shader work.
- **`prefers-reduced-motion: reduce`** → reveals visible, veil skipped, transitions instant. The still page must be complete and correct.
- **Type, palette and feedback roles belong to the approved direction brief.** Display/mono and dimmed HUD examples are instrument-language defaults, not requirements for reading prose or all resting controls. Rest contrast and essential content remain legible.

### GSAP 3.13 baseline (v2.4)

Details and source lines: [references/gsap-3.13.md](references/gsap-3.13.md).

- **Version and registration.** Use the project's pin (examples are verified on 3.13.0). All plugins, SplitText included, ship under GSAP's no-charge Standard license. `registerPlugin` already ignores repeats; guard *your* initializer when a runtime runs scripts twice.
- **Lifecycle.** One owner per mount: `gsap.context(fn, scope)` or `gsap.matchMedia(scope)`, and `revert()` on teardown.
- **Reduced motion is the same end state at once,** never hidden content.
  - Honour the OS query *and* the project's own switch.
  - `mm.add({ motion: '(prefers-reduced-motion: no-preference)', still: '(prefers-reduced-motion: reduce)' }, …)`, plus `gsap.matchMediaRefresh()` when the switch flips.
  - Never `globalTimeline.timeScale(n)`.
- **The 3.15 boundary.** `easeReverse` is 3.15 only. On 3.13 a tween warns and nothing reverses; use `yoyoEase`.
- **One input owner.** `normalizeScroll` takes over wheel and touch, so never combine it with Lenis.

---

## 1. The architecture: persistent shell + nested scroller

The following fresh-shell example uses a nested scroller, so its triggers must NOT measure `window`. It does not migrate an existing native-document page. Keep XI Lab's nested-stage contract and each other project's actual owner explicit.

```html
<div class="app" style="position:relative; height:100dvh; overflow:hidden">
  <header><!-- persistent, absolute, z-40 --></header>
  <main id="swup-home" class="pt-page"><!-- sections, overflow-y:auto --></main>
  <main id="swup-waitlist" class="pt-page pt-hidden"><!-- second page --></main>
</div>
```

```css
/* Hide scrollbars; scroll still works */
.pt-page {
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.pt-page::-webkit-scrollbar { display: none; width: 0; height: 0; }

/* Prefer a scroller base that matches the darkest end-of-page surface
   so sticky handoffs never flash paper-white through a seam. Light
   sections own their own opaque backgrounds. */
.pt-page { background: var(--dark, #170f0b); }
```

**⚠ THE #1 GOTCHA in this nested-shell recipe:** every ScrollTrigger — text reveals, section transitions, scrubs, HUD trackers — must receive `scroller: <the scroll container element>`. One forgotten `scroller` and that trigger silently measures `window` (which never scrolls) and never fires.

Refresh discipline: call `ScrollTrigger.refresh()` after `document.fonts.ready` and after each image `load` — stale measurements are the classic "reveal fires a full viewport late" bug.

### Porting into a nested scroller (v2.4)

These apply whenever the scroller is not the viewport. They don't migrate a document-scrolling page.

- **Viewport units become container units.** The scroller is a size container (`container-type: size`, sections `100cqh`). Rewrite `vh/svh/dvh/lvh` → `cqh` and `vw/svw/lvw` → `cqw` in ported CSS and JS-built strings, then assert none remain.
- **Size from the container,** not the window: a `ResizeObserver` (skip its first callback), with rects measured against the overlay's own origin.
- **Scroll-as-clock units** derive every frame from `p = scrollTop / max(1, scrollHeight − clientHeight)`, so scrolling back reverses exactly. An endless conveyor recentres `scrollTop` by whole periods, starting mid-track.
- **A CSS-zoomed ancestor** skews `getBoundingClientRect` against `scrollTop` (⑯).

---

## 2. The core systems

### 2.1 System A — Section transitions (`data-st-01`)

Sibling `<section>`s opt into one of three modes:

- `data-st-01="parallax"` — section translates down (`data-st-y`, default 300–600px) while the NEXT sibling slides over it; `data-st-opacity="0.55"` scrubs a tinted overlay to 0.55 as it exits.
- `data-st-01="pin"` — section pins while the NEXT sibling wipes over it. Ignores `data-st-y`.
- `data-st-01="reveal"` — section goes `position:sticky; bottom:0; z-index:0`, previous sibling gets `z-index:1`, and content rises (`data-st-y`) from behind as the previous section scrolls away. Perfect for footers.

**⚠ REVEAL SEAM FIX (v2.1):** never `gsap` `y` on the outer sticky section. Translating the plate leaves paper/scroller colour as a white gap above the footer. Structure:

```html
<footer class="section footer" data-st-01="reveal" data-st-y="180">
  <div class="footer-rise" data-st-rise><!-- all footer content --></div>
</footer>
```

- Outer section: sticky, **opaque dark background**, **y = 0 always**.
- `[data-st-rise]` (or `.footer-rise`): the only node that receives `fromTo({ y: data-st-y }, { y: 0 })`.
- Previous sibling: `z-index: 1` and its own opaque background so it covers the rising content cleanly.

Structural contract:

- Transitioned elements are **adjacent siblings** in normal flow; each `min-height: 100svh`, `position: relative`, `z-index: 1`, **opaque background** (overlapping surfaces must not bleed through).
- `parallax`/`pin` need a following sibling; `reveal` needs a previous one.
- Use each mode **once per page**: one parallax handoff (the signature), one pin, one reveal. A page running three scroll mechanisms everywhere has none.
- All scrubs `ease: 'none'`, `force3D: true`.
- Mobile strategy `"simplify"`: parallax → pin, reveal-y → 0 below 768px.
- Wrap the whole builder in `gsap.context()` so prop/tweak changes can `revert()` and rebuild cleanly.

*(Full integration prompt: [parallax_transition.md](/Users/lesz/Developer/xi_pro_lab/uploads/mitsuhiko_skills/xi_pro_skills/parallax_transition.md). The sibling systems `data-st-02` columns, `data-st-03` pixel grid, and `data-st-04` shutter follow the same structural contract — see their own files.)*

### 2.2 System B — Slide-up text reveal (`data-reveal-01`)

SplitText into `lines | words | chars` with **mask wrappers**; pieces rise from `yPercent: 110`, `expo.out`. This is the register for statements.

- Load reveals: hero only, delayed to land as the entry veil clears (`delay ≈ veil duration + 0.15`).
- Scroll reveals: `data-scroll`, threshold `clamp(top 84%)`, `once: true`.
- Scrubbed: `data-scroll="scrub"` from `top 85%` to `top 35%`.
- Required CSS: `[data-reveal-01]{visibility:hidden}` plus the mask-wrapper block (`overflow:clip; overflow-clip-margin:0.06em; padding-bottom:0.18em` on children, `margin-bottom:-0.18em` on the element's children).
- Native SplitText (3.13): `mask: 'lines'` adds the `overflow: clip` wrapper; the CSS above supplies the clip margin.
- Run after `document.fonts.ready` (line breaks must be final); `autoSplit: true` and **return the tween from `onSplit`** so re-splits clean up after themselves. Return a tween or timeline, never a ScrollTrigger.
- **Accessibility (v2.4).** `aria: 'none'`, `aria-hidden` on the outer pieces, plus one visually hidden copy of the text, all re-applied inside `onSplit`. The default `aria: 'auto'` names the element with `aria-label`, which ARIA prohibits on `p` and generic `div`/`span`. The hidden copy works on every element, headings included. See [references/gsap-3.13.md](references/gsap-3.13.md) §4.
- **Portable line-split (fallback only, when GSAP is unavailable or forbidden):** probe natural wrap with real text nodes matching the element's font/max-width, group by `offsetTop`, rebuild as `.line-mask > .line` with `group.join(' ')` so spaces survive. Measure after layout; refresh after fonts.

### 2.3 System C — Fade-in text reveal (`data-reveal-02`)

Same split/trigger machinery, no masks; pieces fade from `opacity: 0.1`. The quiet register — kickers, paragraphs, captions. Slide-up (System B) is for statements.

- **Tuned, not resource-default:** duration `0.5–0.7s`, stagger `0.04–0.08`, `power1.out`, threshold `top 92%`. (A 0.04s duration reads as a laggy pop, not a fade.)
- Scrub mode is the "warm lift" instrument: a manifesto paragraph resting at 0.1 that ripens word-by-word with scroll position, locking in once read (`onLeave: kill`).

*(The `data-reveal-03/04/05` colour-wave, strip, and scramble registers live in their own technique files and share this machinery's numbering namespace — never let two systems claim the same attribute.)*

### 2.4 System D — Label roll hover (slide-text button)

When **label-roll** is the selected feedback technique for a text-control family, two stacked copies roll upward. This example is not a mandate to replace another approved hover or deform drag targets/form inputs.

```html
<button data-roll>
  <span class="roll-w"><span class="roll-t">Label</span>
  <span class="roll-t dup" aria-hidden="true">Label</span></span>
</button>
```

```css
[data-roll] .roll-w { position:relative; display:inline-block; overflow:clip; vertical-align:top }
[data-roll] .roll-t { display:inline-block; transition:transform .45s cubic-bezier(.215,.61,.355,1) }
[data-roll] .roll-t.dup { position:absolute; left:0; top:100% }
[data-roll]:hover .roll-t, [data-roll]:focus-visible .roll-t { transform:translate3d(0,-100%,0) }
```

Identical metrics on both copies; `:focus-visible` gets the same treatment plus a designed outline. In production, scope the `:hover` rule inside `@media (hover: hover)` so touch never sticks in the rolled state. Under reduced motion, set the transition to `none`; the rolled state may still show on focus. Apply consistently within its declared text-control family. Other semantic families retain their native action and approved feedback; touch never depends on hover.

---

### 2.5 System F — Scroll weight (Lenis smoothing) — conditional

For a new XI cinematic nested-shell build with delegated smoothing, the historical house starting point is `duration: 2.0`. It is not a migration instruction or universal default. Keep an approved .8, native/off, or other value unchanged; load Lenis only if chosen. Lenis owns wheel/trackpad input and eases the **real** `scrollTop`, so every ScrollTrigger on the scroller stays in sync — that is exactly why it replaced the hand-rolled exponential catch-up (retired 2026-08): scrub and parallax work inherit the weight for free.

```js
var SCROLL_WEIGHT = 2; // seconds of glide — the "weight" (house default)

function buildWeight(page) { // page = the nested scroller element
  if (!window.Lenis) {
    // CDN/vendor miss: native scroll, everything else still works
    return { scrollTo: function (y) { page.scrollTop = y; } };
  }
  var lenis = new Lenis({
    wrapper: page,            // content defaults to page.firstElementChild
    duration: SCROLL_WEIGHT,
    smoothWheel: true         // touch stays native (syncTouch off by default)
  });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
  gsap.ticker.lagSmoothing(0);

  return { scrollTo: function (y) { lenis.scrollTo(y); } };
}
```

Rules:

- **Vendor the lib.** Pin a tested version (this example uses `lenis@1.3.4`, IIFE global `Lenis`) into `assets/vendor/` alongside GSAP. Filesystem pages reference local files; offline builds inline them. No captured-origin or CDN runtime in those outputs. Never ship weight that needs the network. If Lenis fails to load, fall back to native scroll (the guard above) — never to a substitute effect.
- **Wheel/trackpad only.** Touch stays native; keyboard and find-in-page scrolls are native too, and Lenis adopts them on its own (its native-scroll listener resyncs its animated value) — no echo guard, no `lastWritten` bookkeeping; that machinery died with the retired loop.
- **Weight without fight is built in.** Reversing input redirects the glide immediately — no hand-rolled reversal cancel or lead clamp. Still verify it: down-flick, then up-scroll must reverse the page's direction within ~250ms.
- The amount (`SCROLL_WEIGHT`) is a **design decision owned by the user** — the §0.5 gate in `xi-frontend-design-pro` picks it; `2.0` is the house default when delegated. Lenis's default easing covers ~95% of the distance in the first ~40% of the duration — differences past ~`1.2` live mostly in the tail. Audit on **flick-and-lift** (one sharp gesture, fingers off, watch the coast); continuous macOS trackpad scrolling masks the weight behind OS momentum.
- **Reduced motion → off entirely.** Don't construct Lenis; native scroll.
- Route anchor / programmatic scrolls through the returned `scrollTo` (`lenis.scrollTo`) so they ride the same weight — never mix CSS `scroll-behavior: smooth` with it.
- Keep `ScrollTrigger.defaults({ scroller: page })`. Lenis eases the real `scrollTop`, so triggers measure the weighted position for free; the `ScrollTrigger.update` bridge keeps them frame-exact.
- One frame authority: on this fresh GSAP shell Lenis rides `gsap.ticker`; on an incumbent scheduler it joins that owner instead. Never add a competing private loop.

---

## 3. System E — Fade page transition (Swup-style parallel crossfade)

Both page containers coexist during navigation; outgoing and incoming crossfade + blur in parallel:

```css
html.is-changing .pt-page { transition: opacity 1s cubic-bezier(.25,.46,.45,.94),
                                        filter  1s cubic-bezier(.25,.46,.45,.94); }
.pt-out { opacity:0; filter:blur(5px); pointer-events:none; z-index:1 !important; }
.pt-in  { opacity:0; filter:blur(5px); }
.pt-hidden { display:none; }
```

**⚠ Make `navigate()` state-driven and idempotent:**

1. On EVERY navigation start, strip `pt-in`/`pt-out`/`pt-hidden` from **both** containers before applying new classes.
2. Force a style flush (`void el.offsetWidth`) before the rAF that starts the crossfade.
3. Track the cleanup `setTimeout` in a handle and `clearTimeout` it on any new navigation; cleanup strips transition classes from **both** containers, not just the outgoing one.
4. Guard re-entry with a `_nav` flag. Reset scroll of the incoming page. `ScrollTrigger.refresh()` after settle.
5. First visit to a page runs its text reveals scoped to that container (`textReveal(page)`), once.

*(The Swup-based page transitions on the Pro shelf — overlap, blinds, shutter, clip-reveal — replace this system when chosen; a site uses exactly one page-transition mechanism.)*

---

## 4. The four signature upgrades (v2 polish)

Four moves that deepen a language without adding a second voice. Each is scrubbed or once-only; nothing loops. Port the *shape* of each move into the active direction, not its literal colours.

### 4.1 Aperture entry — "the door opens"

Upgrade the entry veil from a lifting panel to an **aperture**: the brand field holds the logo; a 1px hairline draws open from centre (`scaleX 0→1`, 0.5s `expo.inOut`); then the veil splits along that line — top half rises, bottom half drops (`yPercent ∓101`, 0.85s `power4.inOut`) — revealing the hero like a door opening. Logo fades as the panels part. Total ≤ 1.4s, plays once, safety-fallback intact (§5).

### 4.2 Trail line — "how far up the mountain"

**Gated:** ships only when the §0.6 hard-stop ask in `xi-frontend-design-pro` returns an explicit yes (direction default when delegated: off for refined/editorial, on for instrument/industrial).

A 2px accent progress hairline fixed at the very top of the frame, `scaleX` scrubbed (`scrub: 0.3`) from the first content section to the footer's end — a trail marker, not a widget. `transform-origin: left`. Hidden on secondary pages.

### 4.3 Depth drift — "the land moves slower than you"

Photographic images inside clipped frames (`data-drift`) get a scrubbed inner parallax: pre-scaled to 1.14, drifting `yPercent -5.5 → 5.5` as their section traverses the viewport. The frame holds; the image drifts. Replaces hover-zoom on those images — **never fight a scrub with a hover transform on the same node.**

### 4.4 Ridge index — "the altimeter"

A right-edge vertical rail (desktop ≥1100px only). Two forms — choose from doctrine direction:

**A. Tick rail (refined default — Impeccable / Bellevoire):**
- Column of 1px hairlines, right-aligned; idle width ≈10px, active/hover ≈16px.
- Colour: idle ~0.28 alpha ink; active full ink (or paper on `on-dark`).
- **Cardless tip:** absolute left of the tick; mono num + display title + mono one-line desc; `opacity` + small `translate` only — **no card, fill, border, or shadow**.
- Hover/focus shows tip; active section still lengthens the tick via ScrollTrigger.

**B. Numeral rail (instrument / industrial):**
- Mono numerals `00–07`; active takes accent, 14px tick, 2px left shift (`.45s` cubic-out).

Both: `on-dark` class from ScrollTriggers (`start: 'top 55%', end: 'bottom 55%'`). Click = smooth-scroll inside the nested scroller. Hidden below 1100px and on secondary pages when the HUD fades.

---

## 4.5 System W — Wireframe card substrate

The engineering contract for animated wireframe cards. **The mode is never shipped from this file** — what the wireframe *does* is designed per project through the §0.8 hard-stop gate in `xi-frontend-design-pro` (observe the source template's dialect, author ≥3 directions, user picks one). What lives here is the constant substrate every chosen mode builds on. A house proof-of-concept (iso stack / sine terrain / scan grid, pure 2D canvas) verified that this substrate is sufficient for all three archetypes in ~25–30 lines per mode; the POC is evidence, not source material.

Contract:

- **Opt-in surface:** `data-wireframe="<mode>"` on the card element; the initializer creates one `<canvas>` inside it. The `<mode>` string names the per-project renderer chosen at the §0.8 gate — this file defines no modes.
- **2D canvas only.** No WebGL, no Three.js, no new dependencies (vendor doctrine). A hand-rolled projection helper (`iso(x, y, z, cx, cy, s)`) is ~6 lines and covers every archetype seen so far; orthographic and flat modes need even less.
- **One frame authority for the whole page.** Cards register with the incumbent scheduler; this fresh-shell example uses `gsap.ticker` alongside Lenis. Never add a separate interval/RAF chain to an existing MA.frame or equivalent owner.
- **Pause offscreen:** an `IntersectionObserver` per card gates its draw; offscreen cards cost zero.
- **Resize + DPR:** `ResizeObserver` re-measures; `devicePixelRatio` capped at 2 or lower, as measured (cost grows with DPR²; shader-heavy surfaces on phones often want 1–1.5, see `xi-motion-polish` render budget); the context transform is reset on every resize. Clear the full canvas each frame — no dirty-rect bookkeeping.
- **Colour inheritance:** ink is read from CSS custom properties (e.g. `getComputedStyle(card).getPropertyValue('--wf-ink')`, falling back to the page foreground at alpha) so cards obey the page's colour bands and direction palette. Ground stays transparent — the card's own surface shows through. Never hardcode a hex in a mode.
- **Loop discipline:** a looping temperament is permitted *only because the gate chose it*; loop periods are ≥ 2s and amplitude stays inside the card. Scroll-driven variants draw from a ScrollTrigger scrub (progress → mode's `t` parameter) and obey the usual scrub rules (`ease: 'none'`, position-driven, no duration).
- **Reduced motion:** draw exactly one static frame at a fixed `t` (choose the most legible moment of the cycle); the loop never starts. The still card must read as intentional.
- **Rest state:** at `t=0` and at rest, the wireframe is a complete figure — a card that only reads while moving is a failed card.
- **Drafting dash frames (v2.2):** card/figure borders in the drafting dialects are **inset SVG `<rect>`** elements (`.dash-frame`, absolute inset 0, `pointer-events: none`), never CSS `border: dashed` — CSS cannot express dash-dot patterns or dash ratios. Geometry via CSS props: `x/y: 0.5px; width/height: calc(100% - 1px)`; stroke = band ink at ~0.4 alpha so frames obey colour bands and rest-state dimness. Dialect classes: `.dash-a` `9 5` (hidden edge) · `.dash-b` `4.5 3.5` (fine detail) · `.dash-c` `11 3.5 1.5 3.5` (cutting plane). When a framed host carries padding, measure the canvas **content box** (`canvas.getBoundingClientRect()`), never the element's border box, or figures skew.

---

## 5. Resilience contract

- Load needed GSAP/ScrollTrigger/SplitText from local dependencies in filesystem projects. Poll with a timeout; on failure unhide every reveal, release the veil and keep native content/input usable. CDN demonstration is only for an explicitly disclosed no-filesystem surface.
- **Delivery:** inherit the approved route from frontend-pro/the working brief. Offline builds inline vendored files; served-local uses those files without remote dependencies. Retain timeout/fail-open in either case.
- The entry veil gets a pure-CSS safety animation (`opacity→0` after ~3s) and `pointer-events:none` so a JS failure can never trap the user.
- React + GSAP coexistence: SplitText mutations and appended overlay elements live outside the vdom — never re-render text that has been split; hide the veil (`display:none`), don't `remove()` React-owned nodes.

---

## 6. Shipped-bug ledger

Bugs we paid for once. Check here before debugging any reveal or navigation issue.

**① The `undefined` threshold.** The reveal config object nests per-type settings (`lines/words/chars`) AND top-level thresholds (`scrollStart/scrubStart/scrubEnd`). Read thresholds from the **top-level CONFIG**, never from the per-type entry — `c.scrollStart` is `undefined`, produces `start: "clamp(undefined)"`, and every reveal silently degrades to firing at the viewport **top**. That reads as "delay" and is invisible in the console. Log `trigger.vars.start` when in doubt.

**② The stranded container.** A `navigate()` that isn't idempotent leaves a container stuck at opacity 0 after rapid round-trips. The full fix is §3's five rules; the tell is a page that "sometimes comes back blank" on fast back-and-forth navigation.

**③ The forgotten `scroller`.** (§1.) A ScrollTrigger that never fires, on a page where others work, almost always measured `window` instead of the nested scroll container.

**④ The stale measurement.** A reveal that fires a full viewport late means `ScrollTrigger.refresh()` didn't run after fonts or images settled layout.

**⑤ The paper-white footer gap.** Sticky `data-st-01="reveal"` that tweens `y` on the **outer** section leaves scroller/paper colour as a bright bar above the footer. Fix: outer plate stays put + opaque; only `[data-st-rise]` translates. Also set scroller base to the dark end-of-page colour.

**⑥ Reveal on a structured container.** `data-reveal-*` on a service row, roll button, or media block flattens children into word spans — doubled labels, broken grids. Reveal leaf text only; skip any node that contains `[data-roll]`, `img`, or multi-column structure.

**⑦ Line-split ate the spaces.** Rebuilding lines by moving `inline-block` word spans without re-joining with `' '` produces `Whereevery dayis…`. Always `line.textContent = group.join(' ')` (or explicit space text nodes) after measuring.

**⑧ The scroll echo froze the weight.** *(Legacy — applies to hand-rolled damping, not the current Lenis-based System F; kept because the trap waits for anyone who rolls their own.)* Custom scroll damping guarded by a boolean (`self = true; page.scrollTop = …; self = false`) dies after one frame: the scroller's `scroll` event fires **asynchronously**, after the flag has reset, so the "adopt native scroll" branch reads back your own write and collapses `target` to the first eased step (~1.5% of the intended delta). The tell: a wheel flick moves the page a dozen pixels and stops. Fix: record `lastWritten` and compare values in the scroll handler; ignore events within 1px of your own write, adopt everything else. (System F, §2.5.)

*⑨–⑳ come from the XI Lab's polish work (v2.4).*

**⑨ The frozen receipt.** A per-letter scramble or hover host on a button whose label must change ("copied · 12 lines") owns the text, so the receipt never shows. Keep changing labels out of per-letter wiring.

**⑩ `::first-letter` lost.** Per-letter spans break it. Capitalise the first span instead.

**⑪ `quickTo('scale')`.** It is built on `resetTo`, and `scale` is split into two properties, so it warns "not eligible for reset" and does nothing. Drive `scaleX` and `scaleY`.

**⑫ Refresh during a smoothed catch-up.** A `refresh()` while a numeric `scrub` is still catching up strands the timeline. Refresh after fonts and images, not during interaction.

**⑬ Mutated `gsap.defaults`** on a shared page rewrites every other unit. Declare eases per timeline or with a named `CustomEase`.

**⑭ The `timeScale` reduced-motion branch.** No context records it, it survives `revert()`, and it ignores scrub and pin. Use matchMedia conditions.

**⑮ The synchronous tick.** `ticker.add(fn)` can run `fn` immediately. Arm it after the scene exists.

**⑯ The zoomed ancestor.** CSS `zoom` on chrome skews rects against `scrollTop`, so reveals fire late by the zoom error. Return the stage to 1:1 with the inverse zoom.

**⑰ The stale async mount.** After every await, re-check that the requested id is still active (and `alive`) before touching the DOM.

**⑱ The duplicate handler key.** In an object literal, the later method with the same name silently wins, so a control does another's job. Grep for duplicate keys.

**⑲ The vanishing hover on dark.** 5% ink disappears on near-black. Tune hover tones per exposure and check both themes.

**⑳ WebKit `flex-basis`.** WebKit leaves `flex-basis` growth out of the container's width. Size an expanding segment with `width`.

**㉑ The misread root.** *(Cosmic · fx0, 2026-10-20; checked in Chrome.)* A window-rooted IntersectionObserver still fires for elements inside a visible nested scroller (3 of 11 lines before any scroll, all 11 once the stage scrolled), and CSS `position: sticky` holds inside its scroller whatever a script binds. So when motion is bound to the window, reveals and pins usually still work; what breaks is scroll-position maths: progress read from `window.scrollY`, which stays 0, or a ScrollTrigger measuring the window (③). A craft-diff's Fail must break that way, never by switching the feature off.

---

## 7. Ship checklist

- [ ] Thesis describable in one sentence by someone who scrolled once.
- [ ] At most one primary signature idea, or none if the brief calls for stillness; supporting motion stays within the chosen composition budget.
- [ ] Coherent easing/feedback by declared semantic family; type roles follow the approved brief, not a forced mono/display pair.
- [ ] Every ScrollTrigger names its `scroller`; `refresh()` after fonts + images.
- [ ] `trigger.vars.start` contains no `undefined`.
- [ ] `navigate()` survives rapid round-trips; no container strands at opacity 0.
- [ ] Rest state legible and contrast-checked; reduced-motion page complete.
- [ ] Refresh, reversal, hidden/idle wake and fast scroll recover. Finite effects stop; admitted ambient behavior suspends offscreen and honors reduced motion.
- [ ] Sticky reveal uses inner-rise only; no paper gap at footer.
- [ ] Chosen scroll owner/weight preserved, including native/off. If Lenis is used, it joins the existing scheduler, with no competing ticker; wheel, touch, keyboard, anchors and reduced-motion paths verified.
- [ ] Nested scroller scrollbars hidden (unless direction keeps them).
- [ ] Ridge form matches direction (ticks vs numerals); tips cardless when refined.
- [ ] Wireframe cards (if any) run on the System W substrate: page-single rAF, offscreen-paused, DPR-capped, CSS-var inks, reduced-motion static frame — and their mode came from the §0.8 gate, not from the proof-of-concept.
- [ ] No `data-reveal-*` on roll buttons or multi-child rows.
- [ ] One lifecycle owner per mount (`gsap.context` / `gsap.matchMedia`); `revert()` on teardown leaves no triggers, splits or listeners behind.
- [ ] Reduced motion is the same end state at once, honouring both the OS query and the project's own switch; no `globalTimeline.timeScale`, no 3.15-only keys on a 3.13 pin.
- [ ] Split text keeps one readable copy (`aria: 'none'` + hidden pieces + one visually hidden copy); zero GSAP console warnings at mount.
