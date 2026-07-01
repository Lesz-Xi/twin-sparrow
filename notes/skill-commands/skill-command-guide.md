# Skill Command Guide

This note explains the new public skill-command surface: what each command is for, when to use it, how depth works, and exact examples you can paste into the composer.

---

## What these commands are

These commands are a first-class routing layer over the existing skill system.

That means:
- you type the kind of work you want
- the resolver chooses the right underlying skill route
- the system executes that route without requiring you to remember internal skill names

So the public commands are about **intent**, while the underlying skills remain the implementation machinery.

---

## Core idea

Use these commands when you want to say:
- review this
- audit this
- plan this
- ship this
- shape this in a doctrine-native way
- combine two work postures
- inspect why a route resolves the way it does

---

## Depth suffixes

Most commands support these optional depth suffixes:
- `:quick`
- `:strict`
- `:max`

### Meaning

- `:quick` = lighter / faster / narrower pass
- `:strict` = normal disciplined default
- `:max` = heaviest supported route

### Important note

If you omit the suffix, the command uses its default depth automatically.

So these are equivalent when `strict` is the default:
- `/plan define the routing table`
- `/plan:strict define the routing table`

### Exact examples

- `/review:quick inspect this API shape`
- `/audit:strict inspect this auth flow`
- `/plan:max design the command architecture`
- `/ship:quick wire the parser`
- `/ship-safe:max harden this refactor`
- `/apple-design design Ana's approval surface with Liquid Glass and clear provenance`

---

## Public aliases

These are the public aliases currently supported by the routing layer:

### Outcome commands
- `review`
- `audit`
- `plan`
- `ship`

### Doctrine-native commands
- `laminar`
- `proof-first`
- `ship-safe`
- `crucible`
- `apple-design`

These public aliases matter because `/fuse` only accepts **public aliases**, not raw internal skill names.

---

## Command reference

## `/review[:depth] <subject>`

### What it is for
Use this when you want a practical verdict or second-pass judgment.

### Best use cases
- code review
- API review
- architecture review
- spec review
- "is this solid?"
- "what is weak here?"

### Good prompts
- `/review inspect this resolver design`
- `/review:quick review this CLI command shape`
- `/review:max review this multi-file refactor plan`

### When to prefer it
Choose `/review` when you want judgment more than implementation.

---

## `/audit[:depth] <subject>`

### What it is for
Use this when you want stricter scrutiny, failure-mode hunting, or higher-rigor checking.

### Best use cases
- security-sensitive changes
- architecture risk review
- invariant checking
- overclaim scanning
- production-critical paths
- "what could break here?"

### Good prompts
- `/audit inspect this auth/session boundary`
- `/audit:quick scan this command parser for edge-case risk`
- `/audit:max deeply audit this sandbox promotion flow`

### When to prefer it
Choose `/audit` when missing a problem would be costly.

---

## `/plan[:depth] <subject>`

### What it is for
Use this when you want to shape the work before building it.

### Best use cases
- implementation planning
- architecture shaping
- sequencing a refactor
- designing APIs
- decomposing a complex change
- making a feature buildable

### Good prompts
- `/plan define the interactive skill-command dispatch flow`
- `/plan:quick sketch the next steps for slash-command help exposure`
- `/plan:max design a doctrine-symmetric routing architecture`

### When to prefer it
Choose `/plan` when the work is still ambiguous and needs structure first.

---

## `/ship[:depth] <subject>`

### What it is for
Use this when the shape is clear enough and you want execution.

### Best use cases
- implement a feature
- fix a bug
- refactor a module
- wire a command path
- make a concrete code change

### Good prompts
- `/ship wire the new skill-command resolver into interactive mode`
- `/ship:quick add autocomplete exposure for the new commands`
- `/ship:max finish the command integration pass`

### When to prefer it
Choose `/ship` when you want momentum and actual changes, not mainly analysis.

---

## `/laminar[:depth] <subject>`

### What it is for
Use this when you want calm, low-turbulence structure.

### Best use cases
- organizing an unclear task
- shaping a cleaner route before coding
- reducing noise and flailing
- early-stage design framing
- smooth decomposition

### Good prompts
- `/laminar shape the command surface before implementation`
- `/laminar:quick organize this feature into clean layers`
- `/laminar:max structure this refactor so it stays low-chaos`

### When to prefer it
Choose `/laminar` when you want coherence and flow before force.

---

## `/proof-first[:depth] <subject>`

### What it is for
Use this when reasoning discipline and evidence need to lead.

### Best use cases
- validating a design claim
- first-principles architecture review
- testing whether assumptions really hold
- spec pressure-testing
- evidence-first critique

### Good prompts
- `/proof-first validate this command-routing design`
- `/proof-first:strict pressure-test this spec before implementation`
- `/proof-first:max test whether this architecture claim actually holds`

### When to prefer it
Choose `/proof-first` when you do not want hand-wavy confidence.

---

## `/ship-safe[:depth] <subject>`

### What it is for
Use this when you want implementation, but under stronger quality and safety pressure.

### Best use cases
- regression-sensitive refactors
- multi-file code changes
- risky implementation work
- hardening before shipping
- maintainability-sensitive changes

### Good prompts
- `/ship-safe refactor this dispatch path without breaking semantics`
- `/ship-safe:quick implement this fix with guardrails`
- `/ship-safe:max harden this multi-file runtime change`

### When to prefer it
Choose `/ship-safe` when plain `/ship` feels too loose.

---

## `/crucible <subject>`

### What it is for
Use this for a verified implementation pass with stronger execution pressure.

### Best use cases
- difficult implementation slices
- verification-heavy work
- situations where build + verify matters more than just coding quickly
- sandboxed refinement loops

### Good prompts
- `/crucible harden the nested verification loop`
- `/crucible implement the fix and verify it under npm run check`
- `/crucible repair this execution path and prove it holds`

### Important note
Direct `/crucible ...` preserves its existing native behavior.
It is not flattened into ordinary prompt expansion.

---

## `/apple-design[:depth] <subject>`

### What it is for
Use this for Ana/iOS surface work that needs Twin-Sparrow product taste, design-engineer production discipline, and SwiftUI API correctness in one route.

### Best use cases
- Apple-native SwiftUI interface direction
- Liquid Glass concepts when Chief explicitly asks for that visual direction
- high-production mobile surfaces where beauty must preserve provenance, accessibility, and approval control
- Ana review loops: command capture, context/source presentation, synthesis preview, task ledger, approval review, result

### Good prompts
- `/apple-design design Ana's approval review surface with Liquid Glass, but keep source grounding visible`
- `/apple-design:quick critique this SwiftUI surface before implementation`
- `/apple-design:max plan the Ana command-to-approval interface with proof-first constraints`

### When to prefer it
Choose `/apple-design` when the work is not merely SwiftUI correctness and not merely taste direction: it needs the blend.

---

## `/fuse <alias>+<alias>[:depth] <subject>`

### What it is for
Use this when one posture is not enough and you want deliberate composition.

### Rules
- `/fuse` accepts exactly **two** public aliases
- it accepts **public aliases only**
- do **not** use raw internal skill names
- the depth suffix goes on the fused alias spec

### Valid examples
- `/fuse plan+proof-first define the routing table`
- `/fuse ship-safe+crucible harden the verification path`
- `/fuse review+audit assess this architecture`
- `/fuse plan+ship-safe:max map and implement the command flow`
- `/fuse laminar+plan:quick structure this change cleanly`

### Best use cases
- combine planning with critique
- combine shipping with safety
- combine doctrine posture with execution pressure
- make mixed intent explicit instead of ad hoc

### When to prefer it
Choose `/fuse` when your real need is hybrid.

---

## `/why-this <command>`

### What it is for
Use this when you want to inspect routing instead of execute it.

### What it tells you
- the resolved command
- the effective depth
- the route type
- the output style
- the underlying skill sequence
- a nearby recommended command when relevant

### Good examples
- `/why-this review`
- `/why-this audit:max`
- `/why-this plan:quick`
- `/why-this fuse ship-safe+crucible`
- `/why-this fuse plan+proof-first:max`

### Best use cases
- learning the command system
- sanity-checking a route before running it
- comparing nearby commands
- inspecting why the resolver chose a specific path

### Important note
`/why-this` explains. It does not execute the task.

---

## Exact input cheat sheet

## Outcome commands
- `/review <subject>`
- `/review:quick <subject>`
- `/review:strict <subject>`
- `/review:max <subject>`

- `/audit <subject>`
- `/audit:quick <subject>`
- `/audit:strict <subject>`
- `/audit:max <subject>`

- `/plan <subject>`
- `/plan:quick <subject>`
- `/plan:strict <subject>`
- `/plan:max <subject>`

- `/ship <subject>`
- `/ship:quick <subject>`
- `/ship:strict <subject>`
- `/ship:max <subject>`

## Doctrine-native commands
- `/laminar <subject>`
- `/laminar:quick <subject>`
- `/laminar:strict <subject>`
- `/laminar:max <subject>`

- `/proof-first <subject>`
- `/proof-first:quick <subject>`
- `/proof-first:strict <subject>`
- `/proof-first:max <subject>`

- `/ship-safe <subject>`
- `/ship-safe:quick <subject>`
- `/ship-safe:strict <subject>`
- `/ship-safe:max <subject>`

- `/crucible <subject>`

- `/apple-design <subject>`
- `/apple-design:quick <subject>`
- `/apple-design:strict <subject>`
- `/apple-design:max <subject>`

## Composition
- `/fuse plan+proof-first <subject>`
- `/fuse plan+proof-first:quick <subject>`
- `/fuse ship-safe+crucible <subject>`
- `/fuse ship-safe+crucible:max <subject>`
- `/fuse review+audit <subject>`

## Route explanation
- `/why-this review`
- `/why-this review:max`
- `/why-this plan`
- `/why-this plan:max`
- `/why-this fuse plan+proof-first`
- `/why-this fuse ship-safe+crucible:max`

---

## Simple command selection guide

If your question is basically...

### "Is this good?"
Use:
- `/review`

### "What is risky or broken here?"
Use:
- `/audit`

### "Help me shape this before building"
Use:
- `/plan`
- `/laminar`

### "Test whether this claim/design really holds"
Use:
- `/proof-first`

### "Implement this now"
Use:
- `/ship`

### "Implement this, but carefully"
Use:
- `/ship-safe`

### "Implement this under heavy verify/refine pressure"
Use:
- `/crucible`

### "Design/build an Apple-native Ana surface"
Use:
- `/apple-design`

### "I need a hybrid mode"
Use:
- `/fuse`

### "Explain which route I should use"
Use:
- `/why-this`

---

## Practical examples from real workflow

### Planning a feature
- `/plan add doctrine-native slash commands to the interactive surface`
- `/plan:max design the routing architecture for public command aliases`

### Reviewing a proposal
- `/review inspect this public command model`
- `/proof-first validate whether this routing logic is actually coherent`

### Auditing risk
- `/audit check this extension command collision logic` 
- `/audit:max deeply inspect this sandbox promotion flow`

### Shipping implementation
- `/ship wire the skill-command resolver into interactive dispatch`
- `/ship-safe harden the runtime command semantics`

### Crucible-driven execution
- `/crucible fix the verification loop and confirm it passes npm run check`

### Apple-native Ana surface work
- `/apple-design design the Ana approval review surface as a high-production SwiftUI instrument`
- `/apple-design:max plan the Liquid Glass command-capture flow with source-grounding and approval-control constraints`

### Fused routes
- `/fuse plan+proof-first define the command-routing table`
- `/fuse ship-safe+crucible harden the implementation pass`
- `/fuse review+audit assess this auth/session boundary`

### Route inspection
- `/why-this ship`
- `/why-this plan:max`
- `/why-this fuse ship-safe+crucible`

---

## Final summary

The point of this command layer is simple:

- public commands express the kind of work you want
- the resolver translates that into the right underlying skill route
- doctrine-native commands stay visible and first-class
- composition is explicit through `/fuse`
- transparency is available through `/why-this`

So instead of remembering internal machine parts, you can ask directly for the mode of thinking or execution you want.
