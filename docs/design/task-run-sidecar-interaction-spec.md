# Task Run Sidecar Interaction Specification

Status: proposed UI/UX specification
Scope: Aurelian V2 Workspace Sidecar, Context mode only
Authority: [Task Run / Reviewable Work Loop](../architecture/task-run-factory.md)
Non-scope: implementation, runtime architecture, Task Run state-machine changes, TUI changes, commits, pushes

## Authority and source boundary

The linked Task Run contract is the source of workflow meaning, authority, state obligations, evidence boundaries, approval rules, correction behavior, and memory-promotion rules. This document specifies only how a small projection of that contract should appear and behave in Aurelian's existing Workspace Sidecar. It must not redefine the contract.

The Conductor reference contributes one topology only: review above, operational tools below, separated by a vertical resize boundary. It is a user-supplied pattern to synthesize, not a visual system, product vocabulary, or authority source. No Conductor skin, animation, iconography, or trade dress should be copied.

## Evidence inspected

### Verified in Aurelian V2 source

- `iTermRootTerminalView.m` owns a docked right-side `iTermWorkspaceSidecarView`, with Context, Web, and Design modes, a provenance header, a horizontal resize handle, compact/expanded widths, and a child-panel host that keeps the sidecar outside the terminal render tree.
- Context mode currently gives `iTermContextWorkView` the full remaining body below mode and source chrome.
- `iTermContextWorkView.swift` provides native `Setup · Run · Session` panes. Setup and Run read or edit scripts; Session presents current activity, observed runs, environment/limits, imported work, and source-reset actions.
- `ContextWorkspaceScripts.swift` makes `.aurelian/workspace.toml` the Setup/Run source of truth. Parsing does not execute scripts.
- `PseudoTerminal.m` executes Setup/Run scripts in a new shell tab rather than typing them into the current companion session. “Prompt companion” writes to and focuses the current session.
- `ContextSnapshot.swift` and `ContextWorkModels.swift` already distinguish execution, evaluation, freshness, evidence availability, origin, digest scope, and trust attribution.
- `ContextWorkStore.swift` stores work events append-only in app-owned Application Support and indexes them by work, project locator, and optional session.
- Workspace chrome uses system and monospaced system fonts, semantic label colors, dynamic light/dark appearance, restrained brass for selected meaning, overlay micro-scrollers, and a shared 80–140% chrome zoom scale in `iTermWorkspaceChromeMetrics`.
- Existing resize grammar uses a one-pixel separator with a wider transparent grab area; the Workspace Sidecar itself currently supports pointer-based horizontal resizing.
- Existing accessibility work includes semantic group/radio labels, button labels, symbol descriptions, and reduced-motion checks, but many incumbent sidecar buttons refuse first responder. New Task Run controls must not inherit that keyboard limitation.

### Verified in the running 2O41 UI

- The sidecar opens as a quiet right-hand workspace without replacing the terminal/conversation.
- Context mode shows source provenance, `Setup · Run · Session`, and a large single body region.
- Empty Setup and Run use a centered dashed well with `Prompt companion` and `Edit` actions.
- Empty Session shows import/reset affordances near the top and otherwise remains quiet.
- The inspected live sidecar preserved the terminal as the primary workspace and used system-like segmented controls, light tonal separation, modest type hierarchy, and substantial empty space.

### Inferred or proposed

- A vertical Task Run/operations split does not exist in the inspected source; all splitter dimensions and persistence rules below are design decisions.
- The Conductor topology was supplied descriptively and was not independently inspected here.
- The Task Run projection will require an adapter from the product contract to Aurelian view data; this specification does not choose its storage or transport architecture.

## Spatial decision

In **Context mode only**, divide the existing body below the mode/source chrome into:

1. **Upper — Task Run review:** the consequential work object and its evidence-bearing projection.
2. **Lower — Operations:** the incumbent `Setup · Run · Session` surface, behind a horizontal splitter.

Web, Design, file preview, terminal/conversation, left rail, and global navigation remain unchanged.

The upper region is primary because judgment and authorization are the new user job. The lower region remains continuously available because preparation, execution, and session activity are operational support for that judgment.

### Mapping incumbent surfaces

- **Setup:** remains in the lower dock with its existing script source, edit, save, prompt, and explicit-run behavior.
- **Run:** remains in the lower dock with its existing repeated-command purpose and explicit-run behavior.
- **Session:** remains the lower dock's terminal-adjacent operational lens in v1. It may show activity, raw observed runs, environment/limits, import/reset, and a contextual “Reveal in Terminal” action when a session locator exists.
- **Terminal:** do not add an embedded terminal or a fourth permanent tab. The main terminal/conversation already occupies the workspace. A terminal affordance should focus or reveal the existing shell tab, never duplicate it inside the sidecar.
- **Task Run review:** owns the human-facing objective, state, blocker, approval boundary, next action, and progressively disclosed evidence interpretation. Session may reference the same run but must not duplicate its summary or claim authority.

## Seven-line behavior brief

1. **Thesis:** consequential work becomes inspectable above the tools that prepare and operate it, while the terminal conversation remains undisturbed.
2. **Signature continuity gesture:** selecting an operational result reveals its corresponding evidence in the upper review surface without moving the splitter, changing the lower tab, or losing lower-dock focus/scroll position.
3. **Cold start:** if no Task Run exists, the upper region quietly says that this conversation remains lightweight; Setup, Run, and Session stay usable below.
4. **State-change register:** one human-readable state line and the affected blocker/approval/next-action line update in place; no event feed or conveyor animation appears.
5. **Press grammar:** a press selects or discloses; an explicit labeled action changes authority or execution; disclosure controls never masquerade as approval.
6. **Feedback channel:** text, semantic status, focus, and restrained tone carry change; color and motion are secondary and never the only signal.
7. **Rest state:** objective, current state, approval need if any, and next action sit still on the workspace plane with no animation, counters, avatars, or ambient status clutter.

## Upper review surface

### Resting projection

Show only:

- **Objective** — the consequential outcome, up to two visible lines before expansion.
- **State** — a human phrase, not an internal enum.
- **Blocker** — only when present, including who or what can resolve it.
- **Approval** — only when required, naming the exact bounded action.
- **Next** — one explicit action and owner.

Do not show counts, stage rails, role avatars, token use, operation volume, elapsed theatrics, or a universal progress bar.

### Progressive disclosure

One disclosure region at a time may expose:

- Admitted context and provenance
- Artifacts and disk changes
- Verification claims with addressable evidence and limits
- Risks and unresolved uncertainty
- Append-only corrections
- Memory decision and any explicit promotion request

Disclosure rows use text hierarchy, hairlines, and tonal shifts before cards. A row should open because it changes judgment, not because data exists.

### Approval behavior

When approval is needed:

- state the exact proposed action or memory promotion;
- keep approval separate from correctness or verification;
- use an action-specific label such as `Approve commit of 3 files`, not a generic `Approve` when space allows;
- provide a non-destructive decline/cancel path;
- retain the request and decision as visible history after resolution.

## Human interaction vocabulary

The UI maps contract state into a smaller vocabulary; it does not expose every internal state name.

| Situation | Visible phrase | Required treatment |
|---|---|---|
| Empty Context, no work selected | **No work selected** | Explain how a consequential Task Run appears; keep operations available. |
| Lightweight conversation | **No Task Run for this conversation** | No warning or upgrade pressure. |
| Active bounded work | **Working** | Show objective and next meaningful operation only. |
| Verification underway | **Checking evidence** | Preserve prior evidence; distinguish pending from passed. |
| Human authorization required | **Needs your approval** | Show exact boundary and decision actions. |
| Missing source, decision, access, or prerequisite | **Blocked** | Name blocker, resolver, and recovery action. |
| Work attempt failed | **Failed** | Preserve partial artifacts/evidence; show retry, revise, or stop. |
| Chief or policy stopped work | **Cancelled** | Preserve safe trace and recovery point; do not imply failure. |
| Useful outcome delivered | **Complete** | Show verification limits, memory decision, and next action/stop. |
| Producer/store cannot currently be reached | **Data unavailable** | Show last-known time and retry/reconnect; do not label work failed. |
| Projection/render/update failed but data is recoverable | **Could not update this view** | Keep last known good content, offer retry and diagnostic copy. |

State changes must not reset disclosures, splitter position, lower-dock tab, or user-owned scroll unless the referenced object no longer exists. If it disappears, say so rather than selecting a substitute.

## Lower operational dock

The lower dock begins with the incumbent `Setup · Run · Session` segmented control and reuses the existing content behavior.

Its role boundaries are strict:

- **Setup** prepares the workspace.
- **Run** launches a repeatable operation through the existing explicit path.
- **Session** reports operational activity and links to captured output or the existing terminal.
- **Review** remains above and evidentiary.
- **Memory** never appears as an operational truth source; only its admission decision appears in review.

The dock may be collapsed, but running work continues. Collapse changes visibility, not execution, selection, or authority.

## Vertical splitter contract

Let `H` be the Context body height after existing mode/source chrome.

### Initial geometry

- Default: **64% review / 36% operations**.
- Visible separator: one device-pixel semantic hairline using the incumbent separator color.
- Pointer grab region: 10 pt high across the full content width; cursor changes to vertical resize.
- Review minimum: 200 scaled points.
- Operations minimum: 152 scaled points, enough for tabs plus a useful Setup/Run collapsed editor or Session excerpt.
- Operations maximum: 52% of `H`, while preserving the review minimum.
- Fixed dimensions scale through the incumbent workspace chrome scale; content must still determine larger minima under enlarged text.

### Pointer and keyboard resizing

- Dragging resizes continuously and clamps at both minima.
- Dragging the lower region within 24 pt of its collapsed height snaps it closed only after pointer release.
- The splitter is keyboard focusable with separator semantics and an accessible value such as `Review 64%, Operations 36%`.
- With splitter focus: `Up` enlarges review, `Down` enlarges operations; default step is 8 pt and `Shift` uses 32 pt.
- `Return` toggles lower-dock collapse/restore.
- Double-click restores the default 64/36 proportion; it does not collapse.

### Collapse, restore, and focus

- A labeled disclosure control in the operations header collapses/restores the dock; the divider itself is not the only control.
- Collapsed height is one 36-scaled-point header showing `Operations`, selected tab, and restore control.
- Restore returns to the last non-collapsed proportion.
- If focus was inside the dock when it collapsed, focus moves to the restore control. Restoring returns focus to the prior descendant if it still exists; otherwise to the selected lower tab.
- A Task Run state change never auto-expands the dock. An operational error may mark the collapsed header and announce once, but Chief retains layout ownership.

### Persistence

Persist normalized split ratio and collapsed state **per workspace/project locator**, not per Task Run or terminal session. Setup/Run are folder-level and the sidecar follows workspace context; switching shell sessions must not make the divider jump.

- If no stable workspace locator exists, persistence is window-local only.
- Do not persist transient focus, disclosure, approval hover, or scroll positions as workflow authority.
- Clamp a restored ratio against current text scale and window size before display.

### Narrow and short windows

- Width: preserve Aurelian's existing Context sidecar constraints. Both regions stay single-column; no horizontal scrolling is introduced. Paths truncate in the middle; objective truncates by line count; state, blocker, approval, and next action wrap.
- If `H` cannot satisfy both minima, keep the focused region usable and compress the other to its summary/header form.
- With neither region focused, operations collapse first and review receives the remaining height.
- At severe short height, review remains a compact objective/state/next strip while an explicitly opened operations dock uses the rest. Closing operations restores the full review. No floating overlay or nested modal is introduced.
- Resizing the window never changes workflow state or discards draft script edits.

## Visual and interaction character

- Use the incumbent workspace material plane, semantic text colors, system typography, shared chrome scale, restrained brass, overlay scrollers, and one-pixel hairlines.
- Hierarchy comes from space, type weight, line measure, and tonal shifts before boxes.
- Reserve brass for current focus, a selected relationship, or an authorization boundary—not general decoration.
- Avoid decorative glass, stacked card chrome, gradients used as intelligence, mascot swarms, avatar/persona indicators, factory language, live conveyors, animated stage maps, and persistent status islands.
- Never call the visible surface a factory. Use `Task Run`, `Review`, `Operations`, `Evidence`, `Approval`, and `Next`.
- The projection should feel quieter when more work is happening, not noisier.

## Accessibility, localization, and resilience

### Keyboard and focus

- Logical order: sidecar mode control → review heading/summary → visible disclosures/actions → splitter → lower tabs → selected lower content.
- Every new disclosure, approval control, splitter, collapse control, and retry action participates in keyboard focus with an unmistakable system-compatible focus ring.
- Do not apply the incumbent `refusesFirstResponder` pattern to new consequential controls.
- Opening evidence preserves the invoking control as the return focus target.

### Screen readers

- Expose `Task Run review` and `Operations` as named groups with headings.
- State, blocker, approval need, and next action have distinct labels and values; do not concatenate them into an unparseable status sentence.
- The splitter exposes separator role, orientation, percentage value, min/max, and increment/decrement actions.
- Announce meaningful transitions once: approval requested, blocked, failed, complete, data unavailable. Do not announce streaming operations or repeated unchanged status.
- Verification status includes evidence label and limitation; color or icon alone is insufficient.

### Motion, type, contrast, and targets

- Reduced motion: splitter, collapse, disclosure, and state changes are immediate. Any future transition must explain spatial continuity, stay brief, and be removed when macOS Reduce Motion is enabled.
- Enlarged text/chrome: use system fonts and the existing 80–140% workspace scale; allow wrapping and content-derived minima rather than clipping fixed rows.
- Contrast at rest: normal text meets 4.5:1 and large/non-text boundaries meet 3:1 against the resolved material plane. Disabled text remains legible and never carries essential evidence.
- Pointer controls are at least 28×28 pt; approval/cancel controls use at least a 32-pt height. The full-width splitter provides a 10-pt grab target around its one-pixel line. No action depends on a tiny icon-only target.

### Truncation and localization

- Objective: two lines at rest, full text on disclosure and as accessibility value.
- State, approval boundary, blocker, and next action: wrap; never ellipsize away the operative noun or owner.
- Paths and digests: middle-truncate visually; preserve exact value in tooltip, copy action, and accessibility value.
- All strings are localizable. Layout must tolerate 40% label expansion without overlap; controls reflow before text shrinks.
- Dates, durations, pluralization, and list conjunctions use locale-aware formatting.

## Compact text wireframes

### Resting

```text
TASK RUN
Refine sidecar review without displacing conversation
Working
Next  Inspect Aurelian's incumbent Context surface

────────────────────────────────────────────────────
OPERATIONS                                      ▴
[ Setup ] [ Run ] [ Session ]
…selected incumbent pane…
```

### Expanded evidence

```text
TASK RUN
Refine sidecar review without displacing conversation
Checking evidence
Next  Compare the interaction spec to source and live UI

▾ Context & provenance
  Aurelian source · live 2O41 UI · Task Run contract
▾ Artifacts
  task-run-sidecar-interaction-spec.md
▾ Verification
  Source mapping inspected · live layout inspected
▸ Risks & corrections
▸ Memory decision

────────────────────────────────────────────────────
OPERATIONS · SESSION                            ▴
…activity and raw observed run links…
```

### Approval needed

```text
TASK RUN
Adopt the split review/operations Context surface
Needs your approval
Approval  Begin implementation planning for this specification
Next      Chief accepts or declines the bounded design decision

[ Approve implementation planning ]  [ Decline ]

────────────────────────────────────────────────────
OPERATIONS · SESSION                            ▴
```

### Blocked

```text
TASK RUN
Verify the Task Run projection against real data
Blocked
Blocker  No Task Run producer data is available
Needed   Connect a source or select an imported work record
Next     Chief chooses a source; no action runs automatically

▸ Last known evidence

────────────────────────────────────────────────────
OPERATIONS · SESSION                            ▴
```

### Lower dock collapsed

```text
TASK RUN
Refine sidecar review without displacing conversation
Complete
Next  Chief decides whether to authorize implementation planning

▸ Context & provenance
▸ Artifacts
▸ Verification
▸ Risks & corrections
▸ Memory decision

────────────────────────────────────────────────────
OPERATIONS · SESSION                            ▾
```

## Likely implementation mapping — inspection only

No file changes are authorized. A later implementation plan would likely inspect these existing areas:

- `sources/TerminalView/iTermRootTerminalView.m`
  - `iTermWorkspaceSidecarView`
  - Context-mode layout below provenance chrome
  - current child-panel hosting, sidecar width constraints, appearance, and horizontal resize behavior
- `sources/ContextWorkflow/iTermContextWorkView.swift`
  - incumbent Setup/Run/Session lower dock
  - keyboard/accessibility corrections for controls that currently refuse first responder
- `sources/ContextWorkflow/ContextSnapshot.swift`
  - existing presentation model for activity, runs, evidence, limitations, scripts, and provenance
- `sources/ContextWorkflow/ContextWorkModels.swift`
  - existing typed distinctions for execution, evaluation, freshness, evidence availability, and trust attribution
- `sources/ContextWorkflow/ContextWorkCoordinator.swift`
  - workspace/session selection and snapshot publication; not Task Run authority
- `sources/ContextWorkflow/ContextWorkStore.swift`
  - append-only incumbent work data; not a substitute for the Task Run contract or durable memory
- `sources/TerminalView/PseudoTerminal.m`
  - explicit Setup/Run execution, companion focus, terminal reveal, and Context delegate wiring
- `sources/TerminalView/iTermWorkspaceChromeMetrics.{h,m}`
  - shared chrome scaling
- `sources/TerminalView/iTermRightGutterController.swift`
  - incumbent one-pixel-divider-plus-grab-region interaction reference; reuse the behavior principle, not necessarily the component
- `docs/architecture/task-run-factory.md` and `docs/architecture/reviewable-artifact-contract.md`
  - product authority and exact artifact/evidence binding

A later plan must first decide the Task Run projection boundary and data adapter. It must not infer runtime architecture from these likely UI touchpoints.

## Main cut and tradeoff

### Main cut

Do not create a universal dashboard or a second terminal. The sidecar gets one review region and one operational dock. Setup remains operational, review remains evidentiary, Session remains terminal-adjacent activity, and memory remains context rather than authority.

### Tradeoff

The split keeps evidence and tools simultaneously available, but each region receives less vertical space and introduces a persistent layout control. At the current narrow Context width, two scrollable regions can increase focus and scroll ambiguity. Progressive disclosure, conservative minima, focus-preserving collapse, and short-window compaction are required to keep the benefit larger than the operational weight.

## Representative usability trial

Use one consequential Twin-Sparrow engineering task that:

1. starts in lightweight conversation;
2. becomes a Task Run after a file-changing objective is accepted;
3. uses Setup or Run below;
4. produces an artifact and verification evidence;
5. requests one exact human approval;
6. encounters one recoverable blocker or failed check;
7. completes or is cancelled and remains recoverable.

Observe whether Chief can, without transcript reconstruction:

- state the objective and current human state;
- find the evidence behind a verification claim;
- distinguish raw Session activity from reviewed evidence;
- identify the exact approval boundary;
- recover after the blocker/failure;
- return to the terminal conversation with prior focus and context intact.

Compare against the incumbent single-body Context surface. Record time-to-orientation, wrong-surface navigation, missed approval boundaries, transcript rereads, and successful recovery—not aesthetic preference alone.

## Falsification condition

> If the split surface adds ceremony or reduces conversation/workspace clarity without improving judgment, provenance, approval clarity, or recovery, do not scale it. Keep Task Run review as a smaller attached trace instead.

## Exact human decision needed

Before implementation planning, Chief must decide:

> Should Aurelian Context mode adopt this **64/36 review-above-operations split**, preserving `Setup · Run · Session` as the lower dock, treating Session as the terminal-adjacent activity lens, and adding no embedded terminal or factory dashboard?

A “yes” authorizes implementation planning only. It does not authorize code changes, runtime work, TUI changes, commits, pushes, or durable memory promotion.
