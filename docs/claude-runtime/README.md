# Claude Runtime Contract Snapshot

**Snapshot date:** 2026-07-14  
**Live source:** `/Users/lesz/.claude/`  
**Snapshot location:** `/Users/lesz/Developer/Twin-Sparrow/docs/claude-runtime/`

---

## What these files are

These Markdown files define the operating contract for Chief’s local Claude runtime.

They are not application source code or ordinary documentation. Together they describe how the runtime should interpret authority, evidence, workflow, focus, tools, memory, delegation, verification, and completion.

This directory is a **separate reference snapshot** of the refactored files. The copies are intentionally independent files, not symlinks.

---

## Files

### `RULES.md` — hard stops

The highest-precedence boundary layer.

It governs:

- authorization and scope
- truth and capability claims
- browser and source grounding
- privacy and secrets
- file, command, git, and data mutation
- verification and completion
- recovery, memory, delegation, and uncertainty

Lower runtime layers cannot override these boundaries.

### `CLAUDE.md` — runtime assembly

The entry point that explains how the runtime files are composed.

It defines:

- precedence
- interpretation of legacy terminology
- global runtime invariants
- operation classification
- representation checks
- the boundary between companion continuity and focus lenses
- the imported runtime graph

### `FLAGS.md` — control contract

The canonical meaning of runtime flags and legacy aliases.

It keeps these controls separate:

- intent
- depth and rationale
- planning and approval
- scope and focus
- evidence and source policy
- safety and validation
- context
- delegation
- memory
- reviewable artifacts
- tools
- workflow
- output

Legacy SuperClaude flags normalize through this file without preserving fictional token, identity, performance, or introspection claims.

### `ORCHESTRATOR.md` — workflow routing

The evidence-bound workflow assembly layer.

It decides:

- whether the task is exploration, decision, execution, or review
- whether work should be direct, staged, or iterative
- what evidence and verification are required
- when delegation is useful and how it must be bounded
- how failures, partial completion, recovery, and rollback are reported

It routes from observable task conditions rather than opaque complexity or confidence scores.

### `PRINCIPLES.md` — operational judgment

The general reasoning and engineering layer used after hard rules and explicit controls are applied.

It provides defaults for:

- epistemic discipline
- task and representation judgment
- architecture and implementation
- error design
- testing and verification
- security and privacy
- performance and observability
- dependencies and human–AI collaboration

The principles guide tradeoffs; they do not replace evidence or project-specific instructions.

### `PERSONAS.md` — bounded focus lenses

A compatibility-preserving replacement for the old competing-personality model.

Legacy `--persona-*` names now select bounded evaluation lenses such as:

- architecture
- interface
- backend and data
- investigation
- security
- explanation
- code quality
- performance
- testing
- operations
- writing

A focus lens changes attention and acceptance criteria. It does not create an identity, authority, tool access, or persistent companion state.

---

## Precedence within this snapshot

The relevant order is:

1. `RULES.md`
2. active command contract — not included in this snapshot
3. `FLAGS.md`
4. `ORCHESTRATOR.md`
5. `PRINCIPLES.md`
6. `PERSONAS.md`
7. current task evidence

`CLAUDE.md` is the assembly root that declares the complete runtime order.

---

## Snapshot boundary

This is not a complete deployable copy of `/Users/lesz/.claude/`.

`CLAUDE.md` also imports these files, which are not included because they have not yet been refactored in this task arc:

- `COMMANDS.md`
- `MODES.md`
- `MCP.md`

Those files still contain legacy SuperClaude language and should be interpreted through the canonical contracts in this snapshot until they are refactored.

---

## Source-of-truth and synchronization policy

- The active runtime files remain under `/Users/lesz/.claude/`.
- This repository directory is a point-in-time snapshot for review, provenance, and future Twin-Sparrow synthesis.
- There is no automatic synchronization in either direction.
- Editing a snapshot file does not change the live Claude runtime.
- Before promoting repository changes back to the live runtime, review the diff and re-run contract validation.

---

## Why this snapshot exists

The snapshot preserves the refactored runtime as a reviewable artifact inside Twin-Sparrow.

It makes three things possible:

1. inspect the runtime contract without depending on mutable home-directory state
2. track how Claude-side operating doctrine evolves alongside Twin-Sparrow
3. selectively synthesize useful primitives into Twin-Sparrow without blindly copying legacy framework machinery

The files are reference material, not automatic Twin-Sparrow product doctrine. Any product adoption should preserve Twin-Sparrow’s own hierarchy, architecture, and evidence requirements.

---

## Provenance and rollback

The live files were refactored from legacy SuperClaude documents on 2026-07-14.

Pre-refactor backups are stored at:

```text
/Users/lesz/.claude/backups/runtime-refactor-20260714-113328/
```

`SHA256SUMS` records the exact contents of this snapshot.
