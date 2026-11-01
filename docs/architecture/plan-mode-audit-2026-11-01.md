# Plan mode: lifecycle audit and planning-motion proposal

Date: 2026-11-01. Original audit disposition: **request changes; production repair not applied at audit time**.

**Follow-up:** the approved lifecycle/animation integration is now source-integrated and published to the workspace runtime. See [the implementation record](../patches/plan-live-integration-2026-11-01.md) for exact scope, runtime loading, tests, remaining document/comment work and native-acceptance limits. The findings and characterization probes below retain their pre-repair meaning.

## Scope and evidence ceiling

Task: audit the screenshot contradiction (still writing + approve/edit/revise/comment), inspect Plan architecture, and select/blend three XI Thinking-orb components. Strict audit; descriptive and inferential claims only. Solo author and self-review, not independent acceptance.

Inspected current TypeScript, local XI source, supplied screenshots, and production methods under mocked terminal/session dependencies. Existing targeted tests: 8 files / 84 passed. Added characterization probes: 1 file / 10 passed. **These probes assert existing bad behavior, not the desired repaired behavior.** They are intentionally outside the normal package regression suite.

Source identity is recorded in [source-manifest.json](plan-mode-audit-2026-11-01-evidence/source-manifest.json). The working tree was already extensively dirty, and source line positions changed during this audit. No existing implementation, test, settings, or runtime files were changed by this audit. No build/install/restart, provider call, commit or push. The screenshot process's loaded JS was not identified; current-source reproduction is sufficient to demonstrate a defect, not to prove that exact process's history.

Deliverables:
- [Runnable characterization probes](plan-mode-audit-2026-11-01-evidence/lifecycle.test.ts)
- [Offline motion study](plan-mode-audit-2026-11-01-evidence/planning-motion-study.html)
- [Current horizontal sequence](plan-mode-audit-2026-11-01-evidence/horizontal-contact-sheet.png), top to bottom: vertical Indexing / Tilling / horizontal Indexing / Weaving
- [Superseded orb study poses](plan-mode-audit-2026-11-01-evidence/blend-contact-sheet.png), retained as historical evidence only
- [Verification notes](plan-mode-audit-2026-11-01-evidence/verification.md)

## Executive verdict

The screenshot is not merely a missing footer condition. The component already hides review actions when its own `writing` flag is true. The controller finalizes that component at a **message** boundary while the **agent run** can remain active. The approval handler then refuses the advertised action and puts a writing warning into an otherwise reviewable card. Edit/comment do not share the same outer guard.

The governing invariant should be: **every review affordance and every review mutation derives from the same current document/run eligibility decision**. Successful run settlement, eligible document identity, and a matching body revision must precede review; approval then binds to that exact revision/digest. Animation is a projection of activity, never an authority to change eligibility.

## Architecture map — observed

| Boundary | Current owner | What it does / does not establish |
|---|---|---|
| Plan posture | `core/autonomy-posture.ts:80–112` | A prompt-level design-first posture, explicitly a soft signal. Not a read-only execution sandbox. |
| Turn routing | `modes/interactive/plan-intent.ts` | Routes explicit skill/revision or plan-worthy user text; structure/length heuristics decide candidate capture. Structure does not prove the text is the intended complete plan. |
| Streaming/card orchestration | `interactive-mode.ts:5550–5975,8545–8760,8877–8955` | Maintains several mutable latches, `lastPlanBody`, overlay ownership and message/run event handling. |
| Card painting/input | `components/plan-aperture.ts:259–324,669–678,716–846,1091–1115,1384–1408,1467–1495` | Own `writing` boolean controls keys, edit/comment admission and wet ink. `setBody()` clears writing; `setStatus()` changes words only. |
| Approval | `interactive-mode.ts:5672–5705,5750–5788`; `agent-session.ts:1245–1282` | Controller checks live flags; core produces a digest-bound plan version and human approval. Core does not receive or check completion state. |
| Artifact gate | `reviewable-artifacts/plan-artifact.ts`; `artifact-policy.ts:115–174` | Plan has no evaluation criteria; exact-digest human approval can make it ready. This proves approval binding, not plan completeness or tool permission. |
| Execution | `interactive-mode.ts:5778–5786,5672–5705` | Changes posture to auto and sends an execution prompt containing the approved body. It is not a scoped capability grant or semantic validation of the body. |

## Findings, severity ordered

### High — premature review mode permits mid-run edits and loses them

**Source:** expert-engineer (debug/architecture), code-quality-skill. **Assumption:** Supported. **Claim:** Fact under the probe's production-method fixture.

`interactive-mode.ts:8711–8715` handles a qualifying `message_end` by setting the streaming latch false and calling `openPlanAperture(text)` without the streaming option. `openPlanAperture` calls `setBody()` (`5564–5597`), which clears the card's `writing` flag (`plan-aperture.ts:259–280`). This happens even for a structured `toolUse` message while `session.isStreaming` is true.

Consequences reproduced:
1. Review keys appear.
2. Pressing approve invokes the controller's guard (`5753–5759`), which sets “still writing · approve when plan finishes.” `setStatus()` deliberately does not change writing, so the footer remains reviewable: the screenshot contradiction.
3. Pressing edit is allowed by `beginEdit()` because only local writing is checked (`815–826`). `updateStreamingBody()` returns early outside read mode (`292–295`), dropping the display update while editing.
4. A later qualifying settled message calls `setBody()` → `forceReadMode()` (`650–655`), discarding the unsaved edit buffer. The probe inserts an `X`, then verifies it is gone.

**Minimal fix direction:** preserve generation ownership across message/tool boundaries; derive footer and every action from one review eligibility predicate. Do not merely hide keys; direct handlers must enforce the same predicate. Do not reset a user edit buffer from unrelated asynchronous text.

### High — interrupted/failed drafts become ordinary reviewable plans

**Source:** expert-engineer (lifecycle), code-quality-skill. **Assumption:** Supported. **Claim:** Fact in controlled event fixtures; broader unattended execution is not claimed.

The sticky-card path can retain a nonempty body after `aborted`/`error`. `agent_end` unconditionally settles an open nonempty card via `setBody()` (`interactive-mode.ts:8899–8909`) without checking the terminal outcome. It then reports “plan · waiting for approval.” Both error and abort probes expose the ordinary approve row.

Separately, `q`/Escape is advertised as close, but `handlePlanApertureAction('close')` sets `abortIfStreaming: true` (`5827–5844`). Reopening the saved body uses `openPlanAperture(lastPlanBody)` without a retained incomplete outcome (`5960–5974`), again producing ordinary review controls. Closing a view therefore interrupts generation and erases that distinction on reopen.

**Minimal fix direction:** retain outcome and run identity with the draft. Interrupted/failed drafts remain readable but have resume/revise/discard, not ordinary approval. Separate close-view from stop-generation, or label the current combined action accurately. Never infer successful completion from nonempty text or from the bare fact that a run ended.

### Medium — plan content is the latest message, not a stable document

**Source:** expert-engineer (architecture), code-quality-skill. **Assumption:** Supported for replacement; intended full plan identity is Unknown. **Claim:** Fact for replacement; inference for user harm.

`feedPlanApertureStreamingText()` sends every substantive text update to `openPlanAperture(text, {streaming:true})` (`5910–5930`). `openPlanAperture` overwrites `lastPlanBody`; the component replaces all lines. A later “Phase 5 — Findings and plan assembled … on disk” message replaces earlier plan sections in the probe. A heading and sufficient length can qualify this status note as a plan.

This is consistent with the supplied screenshot showing a phase-status summary rather than the underlying plan, but the historical sequence is unverified. Blindly concatenating messages is not the fix: that would mix tool commentary and status with the actual plan.

**Minimal fix direction:** designate a plan document/version and provenance explicitly. Keep tool commentary/status outside it. If the plan lives on disk, show a snapshot of the selected artifact and bind approval to its digest, not to a later message describing that artifact.

### Medium — comments acknowledge receipt without preserving or applying feedback

**Source:** code-quality-skill. **Assumption:** Supported by inspected callback. **Claim:** Fact, static.

`submitComment()` clears the draft and shows “comment noted” (`plan-aperture.ts:1099–1114`). Its production `onComment` callback only calls `showStatus()` with a truncated preview (`interactive-mode.ts:5581–5585`); the `comment_submit` action only requests a render (`5807–5812`). This path does not persist an annotation, add it to a revision request, or send it to the agent.

**Minimal fix direction:** record a revision-bound annotation and expose its delivery state. If comments are meant to request revision, submit them through that workflow. Until that exists, remove the comment action rather than offer a misleading receipt. Full text must not be replaced by the UI preview.

### Medium — core approval lacks document-completion validation

**Source:** expert-engineer (contracts), code-quality-skill. **Assumption:** Supported. **Claim:** Fact for the method/gate, not an external exploit.

`recordPlanArtifactApproval()` produces and approves the caller-supplied body with no lifecycle predicate (`agent-session.ts:1245–1282`). `createPlanArtifactVersionInput()` uses an empty criteria array. The probes invoke the actual core method with an empty and an explicitly unfinished body; both return a ready gate.

The UI execution method separately refuses an empty body, so this is **not** evidence that an empty plan executes. The ledger can nonetheless record approval/readiness for an empty body, and a nonempty incomplete draft has no completion protection at this boundary.

**Minimal fix direction:** validate nonempty canonical body, current revision, successful completion provenance, and non-running owner at the core admission seam. Keep human approval digest-bound. Approval of a plan is not permission to spend, bypass tool safety, or mutate beyond its scope.

### Low / architectural debt — unsettled-run window and volatile draft ownership

**Source:** expert-engineer (ordering), code-quality-skill. **Assumption:** Supported statically. **Claim:** Fact for ordering; duration and user incidence unmeasured.

`Agent.processEvents()` awaits listeners and only `finishRun()` later clears `isStreaming` (`packages/agent/src/agent.ts:565–675`). The UI makes the card ready early inside `agent_end`, then awaits audio and standing-goal work (`interactive-mode.ts:8900–8950`). Thus changing the ready boundary from `message_end` to the beginning of `agent_end` alone still leaves an interval where UI and core disagree.

Do not await `waitForIdle()` from an awaited `agent_end` listener: that can wait on its own completion. Expose/consume a post-settlement notification, or schedule settlement outside the listener with run-token checks.

Draft/edit content primarily lives in `lastPlanBody` and the component; the inspected Plan artifact creation path occurs at approval. Assistant text may still exist in session history. The finding is not “all plans disappear on restart”; it is that unsaved/local edits and dedicated draft lifecycle are not supplied by the approval ledger. Recovery must reconstruct a versioned draft deliberately.

## Strengths and falsification controls

- A genuinely writing component already hides keys and blocks all four actions; the control probe passes. “Footer is unconditionally rendered” is rejected.
- Approve/revise have controller-level live-run guards. “Visible approve necessarily executes while writing” is rejected.
- Artifact approvals bind exact digests and stale versions are modeled. “There is no approval ledger” is rejected.
- Existing component and ledger tests pass. This is an orchestration coverage gap, not grounds to discard their useful unit checks.
- Tool admission was not exhaustively audited. Plan posture explicitly calls itself a soft signal; do not sell it as a read-only sandbox.

## Representation decision

**Raw situation:** Chief needs to read an evolving proposal and know exactly when it is safe to edit or approve that proposal.

**Current encoding:** heuristic message capture + duplicated latches + mutable body string. It is a lossy projection of run/document history: easy to paint, expensive to distinguish a finished message, stopped run, complete document, and approved version.

| Option | Cheap operation | Preserved / hidden invariant | Cost and judgment |
|---|---|---|---|
| Footer-only patch | Hide keys with session busy flag | Masks visual mismatch; does not preserve interruption, body identity, or core admission | Smallest diff; insufficient beyond emergency mitigation |
| Session-owned versioned draft + explicit lifecycle | Derive labels, key admission, recovery and motion from a single snapshot | Exposes run ownership, completion outcome, revision/digest and approval identity; omits irrelevant token history from UI | Recommended. More transition tests and migration of existing latches, less cross-boolean search |
| Full event-sourced planning subsystem | Replay every draft delta and annotation | Rich history, but substantial retention/migration and replay cost | Defer. Existing session/ledger can hold bounded snapshots; a second generic event platform is unnecessary |

The recommended UI state is a deliberately lossy projection, not a claim of lossless history. Preserve source message/artifact references in the draft so omitted detail remains inspectable. Keep run liveness, document eligibility, and human approval separate rather than folding them into one `done` boolean.

Suggested boundaries:
- Run: generating / settling / idle, with run ID and terminal outcome.
- Draft: selected body + revision + source refs + readiness (draft / reviewable / interrupted / failed).
- Approval: existing artifact/digest judgment; editing invalidates the previous eligible revision.
- Visibility and edit/comment mode: presentation only; closing a view never silently changes document completeness.

**Cut:** message-shaped text as an implicit completion authority; duplicate independent “writing” truth; non-durable comment receipt. **Tradeoff:** stricter lifecycle ownership delays review until settlement and requires explicit handling of intentionally partial plans. If partial approval is later desired, make it an explicit labeled promotion, not the recovery default.

## Three-component motion synthesis — superseded

**Chief rejected this orb direction after preview. The following records the original proposal, not the current HTML. See the current direction below.**

[Historical design proposal] **Planning × Connecting × Refining**, from `/Users/lesz/Developer/xi_pro_lab/xi-demos-orbs.js`:
- Planning → `rose`, `drawRose`, lines 795–822: crossing chord structure and restrained rotation.
- Connecting → `constellation`, `drawConstellation`, lines 764–794: traveling packet emphasis, not another rotating object.
- Refining → `nest`, `drawNest`, lines 914–946: progressively nested curves and inward emphasis.

Lab HEAD observed: `f9667947fe9007fa1bb636e09d0118df0472e48f`; exact source hash is in the manifest because checkout contents may differ from HEAD. Source credits Jakub Antalik's Thinking Orbs engine under MIT; these three presets are Lab extensions. This study independently authors the geometry and schedule; it does not import or copy the engine. This is a synthesis, not a pixel-faithful port.

**One field, not three spinners:** 98 persistent dots interpolate from crossing paths to nested curves. Traveling brightness runs along the same field at different bounded cadences. The study has no short reset point; it does not claim mathematical nonrepetition. The enlarged second canvas is a preview magnifier only, not proposed product chrome.

**Motion thesis:** one small steady header anchor says “the planning run remains active” while the document stays readable. Text names real activity when known (writing, reading sources, running a check, settling). Do not cycle labels through invented mental states, estimate completion percentages, or derive readiness from an animation cycle.

**Cut:** additional spinners, glow, progress rings, phase theater and a second generic Working animation beneath the exclusive card. Preserve the Folio's reading measure and controls. The study has simulated lifecycle controls explicitly separate from the depicted action row.

**Tradeoff:** graphical detail needs more than a one-character terminal slot and costs repaint work. Existing text-native activity work deliberately avoided bitmap churn. Do not reintroduce a high-frequency image loop globally. Keep this scoped to the exclusive plan surface, using its scheduler and fixed owned footprint; retain a static/text fallback. Canvas-browser behavior is not evidence that Kitty/iTerm/Aurelian integration is safe.

Browser study: one scheduler, draw cap around 15 Hz, no dependencies/network; stops on ready/interrupted/manual pause, reduced motion, hidden page or both canvases offscreen. Reduced motion shows a still. Completion removes the active mark immediately; controls are not delayed for animation. These are prototype semantics, not connected agent behavior.

## Current motion direction — Chief-selected horizontal sequence

Chief replaced the orb proposal with **Indexing → Tilling → Indexing → Weaving**, then specified that the second Indexing pass must scan horizontally. The same HTML path now contains that direction; production integration remains unapplied.

- One horizontal field below the document, above the action row. The header retains the honest Planning label but no orb. The extra magnifier was cut.
- First Indexing: top-to-bottom scan across fixed grid rows. Second Indexing: left-to-right scan across fixed grid columns. The two use the same dot positions but different emphasis axes.
- Tilling: a small rake lifts the local furrow as it traverses the field. Weaving: a shuttle passes through the same field and lays dotted weft. The wider adaptation uses continuous serpentine row handoffs rather than jumps between rows.
- Source gestures: XI `xi-demos-orbs.js:850–876` (matrix), `2939–2978` (weave), `3131–3167` (till). Independently authored horizontal adaptation, not an exact port. Prior license/provenance boundaries still apply.
- 290 stable point identities: 144 grid points, 138 latent weft points, 8 tool/tail points. Position, opacity and radius interpolate together with a quintic transition. Each outgoing hold meets the next incoming pose; the full loop is 15 seconds at the retained 1.2 speed setting.
- Wider shuttle travel uses a bounded roughly 30-Hz browser draw schedule, rather than the superseded small orb's roughly 15-Hz schedule. This is a prototype-specific cost increase, not permission for an equivalent native-terminal repaint rate. One scheduler, static reduced-motion field and stop conditions remain.
- Verification sampled all four phases and both sides of all eight phase/transition boundaries plus the wrap. Largest normalized value delta across a two-microsecond boundary window was below 0.001; exact loop endpoint delta was zero. Stable IDs and finite, bounded dot values were checked over two cycles. This establishes numerical continuity at sampled boundaries, not a claim of perceptual perfection on every display.
- Desktop and 390px browser captures were inspected. At 390px the field is 350×122 CSS pixels, below the document, with no horizontal page overflow. Completion and interruption stop scheduling; reduced motion selects still first Indexing.

**Approved completion handoff:** successful simulated completion now freezes the field and settles/recedes over 250 ms. “Ready for review” and the depicted review actions appear immediately, without waiting for the exit or the current phase. Interruption does not run that success gesture. Replay cancels any stale exit; reduced motion reaches the final state immediately. See the expanded verification and `study-desktop-handoff-125ms.png` for the midpoint. The four-part loop is unchanged.

**Tradeoff:** the wide field consumes more lower-page space and drawing work than a text glyph. It clarifies the chosen horizontal motion and frees the reading header, but native integration must reserve a bounded footprint and prove input/repaint cost before replacing the existing text-only activity path.

## Proposed implementation order and acceptance contract

1. **Lifecycle repair first.** Put the draft/run relationship at a shared core seam; keep the overlay stable through tools. Convert characterization into acceptance tests: `message_end(toolUse)` never enables any review action; the next chunk cannot destroy a user edit; successful settlement only enables the current matching draft. Prove rapid follow-up/queued-run races and stale completion tokens.
2. **Outcome and document identity.** Error, abort, close/reopen and restart must retain incomplete status; final artifact selection must not be replaced by a commentary summary. Test run failure before/after the first body and tool-only turns. Do not concatenate all prose as a shortcut.
3. **Feedback and approval.** Persist revision-bound comments/edits before receipts; core rejects empty/stale/incomplete approval. A complete edited plan gets a new digest and needs approval; scope and tool admission remain independent. Approval twice must not launch duplicate execution.
4. **Motion integration after state correctness.** Port the study to the selected terminal rendering path only after native footprint/cost qualification. Use one owner; no animation timers after close, ready, failure, resize teardown or reduced motion. Tests must cover 80/120-column terminals, scroll, text selection, key latency and fallback.
5. **Runtime acceptance.** Qualify the actual loaded JS and target terminal in a fresh isolated session, capture writing→tools→settling→review and interrupted→reopen frames, and compare before/after. Existing sessions should not be restarted without permission. Source tests are not runtime publication.

The next implementation move is step 1, not attaching an animation to the existing inconsistent boolean.
