# Reviewable Artifact Contract

Status: accepted for the code-change pilot
Scope: `@twin-sparrow/coding-agent`

## Decision

Twin-Sparrow represents consequential output as an immutable, versioned artifact. Evaluations and human approvals are separate append-only records bound to the exact artifact digest. A gate decision is derived from the current version, its criteria, matching evaluations, and matching approvals.

The core contract lives under `src/core/reviewable-artifacts`. Admission Instrument and Plan Aperture consume projections of that contract; they are not sources of artifact truth.

## User-visible transformation

Chief can inspect what was produced, which evidence applies to that exact version, who or what evaluated it, and why execution or acceptance is ready, locked, blocked, or stale.

## Invariants

1. Artifact identity is stable while every content change creates a monotonically increasing version.
2. A version digest is computed from canonical content or a canonical manifest.
3. Evaluations and approvals bind to an exact digest.
4. Old judgments remain historical evidence but become stale when a new digest is current.
5. Approval grants authorization or acceptance; it does not establish technical correctness.
6. Required criteria pass only with addressable evidence.
7. A producer self-check cannot satisfy a criterion that requires independent evaluation.
8. Evaluator relationship is recorded as `self`, `separate_run`, `separate_role`, `deterministic_tool`, `human`, or `external_authority`; it is not compressed into a misleading Boolean.
9. Gate state is derived. Callers cannot persist an arbitrary `verified` gate.
10. The session ledger is append-only and complete. TUI projections may be bounded.
11. Artifact events stay outside active model context unless a compact projection or selected evidence is explicitly rehydrated.
12. Context, delegation, memory, claim proof obligations, artifact evaluation, and approval remain separate domains connected by references.

## Pilot representation

### Code changes

A code artifact payload references the existing session code-mutation entries. Its canonical manifest contains workspace-relative file paths, final content hashes, mutation entry IDs, and the target session node. Raw file bodies are not duplicated.

The initial acceptance policy requires:

- an intact mutation hash chain, evaluated by the deterministic code-state resolver;
- at least one declared deterministic verification command with an addressable tool result;
- no current-version required criterion failure.

A later edit creates a new digest. Tests attached to an older digest cannot satisfy the new version.

### Plans

A settled Plan Aperture body may become a versioned execution artifact. Human approval is recorded against its body digest. Editing the plan produces another version and makes the prior approval stale. Plan approval can satisfy an execution policy without being labeled technical verification.

## Persistence

Each event is stored as a session custom entry with custom type `reviewable-artifact.event` and schema version 1. Session custom entries do not enter LLM context. The ledger is rebuilt by replaying valid events on the active session branch.

Malformed or unknown events are ignored during restoration. Historical session files are not rewritten.

## Legacy admission artifacts

Existing `admission.command_artifacts` snapshots remain readable and operational. They are not promoted into evidence-bearing evaluations. A legacy approval stays an approval; absence of evaluation evidence remains visible as unknown rather than being upgraded to verified.

## Trigger boundary

The code pilot activates only when an implementation, debug, or review task produces successful `edit` or `write` tool results. Read-only analysis and ordinary conversation produce no artifacts.

Verification capture recognizes a deliberately narrow set of test, type-check, and lint commands. An unrecognized or evidence-free status report can be displayed as a report but cannot satisfy the deterministic acceptance criterion.

## Cut

This decision does not add Hydra, CoLink, W&B, benchmark launchers, generic experiment tracking, or universal response evaluation. It does not merge proof obligations, memory, delegation, and artifacts into generic agent state.

## Tradeoffs

- Exact digest binding makes evaluation safer but invalidates prior work after every revision.
- Append-only history increases session storage.
- Independent review and deterministic checks add latency.
- The narrow command recognizer may leave valid checks unresolved until explicitly supported.
- Inline plan payloads are acceptable for the pilot but should move to content-addressed sidecar storage if payload size becomes material.

## Rollback

The new ledger is additive. Disabling production and projection leaves existing admission snapshots and session behavior intact. Stored custom entries are ignored safely by runtimes that do not understand the custom type.
