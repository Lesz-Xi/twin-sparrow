# Skill Command Routing Table

## Purpose

This note makes the skill-command architecture explicit.
It separates:
- public commands
- underlying skill routes
- depth behavior
- structural role in the system

The goal is to prevent redundant new skills while still allowing a richer public command surface.

## Structural roles

### Core primitives
These appear to be the load-bearing reusable skills:

- `expert-engineer`
- `code-quality-skill`
- `oppus-reasoning-contract`
- `japanese-design`
- `youtube-transcript`
- `sequential-thinking`

### Composite bundles
These are internally useful but compositionally overlapping:

- `expert-review`
- `rigorous-audit`
- `architect-review`
- `deep-audit`
- `design-engineer`

### Special-purpose
These do not fit the same redundancy pattern:

- `masa-dual-core-personas`
- `youtube-transcript`
- `swiftui-expert-skill`

## Public command routing

| Public command | Kind | Default route | `:max` behavior | Structural role |
|---|---|---|---|---|
| `/review` | outcome | `expert-review` | stays on same route unless widened later | composite bundle route |
| `/audit` | outcome | `rigorous-audit` | widens to `deep-audit` | composite bundle route |
| `/plan` | outcome | `oppus-reasoning-contract` | widens to `oppus-reasoning-contract + architect-review` | primitive → widened composite |
| `/ship` | outcome | `expert-engineer` | stays on same route initially | core primitive route |
| `/laminar` | doctrine-native | `oppus-reasoning-contract` | same route, lighter simplification-oriented shape by default | core primitive route |
| `/proof-first` | doctrine-native | `oppus-reasoning-contract + rigorous-audit` | same route unless widened later | composite route |
| `/ship-safe` | doctrine-native | `expert-engineer + code-quality-skill` | same route initially | primitive pair route |
| `/crucible` | doctrine-native | preserve existing route | preserve existing route | existing preset route |
| `/japanese-design` | doctrine-native | `japanese-design` | `japanese-design + oppus-reasoning-contract` | visual/design doctrine route |
| `/apple-design` | doctrine-native | `twin-sparrow-taste + design-engineer + swiftui-expert-skill` | adds `oppus-reasoning-contract` | Ana/iOS Apple-native surface route |
| `/clone-site` | command-family | external clone-site orchestration prompt | same prompt with explicit fidelity constraints | thin bridge to `/Users/lesz/Documents/clone-site` |
| `/why-this` | meta | no execution; explain resolved route | same | meta-only |
| `/fuse a+b` | composition | resolve public aliases in listed order | apply depth to whole fused route | composition wrapper |

## `/fuse` rule

`/fuse` composes **public aliases**, not raw internal skill names.

Rules:
- first alias owns primary framing
- later alias adds constraints
- earlier alias wins on overlap unless a harder stop applies
- maximum initial width: 2 aliases

Examples:
- `/fuse review+proof-first`
- `/fuse ship-safe+crucible`
- `/fuse plan+audit:max`

## Depth behavior

### `:quick`
- no route widening
- compact answer shape
- lowest overhead

### `:strict`
- stronger assumption pressure
- usually same route
- default serious mode for reasoning-heavy commands

### `:max`
- maximum rigor for that command family
- may widen route only where explicitly configured

Configured widening:
- `/audit:max` → `deep-audit`
- `/plan:max` → `oppus-reasoning-contract + architect-review`

Not widened initially:
- `/review:max`
- `/ship:max`
- `/laminar:max`
- `/ship-safe:max`

Doctrine-specific widening:
- `/japanese-design:max` → `japanese-design + oppus-reasoning-contract`
- `/apple-design:max` → `twin-sparrow-taste + design-engineer + swiftui-expert-skill + oppus-reasoning-contract`
- `/clone-site:max` → same external orchestration prompt; rigor lives in the clone-site motion/fidelity contract, not in vendoring a new skill

## Redundancy conclusion

The new command system should not introduce new underlying skills for:
- `/review`
- `/audit`
- `/plan`
- `/ship`
- `/laminar`
- `/proof-first`
- `/ship-safe`
- `/japanese-design`
- `/apple-design`
- `/clone-site`
- `/why-this`
- `/fuse`

These are command-layer constructs.
The novelty belongs in:
- naming
- routing
- depth behavior
- explanation
- composition

Not in duplicating the internal skill graph.

## Immediate implementation targets

Create or fill:
- `packages/coding-agent/src/core/skill-command-routes.ts`
- `packages/coding-agent/src/core/skill-command-resolver.ts`

Test files:
- `packages/coding-agent/test/skill-command-parser.test.ts`
- `packages/coding-agent/test/skill-command-resolver.test.ts`
- `packages/coding-agent/test/skill-command-dispatch.test.ts`

## Next judgment point

Once the routing layer exists, observe which public commands are actually used.
Then decide whether some existing composite skills should remain first-class, become internal-only route targets, or be collapsed later.
