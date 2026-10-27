---
name: design-engineer
version: 2.0.0
description: >
  Composite design-engineering skill pairing a minimal, thin/micro, material UI/UX layout doctrine with expert-engineer implementation discipline — for layout architecture, component design, design-system frontend work, accessibility, performance, and production implementation.
---

# Design Engineer

This composite owns substantive frontend engineering and construction under an approved direction. Load the relevant `expert-engineer` sections when engineering depth is needed; do not automatically replay its full role catalog. See the [shared craft contract](../_craft/craft-contract.md) for the one working brief and decision owners.

*v2.0 — 2026-10-01: scoped layout doctrine, conditional engineering loads and direct task delivery.*

**Layout makes relationships legible.** Grid, hierarchy, spacing and surface matter, but type, imagery, material behavior and authored perception are not automatically decoration. The minimal, thin/micro, material doctrine below is an available direction-specific baseline, not permission to overwrite an approved bold, editorial, botanical, spatial or system-native language.

## Activation Boundary

Use this composite only when the task actually requires layout architecture, component design, or design-system-level frontend work.

Do **not** invoke this composite for minor polish that merely wires existing UI to existing tokens, CSS variables, labels, copy, foreground/background values, or other already-established visual rules. In those cases, skip the doctrine and execute directly as a small engineering change.

Examples that stay outside this skill:

- "make workspace/operator/engine follow Main View Foreground"
- "small token plumbing polish"
- "replace accent color with existing foreground token"
- "minor label color fix"

## Enforcement gate

1. Confirm the substantive layout/component/design-system scope above. Routine fixes bypass this composite.
2. Reuse approved function, direction and brief. A missing new aesthetic goes to the direction owner; do not choose a minimal skin by default.
3. Announce activation naturally. Load applicable engineering source before relying on its contract; if a required source is missing, name the dependent gap rather than invent it.
4. Apply relevant workflow layers to the task, with a brief result and evidence. No forced acknowledgement string, full-stack recitation or second brief before useful execution.
5. State the tradeoff and verification boundary. Accessibility, semantic controls, error recovery and resource ownership remain mandatory even when surface style changes.

---

## Layout Doctrine

Five commitments for the minimal/material baseline. Use them when that language is selected; otherwise retain general legibility, ownership and accessibility discipline while executing the approved direction. Thin visual treatment never means a substandard hit target, unreadable metadata or low-contrast rest state.

### 1. Minimal — remove before adding

- Every element earns its place by what the user understands or does because of it. Anything else goes.
- One idea per view; one dominant focal element per view.
- Prefer fewer, larger regions over many small boxes. Nesting depth is a cost.
- When a section feels empty, first ask whether it should exist — not what to add to it.

### 2. Thin / micro — precision at small scale

- Hairline rules: 1px (or 0.5px on high-DPI) borders and dividers instead of heavy containers.
- Role-based type scale; small metadata only when it remains readable. Expressive display and sustained prose get their own measures. Do not add eyebrows merely to fill a template or conflict with the selected review playbook.
- Generous whitespace is the separator — not boxes, not backgrounds, not borders.
- Compact visual controls with adequate hit areas and focus clearance. Card/shadow/radius choices follow the approved language, not an automatic prohibition on other directions.
- Detail quality is the differentiator: optical alignment over mathematical, consistent radii, exact spacing.

### 3. Material — surface over outline

- Surfaces are defined by subtle elevation and tonal separation, not border-heavy scaffolding.
- Layering uses translucency and blur where the platform supports it; backgrounds stay quiet.
- Supported themes use semantic tokens and receive parity checks. Do not invent an unrequested second theme; preserve the project's declared theme contract.
- Elevation is semantic: it signals interactivity and layering, never decoration.

### 4. Cutting edge / modern — use the platform

- Fluid type and spacing via `clamp()`; layout responds to its container (container queries) before its viewport.
- Design tokens as CSS custom properties; theming is a token swap, not a restyle.
- Modern selectors and patterns (`:has()`, scroll-driven animations, view transitions) where they simplify the code — with graceful degradation.
- Respect `prefers-reduced-motion` and `prefers-color-scheme` as constraints, not afterthoughts.
- Interaction feedback is crisp and system-native in feel: fast, short-eased, reversible.

### 5. Layout grammar — the discipline underneath

- Strict grid: a small number of columns, consistent gutters, no element floating off-grid without a reason.
- Spacing scale on a 4/8pt base; exceptions must be named, not improvised.
- Baseline rhythm for text-dense regions.
- Hierarchy through scale, weight, and position — in that order — before color.
- Alignment is optical: icons, numerals, and mixed-case text are adjusted by eye, not just by math.

---

## Combined Workflow

Apply the relevant layers in this order, carrying forward approved choices rather than re-deriving them. Static HTML does not need invented React state or TypeScript props:

1. **Layout Direction** (Layout Doctrine) — Grid, hierarchy, spacing rhythm, focal element, surface strategy for the task
2. **Component Architecture** (expert-engineer Full-Stack) — State ownership, data-fetching boundaries, layer separation
3. **Styling System** (Layout Doctrine) — Tokens: type scale, spacing scale, hairline rules, elevation levels, color semantics, motion/transition patterns
4. **Type Safety** (expert-engineer TypeScript) — Props interfaces, discriminated unions for component states, eliminate implicit types
5. **Accessibility** (doctrine + expert-engineer) — Semantic HTML, keyboard navigation, focus management, ARIA where needed
6. **Performance** (expert-engineer Full-Stack) — Render optimization, data fetching strategy, bundle impact
7. **Error States** (doctrine + expert-engineer) — Loading skeletons, error boundaries, empty states, retry flows — all designed, not just coded

## Output Format

Use only applicable sections; for a small review a compact verdict with evidence is sufficient.

```
## Layout Direction
- Grid & hierarchy: [columns, regions, focal element, spacing rhythm]
- Surface strategy: [elevation, tonal separation, theme tokens]
- Doctrine rationale: [which doctrine commitments drive the choices]
- Visual changes: [what changes in layout, typography, color, spacing, interaction]

## Component Architecture
- State model: [what state lives where]
- Data flow: [how data moves through components]
- Interfaces: [key TypeScript types]

## Implementation Steps
1.
2.
3.

## Tradeoffs
| Decision | Option A | Option B | Rationale |
```

## When to Use

- Designing or building new screens, views, and UI components
- Restructuring layouts: grid systems, hierarchy, spacing, and surface strategy
- Design-system and component-library development in the minimal/material idiom
- Design-to-code handoff where layout fidelity matters
- Frontend architecture that must be both visually precise and maintainable
- **Synthesis / blend work:** implementation lane after the synthesis contract exists. Do not start layout/engineering while direction, brief, provenance, and cut list are missing.
