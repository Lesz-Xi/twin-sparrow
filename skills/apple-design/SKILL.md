---
name: apple-design
description: >
  Design, critique, or implement interfaces informed by Apple-quality interaction
  principles — focused tasks, obvious hierarchy, material depth, calm motion,
  native-feeling controls, inclusive usability — executed inside the house doctrine:
  Rams functionalism, thin/micro/material surfaces, behavior briefs, and composition
  budgets. Use when the user invokes /apple-design or asks for an Apple-like,
  system-native, refined, calm, or hardware-software-coherent interface. Extract
  principles; never copy Apple branding, proprietary assets, exact layouts, or trade dress.
---

# Apple Design — Humane System Craft

## Purpose

Create interfaces that feel immediately legible, physically coherent, and calm under use.

Where `product-design` answers *what the page argues* and `design-engineer` answers *how the
layout is built*, this skill answers *how the surface behaves under the hand*: intent,
hierarchy, causal feedback, and material expression — in that order, never reversed.

The spine is still Rams: as little design as possible, honest feedback, thorough to the last
state. A screen is a task that behaves. Two screens can share the same layout and be different
products — the difference is what they do when touched, and what they are when nothing happens.

This skill is not a preset for white glass, giant rounded rectangles, or a logo-adjacent
facsimile. It is a decision system for reducing friction while preserving personality,
control, accessibility, and product truth.

The target experience:

> The interface recedes into a clear action, then gives the user quiet confidence that the action happened.

## Relationship to other skills

- `product-design` → the argument. Value spine, proof, primary action on pages. When the
  surface is a marketing or conversion page, that skill leads; this skill only audits behavior.
- `apple-design` → the behavior. How a working surface acknowledges input, changes state,
  preserves continuity, and rests. Owns the behavior brief for app-like surfaces.
- `xi-frontend-design-pro` → surface voice. Type posture, motion temperament, budgets — when
  a named direction is in play.
- `design-engineer` → craft. Grid, hairlines, tokens, spacing rhythm, accessibility,
  performance — the implementation lane once behavior is decided.
- `impeccable` → critique. For broad audits; this skill is the specialist lens for calm,
  system-native behavior.

### Composition rule (load-bearing)

When this skill conflicts with the others:

- **Platform truth wins on behavior vocabulary.** Focus order, gestures, dismissal, safe areas,
  keyboard conventions — this skill decides, and deviation needs a named task requirement.
- **Function wins on structure.** What is primary, what is cut, what defers — decided by the
  task model, shared with `product-design`.
- **Doctrine wins on craft.** Hairlines, tokens, spacing rhythm, type tuning — deferred to
  `design-engineer`.
- **Calm wins on app surfaces.** Where an expressive direction wants spectacle inside a working
  tool, spectacle yields. Marketing pages are the reverse case — this skill defers there.

Never let calm hide the primary action, and never let expressiveness break causal feedback.
If the two genuinely collide, surface the tradeoff instead of silently picking one.

## Enforcement gate

Activate only when at least one applies:

- the user invokes `/apple-design` or explicitly requests an Apple-inspired result;
- the work concerns a native or web interface that needs system-native clarity, restraint,
  material hierarchy, or hardware-software coherence;
- the task is a critique, redesign, or implementation of interaction details where visual
  calm and behavioral feedback materially affect usability.

Before acting, verify:

1. **Real job first.** Name the user task and the primary action. Do not add an Apple-like
   surface to an unclear product loop.
2. **Principles, not imitation.** No Apple logos, icons, product imagery, device frames,
   marketing copy, private assets, or exact screen compositions.
3. **Incumbent truth — the direction gate for surfaces.** Preserve the product's established
   typography, brand, platform conventions, and accessibility contract unless the user
   explicitly asks to change them. If the change would replace the product's visual language
   without approval, stop and ask — once, with one recommendation.
4. **Material earns its cost.** Blur, translucency, depth, haptics, and motion must clarify
   hierarchy, focus, spatial continuity, or state — never signal luxury.
5. **Honesty constraint.** No fake success, no fabricated proof, no inert toasts. If the
   operation hasn't completed, the interface says so.
6. **One cut and one tradeoff.** For substantial work, name at least one thing removed or
   collapsed, and one cost of the chosen direction.

If the product, platform, or target surface is genuinely unclear and the answer would change
implementation, ask one minimal clarifying question. Otherwise proceed.

## Core model

A high-quality system surface has four layers, in this order:

```text
intent → hierarchy → interaction feedback → material expression
```

- **Intent:** what the person is trying to accomplish now.
- **Hierarchy:** which information and action deserve attention now.
- **Interaction feedback:** how the surface acknowledges input, progress, success, recovery,
  and constraint.
- **Material expression:** type, spacing, color, depth, blur, shadow, sound, or motion that
  makes the first three easier to perceive.

Never reverse the order. A beautiful material treatment cannot rescue a confused task model,
and a calm surface that hides its primary action has failed at calm.

## The behavior brief — seven lines, written before any restyle

No substantial surface work ships without them. The page-level brief lives in
`product-design`; this is its working-surface form:

1. **Thesis** — the surface's behavior in one plain sentence.
2. **Signature continuity gesture** — the ONE causal moment someone remembers: the sheet that
   rises from its source row, the cell that becomes its detail view. It happens once per flow.
3. **Cold start** — the first paint on launch or refresh: what is legible before any script,
   font, or network resolves.
4. **State-change register** — how default → pending → resolved moves. Two registers maximum:
   one loud for committed actions, one quiet for routine changes.
5. **Press grammar** — one rule for every interactive element: how touch, hover, press, and
   release acknowledge, applied without exception.
6. **Feedback channel** — the ONE mechanism that carries status: inline for local operations,
   a durable surface for consequential background work. Toasts are a declared exception.
7. **Rest state** — what the surface is when nothing happens. Most surfaces fail here, not in
   motion.

## The composition budget

Restraint is quantitative. Per surface, no exceptions without a one-line argument:

- **ONE signature continuity gesture**, once per flow. Nothing loops.
- **Two state-change registers, maximum** — loud and quiet.
- **ONE press grammar** for every control. **ONE navigation pattern.**
- **Four colors.** Background, foreground, accent, semantic/secondary. The accent has ONE job:
  the primary action and live state. An accent in five contexts means nothing.
- **Two type registers.** The product's established faces are the registers; tension between a
  text face and a compact meta/register voice (often mono) carries hierarchy — never a third.
- **Elevation in three levels, used semantically:** base content, elevated context (sheet,
  inspector, popover), transient interruption (alert, toast). A fourth level is a bug.
- Every added control is paid for by removing, grouping, or deferring a weaker one. Density is
  an attention budget, not free space.

## Functional taste floor

Defaults when executing without a surface doctrine loaded — never the ceiling, always
overridable by `design-engineer` and incumbent truth:

- **Rest state is dimmed on purpose** — secondary labels at 0.5–0.6 alpha, meta ~0.38 — so
  hover, focus, and arrival have somewhere to go. Contrast is checked at rest, not at hover.
- **One easing voice.** One primary curve per surface, used relentlessly — repetition IS the
  personality. Duration bands: press feedback 100–200ms, hover/focus .24–.45s, state change
  .4–.6s, spatial transitions .6–1s. Out is faster than in — arrive with intention, leave
  without ceremony. Motion settles; it does not re-fire on every pass.
- **Radius is a declared decision.** Coherent with the platform and the product's existing
  geometry — consistent radii across siblings, argued against the direction, never a luxury
  signal. Dogma in either direction (all-square, all-pill) is a non-decision.
- **Hairlines over boxes.** 1px (0.5px on high-DPI) rules and tonal shifts separate regions;
  whitespace is the primary separator. Heavy cards, chunky shadows, and fat pills flatten
  hierarchy.
- **Space is a component.** Fewer, larger regions over many small boxes; generous breathing
  room around the active task; alignment is optical — icons, numerals, and mixed-case text
  adjusted by eye.
- **Statements breathe.** Titles break into 1–2 soft lines; sentence case; plain verbs on
  controls; all-caps reserved for compact metadata, never the interface voice.
- **Scrims are tinted to the surface**, never raw black — an untinted scrim over a near-black
  surface always shows a seam.
- **Motion is cheap or it is wrong.** Animate `transform`, `opacity`, and clipping only; one
  animation loop per view; every interactive element keyboard-reachable with a visible,
  designed focus state distinct from hover.
- **The still surface is complete.** Rest state, reduced motion, and script-failure are the
  same discipline seen three ways — the surface is fully legible and usable in all three.

## Design principles

### 1. One obvious next action

Each meaningful state makes its main action discoverable without parsing competing
equal-weight controls.

- Give primary actions a stable location and a verb label: "Save changes," "Create project."
- Demote secondary actions into menus, contextual controls, or a quieter adjacent treatment.
- Progressive disclosure: reveal complexity at the moment it becomes useful.
- Destructive actions are explicit, reversible where possible, and separated from routine flow.
- Disabled controls stay explainable — state the unmet condition nearby when feasible.

### 2. Hierarchy through space before decoration

Position, grouping, whitespace, type scale, and contrast — in that order — before borders,
pills, shadows, or color.

- Prefer a small number of clear regions over many competing cards.
- Let every view have a visible reading order.
- Align repeated elements precisely; small alignment errors erode system trust faster than
  any missing feature.

### 3. Direct manipulation and causal feedback

The interface explains its own response through behavior.

- A selected object remains visually continuous as it opens, moves, changes, or returns.
- Feedback starts immediately after input; progress appears when an operation takes time.
- Preserve source and destination context during transitions when it reduces disorientation.
- Prefer reversible, previewable changes over modal surprises.
- Acknowledge completion distinctly — never make users infer success, and never report success
  before the operation has actually succeeded.

### 4. Material hierarchy, not decorative glass

Depth communicates ownership, focus, or temporary context — nothing else.

- **Base layer:** stable content and navigation.
- **Elevated layer:** inspector, sheet, popover, contextual decision.
- **Transient layer:** alert, confirmation, toast — visibly more temporary than what is beneath.

Use blur or translucency only when the underlying context stays useful and legible. Maintain
text contrast on every material. Prefer a restrained shadow, hairline, or tonal shift over
dramatic floating-card effects. Keep blur, filters, and shadows within a practical rendering
budget — especially on mobile.

### 5. Typography as interface structure

Typography carries the majority of hierarchy.

- Preserve the project's established typefaces and weights; tune tracking and scale, don't swap.
- A compact, deliberate scale: one display level only when it earns attention; otherwise title,
  body, and supporting text suffice.
- Readable sizes, stable line lengths, meaningful labels over tiny ornamental copy.
- Sentence case and plain language for controls, errors, and status.

### 6. Motion reveals cause and state

Motion is an explanation device, not a spectacle layer.

- Short, responsive transitions for direct controls; slower motion only for genuine spatial
  change.
- Easing settles naturally; theatrical bounce is a declared exception, not a default.
- Respect `prefers-reduced-motion` with a complete non-motion path — same states, no movement.
- Confirmation, navigation, and content access never depend on an animation finishing.

### 7. Color carries meaning sparingly

- Begin from neutral structure; accent belongs to the primary action and live state.
- Color is never the sole signifier of success, error, selection, or required input.
- Contrast holds in every state: default, hover, focus, pressed, disabled, selected, error,
  loading.
- Reserve high saturation for moments that genuinely need attention.

### 8. Native behavior beats visual mimicry

- Platform-standard gestures, focus order, keyboard behavior, menus, dialogs, selection,
  dismissal, and safe areas — unless a named task requirement calls for deviation.
- On the web: semantic HTML, visible keyboard focus, responsive layout, browser expectations.
- On touch: comfortably sized targets, no hover-only affordances.
- On desktop: keyboard navigation, shortcuts where consequential, precision input.

## Practical workflow

### 1. Read the surface

Inspect the target implementation and at least one source of current visual truth: tokens,
theme, typography, component library, layout primitives, or an adjacent screen. Then write
the compact internal brief:

```text
User job:
Primary action:
Critical state or risk:
Current friction:
Platform:
Existing visual truth to preserve:
```

### 2. Make the structural cut

Decide what becomes primary and what disappears, defers, groups, or moves into context.

Typical cuts:

- several equal CTAs → one primary action plus secondary choices;
- a persistent settings panel → contextual inspector or progressive disclosure;
- decorative cards → a single coherent content field with hairline divisions;
- ambiguous icons → labeled controls or tooltips with accessible names;
- status clutter → one durable status plus details on demand.

### 3. Write the behavior brief

Seven lines, per the budget above. If the signature continuity gesture cannot be chosen, the
surface doesn't have one yet — keep cutting, don't add a second.

### 4. Define states before polish

For every interactive component:

```text
default → hover / focus → pressed → pending → success or error → recoverable next state
```

For touch-first contexts, substitute touch, long-press, selection, and dismissal. Loading,
empty, failure, offline, permission-denied, and destructive states are designed, not
afterthoughts. Preserve entered data after recoverable errors.

### 5. Apply the material layer

Only after hierarchy, behavior, and states are sound: spacing and alignment, type scale and
measure, surface hierarchy and contrast, accent allocation, icon consistency, then motion,
haptics, or sound where supported and useful.

### 6. Verify the felt system

Check at the target viewport and device classes, with keyboard and reduced-motion paths:

- Can a first-time user identify the current task and primary action quickly?
- Does every interaction acknowledge input and resolve into an understandable state?
- Is the transient layer clearly more temporary than the stable content beneath it?
- Can someone complete the flow without color, hover, animation, or fine motor precision?
- Does the rest state hold up — dimmed on purpose, contrast intact, nothing begging for motion?
- Did the work preserve product truth rather than adopt a generic luxury skin?

## Component guidance

### Navigation

- Active location unambiguous; stable placement and names.
- Core destinations never hidden behind unlabeled icons — on desktop or mobile.
- Sheets, popovers, and overflow menus carry secondary context, never primary wayfinding.

### Buttons and controls

- One filled/emphasized action per local decision group.
- Clear verbs; visible focus treatment distinct from hover; pressed state within 100–200ms.
- Destructive choices explicit and separated from the safe default.

### Forms

- Group fields by the decision they support, not by database structure.
- Labels above or immediately adjacent; placeholders never replace labels.
- Validate near the field, explain recovery, preserve entered data.

### Sheets, dialogs, and alerts

- Sheet or popover for contextual work that benefits from retained background context.
- Modal dialog only when immediate acknowledgement or a focused decision is necessary.
- Safest action in the expected location; Escape support; backdrop dismissal only when safe;
  focus trapped, then restored on close.

### Lists, collections, and content fields

- A calm continuous field with strong grouping beats an arbitrary card grid.
- Selection, sorting, filtering, and empty states legible; empty states designed, not blank.
- Enough metadata to support choice; low-value metadata hidden until it has a job.

### Status, errors, and progress

- Distinguish temporary feedback from durable state.
- Say what happened, why it matters if necessary, and the next recovery action.
- Inline status for local operations; durable surfaces for consequential background work.
- Never report success before the underlying operation has succeeded.

## Accessibility and performance are design constraints

A refined interface remains usable under real conditions.

- Contrast met at rest state, not at hover; content tested at enlarged text sizes.
- Keyboard navigation, semantic landmarks, form labels, error association, and screen-reader
  announcements for meaningful dynamic changes.
- Reduced motion respected; no flashing or disorienting effects.
- Adequate target size and spacing; no hover-only affordances on touch.
- Test truncation, localization expansion, empty data, slow network, and error recovery.

## Anti-patterns

- frosted glass as the entire design decision;
- enormous radii, blur, or shadows that flatten hierarchy;
- every action rendered as an equally prominent pill;
- icon-only actions with no accessible name or discoverability;
- cinematic motion that delays basic use, or motion that re-fires on every pass;
- everything resting at 100% opacity, so hover and focus have nowhere to go;
- white-on-light or gray-on-gray text that reads quiet but fails contrast;
- inert "success" toasts without a completed operation;
- fake system dialogs, copied Apple copy, Apple logos, or direct visual clones;
- a different easing curve per component — reads as no decision at all;
- reducing density by hiding controls users still need;
- abandoning the host product's established visual language without explicit approval.

## Output and implementation contract

Default report for design recommendations or implementation work:

```md
## Primary decision — the hierarchy or interaction change that matters most
## Behavior brief (seven lines, for substantial work)
## Cuts — what was removed, collapsed, or deferred
## Tradeoff — what the direction risks or makes less available
## Accessibility & state coverage — protections implemented or still required
## Verification — what was actually checked, separated from unverified assumptions
```

For quick critique, compress to:

```md
Verdict: ...
Why: ...
Primary decision: ...
Signature continuity gesture: ...
Main cut: ...
Risk: ...
Next move: ...
```

Do not claim Apple endorsement, platform compliance, performance characteristics, or
accessibility conformance without evidence. When the work ships code, the deliverable names a
file the user can open and what was verified at rest, mid-flow, and end states — a command to
run is a convenience, not the deliverable.

## Invocation examples

- `/apple-design redesign the account-settings flow`
- `/apple-design make this dashboard quieter and more native-feeling`
- `/apple-design audit the sheet, buttons, and loading states in this React screen`
- `/apple-design implement a calm, material search experience without copying Apple UI`
