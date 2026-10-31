# GSAP 3.13 toolkit: house edition

Read this when a build or polish pass reaches for a GSAP feature. It covers what to use, the house constraint, and the 3.13.0 source line behind each claim.

- **Version:** use the project's pin. The examples here are verified on `gsap@3.13.0`, the XI Lab pin, against `node_modules/gsap/src`. Line numbers refer to that tree.
- **Licence:** all plugins are under GSAP's no-charge Standard license (`package.json`). Pitfalls live in the parent's §6 ledger.
- **Runnable blocks:** blocks marked `js run` assume `gsap` with all plugins registered, a nested `scroller` element and a `root` inside it. They return their own cleanup.

Orientation corpus: `xi_pro_lab/gsap_framework/` (annnimate.com/learn, © Annnimate). Orientation only; its wrong claims are under Errata.

## 0. Lifecycle and reduced motion

- **One owner per mount.** Use `gsap.context(fn, scope)` or `gsap.matchMedia(scope)`, and call `revert()` on teardown. Everything created inside is reverted together, including ScrollTriggers and SplitTexts.
- **Registration.** `registerPlugin` returns early for a plugin it already knows (`gsap-core.js:673`). What must be guarded in a runtime that runs scripts twice is your own initializer.
- **Reduced motion.** It means the same end state at once, never hidden content. Read both the OS query and the project's own switch (the Lab's `data-reduced`).
  - `mm.add(conditions, fn)` runs `fn` only if at least one condition matches (`gsap-core.js:3003-3015`), so pair complementary queries.
  - When the project switch flips, call `gsap.matchMediaRefresh()`. It reverts the matching contexts, then re-runs them (`gsap-core.js:3138-3147`).

```js run
const mm = gsap.matchMedia();
const switchedOff = () => !!root.closest('[data-reduced]'); // the project's own Motion switch, if any
mm.add({ motion: '(prefers-reduced-motion: no-preference)', still: '(prefers-reduced-motion: reduce)' }, (ctx) => {
  if (ctx.conditions.still || switchedOff()) { gsap.set('.card', { autoAlpha: 1, y: 0 }); return; } // end state, at once
  gsap.from('.card', { autoAlpha: 0, y: 24, duration: 0.6, stagger: 0.06, ease: 'expo.out' });
}, root);
return () => mm.revert();
```

- **Never `globalTimeline.timeScale(n)` for reduced motion:** no context records it, `revert()` never undoes it, and it ignores scrub and pin.
- **3.15 boundary.** `easeReverse` isn't in 3.13 (absent from `src` and from the reserved vars, `gsap-core.js:2829`). A tween treats it as a property, warns "Invalid property … Missing plugin?" (`CSSPlugin.js:1108`) and nothing reverses. Use `yoyoEase` or a dedicated reverse tween.

## 1. Core

| Tool | Use | House constraint · source |
|---|---|---|
| `gsap.quickTo(t, prop, vars)` | Pointer-rate followers | One per property, with vars fixed at creation. It is built on `resetTo` (`:3084-3088`), so a split property such as `scale` warns "not eligible for reset" (`:2261`): drive `scaleX`/`scaleY`. Kill `fn.tween` on teardown |
| `gsap.quickSetter` | Per-frame writes with no easing | Use it for velocity skew; pair it with a decaying proxy tween |
| `gsap.ticker` | Frame loop | One page authority. `deltaRatio(60)` gives rate-independent lerps (`:930`); keep the `lagSmoothing` default, and use 0 only for A/V sync or Lenis (`:955`); `remove` on teardown. `add` can tick synchronously, so arm it after the scene exists |
| `overwrite: 'auto'` | Retargeting the same properties | Kills only the overlapping properties on first render. Don't make it a global default |
| `clearProps` | Hand back to CSS | Clearing any one transform property clears the whole `transform` (`CSSPlugin.js` `_renderClearProps`) |
| `autoAlpha` | Overlays and hidden layers | At 0 it also sets `visibility:hidden`, so the layer is unclickable and out of tab order. Park the start state in CSS |
| `autoRound: false` | Sub-pixel motion on non-transform px properties | CSSPlugin rounds px values unless this is set (`CSSPlugin.js:1098`). Transforms are never rounded |
| `will-change` | Promote just in time | Set in `onStart`, clear in `onComplete`. Leave `force3D` at `"auto"` (transforms only) |

Defaults: duration `.5` (`:18`); ease `quad.out` (≡ `power1.out`, `:1117`). The house curves in `xi-base-motion-system` override these by declaration, never by mutating `gsap.defaults` on a shared page.

## 2. Timelines

- **Position parameter.** It is the *last* argument. `"+=0.3"` / `"-=0.3"` are relative to the timeline's end; `"<"` / `">"` are the start and end of the previous child; `"<0.2"` means 0.2 after the previous start.
- **Labels and builders.** Use labels (`addLabel`, `tweenTo`) to name moments. Write builder functions that return timelines, then `master.add(build())`. **Attach ScrollTrigger to the master only, never to a nested child.**
- **Keyframes.** `easeEach` defaults to `power1.inOut`; set it to `"none"` for constant-rate steps. `repeatRefresh: true` re-rolls relative or random values on each loop.
- **Seamless marquee.** Duplicate the content; tween `xPercent: -50`, `ease: 'none'`, `repeat: -1`; ease to a stop by tweening `timeScale`.
- **Paused once, driven many times.** Build one paused timeline and drive it from state. Event-time `from()` tweens stack starts; a later `from` on the same property needs `immediateRender: false`.

## 3. ScrollTrigger

- **Scroller ownership.** In a nested scroller every trigger names `scroller`. `ScrollTrigger.defaults({ scroller })` (`:1306`) is only for a page with one scroller; a shared host passes it per trigger. `scrollerProxy` is for transform-based smoothers, never a native inner scroller.
- **Refresh** after `document.fonts.ready` and image `load` (fonts aren't watched); give images dimensions.
- **Values that survive resize.** Pass functions (`x: () => -(track.scrollWidth - scroller.clientWidth)`, `end: () => '+=' + track.scrollWidth`) with `invalidateOnRefresh: true`. Constants make the flag pointless.
- **Scrub.**
  - `scrub: true` maps progress directly. A number smooths by tweening the animation's `totalProgress` with its own `expo` tween (`:659`).
  - The animation's own eases still apply, so scroll-linked tracks use `ease: 'none'`.
  - Never call `refresh()` during a smoothed catch-up.
- **Snap.** It works on trigger progress with or without scrub; only `"labels"` / `"labelsDirectional"` need an animation (`:679`). Snap forces `scroll-behavior: auto` on the scroller (`:677`).
- **`once: true`.** It drops each fired callback, and kills the trigger when progress reaches the end, not on enter (`:1162`).
- **Horizontal sections.** Pin the wrapper and move the child with `ease: 'none'`. Inner triggers use `containerAnimation`, which can't pin or snap, so snap on the outer trigger.
- **`ScrollTrigger.batch`.** Callbacks receive `(elements, triggers)`, with `interval` 0.016 and `batchMax` (also a function) at `:1510-1530`. Don't pass `trigger`, `animation`, `scrub`, `snap` or `toggleActions`.
- **Input and mobile.** `normalizeScroll` (`:1750`) takes over wheel and touch, so **never combine it with Lenis.** `ignoreMobileResize` is `config()`-only and touch-only (`:1434`). `anticipatePin` (default 0, `:143`) helps fast flicks into a pin; `fastScrollEnd` / `preventOverlaps` (`:612`) settle toggles crossed in one flick.

```js run
const track = root.querySelector('.track');
const tween = gsap.to(track, {
  x: () => -(track.scrollWidth - scroller.clientWidth), ease: 'none',
  scrollTrigger: { trigger: track, scroller, start: 'top top', end: () => '+=' + track.scrollWidth,
                   scrub: true, pin: true, invalidateOnRefresh: true },
});
document.fonts.ready.then(() => ScrollTrigger.refresh());
return () => { tween.scrollTrigger.kill(); tween.kill(); };
```

## 4. SplitText (native, 3.13)

Options are typed at `SplitText.ts:27-44`. The defaults that matter are `tag: "div"` and `aria: "auto"` (`:115`, `:323`).

- **`aria`.**
  - `"auto"` sets an `aria-label` on the element and hides the pieces (`:342`, `:123`). ARIA prohibits naming `p` and generic `div`/`span`, so readers may skip that label there (headings may be named).
  - **House pattern, for every element:** `aria: 'none'`, `aria-hidden` on the outer pieces, plus one visually hidden copy of the text.
  - Every re-split restores the original DOM (`:444-447`), so re-apply the hiding and the copy inside `onSplit`.
- **`mask`** wraps each piece in a shallow clone (`<class>-mask`) with only `overflow: clip` (`:415-421`); the house clip margin stays in CSS.
- **`autoSplit`.**
  - It re-splits on font `loadingdone`, and on width change only when lines are split (`:428`, `:434-437`).
  - Without it, splitting while fonts load warns "SplitText called before fonts loaded" (`:428`).
  - **Return the tween or timeline from `onSplit`, not a ScrollTrigger.** Only a return value with `totalTime` is kept and re-synced across re-splits (`:430-431`).
- **Leaf text only** (parent ledger ⑥).

```js run
const h = root.querySelector('.headline');
const copy = Object.assign(document.createElement('span'), { className: 'sr-only', textContent: h.textContent.trim() });
const split = SplitText.create(h, {
  type: 'lines', mask: 'lines', aria: 'none', autoSplit: true,
  onSplit(self) {
    self.masks.forEach((m) => m.setAttribute('aria-hidden', 'true')); // re-applied on every re-split
    h.append(copy);
    return gsap.from(self.lines, { yPercent: 110, duration: 0.9, stagger: 0.08, ease: 'expo.out',
      scrollTrigger: { trigger: h, scroller, start: 'top 84%', once: true } });
  },
});
return () => { split.revert(); copy.remove(); };
```

## 5. Plugins: when, and the house constraint

| Plugin | Use for | House constraint · source | Lab proof (Motion Lab collection) |
|---|---|---|---|
| **Flip** | Layout changes animated: filters, reorder, expand to detail | `getState` → change the real DOM or state → `Flip.from(state, { absolute, nested, scale })`; `Flip.fit` for scroll-driven fitting (statics `Flip.js:928-986`). One state change per gesture | `ann-flip-filter`, `ann-bento-focus`, `ann-breakout-media` |
| **Observer** | Gestures without scrolling: wheel/touch/pointer intent, step navigation | `tolerance`, `dragMinimum`, `wheelSpeed`, `lockAxis`, `preventDefault` (`Observer.js:155`). It doesn't own scrolling; pick it *or* a scroller, not both on one surface | — |
| **Draggable + Inertia** | Throws, sliders, dials | Inertia `min`/`max`/`end` go **per property** (`{ x: { velocity: 'auto', min, max } }`); only `resistance`, `duration`, `linkedProps`, `radius` and `preventOvershoot` are top-level (`InertiaPlugin.js:109`, `:173-190`). Keep a keyboard path | `ann-circular-slider`, `ann-drift-gallery`, `ann-capsule-hero` |
| **MotionPath** | Objects on a path | `align` + `alignOrigin: [0.5, 0.5]` + `autoRotate`; `start`/`end` to trim (`MotionPathPlugin.js:65-176`) | `ann-process-rail`, `ann-photo-stack-gallery` |
| **DrawSVG** | Strokes that draw or retract | It needs a visible stroke. With `vector-effect: non-scaling-stroke` the length is adjusted for transforms and re-measured live (`DrawSVGPlugin.js:54`, `:172`). For a 2-state icon, CSS dasharray is often enough | `ann-icon-button`, `ann-process-rail` |
| **MorphSVG** | Shape-to-shape | `convertToPath` circles and rects first (`MorphSVGPlugin.js:11`). Fix bad morphs with `type: 'rotational'` (`:527`), `shapeIndex` (`:119`) or `map: 'complexity'` (`:267`); `precompile` for heavy paths (`:363`) | `ann-multi-step-form` |
| **ScrambleText** | Instrument-voice text settling | `chars`, `speed`, `revealDelay`, `tweenLength`, `newClass`/`oldClass` (`ScrambleTextPlugin.js:14-102`). **Never on a label that must later change** (§6 ledger) | — |
| **CustomEase** | Declaring the page's curves once | `CustomEase.create('house-out', '.7,0,.16,1')`: four numbers are read as a cubic-bezier, or pass SVG path data (`CustomEase.js:113-116`, `:212`). Name a curve once, then obey it | `ann-curtain-slider`, `ann-capsule-hero` |

Scroll smoothing is the parent skill's System F decision (Lenis or native). ScrollSmoother is a different owner; don't add it beside one.

```js run
const grid = root.querySelector('.grid');
const state = Flip.getState(grid.children);
grid.classList.toggle('is-dense');               // the real layout change
const flip = Flip.from(state, { duration: 0.6, ease: 'power3.inOut', absolute: true, nested: true });
return () => flip.kill();
```

## 6. Frameworks

- **React:** `useGSAP(fn, { scope, dependencies, revertOnUpdate })`; wrap later handlers in `contextSafe`; register plugins in the `'use client'` file.
- **SSR:** park the start state in CSS and animate *to* it (`from()` after server paint flashes).
- **Vue 3:** `gsap.context(fn, el)` in `onMounted`, `revert()` in `onUnmounted`.

## Errata: corpus claims that are wrong for 3.13

These are claims in `xi_pro_lab/gsap_framework/`, the Annnimate learn copy. Don't repeat them.

- **A. `easeReverse`** (`easing/ease-reverse.md`, `back-out.md`, `power4-out.md`, `timeline/gsap-timeline.md`, `yoyo.md`) is 3.15 only; on 3.13 a tween warns and nothing reverses (§0).
- **C. Licence dates.** The plugins became no-charge with 3.13 in April 2025, not "mid-2024"; `easing/circ.md` wrongly credits 3.15.
- **D. `snap` as a tween property** (`core/snap.md`, the `core/gsap-utils.md` FAQ) isn't "final value only". It is a modifier plugin applied every frame (`gsap-core.js:3260`).
- **E. "Scrub bypasses the ease"** (`scroll/scrub.md`) is wrong; the ease still applies (`ScrollTrigger.js:659`).
- **F. "Snap needs scrub"** (`scroll/scroll-snapping.md`) is wrong; snap works on progress (`ScrollTrigger.js:674-681`).
- **G. `text/splittext.md` is outdated:** the default tag is `div` (`SplitText.ts:115`); `aria: "auto"` is the default; use `autoSplit` + `onSplit`, not a resize debounce.
- **H. `globalTimeline.timeScale(20)` as reduced motion** (`plugins/match-media.md`, `timeline/timescale.md`) is never reverted and ignores scrub and pin. Use conditions (§0).
- **I. force3D on an opacity-only tween** (`performance/force-3d.md`) does nothing; force3D affects transforms only.
- **J. `easing/expo-out.md`:** the default ease is `quad.out` (`gsap-core.js:1117`), not expo; power4 is quintic; the last half of `expo.out` covers about 3%, not 6%.
- **K. `scrollerProxy` for a native inner scroller** (`scroll/pinning.md`) is wrong. Use `scroller: el`; the corpus never mentions `scroller:` at all.
- **L. Position parameter** (`timeline/position-parameter.md`): it is the last argument; `+=` / `-=` are relative to the timeline's end; `'<=0'` isn't a form.
- **M. `once: true`** (`scroll/toggle-actions.md`) kills at the end, not on enter (`ScrollTrigger.js:1162`).
- **N. Inertia `min`/`max` at the top level** (`plugins/inertia.md`) is invalid; they go per property (`InertiaPlugin.js:109`).
- **O. Minor:** `invalidateOnRefresh` with constants is pointless; `set` is a zero-duration tween; TextPlugin is not core; Vue `setup` runs once; the `typeof window` guard is harmless, not essential.
- **Also:** its recycled statistics and leaked Annnimate-internal notes are not evidence.
