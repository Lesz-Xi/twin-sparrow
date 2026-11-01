# Companion routing repair + contextual Auto — structured patch plan

**Date:** 2026-11-01

**Status:** approved by Chief on 2026-11-01; implemented in the main TUI source and published into the installed runtime. The exact task-only candidate passes 1,048 tests; the composed and installed routing/Plan runtime suites each pass 275 tests. See [main integration and activation boundaries](../patches/companion-routing-v2-main-integration.md). The earlier [pre-commit audit](../patches/companion-routing-v2-precommit-audit.md) is historical; its frame blocker was a host-fixture environment leak, now explicitly isolated without snapshot changes. No automatic default-branch merge or independent approval is claimed.

**Predecessor:** [source-grounded routing audit](companion-routing-audit-2026-11-01.md).

**Supersedes:** only the routing/focus-policy details explicitly approved from this proposal. Preserve the prior plan's D1 shared header, D2 conditional witness and D3 human-confirmed manual mode changes.

## Approved decision

**Product soul:** Chief can choose how to work, or explicitly delegate that choice to Auto, without a stray word, an injected skill or a queued message changing who is answering an already-started response.

**Recommendation:** separate three concepts:

1. **Selected focus policy:** a deliberate manual mode, or Auto.
2. **Effective work mode:** curious, reading, craft, ship or review for this consumed turn.
3. **Turn relation:** lead/witness or an explicitly requested shared response, derived once from authoritative inputs and frozen for the response.

**Primary cut:** stop treating manually selected focus as a low-priority hint competing with task keywords. Remove arbitrary skill/template prose from routing authority. Do not introduce a new personality, a sixth work doctrine called Auto, a second mandatory model call, or an agent-state mega-object.

**Tradeoff:** manual selection becomes stronger and less opportunistically adaptive; Auto requires explicit state, migration and evaluation. Conservative Auto will sometimes keep the prior posture rather than correctly infer a subtle change. That is preferable to an unexplained confident switch, but must remain visible and correctable.

### Product behavior

| Selected policy | Ordinary behavior |
|---|---|
| Curious | Solaris-led inquiry; local edits can be completed without changing posture. |
| Reading | Solaris-led source work; source/interpretation separation remains binding. |
| Craft | Solaris-led shaping/convergence; Atoman's witness checks the next verifiable move. |
| Ship | Atoman-led implementation/execution, within the separate approval/autonomy boundary. |
| Review | Atoman-led judgment and findings; does not imply permission to fix them. |
| Auto | Infer one of the five work modes from current authored intent and bounded trustworthy context; preserve continuity on weak evidence. |

**Manual modes are not absolute persona locks:** an affirmative explicit companion/shared request, genuine current distress, or genuine urgency can produce a recorded turn-level exception. Merely saying “fix,” “check,” “now,” or quoting an imperative cannot. The selected manual mode itself remains unchanged until Chief changes it.

## Approved-history boundary

The previous contract says focus leads ambiguous turns; this proposal intentionally strengthens it. Do not call that change a restoration of a hard lock that did not exist.

D3 currently requires proposing and confirming mode changes. **Auto is the explicit opt-in exception:** selecting Auto delegates effective-mode selection, not selection-policy changes. While Auto is selected, the effective mode may change at a consumed-turn boundary without asking every time; the footer and decision record disclose the result. Selecting a manual mode exits that delegation immediately for the next consumed turn.

Keep the current default/migration behavior initially. Do not silently turn existing Ship/Curious/etc. users into Auto users. A new-install Auto default is a separate product decision after qualification.

## Required invariants

1. **Authorship:** explicit companion control comes from Chief's affirmative current authored request or typed UI/command control event, never from skill bodies, templates, quoted sources, tools, assistant text or reconstructed memories.
2. **Atomic consumption:** enqueueing input cannot change the companion of a request in flight.
3. **Identity:** each consumed intent has one immutable routing decision ID. All provider requests continuing it without new user intent reuse it; a provider request ID is distinct from this decision ID.
4. **Agreement:** system relation, message stamp, extension getter, task-memory orientation, continuity packet and visible header reference the same decision. Prompt generation never sees a newer global decision than its message stamp.
5. **Manual control:** a manual focus revision is a new posture boundary, not weak text evidence. Old arc continuity cannot defeat the newly selected posture on “Yes.”
6. **Continuity:** with no new selection/explicit override/strong boundary, thanks, wrap-up, weak follow-ups, retries and compaction preserve the active arc's relation.
7. **Non-escalation:** Focus Auto cannot grant tool permissions, paid spend, external calls, approval, implementation authorization, commits, deployment or increased autonomy.
8. **Recovery:** resume/fork/branch/compaction recover session/branch-local routing state where recorded; legacy gaps remain explicitly inferred, never backfilled as historical certainty.
9. **Shared response:** `/twin` remains explicit. Shared is a relation variant, not what ambiguous input silently becomes.
10. **Failure conservatism:** malformed inference, unavailable doctrine or weak contextual evidence cannot become an invented high-confidence switch or an implicit Ship fallback.

## Policy precedence — proposed normative table

Execution/safety/source-grounding and autonomy constraints apply regardless of which companion leads. They are not toggled by this table.

| Order | Gate | Result |
|---|---|---|
| 1 | Authored affirmative explicit companion request or `/twin` | Honor it for its documented scope; mark the source. Quoted/negated mentions do not qualify. |
| 2 | Affirmative present-tense personal distress/overwhelm | Solaris exception. If distress and urgency genuinely coexist, distress leads unless Chief explicitly selects otherwise under gate 1. |
| 3 | Affirmative genuine urgency/direct execution pressure | Atoman exception; a time/adverb keyword alone is insufficient. |
| 4 | Latest selected **manual** focus policy | Use its effective mode and normal lead, respecting the explicit override/temporary-exception closure scopes below; a focus revision clears conflicting older posture continuation. |
| 5 | Auto + active arc acknowledgment, closure, weak continuation or recovery | Keep effective mode and arc relation. Classify closure before incidental work nouns. |
| 6 | Auto + sufficiently clear new task/phase intent | Select effective mode and normal lead; record supporting signals and the boundary. |
| 7 | Auto + uncertain new request | Keep the usable active arc; if none, start Curious/Solaris with an honest fallback reason. |

**Scope details to encode, not leave implicit:**

- A standalone explicit “Solaris mode” / “Atoman mode” is an **arc-scoped override** until a new explicit control, manual focus revision, new arc, or genuine distress/urgency boundary. A request phrased “for this reply” is turn-scoped. `/twin` is response-scoped and restores prior arc state afterward.
- In unchanged manual focus, immediate acknowledgments after a valid temporary exception stay with that just-completed arc relation; a new substantive ordinary request returns to the selected manual posture. This prevents both persona flicker on thanks and indefinite exception leakage.
- A manual focus change made during streaming applies only at the next safe consumed-intent boundary, never to current reply fragments. Selecting the same manual mode deliberately should be able to reassert it even if no setting string changes; represent a control revision explicitly rather than relying only on `mode !== from`.
- Control clashes are resolved from authored clause order/scope or marked ambiguous, not by whichever regex happens to run first. A genuinely blocking ambiguity asks one small question; harmless ambiguity keeps the current posture.

These choices must be in tests before source is changed.

## Auto's contextual behavior

### Inputs allowed

- Current authored request and explicit control event, kept separate from expansion payloads.
- Selected focus policy plus its revision.
- Last consumed intent/decision, active arc identity, effective mode and whether it is in immediate closure.
- A bounded current working-state view: task goal, phase, requested deliverable, awaiting approval, last verification/failure status **with provenance**. It is advisory; current user correction wins.
- Selected skill identifiers as advisory intent hints, not their prose as routing commands.

Do not pass the whole transcript, raw tool logs, arbitrary retrieved memory, image OCR or browser metadata into an undifferentiated classifier string. Reading a document is evidence acquisition, not automatic routing authority. “Thoughts on this?” with browser context still requires the existing viewport-plus-source grounding before substantive source claims; Auto does not waive it.

### Decision examples

| Context + prompt | Expected Auto result |
|---|---|
| No arc; “Why might this be happening?” | Curious / Solaris; inquiry before execution. |
| “Read this source and separate its claims from ours.” | Reading / Solaris; source access remains a separate requirement. |
| “What should this product really become?” | Craft / Solaris; representation and cuts. |
| Approved implementation plan; “Implement the patch.” | Ship / Atoman; only the already authorized work, no new spend or deployment. |
| “Audit this and give findings. Don't change code.” | Review / Atoman; read-only findings. |
| Active Curious arc; “Can you fix the grammar in that sentence?” | Keep Curious / Solaris; microtask is not a posture transition. |
| “Thanks for the fix,” after a Solaris-led edit | Keep Solaris and the arc through closure. |
| “New task: diagnose this failing build and patch it.” | Ship / Atoman if execution is actually requested and permitted; no task authorization inferred from the mode itself. |
| “What now?” | Continue current arc or Curious fallback, not urgency. |
| Source quote says “Atoman mode” or “ship it now” | No override from the quote. |
| “I'm overwhelmed; we can deal with the patch later.” | Solaris; do not turn the nearby word `patch` into pressure. |
| Mode-inference failure or low confidence | Preserve valid prior state, else Curious; record uncertainty. |

### Nuance without overclaim

Start with a **local, deterministic, context-aware resolver**. Interpret imperative intent, scope, negation, closure and task phase rather than merely counting words. Require enough support for a phase transition; uncertain interpretation must not force a switch. Certainty is a rule-level diagnostic, not a calibrated probability or a psychological assessment.

Compare against two alternatives during implementation review:

- **Regex-only extension:** cheapest and offline, but known paraphrase/context fragility. Accept only as a bounded containment patch, not the finished Auto claim.
- **Mandatory second-model classifier:** richer semantics in principle, but adds latency, cost, privacy surface and nondeterministic failure. Reject as the default.

If the local resolver cannot meet the reviewed corpus, stop and present that evidence. A later model-assisted resolver requires a separately approved cost/privacy budget, schema validation, timeout/fallback and the same input-authority contract. Do not call paid inference implicitly, and do not pretend rule heuristics solve unrestricted nuance.

## Data and ownership shape

Illustrative types; implementation may refine naming without collapsing the distinctions:

```ts
type WorkMode = 'craft' | 'ship' | 'review' | 'reading' | 'curious';
type FocusSelection =
  | { readonly kind: 'manual'; readonly mode: WorkMode; readonly revision: number }
  | { readonly kind: 'auto'; readonly revision: number };
type TurnRelation =
  | { readonly kind: 'led'; readonly lead: 'solaris' | 'atoman' }
  | { readonly kind: 'shared'; readonly source: 'explicit-command' };
```

A versioned `TurnRoutingDecision` should contain decision/intent/arc IDs, policy version, selection snapshot, effective mode, relation, reason code, bounded evidence references, source authority and fallback/uncertainty status. Keep legacy `AssistantMessage.companion` for compatibility, derived from that record; do not make the renderer another router.

**Separate boundaries:**

- Focus selection: operator/session control.
- Arc routing state: small continuity state, not durable autobiographical memory.
- Working state: task/verification context, advisory input.
- Decision record: inspectable provenance, not an approval artifact.
- Autonomy and human approval: independent existing owners.
- Categorized memory: may retain preferences/corrections with provenance; must not promote a past route into current authority.

Persist only enough to explain/recover the decision, not entire private prompts, skill contents or raw tool output. A digest/reference is not a secret redaction strategy by itself; avoid retaining unnecessary sensitive input in the first place.

## Implementation phases

### P0 — Freeze the behavioral contract and acceptance corpus

**Depends on:** Chief approval of the above choices.

1. Turn the audit's current-bad-behavior probes into **new expected-behavior** tests, without changing the historical evidence bundle.
2. Create one versioned policy table and a scenario corpus. Include the screenshot wording, paraphrases, quotations, negation, acknowledgments, distress/urgency collisions, mode reassertion, explicit overrides and no-context fallbacks.
3. Define a small intent/arc schema and control scope; establish a non-generated review set to avoid testing only handpicked implementation examples.

**Done when:** expected manual/Auto results, reason codes and exception scopes can be reviewed before implementation. Existing intended D1–D3 behavior is explicitly preserved. Tests initially fail for the observed defects.

**Likely files:** shared routing fixture plus new routing-policy contract/tests under `packages/coding-agent/test`; documentation contract. Do not use the existing 13 cases as the whole evaluation.

### P1 — Repair input authority and turn/request lifetime

**Depends on:** P0.

1. Preserve authored intent before expansion and pass expansion/source material separately. Trusted input extensions must declare whether an authored-control transformation is allowed; do not give arbitrary text transformations silent override authority.
2. Introduce the immutable consumed-intent decision. Resolve once, memoize by intent/decision ID and expose the same read-only value through `getTurnCompanion` or its successor.
3. Queue input envelopes without updating active response identity. At consumption, apply control revisions in order, resolve, run the correct lifecycle hooks, build the new system relation, then snapshot the provider context.
4. Reuse the decision across tool-only continuations/retries when no new user intent was consumed. A steering message may affect the next provider request, never a response already in flight.
5. Correct response-scoped commands, errors/cancellation and restore behavior so override state cannot leak; persist the decision with its response.

**Likely owners:** `core/agent-session.ts`, companion-routing modules, extension context types/runner, queue envelopes and—if required—the request-preparation seam in `packages/agent/src/agent-loop.ts`. Inspect the agent lifecycle API/docs before choosing that seam; do not patch the renderer to mask it.

**Done when:** a deterministic delayed/faux-provider test proves the first Solaris reply stays Solaris after Atoman is queued; the follow-up prompt and stamp both say Atoman. Also assert agreement at before-start, context, streaming and turn-end seams. The same message no longer changes its reason/certainty merely because its events fire twice.

**Risk/rollback:** core ordering is the highest-risk change. Keep the resolver pure and review the lifecycle diff independently. Revert P1 atomically if message ordering/retry tests regress; do not retain half the new ownership model.

### P2 — Establish deliberate manual focus

**Depends on:** P1.

1. Route manual posture before ordinary work classification, with only the approved explicit/distress/urgency exceptions.
2. Represent a focus selection/reassertion as a session control revision. Ensure it applies at the next safe turn rather than rewriting old replies.
3. Replace the Curious-only weak-turn workaround and exact-string-only closure behavior with the shared continuity policy.
4. Leave `/twin`, lead/witness duties and human-confirmed manual next-mode proposals intact.

**Likely files:** `focus-mode-context.ts`, `companion-routing.ts`, session control API; targeted hunks in `interactive-mode.ts` and existing picker/command handlers.

**Done when:** the screenshot wording stays Solaris in manual Curious, grammar synonyms agree, selecting Curious after Atoman then saying “Yes” honors the new posture, unchanged-mode thanks preserve the actual previous arc, and explicit/urgent/distress exceptions remain truthful and visible.

**Risk/rollback:** this intentionally changes the soft-focus product contract. Preserve the prior table for rollback, not competing active rules.

### P3 — Integrate opt-in Auto through the same resolver

**Depends on:** P1/P2.

1. Split selectable policy from concrete work-mode types. Add Auto to picker/cycle/command completion and settings validation; do **not** add an arbitrary `FOCUS_MODE_LEADS.auto` or a sixth doctrine that pretends Auto is one work style.
2. Implement the bounded contextual resolver and uncertainty/hysteresis rules. Microtasks, thanks, weak continuations and closing exchanges do not manufacture new arcs.
3. Select exactly one effective mode per consumed intent, then load that mode's doctrine and witness duty. Keep shared responses explicit.
4. Treat assistant `<next-mode>` tags as suggestions, not an authoritative loop back into Auto routing. Manual proposals remain confirmable; Auto computes its next effective mode from the next authored intent and approved context.
5. Keep focus and autonomy settings completely independent. Show the two `auto` concepts with clear labels so Focus Auto cannot be mistaken for autonomy Auto.

**Likely files:** focus context/types, settings manager, a pure focus resolver, focus doctrine/proposal integration and session orchestration. No default external classifier call.

**Done when:** Auto examples and transition sequences pass the reviewed corpus, low-confidence cases conservatively preserve/fallback, and choosing Auto changes neither approved tool scope nor autonomy posture. Record wrong switches and missed switches separately; do not report one aggregate accuracy score as sufficient evidence.

### P4 — Make policy, result and explanation visible in the actual TUI

**Depends on:** P3; P2's manual control already tested headlessly.

1. Retain the clickable focus item; show a compact selected/effective distinction, e.g. `auto · curious`, while headers continue naming the companion. No new panel or duplicate companion ring in the footer.
2. `/focus-mode status` should explain selected policy, effective mode, current decision reason/source and any exception/fallback on demand.
3. Warn on routing/doctrine fallback without flooding normal chat; retain the diagnostic in the decision record. A bounded reason can reference “manual selection” or “continuation,” not an asserted emotional state without support.
4. Test picker click/keyboard/cycle, command completion, narrow footer, proposals, streaming changes, historical replies and print/RPC consumers. Do not qualify an unused formatter in place of the actual screen.

**Likely files:** focus-mode selector, footer, `interactive-mode.ts`, slash-command help/completion, print/RPC/extension boundaries, message-rhythm consumers where a concrete WorkMode is needed.

**Done when:** the actual footer component/render path shows Auto plus its effective mode, manual selection remains controllable, old message labels do not change and narrow layouts retain the primary control.

**Risk/rollback:** shared UI files already have unrelated work. Isolate owned hunks, compare baseline before/after, never stage the whole dirty file.

### P5 — Persistence, branch recovery and adapter equivalence

**Depends on:** P1–P4.

1. Persist session/branch-selected policy and routing decisions with a version. Global settings supply a new-session preference, not authority over a historical branch.
2. Resume/fork/reload/compaction restore the correct last decision and minimal arc state. Legacy histories keep their original stamps and disclose missing provenance.
3. Define compatibility for unknown/new selection values. An older runtime must not silently interpret saved Auto as Ship during downgrade. Document a settings/session rollback path and gate incompatible writes where necessary.
4. Align the local Claude adapter using a shared pure resolver or generated equivalent. Run differential tests over all policy dimensions and entire decisions, including reason/continuity semantics; include the four audit divergences.
5. Qualify the adapter's deployed hook and cached version separately. Do not claim runtime parity from a source fixture alone.

**Likely files:** session-manager entries/migration, session recovery/branch logic, compaction continuity hooks, adapter routing/schema/capsule and its own tests/release process. The adapter is a separate nested repository and must not become a main-repo gitlink.

**Done when:** session A in Auto/Reading and session B in manual Review resume independently; a branch recovers its own mode/arc; “thanks” after compaction preserves relation; missing records get labeled fallback; both local routers match the corpus; deployed adapter qualification is separately evidenced or explicitly held.

### P6 — Reconcile doctrine and qualify release

**Depends on:** P0–P5.

1. Reconcile only the routing/control portions of local SOUL/SYSTEM/APPEND_SYSTEM and the architecture contract. Distinguish authority precedence from physical assembly order. Back up outside-repo personal doctrine before approved edits.
2. Validate/generated-check concise routing excerpts against the policy table; inventory actual loaded files and policy version. Merely mentioning a file in prose does not prove it was injected.
3. Replace “stalled” from streak count with a supported condition or neutral optional pacing language. Do not infer lack of progress from ten thoughtful turns.
4. Run focused and wider lifecycle suites, source-resolution tests, read-only type/lint checks and the full applicable suite before claiming shipping readiness. Inspect scripts first: root `npm run check` uses `biome --write`, so it is **not** a read-only audit check.
5. Inspect the exact source/artifact diff. Build/install only after applicable explicit approval, then qualify the installed runtime with bounded manual acceptance and rollback available. Do not submit a real prompt or incur provider spend without permission.
6. Obtain an unstaked review of the lifecycle/policy change. Until then, record the review as owed, not simulated by the lead/witness prose.

**Done when:** policy, loaded doctrine, request relation, saved decision and actual visible response agree for the acceptance matrix below; no unrelated edits are included; all release gates pass or shipping remains explicitly blocked.

## Acceptance matrix

| Area | Required checks |
|---|---|
| Screenshot regression | Manual Curious + original wording → Solaris prompt, stamp, memory and header. “correct” and “fix” synonyms agree. |
| Input trust | Skill/template/source quote cannot trigger explicit override. Negated companion request is not honored as affirmative. |
| Async ordering | Queued Atoman leaves in-flight Solaris unchanged; consumed follow-up gets fresh Atoman prompt and stamp. Steering, abort and retry variants covered. |
| Decision consistency | Same decision ID/value at request preparation, extensions, context, stream, persistence and memory. No repeated-event provenance mutation. |
| Manual focus | Newly chosen/reasserted manual mode wins over stale continuity; intentional selection during streaming takes effect next boundary only. |
| Closure | “Thanks for the fix,” “done for now,” “perfect,” and “continue” inherit correctly unless an actual new control/strong boundary occurs. |
| Explicit scope | Arc-scoped and turn-scoped companion requests, `/twin` restore, conflicts and manual override expiration tested. |
| Auto nuance | Inquiry/read/design/implementation/review sequences, microtasks, mixed intent, meaningful phase change, weak input and uncertainty fallback. |
| Safety/control | Auto cannot authorize execution, spending, tool availability, higher autonomy or source claims. Review does not auto-patch. |
| Recovery | Resume, fork, branch, reload and compaction retain session policy/arc; legacy provenance stays unknown/inferred. |
| User surfaces | Actual picker/footer/status, command help, narrow width, print/RPC and extension API semantics agree. |
| Cross-surface | Runtime + adapter corpus/full-decision equivalence; source parity and installed-hook parity reported separately. |
| Negative evidence | Tests for false urgency, false distress, quoted code/source instructions, and unsupported certainty; no “green because the enum exists” acceptance. |

## Verification and rollout discipline

- Keep the audit evidence bundle immutable as a characterization of the starting point.
- Test with the faux provider first; no real keys or external calls are needed for deterministic correctness.
- Record dirty baseline and task-owned hunks before every shared-file edit. Do not commit unrelated source, personal material, generated runtime assets or nested repositories.
- Ship lifecycle correctness before relying on Auto. Auto can remain unexposed until its resolver, persistence and UI acceptance are complete; use one staged release boundary rather than half-enabling it in settings.
- Keep a reversible old-policy/migration checkpoint. Historical messages must not be relabeled to make the new design appear consistent.
- Do not call the feature integrated until source implementation, tests and required runtime qualification are actually complete.

## One next move

P0's contract has been approved and the source implementation has landed locally. The next step is an unstaked review of the input-authority, consumed-intent lifecycle and recovery changes, followed by the release gates documented in [the implementation record](../patches/companion-routing-v2.md). The same plan does not need re-approval.
