# TUI Review Case — Small Architecture Decision

**Status:** proposed, source-grounded architecture; not implementation approval or evidence that the review loop works.
**Scope:** one task-scoped review of a generated landing page or other visual artifact inside the Twin-Sparrow TUI.

## Decision

Represent the work as a **versioned `review` artifact in the existing Reviewable Artifact Ledger**, not as a new persistent TUI mode, a second artifact store, or a general design-scoring subsystem.

The review case is the object that connects task intent and reference provenance to one exact candidate, one exact rendered capture, the findings/evaluations for that version, and the operator's disposition. Keep the candidate, render evidence, evaluation, and approval as distinct records; connect them by IDs and digests rather than merging them into a prose transcript.

This is a thin extension, not a claim that the loop already exists. The ledger already supports `review` as a kind, immutable versions, evidence-bearing evaluations, exact-digest approvals, and derived gates. What is missing is a typed design-review payload/factory, capture/evaluation producers, and a task-scoped TUI path that lets a person inspect the linked evidence.

## Map onto existing TUI primitives

| Review-case concern | Existing owner / seam | Proposed use |
|---|---|---|
| Current task and session lineage | `AgentSession` working task reference and `SessionManager` branch | Use the active task/session identity; do not invent a second continuity authority. |
| Candidate code/page | Existing `code_change` version when produced through edits; otherwise a referenced candidate artifact with its own stable ID and digest | Pin the exact candidate version reviewed. A later edit must create or identify a new candidate digest. |
| Review-case history | `ReviewableArtifactLedger` and `reviewable-artifact.event` session custom entries | Use `kind: "review"`, `gateKind: "acceptance"`, and version/evaluation/approval events. The current branch is the restoration boundary. |
| Brief, criteria, reference provenance, rendered capture | Canonical review-case payload plus evidence references | Store source identity and digest, criteria revision, candidate ID/digest, viewport/environment, render SHA-256, and renderer/build provenance. Keep bulky image bytes outside the session event; resolve them through an explicit addressable reference. |
| Hard checks and subjective findings | `ArtifactEvaluation` / `ArtifactCriterionResult` | Separate deterministic functional/accessibility checks from visual/design judgments. Record evaluator identity and relationship; a producer's self-check cannot impersonate an independent review. |
| Operator decision | `ArtifactApproval` bound to the current review-case digest | Approval means acceptance of this exact reviewed case for its stated purpose—not proof of correctness, a general execution grant, or approval of later candidate changes. |
| TUI visibility | Existing Admission Instrument projection; transient, focused UI rather than persistent dashboard | Show one case's status, unresolved criteria, stale judgments, candidate/render identity, and explicit next action. Keep full history/evidence on deliberate inspection. Do not repurpose Plan Aperture as the design-review surface: it owns a plan-specific lifecycle, and its current comment path is only a status preview rather than a durable annotation or submitted revision request. |

The first case payload can be a canonical `application/json` manifest under the current `inline` payload form, with stable ordering and a digest over the normalized manifest. If that proves too opaque or unwieldy in the pilot, add a typed `design_review_case` payload variant. Do not start by expanding the global `ArtifactEvidenceReference` contract unless exact evidence resolution cannot be achieved by the manifest's IDs and hashes.

## Lifecycle

1. **Open:** create a case for one task and record the brief/criteria version plus reference identities and hashes. If no reference is supplied, record that explicitly rather than inventing one.
2. **Pin candidate:** link the candidate's exact artifact ID and digest. Do not infer that a repo edit is a complete or renderable page.
3. **Capture:** attach a rendered capture with viewport, environment, renderer/build identity, and content hash. A screenshot is evidence of pixels in that capture, not proof of responsive quality or functional behavior outside the observed conditions.
4. **Evaluate:** record separate results for deterministic checks and human/independent visual criteria. Each result names its evidence and evaluator relationship; unresolved or unobserved criteria remain unresolved.
5. **Revise:** when the candidate or any criterion-defining case input changes, produce a new case version linked to the new candidate/render. Prior evaluations and approvals remain history but are stale for the new digest.
6. **Accept or return:** record the operator's decision against the exact current case digest. A returned case is not silently treated as a new candidate or as permission to execute further actions.

## Boundaries and failure semantics

- The TUI surface is a projection; the ledger remains the authority for versions and judgments.
- Session custom entries are branch-scoped and do not enter model context by default. Reopening should restore only valid events on the active branch; a missing event or malformed record must not become implicit acceptance.
- The inspected `AgentSession` flow mutates the in-memory ledger before appending its custom event. Therefore this architecture must not claim an atomic ledger/session commit or crash-proof durability. A failed append can leave live state that does not survive reopening; test and handle this before any stronger persistence promise.
- Exact-digest binding limits stale approval reuse, but the existing generic evidence-reference type does not itself validate that external evidence exists or matches a hash. The case manifest needs explicit resolution checks before a gate can treat evidence as addressable.
- A ready acceptance gate means the configured criteria/evidence and required approval are satisfied. It does not make aesthetic judgment objective, certify the page outside the captured environment, or authorize unrelated tools/actions.

## Cut and tradeoff

**Cut:** no new always-on dashboard, universal “premium” score, background critic swarm, autonomous redesign, generic experiment tracker, or new memory authority. No model-specific weakness claim is encoded in the case.

**Tradeoff:** reusing the ledger keeps versioning, stale-judgment behavior, and human authority coherent, but adds structured references and capture overhead; it also inherits the session-append durability caveat. A separate purpose-built store might better suit large image assets later, but today would duplicate lifecycle and approval semantics before the pilot establishes need.

## Pilot gate

Use one real page task and a matched one-shot baseline. Freeze the brief/reference, candidate revision, render conditions, and the criteria before the review pass. Compare:

- setup and review time;
- number and kind of corrections needed;
- whether each accepted correction can be traced to a finding and evidence item;
- functional/accessibility regressions after revision;
- stale or missing-evidence handling; and
- operator burden versus the baseline.

Expand the TUI only if the case makes corrections easier to trace or reduces rework without introducing important regressions whose cost exceeds the review overhead. Until that test is run, this is a plausible architecture, not a demonstrated product improvement.

## Source basis inspected

- `packages/coding-agent/src/core/reviewable-artifacts/types.ts` — existing kinds, payload references, criteria, evaluation, approval, and gate types.
- `packages/coding-agent/src/core/reviewable-artifacts/artifact-ledger.ts` and `artifact-policy.ts` — version/evaluation/approval lifecycle and digest-bound gate derivation.
- `packages/coding-agent/src/core/reviewable-artifacts/persistence.ts` — schema-checked event restoration from session custom entries.
- `packages/coding-agent/src/core/agent-session.ts` — ledger reconstruction, event append, code-artifact capture, and plan-artifact approval seams.
- `packages/coding-agent/src/core/admission/reviewable-artifact-adapter.ts` — bounded Admission Instrument summaries and criterion rows.
- `packages/coding-agent/src/modes/interactive/plan-review-lifecycle.ts` and `components/plan-aperture.ts` — plan-specific lifecycle and current transient review UI.
- `docs/architecture/reviewable-artifact-contract.md` — accepted code-change pilot contract; its own scope is code changes, not design-review effectiveness.
- `docs/architecture/plan-mode-audit-2026-11-01.md` — source-grounded plan-aperture findings, including the comment-path limitation.

This is a documentation-only proposal; no implementation or pilot result is included.
