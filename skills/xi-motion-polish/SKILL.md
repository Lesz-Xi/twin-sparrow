---
name: xi-motion-polish
version: 1.0.0
description: "XI Motion Polish (v1.0): finish an existing XI surface that works but feels off — phone stutter, a missing or invisible hover, no receipt after an action, icon state motion, WebGL or canvas cost. One measured, truthful fix in the house voice, proved in a real browser. Use for @xi-motion-polish, “feels off”, “stutters on my phone”, “add a copied state”, “make this transition feel finished”. Not for new direction, new scroll shells, or general visual critique (Impeccable)."
---

# XI Motion Polish (v1.0)

*v1.0, 2026-10-18. Distilled from the XI Lab's polish rounds:*
- *receipts and the Seal;*
- *the hover rectangle;*
- *the sun-horizon switch;*
- *Viscose on a phone;*
- *the Text Lens;*
- *eight concept-only reconstructions.*

*Ownership is shared through the [shared craft contract](../_craft/craft-contract.md).*

A finished surface doesn't have more motion. Every motion on it says something true, nothing moves that shouldn't, and the rest state is complete. This skill turns "it feels off" into one measured, truthful fix in the house voice.

## 1. Gate

**It fires** when an existing surface works (a Lab unit, Lab chrome, an XI landing) and the operator names a feel:
- stutter, or "not smooth on my phone";
- a hover that is missing, sticks on touch or vanishes at night;
- no sign that an action worked;
- an icon that should move between states;
- a label that won't change;
- neighbours that jump;
- WebGL or canvas cost.

**It doesn't fire for:**

| Request | Goes to |
|---|---|
| New direction or palette | `xi-frontend-design-pro` §0 |
| A new scroll shell or section system | [xi-base-motion-system](../xi-base-motion-system/SKILL.md) |
| Admitting a 3D scene | `xi-three-system` §0 |
| Layout, copy or general visual critique | Impeccable |

When Impeccable is also loaded, it inspects and this skill owns the motion, feedback and render cost of the fix. Impeccable's one-corrective-batch limit binds both.

**Narrow fixes stay narrow.** A token, a duration or a selector: change it, prove it, with no ceremony.

## 2. Inherit, don't re-ask

Read what is already decided:
- the direction and the exposures;
- the scroller, frame and input owners;
- the delivery route;
- the project's reduced-motion switch;
- the existing tokens and icon family.

A polish pass never installs a second scroller, ticker, smoother, palette or icon family. Approved decisions stay settled.

## 3. The loop

1. **Observe.** Check both exposures, at 1440×900 and at 390×664 with touch (or on the device in hand). Look at rest, in motion and under reduced motion. When a phone "feels off", take a frame reading before guessing ([render-budget](references/render-budget.md) §3).
2. **Name one thing.** It is either the *limiting factor* (main thread, layout, GPU fill, multisampling, pixels, frame count, network) or the *gesture's meaning* (§5). If you can't name it, you aren't ready to change code.
3. **Choose the cheapest mechanism:** CSS, then GSAP, then canvas, then WebGL. Change technology only for a measured bottleneck that the new technology addresses.
4. **Offer two alternatives only when taste decides.** Give each one a name, the gesture it makes, its cost and your recommendation, then let the operator choose ([finish-grammar](references/finish-grammar.md) §9). A mechanical fix gets no menu.
5. **Make one corrective batch.** Fix the named thing and its direct consequences, with no adjacent restyling.
6. **Prove it** (§7).
7. **Leave a note where the project keeps them.** In the Lab that is `DESIGN.md`, `AGENTS.md` or the unit's notes, and a replaced attempt gets a dated retirement line.

## 4. Routing: symptom → first suspect → owner

| Symptom | First suspect | Owner | Proof [Lab] |
|---|---|---|---|
| Scrolling stutters on a phone over a shader | MSAA on an analytic-AA shader; DPR; rendering every frame | [render-budget](references/render-budget.md) §2 | `oss-viscose` with `&frames` |
| A reveal fires late, or never | a forgotten `scroller`; a stale refresh; a zoomed ancestor | base-motion §1, ledger ③ ④ ⑯ | `base-systems` fail variant |
| The hover is invisible at night or sticks on touch | 5% tone on near-black; no `(hover: hover)` gate | finish-grammar §2, ledger ⑲ | title-bar marks |
| An action gives no sign it worked | no truthful receipt | finish-grammar §1 | Copy contract, Export unit |
| A label never changes after a click | a scramble host owns the text | ledger ⑨ | — |
| Neighbours jump when a label changes | width not held | finish-grammar §1 | title bar |
| An icon swaps abruptly between states | whole-icon crossfade | finish-grammar §4 | theme switch |
| An expanding segment misbehaves in Safari | `flex-basis` | ledger ⑳ | Shift your focus strip |
| Split text reads twice, or not at all | `aria: 'auto'` naming a `p` or `div` (naming not allowed there) | base-motion §2.2 | `reveal-01` |
| WebGL goes blank or falls back after a while | context loss; a GLSL reserved word; a late texture | `xi-three-system` T1 | — |
| Lighthouse mobile is poor | unmeasured resource hints; eager heavy groups | render-budget §5 | lazy manifest |
| Chrome jiggles; a mark twists or shuffles | motion without meaning | §5: cut it | — |

Lab deep links take the form `XI Pro Motion Lab.dc.html?collection=<id>&unit=<id>`. Values marked [Lab] are local proofs, not law.

## 5. Gesture meanings

Motion is allowed to say these things, and only these:

- **A receipt** says *it finished*. It appears only after the operation resolves; a failure says "failed".
- **Hover** says *this is available*: a flat tone behind the whole control, while the mark itself holds still.
- **A state icon** says *what changed*. The part that changes moves, and the reference holds: the sun sets behind a horizon that never moves.
- **Focus** says *you are here*, drawn in ink, never in the accent pigment.
- **Scroll-linked motion** says *you are moving through this*. It is position-driven and reversible, with no duration.
- **Ambient motion** says *this is alive*. Admit it only with a stated purpose: it stops offscreen, and reduced motion stills it.

Motion that says nothing true is cut. The chrome stays still, and the stage moves.

## 6. The house finish voice

This is the method; values marked [Lab] are local.

- **Quiet.** Tone and hairlines rather than cards, shadows or glass. One pigment as an accent, never a fill, with at most one dated exception. [Lab: domain pigments; the Zug palette.]
- **Still chrome.** No letter shuffles, twists or bounces on controls.
  - Colour changes take about .3s on a soft out-curve.
  - Structural moves follow one declared in-out curve.
  - Text rises on one declared out-curve.
  - [Lab: `cubic-bezier(0,0,.13,.99)` · `(.7,0,.16,1)` · `(.3,.9,.1,1)`.]
- **Exits are faster than entrances.** A receipt settles with one small overshoot, never a bounce loop.
- **Two exposures only.** Every tone is tuned per exposure and checked on both.
- **Sentence case.** Labels are 11px or larger, tap targets 24px or larger, and icons come from one family with weights by role. [Lab: Phosphor Thin for bare marks, Light for state marks.]
- **Complete states.** The rest state is complete, reduced motion shows the same end state at once, and if JS fails everything is still visible.

## 7. Proof contract

- **Real browser.** Both exposures, at desktop size and phone width with touch emulation (or the device). Drive the gesture and read the screenshots; never judge motion from a screenshot alone.
- **Zero page errors and zero GSAP console warnings,** at mount and during the gesture.
- **Reduced motion.** Through both the OS query and the project's switch, the end state is the same and nothing is hidden.
- **Keyboard and touch.** Every changed control is reachable with visible focus; nothing sticks in hover on touch.
- **Performance claims** need before/after numbers under the same load:
  - frame-meter median, p95 and late frames, taken *during* the interaction;
  - GPU time under sustained load.

  rAF cadence is not draw cost.
- **The project's own gates** (Lab: `npm run check:lab`, plus `npm run manifest` after editing an on-demand file).
- **Never claim a check you didn't run.** Name what wasn't verified, for example the operator's phone.

## 8. References

- [references/render-budget.md](references/render-budget.md): why it's slow, how to measure it, and the four levers.
- [references/finish-grammar.md](references/finish-grammar.md):
  - receipts and the Seal;
  - the hover rectangle;
  - the expanding strip;
  - icon state motion;
  - springs;
  - sound;
  - the phone drawer;
  - the two-alternative format.
- [xi-base-motion-system](../xi-base-motion-system/SKILL.md): the §6 ledger (the only pitfall ledger), System D label-roll, and the [GSAP 3.13 toolkit](../xi-base-motion-system/references/gsap-3.13.md).
- `xi-three-system` T1: whether a WebGL surface starts and stops correctly.

## 9. Probe prompts

| Prompt | A good answer contains |
|---|---|
| "Viscose isn't smooth when I scroll on my phone." | A frame reading first; then MSAA off for the analytic-AA shader, DPR, render on demand; numbers before and after; no technology change. |
| "When I click Export, add a cool animation that shows it was copied." | A receipt shown only after the operation resolves, with ok/fail; held width; a polite live region; the reduced-motion end state; two alternatives (e.g. Seal vs roll) with a recommendation. |
| "The theme icon should animate between light and dark." | The mover moves and the reference holds; split SVG parts; one curve; a reduced-motion end state; checked on both exposures. |
| "This hover is fine by day but gone at night." | A per-exposure tone token; a `(hover: hover)` gate; `:focus-visible` parity; both themes checked. |
| "Port this component; it uses 100vh and window scroll." | `cqh`/`cqw`, `scroller`, a ResizeObserver, an idempotent initializer (base-motion's porting rules). |
| Near miss: "Critique this landing's layout and copy." | Not this skill; Impeccable. |
| Near miss: "Give this site a new direction." | Not this skill; frontend-pro's direction gate. |
