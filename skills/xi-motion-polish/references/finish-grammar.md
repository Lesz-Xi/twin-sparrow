# Finish grammar

These are the house patterns for feedback and state motion on finished surfaces. Each one is a method plus its Lab proof; Lab values are marked [Lab]. Traps are in `xi-base-motion-system` §6, not here.

## 1. Truthful receipts

A receipt is proof that an operation finished. It is never shown on the click itself, only once the operation resolves.

- **States:**
  - `ok` / `fail`;
  - then `back` (the label rolls home): after 1.9s for ok, 2.6s for fail;
  - then cleared: after 2.45s for ok, 3.15s for fail.
  - Clear both timers on every new attempt.
  - [Lab: `copy(text, key, said, note)` in `XI Pro Motion Lab.dc.html`.]
- **Words:** a short label in place, such as "copied · 12 lines" or "saved", and on failure "copy failed". The label is a sentence-case fact, not a celebration.
- **Held width:** the receipt label and the idle label share one grid cell, so the button keeps the wider of the two and nothing beside it moves.
- **Assistive tech:** a polite live region speaks the whole sentence ("Unit saved as xi-unit-… .json and copied"). It is visually hidden, never `display: none`.
- **Clipboard fallback:** `navigator.clipboard.writeText`, then an `execCommand('copy')` textarea. If both refuse, say so.

```js run
// The label changes only after the clipboard really has the text.
const btn = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Copy contract' });
const live = Object.assign(document.createElement('span'), { className: 'sr-only' });
live.setAttribute('aria-live', 'polite');
root.append(btn, live);
let tBack = 0, tClear = 0;
function receipt(ok, said) {
  clearTimeout(tBack); clearTimeout(tClear);
  btn.dataset.done = ok ? 'ok' : 'fail';
  btn.textContent = ok ? said : 'copy failed';
  live.textContent = ok ? said + ': copied to the clipboard' : 'Could not copy: the browser refused the clipboard';
  tBack = setTimeout(() => { btn.dataset.done = 'back'; btn.textContent = 'Copy contract'; }, ok ? 1900 : 2600);
  tClear = setTimeout(() => { delete btn.dataset.done; }, ok ? 2450 : 3150);
}
function copy(text, said) {
  const fallback = () => {
    const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* refused */ }
    ta.remove(); receipt(ok, said);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => receipt(true, said), fallback);
  else fallback();
}
btn.addEventListener('click', () => copy('contract text', 'copied · 1 line'));
btn.click();
return () => { clearTimeout(tBack); clearTimeout(tClear); btn.remove(); live.remove(); };
```

### The Seal [Lab]

The Seal is the receipt's mark. It plays out in order:

1. An accent disc settles behind the icon: scale .6 → 1.06 → 1 over .38s on `cubic-bezier(.34,1.4,.64,1)`. This is the one permitted overshoot.
2. The icon steps aside (opacity 0, scale .6).
3. A check wipes in with `clip-path: inset(0 100% 0 0)` → `inset(0)`, over .4s after 160ms, on `(.65,0,.35,1)`.
4. The label rises in from 105% below over .5s on `(.16,1,.3,1)`.
5. On `back`, the seal lifts (opacity → 0, scale .85, .26s) and the idle label rises home the same way.
6. On a button that is already filled with the pigment, the disc becomes the label's ink and the check the pigment.

Nothing outside the mark moves. Source: `xi-lab-material.css` › Receipts.

The alternative considered and rejected was an underline hairline drawing under the label. It read as decoration, not as proof.

```css
.btn[data-done] .ico::before { content:""; position:absolute; inset:50% auto auto 50%; width:24px; height:24px; margin:-12px 0 0 -12px;
  border-radius:50%; background:var(--seal); opacity:0; transform:scale(.6) }
.btn[data-done="ok"] .ico::before { animation: seal .38s cubic-bezier(.34,1.4,.64,1) forwards }
@keyframes seal { 60% { opacity:1; transform:scale(1.06) } to { opacity:1; transform:none } }
.btn[data-done] .roll-w { display:inline-grid } .btn[data-done] .roll-w > * { grid-area:1/1 }   /* held width */
.btn[data-done] .roll-w > .dup { visibility:hidden }
```

## 2. The hover rectangle

- **What it is:** a flat tone behind the *whole* control, mark and label together. The mark keeps its ink; the rectangle is the change.
- **Never:** a letter shuffle, a twist or a lift on chrome marks.
- **Tune the tone per exposure.** Ink at 5% reads by day and vanishes on near-black. [Lab: `--lp-hover`, `rgba(17,17,17,.05)` by day and white 10% at night.]
- **Pointer only:** put it inside `@media (hover: hover)`, so a tap on a phone leaves nothing behind. `:focus-visible` shows the same rectangle.
- **Shape:** the panel's shape (0 radius in the Lab), with padding by negative margin so the layout doesn't move.

## 3. The expanding strip

- **One segment wide at a time,** so the container's width never changes.
- **The name rises through a mask** once the width has mostly settled (about .16s delay).
- **Size the moving segment with `width`,** not `flex-basis` (ledger ⑳).
- **The active segment carries the accent;** the others are tone. [Lab: "Shift your focus" in `xi-lab-material.css`.]

## 4. Icon state motion

- **Split the icon into parts.** The part that changes moves, and the reference holds.
- **[Lab] The sun-horizon exposure switch:**
  - Going to night, the sun sinks 54px behind the horizon, clipped there, over .62s on `(.55,0,.35,1)`. Its rays scale to .3 and fade (.2–.24s).
  - Going to day, the sun rises on `(.45,0,.2,1)`, and the rays fan out after it (a .26–.3s delay).
  - The two horizon lines never move.
- **Strokes retract and redraw** with `stroke-dasharray` / `stroke-dashoffset` and a ~60ms stagger.
- **Under reduced motion,** the end state is at once: the sun simply up or down.
- **Weights come from one family, by role.** [Lab: Phosphor Thin 20 for bare marks; Light 20 for state marks; Light 16 beside labels; Light 12 inside hairline circles.]

## 5. Springs and velocity gating

- **Damped spring:** `a = −ω²(p − t) − 2ζωv`, sub-stepped at 240 Hz, with ζ = 1 for position (no wobble). Under threshold, snap to target and stop the loop (render-budget §2.3).
- **A hidden follower appears at its target.** It grows in place rather than flying in from where it was last seen.
- **Velocity-gated effects:** an RGB fringe, blur or stretch exists only while moving, with its amount taken from speed. At rest the surface is clean. [Lab: Contact Loupe, `oss-square-lens`.]

## 6. Canvas units: one shell

- **The shell owns** the canvas, DPR fit, pointer (move, down, leave), keyboard, ResizeObserver, theme, font loading and rendering on demand.
- **The unit supplies** only `draw(ctx, dt) → busy` and `key(e)`. Clamp `dt` to 50ms.
- **Keyboard takes over from a resting mouse.** The canvas is focusable and has an `aria-label`.
- **Theme-following units** observe the root's `data-theme` with a MutationObserver. A unit's own light/dark override resets when the global switch moves. [Lab: `hoverShell`, `xi-demos-type-motion.js`.]

## 7. Sound

- **Synthesize** it (oscillators and envelopes), with no samples.
- **Off by default.** An explicit "Sound off / on" toggle creates or resumes the `AudioContext` inside its own click.
- **Master chain:** a compressor on the master, and voices capped (the Lab uses 8).
- **On dispose,** close the context.
- **Where audio is unsupported,** the toggle says so ("No audio here") rather than hiding. [Lab: `oss-xylophone`.]

## 8. Phone

- **The drawer** is `min(320px, 88vw)` over the content.
  - It is closed by default on phones.
  - It closes when an item is chosen or the content is tapped.
  - After its transition it is hidden with `visibility`, so it leaves the tab order.
- **Touch details:**
  - tap boxes of 24px or more, with the accent painted inset;
  - `-webkit-tap-highlight-color: transparent`;
  - keyboard hints hidden on touch;
  - nothing depends on hover.

## 9. Two alternatives (when taste decides)

```
A · <name> — the gesture in one line (what it says) · cost (motion, pixels, code) · risk
B · <name> — …
Recommend: A, because <one sentence against the direction>.
Reduced motion for both: <the end state>.
```

Offer this only when the operator's taste is the deciding input: a receipt style, an icon metaphor, a hover voice. If the operator rejects both, take the reason as a constraint and produce two new options, not a blend. Record the rejected attempt as a dated line where the project keeps its notes.

## 10. Reduced-motion end states

| Pattern | Under reduced motion |
|---|---|
| Receipt | Same words, same seal, at once |
| Hover rectangle | Unchanged; it is a tone, not motion |
| Strip | The width and the name appear at once |
| Icon state | The final pose at once |
| Spring follower | Jumps to target; the effect is shown only at rest, or not at all |
| Scroll-linked | Position mapping may stay, because the user drives it; no smoothing |
| Ambient | Stilled at its most legible frame |

Honour both the OS query and the project's own switch, and rebuild when either changes.
