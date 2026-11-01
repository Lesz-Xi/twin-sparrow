# Companion routing and doctrine audit — 2026-11-01

**Verdict: request changes before adding Auto.** The visible Curious/Atoman mismatch is reproducible in current source. More seriously, routing identity is mutable across an in-flight response, and expanded skill instructions are treated as if they were Chief's own routing request.

**Status:** audit complete within the scope below; patch plan proposed, not implemented. No runtime source, settings, installed application, global doctrine or adapter source changed by this audit. No commit, push, build, installation or external model/paid request was performed.

## Findings first

Severity is relative to companion-routing correctness and operator trust, not a claim of remote-code execution or application-wide security qualification.

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| R1 | High | A queued follow-up can relabel a response already being generated, while its prompt relation stays stale. | Mocked session replay; `agent-session.ts:3137,3175,1244–1251,2922–2955` |
| R2 | High | Expanded skill content can masquerade as Chief's explicit companion override. | Synthetic skill replay; `agent-session.ts:2799–2805,2898–2914,3012–3063` |
| R3 | High (product contract) | Manual Curious is only a fallback, so one execution keyword defeats the selected posture. | Screenshot-prompt replay; `companion-routing.ts:135–155,421–444`; `focus-mode-context.ts:21–36` |
| R4 | Medium | Lexical matches ignore quotation, negation and conversational use; closure can be read as urgency. | Negative/quoted prompt replays; `companion-routing.ts:26–43,108–116,310–340,353–426` |
| R5 | Medium | A decision is not actually made once; the same message is rerouted and its explanation changes. | Before-start/provider comparison; `agent-session.ts:2913,1422–1432` |
| R6 | Medium | Continuity is an orientation plus heuristics, not an explicit arc/posture lifecycle. | `agent-session.ts:562–572,1202–1242`; `companion-routing.ts:353–437`; manual-mode/ack replay |
| R7 | Medium | Runtime/adapter parity is overstated by a small shared fixture. | Four divergent source replays despite identical 13-case fixtures; adapter `src/routing/companion-router.ts:46–123` |
| R8 | Medium | Doctrine precedence and authority are described inconsistently; prose does not enforce the runtime policy. | Local `SYSTEM.md:16–42`, `APPEND_SYSTEM.md:8–20`, `SOUL.md:135–148`; resource loader and system-prompt assembly |
| R9 | Low | The Solaris “no progress” check-in is triggered by streak length, without a progress test. | `focus-mode-doctrine.ts:341–348`; local `APPEND_SYSTEM.md:240`; adapter router `:134–141` |

## 1. Why the screenshot can happen

The visible prompt reads approximately:

> Chief, I was trying to comment on this: [Image #1], what's ur thought? Can u fix the grammar :D

The current router matches `fix` as an Atoman signal. “Thought” is not a Solaris cue in its list. With an Atoman score of one and a Solaris score of zero, the scored branch returns Atoman **before** consulting the focus-mode fallback. A prior Solaris lead does not prevent this branch.

The standalone probe and a fresh in-memory Curious session both produce:

```json
{
  "orientation": "atoman",
  "certainty": "medium",
  "signal": "scored",
  "preservedContinuity": false
}
```

The model's system-prompt relation becomes:

> Atoman leads this turn (curious is usually Solaris's).

The reply is stamped `atoman`, and the renderer trusts that stamp (`assistant-message.ts:128–163`). Thus a renderer defect is **not necessary** to explain the screenshot. Replacing “fix the grammar” with “correct the grammar” changes the route under otherwise equivalent conditions.

**Established:** this mechanism is sufficient to reproduce the visible result in current source with a faux provider.

**Not established:** that it caused the exact historical screenshot. The original session's routing inputs, focus-change timing, build identity and saved metadata were not inspected. The screenshot alone also cannot prove what the model internally understood or which voice its prose genuinely embodied.

**Important distinction:** the previous approved plan explicitly made focus a default when the prompt gives no lead (`10-twin-companion-architecture-plan.md:480–489,829–833`). The implementation is following that permissive rule. Chief's current expectation exposes a product-contract gap, not proof that a hard Curious lock previously existed and regressed.

## 2. Scope, method and evidence

### Phase 1 — Problem definition

- **Task type:** Audit and architecture analysis; Strict reasoning discipline.
- **Goal:** account for the mismatch, reconstruct current routing ownership and doctrine, identify material defects, then propose a testable patch and Auto policy.
- **System scope:** TypeScript runtime routing; prompt/skill expansion; session queues and stamps; task-memory/continuity consumers; focus doctrine, picker and persistence; assistant-header rendering; local Claude adapter router; applicable local doctrine.
- **Expected artifacts:** this audit, the linked patch plan, and reproducible local probes.
- **Constraints:** no implementation, global-doctrine edits, live session manipulation, model calls, app build/install, commit or push in this pass. Preserve unrelated dirty work.
- **Claim ceiling:** descriptive/inferential. Proposed behavior is labeled recommendation, not existing capability.

Audit baseline: repository HEAD `3c273b2043fd186b08acc57568772c23f69ec5e6`, with a substantially dirty working tree. The central runtime router, session file, focus context and focus doctrine were clean against that HEAD when inspected. Shared `interactive-mode.ts` already had unrelated changes; do not overwrite or stage it wholesale.

Evidence bundle:

- [`probes.mts`](companion-routing-audit-2026-11-01-evidence/probes.mts): standalone characterization probes, temporary fixture files, faux provider, in-memory sessions; cleans up its temporary directory.
- [`results.json`](companion-routing-audit-2026-11-01-evidence/results.json): observed results.
- [`verification.md`](companion-routing-audit-2026-11-01-evidence/verification.md): commands, results and limitations.

Core entrypoints in the standalone probe are TypeScript; workspace dependencies normally resolve through their installed `dist` exports. The separate source-resolution test run also maps TUI imports and relative workspace source imports to TypeScript. Neither is a live installed-app acceptance test.

### Phase 2 — Multi-layer analysis

The findings below cover root cause, state ownership, ordering/lifecycle, input authority, type boundaries, maintainability, error/diagnostic visibility and testing. This is not a dependency/CVE scan, penetration test or general security audit of the application.

### Phase 3 — Assumption register

| Assumption | Classification | Consequence |
|---|---|---|
| Screenshot shows an Atoman-labeled reply with Curious selected at capture time. | Supported by attached pixels | Establishes visible mismatch, not selection timing. |
| Visible user wording is enough to reproduce the current route. | Supported by router and mocked session | Historical state is not needed for this reproduction. |
| The historical app loaded exactly the source audited here. | Unknown | No exact historical incident attribution. |
| A manual focus should resist ordinary task-verb classification. | Supported as current user intent; proposed policy change | Requires a changed contract, not just a weight adjustment. |
| Runtime and local adapter behave identically for arbitrary prompts. | Refuted by source replays | Shared fixtures are necessary but insufficient. |
| Current stamp proves actual model behavior. | Unsupported | Stamp/prompt agreement is testable; voice quality needs separate acceptance. |
| A local rule-based Auto resolver will understand all nuanced prompts. | Weak | Use conservative uncertainty, bounded context and a reviewed evaluation set; do not advertise general semantic understanding. |
| This is an active two-seat collaboration round with an available independent reviewer. | Unknown/not established | This is a solo audit; no independent peer approval is claimed. |

### Phase 4 — Claim boundaries

- **Fact:** source behavior, test outcomes, and probe outputs below are directly observed.
- **Inference:** matching the screenshot's route is a strong explanation candidate for the incident, not a historical trace.
- **Hypothesis:** the recommended separation of focus policy, effective work mode and turn identity should reduce surprises; the patch must demonstrate this.
- **Recommendation:** all changes in the companion Auto plan require approval and subsequent implementation/verification.

### Phase 5 — Findings assembly

Findings are deduplicated and ordered above by operator impact. Source-skill tags below identify the engineering/reasoning lenses, not independent reviewers.

## 3. Detailed findings

### R1 — High: live turn identity is mutable across queue boundaries

**Source:** expert-engineer (Debug/Backend), code-quality-skill. **Assumption:** Supported. **Claim:** Fact within the mocked session.

`_queueSteer` and `_queueFollowUp` call `_refreshActiveCompanionFromUserMessage` at enqueue time (`agent-session.ts:3137,3175`). `_applyActiveCompanion` stamps assistant events from the current mutable getter (`:1244–1251`). The relation in the model's system prompt is constructed at the outer prompt path (`:2922–2955`), not at every queued-message consumption boundary.

Probe sequence:

1. Start “Solaris mode”; first provider context says Solaris leads.
2. During the first faux response factory, queue “Atoman mode” as a follow-up.
3. Before the first answer returns, the session getter already says Atoman.
4. Both answers are stamped Atoman.
5. The second provider context still says Solaris leads.

This creates both a wrong first-answer label and disagreement between the follow-up's prompt and stamp. It is independent of the grammar keyword bug.

**Correction:** freeze a per-request routing decision at a defined consumption boundary. Queues carry routing inputs, not mutations of live identity. Rebuild the effective system relation before each request consuming new user intent; every assistant fragment/tool continuation belonging to that request reads the same decision. Specify steering, follow-up, cancellation and retry separately.

### R2 — High: expanded skill text has routing authority

**Source:** expert-engineer (Debug/Backend), code-quality-skill. **Assumption:** Supported. **Claim:** Fact.

Skill/template expansion precedes routing (`agent-session.ts:2799–2805`). The expanded text is put into the user message (`:2898–2913`) and passed to the regex router. Skill bodies are inserted by `buildExpandedSkillBlock` (`skill-auto-router.ts:524–527`).

A temporary fixture skill contains:

> Example phrase, not an instruction from Chief: Atoman mode.

Chief's raw request is `/skill:audit-fixture Explain the concept`. In Curious, this becomes a high-certainty `explicit_override` to Atoman. The example did not originate as an affirmative companion request by Chief.

**Correction:** preserve the authored request, control commands and expansion/source material as separate inputs. Only authored, affirmative current-turn instructions can express a companion override. Skill selection may be a typed hint for work classification, never authority derived from arbitrary skill prose. Apply the same boundary to templates, pasted reports, quoted material and future context sources.

**Boundary:** this probe establishes routing-authority confusion, not arbitrary tool execution or a full prompt-injection exploit.

### R3 — High: the manual focus promises more control than routing gives it

**Source:** expert-engineer (Debug), code-quality-skill; think-different (product contract). **Assumption:** Supported as user expectation; rule change proposed. **Claim:** Fact plus Recommendation.

`FOCUS_MODE_LEADS` maps Curious to Solaris (`focus-mode-context.ts:28–36`), but the comment says it governs a turn that gives no lead of its own. Scoring runs before the final fallback. The picker uses the mode body's first sentence (`interactive-mode.ts:5420–5426`); Curious's body says it is Solaris's mode. That phrasing does not reveal how easily a single verb defeats it.

**Correction:** distinguish a manually selected posture from an automatically inferred one. Manual Curious should survive a small request such as grammar correction. Meaningful explicit requests and genuine distress/urgency remain handled by an approved exception table. Do not silently rename the setting or add a special-case grammar regex as the whole repair.

### R4 — Medium: token matches are mistaken for present-tense intent

**Source:** expert-engineer (Debug), code-quality-skill. **Assumption:** Supported. **Claim:** Fact.

With a prior Solaris lead in Curious:

| Prompt | Current result | Problem |
|---|---|---|
| “What now?” | Atoman, urgency/high | `now` is not sufficient evidence of urgency. |
| “done for now” | Atoman, urgency/high | Closure is misread as pressure. |
| `The article says “ship it now”. What does the author mean?` | Atoman, urgency/high | Quoted source text gets command authority. |
| “Do not switch to Atoman mode; explain this” | Atoman, explicit_override/high | Negation is ignored. |
| “Thanks for the fix” | Atoman, scored/medium | Closure inheritance loses to incidental vocabulary. |
| “I am not overwhelmed; explain the idea” | Solaris, distress/high | Output pole happens to fit, but the asserted reason is false. |

**Correction:** separate affirmative control intent, current emotional/urgency cues, closure, work intent and supporting text. Treat uncertain interpretation as uncertain. Contextual rules can improve these cases but must not be described as calibrated semantic understanding. Add paraphrase and adversarial examples, not only positive keyword tests.

### R5 — Medium: “one decision per turn” is not an enforced invariant

**Source:** expert-engineer (Backend/Debug), code-quality-skill. **Assumption:** Supported. **Claim:** Fact.

The outer `prompt()` routes a user message at `agent-session.ts:2913`; user `message_start`/`message_end` events route it again at `:1422–1432`. No decision identity or consumption guard prevents rerouting that same input.

For “Explain why the test fails, then fix it” in fresh Curious:

- before-agent-start: Solaris / `blended` signal / medium / continuity false;
- provider: Solaris / `mixed_continuity` signal / low / continuity true.

The companion remains the same, but its provenance changes before the provider call. Agreement on orientation alone does not prove that prompt, overlays and diagnostics share one decision.

**Correction:** stable request/intent IDs, immutable decision IDs and referentially stable consumers. Tests assert the entire decision and its identity at each seam, not only the companion enum. Fold this repair into R1 rather than inventing a second routing layer.

### R6 — Medium: arc, manual changes and recovery are implicit

**Source:** expert-engineer (Backend/TypeScript), code-quality-skill. **Assumption:** Supported for inspected paths; recovery consequences partly inferential. **Claim:** Fact/Inference.

The router receives only text, a current orientation and focus. It cannot directly distinguish an active arc, its closure, a selected-focus revision or an explicit companion request's scope. Curious contains a special weak-input branch that discards execution continuity (`companion-routing.ts:375–390`), while exact acknowledgments preserve it earlier (`:353–362`).

A mocked sequence “Atoman mode” → select Curious → “Yes” still routes Atoman. The UI focus change (`interactive-mode.ts:5311–5334`) updates settings and writes an entry, without creating a session routing-policy revision.

Recovery (`agent-session.ts:1202–1221`) primarily recovers the last assistant stamp or reroutes the last goal. The full decision is held in `_activeCompanionDecision`, not persisted as a dedicated versioned routing record. Focus is saved globally (`settings-manager.ts:980–987`); the inspected session path does not replay `focus-mode-change` entries as routing policy. This is insufficient for a trustworthy future Auto/branch reconstruction contract.

**Correction:** session/branch-local selected policy, minimal active-arc continuity state, explicit focus revision, and persisted decision provenance. Manual re-selection is an intentional posture boundary. Unchanged-focus thanks and immediate wrap-up stay with their arc. Missing legacy state gets a labeled conservative fallback, not invented history.

### R7 — Medium: the two routers remain different implementations

**Source:** expert-engineer (Backend), code-quality-skill. **Assumption:** Supported. **Claim:** Fact for local source only.

The fixture files are byte-identical and contain 13 cases, but cue sets and ordering differ. With current Atoman and Curious selected:

| Prompt | Runtime | Local adapter |
|---|---|---|
| “back to Solaris” | Solaris / explicit override | Atoman / default |
| “I am burned out” | Solaris / distress | Atoman / default |
| “new task: hello” | Solaris / default | Atoman / new_arc, continuity retained |
| “Chief, can u find me this Paper” | Solaris / default | Atoman / default |

**Correction:** share a pure versioned policy resolver where packaging permits. Otherwise generate equivalent policy logic from one representation, with a broad shared corpus and full-decision differential tests. Identical fixture files alone are not shared policy. Keep the adapter's nested repository boundary; do not stage it as a gitlink in this repo.

**Not checked:** installed/cached plugin version or its end-to-end hook behavior. Do not infer deployed parity from the local source.

### R8 — Medium: doctrine precedence is not one unambiguous contract

**Source:** oppus-reasoning-contract, expert-engineer (Backend). **Assumption:** Supported. **Claim:** Fact/Inference.

- Local `SYSTEM.md:16–42` places SOUL before AGENT and WORLD_MODEL before SPIRITUAL.
- `APPEND_SYSTEM.md:8–20` lists AGENT before SOUL and SPIRITUAL before WORLD_MODEL.
- `SOUL.md:135–148` starts a workspace interpretation list with AGENTS before SOUL.
- `SYSTEM.md:113–204` demands sticky continuity and strong switch thresholds; the classifier permits weak token evidence to switch leads.
- The former plan explicitly says AGENT is not loaded and SOUL is wake-up material (`10-twin-companion-architecture-plan.md:835–841`). The loader does not recursively assemble all files named in a prose stack: it selects SYSTEM/APPEND_SYSTEM and context files (`resource-loader.ts:110–146,612–629,1091–1116`), while `system-prompt.ts:48–80` concatenates selected content.

Some lists may intend to describe reading order rather than conflict authority, but they do not consistently make that distinction. This forces the model/operator to reconcile an ambiguous governance story. Also, changing a Markdown rule does not change the executable regex router.

**Correction:** one approved policy table and explicit distinction between instruction authority, physical prompt assembly and advisory explanatory doctrine. Generate or validate derived routing excerpts against that contract. Inventory actual loaded paths/digests, not just the conceptual file graph. Do not collapse the entire personal doctrine into a new parser or change unrelated spiritual/identity material.

### R9 — Low: streak is being used as evidence of stalled work

**Source:** code-quality-skill, oppus-reasoning-contract. **Assumption:** Supported. **Claim:** Fact.

Doctrine conditions the Solaris check-in on 10+ turns **with no progress**. `formatFocusModePromptSection` accepts a streak, but no progress input; at multiples of ten it asks to cut a concrete path regardless of whether the source-reading or synthesis is productive. The adapter also sets `solaris_stalled` from count alone.

**Correction:** remove the claim of stalled progress unless supported by an explicit signal. A neutral optional pacing check is defensible; an inferred productivity judgment from turn count is not. This is lower priority than R1–R7.

## 4. Current architecture that should be preserved

```text
Chief input
  → input extension transform
  → skill/template expansion
  → mutable session route
  → runtime focus doctrine + system relation
  → before-agent-start overlays
  → agent user-message events (route again)
  → provider request
  → assistant events (stamp from current mutable session route)
  → task memory / continuity consumers / persisted message / TUI header

Queue enqueue ──→ also mutates that same route
```

Material strengths:

1. Ordinary routes now yield a lead rather than a headerless ambiguous response; `/twin` remains an explicit shared response.
2. TUI rendering trusts session-stamped metadata rather than rescoring generated prose (`assistant-message.ts:128–163`). Preserve this separation.
3. Task-memory updates and continuity injection already consume the session decision (`hardening-extension.ts:1057–1065,1178–1185`; `memory-updater.ts:440–470`). Do not reintroduce independent memory routers.
4. Focus doctrine separates witness duty, principles, skills and next-mode proposals. Skill listing does not itself execute those skills.
5. Manual mode proposals already require human confirmation; the original D1–D3 decisions must remain intact outside explicit Auto opt-in (`10-twin-companion-architecture-plan.md:844–850`).
6. Autonomy is already a separate setting (`settings-manager.ts:990–995`). Focus Auto must not become execution authorization.

The right correction is to strengthen input ownership and turn lifetime, not replace the lead/witness model or put another agent behind every reply. A witness prompt is not an independent model review; none is claimed here.

## 5. Architecture reduction and alternatives

**Raw problem:** Chief needs a predictable chosen posture or an explicitly delegated contextual posture, with a truthful account of who led each response.

**Current representation:** text → companion enum, with focus as fallback and mutable continuity. It is lossy: authored control intent, quoted evidence, microtask, phase and arc boundaries collapse into words and a pole.

| Encoding | Cheap operations | Hidden invariant/cost | Judgment |
|---|---|---|---|
| Keep the enum; add regex exceptions | Quick repair of known phrases | Still cannot separate policy choice, inferred work, source authority and request identity; exception growth | Useful only as immediate containment, not the Auto architecture |
| Add `auto` as a sixth ordinary mode | Minimal union/picker edit | Auto is a selection policy, not a sixth kind of work; encourages arbitrary fixed Auto lead and mixed semantics | Reject |
| Separate selected policy, effective work mode and immutable turn decision | Manual override, conservative Auto, replay, source provenance and queue safety become direct operations | More types/state and migration work; still a bounded abstraction of natural intent | Recommend |

The recommended representation preserves the discrete routing inputs and decisions required for replay, but remains a **lossy abstraction of human intent**, not an isomorphic model of the conversation. It reduces search by making a disputed turn inspectable at one stable decision rather than reverse-engineering several mutable overlays.

**Invariants:** one decision per consumed request; manual choice is not ordinary classifier evidence; only authored control intent can override; prompt/stamp/memory agree; Auto changes focus inference, never permissions. Detailed operations and acceptance live in the plan.

## 6. Verification and remaining uncertainty

**Observed:**

- 4 existing suites: 65/65 pass under ordinary package resolution.
- 5 suites, including assistant spacing, under `vitest.source.config.ts`: 74/74 pass.
- Standalone characterization probes exit 0 and reproduce the screenshot route, queue contamination, repeated-decision metadata changes, expanded-skill override, manual-change/ack interaction and four adapter differences.
- Both current shared fixture copies are byte-identical; that does not prove general parity.

**Not performed:** full monorepo suite/typecheck, live GUI/TUI interaction, external model behavior evaluation, installed-build inspection, cached-plugin qualification, full recovery/fork/compaction acceptance or independent peer review. The standalone probes assert current bad behavior to retain evidence; they are not regression acceptance tests for the proposed patch.

**Execution corrections:** an initial package-relative test executable path was wrong from the repo root; it was corrected and rerun successfully. Two exploratory reads targeted nonexistent paths/globs; no conclusions depend on those failed reads. No source was changed to make verification pass.

## 7. Prioritized correction

1. Approve one policy contract, especially manual-focus precedence and Auto opt-in boundaries.
2. Repair R1/R2/R5 together: authored input boundary and immutable decision at request consumption.
3. Establish manual behavior and contextual intent/closure tests, then add conservative Auto using the same resolver.
4. Persist the selected/effective distinction, repair recovery and align the adapter.
5. Reconcile routing doctrine, qualify the actual TUI and installed runtime, then consider default changes separately.

**Next artifact:** [structured patch and Auto plan](companion-routing-auto-plan-2026-11-01.md). **No fixes are claimed by this report.**
