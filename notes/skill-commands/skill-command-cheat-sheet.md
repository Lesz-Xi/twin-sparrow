# Skill Command Cheat Sheet

A short one-page reference for the public skill-command surface.

---

## Depth suffixes

Use these as optional suffixes on supported commands:
- `:quick` — lighter / faster pass
- `:strict` — normal disciplined default
- `:max` — heaviest supported route

Examples:
- `/plan:quick ...`
- `/review:strict ...`
- `/audit:max ...`

If you omit the suffix, the command uses its default depth automatically.

---

## Core outcome commands

### `/review[:depth] <subject>`
Use for verdicts, critique, and second-pass judgment.

Good for:
- code review
- API review
- architecture review
- "is this solid?"

Examples:
- `/review inspect this resolver design`
- `/review:max review this refactor plan`

### `/audit[:depth] <subject>`
Use for stricter scrutiny, risks, and failure-mode hunting.

Good for:
- security-sensitive work
- architecture risk review
- invariant checking
- overclaim scanning

Examples:
- `/audit inspect this auth flow`
- `/audit:max deeply audit this sandbox path`

### `/plan[:depth] <subject>`
Use for shaping work before building.

Good for:
- implementation planning
- architecture design
- feature decomposition
- refactor sequencing

Examples:
- `/plan define the command routing flow`
- `/plan:max design the public command architecture`

### `/ship[:depth] <subject>`
Use for direct implementation and forward motion.

Good for:
- building a feature
- fixing a bug
- wiring a code path
- making a concrete change

Examples:
- `/ship wire the new resolver into interactive mode`
- `/ship:quick add autocomplete exposure`

---

## Doctrine-native commands

### `/laminar[:depth] <subject>`
Use for calm, low-turbulence structure.

Good for:
- organizing unclear work
- reducing flailing
- shaping clean routes

Example:
- `/laminar shape this feature before coding`

### `/proof-first[:depth] <subject>`
Use for evidence-first reasoning and claim pressure-testing.

Good for:
- validating design claims
- spec critique
- architecture reasoning

Example:
- `/proof-first validate this routing design`

### `/ship-safe[:depth] <subject>`
Use for implementation with stronger quality/safety pressure.

Good for:
- risky refactors
- multi-file changes
- regression-sensitive work

Example:
- `/ship-safe refactor this dispatch path carefully`

### `/crucible <subject>`
Use for verified implementation pressure.

Good for:
- difficult implementation slices
- verification-heavy work
- refine/verify/promote loops

Example:
- `/crucible harden the nested verification loop`

### `/apple-design[:depth] <subject>`
Use for Ana/iOS surface work that must blend Twin-Sparrow taste, design-engineer production discipline, and SwiftUI API correctness.

Good for:
- Apple-native SwiftUI interface direction
- Liquid Glass concepts when explicitly requested
- high-production mobile surfaces that must preserve provenance, accessibility, and approval control

Example:
- `/apple-design design Ana's approval review surface with Liquid Glass, but preserve source grounding and approval clarity`

---

## Composition

### `/fuse <alias>+<alias>[:depth] <subject>`
Use when one posture is not enough.

Rules:
- exactly two aliases
- public aliases only
- depth goes on the fused alias spec

Valid aliases:
- `review`
- `audit`
- `plan`
- `ship`
- `laminar`
- `proof-first`
- `ship-safe`
- `crucible`
- `apple-design`

Examples:
- `/fuse plan+proof-first define the routing table`
- `/fuse ship-safe+crucible harden the implementation pass`
- `/fuse review+audit assess this architecture`

---

## Route explanation

### `/why-this <command>`
Use to inspect routing instead of executing.

Shows:
- resolved command
- effective depth
- skill sequence
- output style
- nearby better command when relevant

Examples:
- `/why-this ship`
- `/why-this plan:max`
- `/why-this fuse ship-safe+crucible`

---

## Quick selector

If you want...
- **"Is this good?"** → `/review`
- **"What is risky here?"** → `/audit`
- **"Help me shape this first"** → `/plan` or `/laminar`
- **"Prove this claim/design holds"** → `/proof-first`
- **"Build this now"** → `/ship`
- **"Build this carefully"** → `/ship-safe`
- **"Build + verify under pressure"** → `/crucible`
- **"Design/build Apple-native Ana surfaces"** → `/apple-design`
- **"Combine two modes"** → `/fuse`
- **"Explain the route before running"** → `/why-this`

---

## Exact input mini-list

- `/review <subject>`
- `/audit <subject>`
- `/plan <subject>`
- `/ship <subject>`
- `/laminar <subject>`
- `/proof-first <subject>`
- `/ship-safe <subject>`
- `/crucible <subject>`
- `/apple-design <subject>`
- `/fuse plan+proof-first <subject>`
- `/why-this plan:max`

---

## Practical reminder

- bare command = default depth
- add `:quick`, `:strict`, or `:max` when needed
- `/fuse` uses public aliases only
- `/why-this` explains but does not execute
