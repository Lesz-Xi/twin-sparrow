# Native artifacts · create here, keep here, bring back

**Status:** Chief approved the bounded implementation in conversation. Native source/static milestone implemented; release qualification and real-TUI acceptance remain open.

### Pre-commit audit and explicit Git authorization

Chief subsequently requested `/audit`, then commit and push of this change. The audit fixed SDK read-only/store configuration loss and public-stop inspector cleanup. The native-only candidate was reconstructed on `63b5053` without unrelated pending systems: **1,059 source tests and 1,244 full workspace tests pass**, root typecheck passes, new-feature lint is clean. Shared-file lint retains the unchanged Aurelian control-handler debt. The shared tree also passes 117 focused integration checks. See `docs/patches/native-artifacts-quick-audit.md` and its evidence JSON for exact scope, assumptions and boundaries.

Git commit/push is now explicitly authorized for the reviewed source/static slice; CLI rebuilding, installation, package publication, paid operations and active rendering are not. Real-TUI/real-font acceptance remains open. The initial receipt below is historical shared-checkout evidence, not the final isolated commit's test result.

### Initial execution receipt (before the pre-commit audit)

- Native create/revise/read/list, immutable source retention, runtime provenance and project scope are implemented through the normal tool/SDK/session path.
- Singular `/artifact` authors/revises through the bundled skill at `packages/coding-agent/skills/artifact/SKILL.md`; plural `/artifacts` retrieves the shelf. Chief explicitly requested the authoring skill during implementation.
- Shelf source inspection, exact-revision staging, draft/focus restoration and explicit no-overwrite export are implemented. A copied locator is not model source admission.
- Send acceptance is signalled after a queue owns the sealed payload, or after the user message reaches the agent transcript (`message_end`), not during preparation or `message_start`. Provider failure after acceptance does not reattach the source to a later draft.
- Author verification caught a real cross-process release race. Writer release now atomically moves its nonempty lease back to its unique private path before cleanup; it never recursively removes the shared `.writer` path. Six contention rounds, each with two separate Node processes, check one success/one stale-head conflict, retained source and complete cleanup.
- Preview is **inert escaped source inspection only**, not rendered artifact HTML or a qualified active-script sandbox. This is the explicitly permitted source/static milestone from §13, not the finished interactive artifact experience.
- Metadata listing is derived from authoritative manifests; no separate cache/index authority was introduced. Project moves remain an explicit reconciliation problem.

**Verification:** 112/112 focused tests across nine files; root `tsgo --noEmit`, new-feature Biome and `git diff --check` pass. Full source verification: 1,607 passed, three failed, one skipped (151 files). Full workspace: 1,861 passed, three failed, one skipped. The three failures are the existing create-paper candidate version expectation (2.1.0 versus observed 3.1.0), and actual-source terminal image/control-sequence diagnostics at 80/160 columns. Disabling the embedded-terminal/event-bridge flags does not remove the latter failures, so they are not attributed solely to those flags. The earlier MCP progress failure did not reproduce in either final full run or isolation. No failing expectation or golden was weakened to force green.

**Lint gate:** shared-file Biome still reports nine control-character-regex errors in `executeAurelianControlInput`, whose complete method body is byte-for-byte unchanged from HEAD; existing warnings remain. New feature modules/tests are clean. Author verification is not independent approval.

**Visual gate:** real components are painted into ANSI/text frames at 60/100/160 columns, including staged-source frames, under `packages/coding-agent/test/__frames__/native-artifacts/`. Chief's real-font/real-TUI acceptance and Paper parity are not claimed. Installed Twin-Sparrow CLI/runtime has not been rebuilt or published; no commit/push/install/cloud operation was performed. The required workspace test command invokes codex-shim's own pretest build; that is not a Twin-Sparrow CLI publication.

Local evidence logs: `/tmp/twin-native-focused-final.log`, `/tmp/twin-native-full-source-final.log`, `/tmp/twin-native-workspace-final.log`, `/tmp/twin-native-typecheck-final.log`, `/tmp/twin-native-feature-lint-final.log`, `/tmp/twin-native-shared-lint-final.log`, `/tmp/twin-native-control-lint.log`, `/tmp/twin-native-gate-isolation.log`. User workflow: `docs/artifacts.md`.

**Prepared:** 2026-11-02, device-local date.

**Decision owner:** Chief. Product convergence: think-different; object encoding: pearl-representation (Quick).

**Scope:** native artifact creation in Twin-Sparrow. This is not a Claude account gallery or a Claude Code publication importer.

Chief's clarification supersedes the creation cut and external-service architecture in `13-artifacts-shelf-handoff-prompt.md`. That handoff remains reference material for folder scope, Folio-quiet rows and honest attachment. This document is the single working plan for the new scope. No implementation, runtime publication, installation, commit or push is authorized by this document alone.

## 1. Inherited representation

The original handoff treats an artifact as an externally published Claude page: a URL, optional local source, and inferred or manually recorded filing. Twin-Sparrow would discover and display what another system created.

That representation can build a useful importer, but cannot fulfill Chief's corrected request: make the artifact inside Twin-Sparrow in the first place. A successful picker is not evidence of native artifact creation.

## 2. Lived transformation

Chief asks for a made thing in an ordinary Twin-Sparrow conversation. Twin-Sparrow creates and saves it with project and thread provenance. Chief can preview it, ask for a revision of the same thing, close the session, find it again in that project's shelf, and attach the exact version he chooses to another prompt.

**Central loop:** create → preview → revise → keep → reopen or attach.

There is no Claude account prerequisite, publication step, scratchpad dependency, URL-copying task or manual filing step between creation and preservation.

## 3. Real object of design

**A project-bound, revisable work product with owned source.** The shelf is its retrieval view; the preview is its renderer; a staged reference is a version-specific admission into a conversation. These are operations on one object, not three independent products.

## 4. Representation decision

### Encoding comparison

Raw situation: a person and an agent need to make, inspect, change and retrieve a work product without losing its identity, source or origin.

| Encoding | Cheap operations | Expensive or hidden operations | Invariant made visible | Cost |
|---|---|---|---|---|
| Existing external-page index; a lossy projection of publications | List, open link, file a known URL | Create locally, guarantee source retention, identify an exact revision | URL identity, when known; not retained content identity | Private-format/account coupling; unavailable source is common |
| Ordinary generated file; preserves its current bytes but loses prior states when overwritten | Write, edit, export using existing tools | Distinguish intentional artifacts from incidental files; retrieve an old version independently of Git; attach a stable version | Current path and bytes, not persistent work-product identity | Lowest new machinery; Chief still reconstructs provenance and history |
| **Native object plus immutable revisions; recommended** | Create, revise by identity, reopen, stage an exact saved version | Arbitrary file editing/import needs explicit adoption; requires durable storage | Artifact ID, revision digest, runtime-bound project/thread origin | Store, conflict handling and a constrained preview boundary |

The native record preserves source and provenance for its declared scope; the shelf remains a deliberately lossy metadata projection. It does not preserve or replay a whole conversation.

**Search reduction:** Chief selects one identity and version instead of searching conversations, generated filenames, temporary directories and account galleries. A terminal row remains compact; the agent receives a typed ID/revision and admitted source rather than a transcript dump.

### Proposed v1 object contract

- `NativeArtifact`: stable opaque ID, title, format, creation time, canonical project path, originating session/entry reference when available, current revision pointer.
- `ArtifactRevision`: immutable revision ID, parent revision, UTF-8 source, digest, byte count, creation time and producing-session reference. Keep both original and revision provenance.
- `ArtifactReference`: artifact ID + exact revision ID + digest + declared admission kind. Never an unqualified alias for “latest”.
- `Shelf`: a query over native artifact metadata, not another authoritative copy of artifact content.
- Project/session provenance comes from the runtime, not model-supplied paths or a title guess. An unavailable entry ID is recorded as unavailable, not invented.
- An ordinary `write` or fenced code block does not silently become an artifact. The native creation operation returns success only after durable registration and source persistence.
- Keep `core/native-artifacts/` separate from `core/reviewable-artifacts/`. A created HTML page is not an approval record. Creation never implies approval, review, execution permission or publication.

### Initial format and storage recommendation

**First format: self-contained HTML with inline CSS and optional JavaScript.** This supports documents, visual studies and small interactive explainers without a React build service or dependency installation. Active scripting has its own preview release gate; saving source does not run it.

Use `getAgentDir()` rather than a hard-coded home path. Proposed durable root:

```text
<agentDir>/artifacts/native/
  <artifact-id>/
    manifest.json
    revisions/<revision-id>/source.html
    revisions/<revision-id>/metadata.json
  index.json                    # rebuildable metadata cache, not source authority
```

Sources are associated with a project but are **not silently written into its Git checkout**. Source export to a chosen project path is explicit and reports destination/overwrite requirements. Keep export of ordinary source files available to limit lock-in.

Canonical project paths are recorded and checked; lossy session-directory encodings must not be treated as unique project identity. Descendant queries use path-component boundaries, not string-prefix matching. Do not change existing session-key behavior merely to build this feature. A moved or missing folder is disclosed; v1 does not guess its new location or rewrite its origin.

## 5. Product soul

> What we make in Twin-Sparrow remains an inspectable, revisable part of its project, with the exact source and version visible whenever it is brought back into conversation.

This rejects an account gallery, a shelf without creation, a disposable browser preview, and an attachment that silently substitutes a newer version.

## 6. Operations applied

1. **Raise the baseline:** creation captures source, identity and provenance together; Chief does not reconstruct them afterward.
2. **Integrate the lived path:** creation, revision, preview, shelf retrieval and explicit reference staging use one native object.
3. **Preserve boundaries:** source persistence is not script execution; opening is not attaching; staging is not sending; creation is not approval or cloud publication.
4. **Make machinery recede:** ordinary conversation invokes one native artifact capability through existing agent tool dispatch. No provider account or artifact mode switch is required.
5. **Use focus negatively:** prove one complete creation loop before building an importer, framework platform or permanent dashboard.

## 7. Preserved direction, inventions and cuts

**Fidelity lane: adaptation.** Preserve the handoff's folder-first retrieval and start-screen/Folio-quiet list idiom; change the ownership and creation mechanism. This is neither a Claude UI copy nor a pixel reconstruction of unseen Paper boards.

| Preserve | Invent for this scope | Cut or defer |
|---|---|---|
| `/artifacts`; current project first; subfolder groups before own items; explicit all-project scope | Native create/revise/read/list capability and durable revisions | Claude transcript scanning, account listing and manual refresh |
| `▸`, selected band, keys on selected row, existing theme tokens, width guards | Exact-revision source staging through the existing submission lifecycle | Account-wide unfiled count, ownership tabs, remote rename/delete/pin |
| Open, attach, remove staged reference, source/provenance inspection | Preview tied to a saved revision, explicit source export | React/npm compilation, arbitrary executables, cloud hosting, public sharing |
| Existing session and composer ownership | Revision-conflict feedback and recoverable save failures | A permanent side panel, startup row, visual editor, artifact marketplace |

All successfully created native artifacts have project provenance, so an account-wide “not filed yet · unknown” row no longer belongs in this native v1. That earlier fallback describes the external importer only. Revisit importing and filing as a separate decision, not a hidden prerequisite.

Additional formats, local pinning, re-filing and a full version-browser UI can follow real use. Retain old source revisions in the store and provide exact-version retrieval; do not make a version timeline a prerequisite for v1.

## 8. Integrations and interface consequences

### Conversation → creation → revision

Chief asks naturally, for example, “Create an interactive explanation of this idea.” A native `artifact` capability is proposed with typed create/revise/read/list operations. Exact tool names/schema are settled in P0.

The tool uses the normal dispatch, mutation, cancellation and approval boundaries. It cannot grant itself permissions or make plan mode executable. Revisions require the expected current revision: concurrent or stale edits fail with a conflict instead of overwriting another session's work. Read/list remain separable from mutation permissions.

Return a compact receipt: title, ID, revision, digest, saved state and available actions. Do not echo the complete source in the tool result or claim a preview was opened when it was merely saved. No additional provider, background agent or second model subscription is introduced.

### Artifact → preview

The TUI owns actions and provenance; the browser initially renders HTML. “Native” describes creation, ownership, persistence and workflow—not an assertion that a terminal paints a web page. An Aurelian sidecar is a later host integration unless a supported embedding path is verified.

Opening a preview is an explicit action, independent of creation. It names the exact revision. Updating source does not silently replace a version Chief is inspecting; offer an explicit refresh to the new version. Closing a preview does not delete an artifact. Preview failure must leave source/revision data intact.

Use one lifecycle-owned loopback preview host if that route survives P0. It is an internal service of the existing TUI process, not another application entry point, and exposes only registered revision resources—not a directory server over the project or agent home. Reuse the existing browser-opening/lifecycle conventions only after inspection; do not copy the sketch server's security assumptions.

### Shelf → composer → send

`/artifacts` replaces the composer using `showSelector()`, preserving the transcript and restoring focus on close. The selected row offers preview and attach; attachment returns to the draft without sending it. Typing filters; labels, control-key conflicts and Unicode/wide-title cases are tested rather than left implicit.

A staged row identifies title, revision, source byte count and “Not sent”. Chief can inspect/remove it. On send, the model receives the exact admitted UTF-8 source plus artifact/revision provenance, not a screenshot, a claim to have read the rendered page, a local browser URL it cannot access, or the originating transcript.

Reuse Context Aperture's current-turn staging, size accounting and submission transaction. Add a narrowly typed native-artifact admission resolved by ID/revision/digest. Do not globally allow paths beneath `.twin-sparrow`, relax sensitive-file exclusions, forge a `readable_path`, or build an independently consuming second attachment queue.

A revision created after staging does not change the staged version. Disclose newer availability and require explicit replacement. A missing or mismatched saved revision blocks sending that reference and retains the draft; never silently send a broken pointer. If the user explicitly removes it, the ordinary message can proceed.

Define submission acceptance separately from provider completion. Before queue/request acceptance, preparation failure preserves the draft and staged references. After acceptance, the sealed source payload belongs to that accepted message; a provider error must offer explicit retry/recovery of that payload, not automatically reattach it to a later draft or duplicate an accepted message. P0 must locate this boundary in the current runtime; the existing begin/finish guards alone do not prove end-to-end delivery or retry correctness.

## 9. System and trust contracts

### Persistence and recovery

- Write source and revision metadata durably before committing the current-head pointer. Use atomic replacement; rebuild the index from validated manifests/revisions.
- Atomic rename alone does not prevent concurrent lost updates. P0 must qualify cross-process writer arbitration and expected-revision checking; an in-process queue alone is insufficient for multiple TUI sessions.
- A failed/cancelled save cannot claim success, replace the prior head or erase prior revisions. Test cancellation before and after the commit boundary; a committed result is reported as committed, not falsely rolled back.
- Recovery may remove or quarantine incomplete temporary records, but must not silently delete a valid revision. User-owned titles/metadata must not be lost in cache rebuilds.
- No source payloads, private project names or preview capabilities in committed fixtures/logs. Use restrictive local permissions. Do not perform automatic historical source deletion in v1.
- Propose a 128 KiB first-release UTF-8 source bound, matching the current text-reference per-file ceiling; respect existing 256 KiB aggregate and eight-reference limits when attaching. Qualify total storage/quota behavior in P0. Refuse visibly when a bound is exceeded; no silent truncation, dependency fetching or quota eviction.

### Preview safety: release gate, not a slogan

- Generated HTML/JS is untrusted content. A familiar theme or a source label does not establish safety.
- No shell, Node APIs, Electron bridge, tool invocation, project filesystem access, credentials or provider-token injection in preview content.
- Bind only to loopback; validate host/origin/methods as applicable; use unguessable scoped capabilities and bounded reads. Never expose the agent-home directory or mutable control endpoints to the page.
- Separate trusted preview controls from untrusted content. Qualify sandbox/CSP behavior, opaque-origin restrictions and content escaping; do not combine script execution with access to the trusted host origin.
- Default policy forbids dependency downloads and external network resources. Test attempted fetches, frames, popups, navigation, forms, downloads and attempts to reach local/private endpoints. CSP plus an iframe is not proof of comprehensive network or process isolation.
- Active-script preview ships only after the chosen host demonstrates its stated restrictions and failure handling. If a system browser cannot enforce the required policy, use source/static inspection until a stronger host is qualified; do not quietly relax the boundary or describe it as a security sandbox.
- Bound concurrent preview instances and qualify shutdown, stale capability invalidation and resource cleanup. No preview server starts merely by listing artifacts.

### Attachment and approval

- Source is explicit, once-per-submission context retained in normal conversation history, not an automatic memory admission. State that disclosure before sending.
- Treat admitted content as data. Labels are not a claim that prompt injection has been solved.
- Recheck revision identity/digest at admission and the send boundary. Exact immutable source prevents a change between staging and sending from changing the promised payload.
- No preview, remote publication, filesystem export or context send piggybacks invisibly on a create operation.

## 10. Infrastructure consequences

- **Context:** shelf/list responses carry metadata; source loads only for an explicit read/revision/attachment. No transcript replay or automatic injection of all project artifacts.
- **Memory:** the native store retains work products, not beliefs or preferences. No automatic indexing into long-term memory; a normal conversation may retain explicitly sent source.
- **Reviewable planning:** this plan is inspectable and awaits Chief's approval. Existing plan/spec approval artifacts remain a separate authority system; reference them by identity if a future feature needs that relationship, never merge the two stores by name.
- **Delegation:** no new agent role or peer dependency is required for v1. Independent security/architecture review is a later verification role, not a background author or automatic paid operation.

## 11. Evidence status and source map

These are observations of the shared, dirty checkout at HEAD `63b5053`, not claims that the proposed feature already exists. Re-read before implementation; concurrent changes must be preserved.

| Status | Observation and implication | Inspected source |
|---|---|---|
| Fact | The original handoff explicitly deferred native publishing/creation and depended on external pages. Chief subsequently rejected that boundary. | `13-artifacts-shelf-handoff-prompt.md`, Cuts and Store; conversation clarification |
| Fact | The native default/all tool factories currently expose read/bash/edit/write and other listed tools, not a native artifact creator. Tool registration and SDK/default-tool surfaces need parity checks. | `packages/coding-agent/src/core/tools/index.ts:185-314`; `packages/coding-agent/src/core/sdk.ts` factory use; `packages/coding-agent/src/core/agent-session.ts:4783` |
| Fact | `showSelector()` replaces and restores the editor; `arcLines()` supplies the selected-row idiom. | `packages/coding-agent/src/modes/interactive/interactive-mode.ts:1443-1490,11044-11063` |
| Fact | Session runtime exposes cwd, session ID/file and current leaf; native provenance need not be inferred from titles or foreign transcripts. | `packages/coding-agent/src/core/session-manager.ts`, `getCwd`, `getSessionId`, `getSessionFile`, `getLeafId` |
| Fact | Reviewable artifacts are approval/evaluation records with their own kinds and gates; `/artifact-section` and `/artifact-action` are hidden from the palette. | `packages/coding-agent/src/core/reviewable-artifacts/types.ts`; `packages/coding-agent/src/core/slash-commands.ts:38-44` |
| Fact | Context Aperture stores admitted source snapshots and has begin/finish/cancel submission guards. The send path supplies source bytes/digests in `composer.context_sources`. | `packages/coding-agent/src/modes/interactive/components/context-aperture.ts:314-371`; `packages/coding-agent/src/modes/interactive/interactive-mode.ts:7753-7837` |
| Fact | Generic reference admission rejects `.twin-sparrow` paths; limits are 128 KiB/file, 256 KiB total and eight files. A direct private-path attachment would fail. | `packages/coding-agent/src/modes/interactive/context-aperture-files.ts:14-22,57-64,103-112` |
| Fact | `/draw` already has an internally owned loopback server, browser opener and session-shutdown handler. It is a lifecycle precedent, not a qualified artifact sandbox. | `packages/coding-agent/src/core/draw/draw-extension.ts:91-168,306-320` |
| Fact, narrow | One authorized CLI probe used Max/claude.ai authentication after API/provider overrides were removed. With `--tools Artifact`, plan permissions and one model turn, init reported `tools: []`; no account entries were returned. This does not prove all supported routes are unavailable. No retry was run. | Local-only `/var/folders/fg/41nnqq515td4lj4c4b26m6580000gn/T/twin-artifact-spike-n328ncgq/`; raw responses are not committed |
| Unverified | Paper's three Artifact UI Design boards could not be read because Paper Desktop was not running. The proposed plan relies on the handoff's textual direction and inspected TUI code, not unseen pixels. | Prior Paper MCP unavailable response |
| Inference | Immutable revisions and project-bound creation remove the source-loss and provenance-search burden of a URL shelf. | Comparison in §4; needs the acceptance trial below |
| Hypothesis | Chief can complete the creation/revision/retrieval loop with less searching and no external publisher. | Test in §14; not yet measured |

Paper inspection is a dependent visual-design preflight for P4, not a blocker to defining the native object or writing headless tests. Do not claim Paper parity before inspection.

## 12. Implementation sequence and exit gates

| Phase | Deliverable | Completion gate |
|---|---|---|
| **P0 · Freeze the native contract** | Exact native operation schemas, permission classification, storage transaction/conflict policy, resource bounds and preview threat model. Map native tool registration and common attachment seams. | Architecture/security review identifies the commit boundary, validates ID-bound private-source admission and qualifies the preview route or explicitly leaves active scripts blocked. No assumed `@path` capability or unsupported sidecar claim. |
| **P1 · Create and keep a real object** | `core/native-artifacts/` types/store, immutable revision persistence, pure project query and tests; one native capability through existing tool dispatch. | A deterministic fake-provider/tool-dispatch test creates r1, revises the same ID to r2, reloads from disk and retrieves both exact sources. No UI, real provider call or external service is needed to prove this. Default/SDK/interactive/read-only permission surfaces behave consistently. |
| **P2 · Preview a saved revision** | Lifecycle-owned preview adapter and explicit open action; safe source/static fallback. | Preview identity equals the saved revision; malicious fixtures cannot reach the forbidden capabilities under the declared policy; open failures, cancellation and shutdown release owned resources. Active scripting remains blocked if its gate fails. |
| **P3 · Bring it back truthfully** | Typed native-artifact source admission integrated into Context Aperture and existing submission preparation, not a second send path. | Stage r2, create r3, and prove the eventual payload is still exactly r2 unless Chief replaces it. Test removal, compaction, cancellation, queueing and the acceptance boundary: pre-acceptance failure retains staging; post-acceptance provider failure preserves the sealed message for explicit recovery without duplicate attachment. Existing sensitive-path tests still pass. |
| **P4 · Retrieve in our language** | `/artifacts` registration/help/palette, current-project and descendant shelves, filtering, selected-row actions and source export; Paper preflight if available. | In project A, only A's own items and descendant groups appear by default; B requires explicit widening. Esc restores editor/focus and preserves the draft. Match inspected Folio conventions, not Claude tabs. |
| **P5 · Prove the whole loop** | Synthetic-session/tool-dispatch regression coverage, painted terminal frames, browser evidence under the qualified policy, docs/changelog and implementation receipt. | Run §14 including persistence/restart and actual model-input inspection. Paint at 60/100/160 columns and one staged-reference frame. Chief reviews a real-font frame before visual completion. No publication/commit/push inferred from passing tests. |

P1 is the first implementation slice after P0's contract: prove native creation and durable revision before spending effort on the shelf. A shelf-only prototype cannot close P1.

### Proposed code boundaries, not existing modules

- `core/native-artifacts/`: model, store/transactions, project query and revision resolver. No TUI dependency.
- Native tool definition/dispatch adapter: use existing factories and approval policy; test default/SDK/interactive parity. Do not bypass `AgentSession`.
- Preview adapter/host: reads an authorized immutable revision; cannot mutate the source store or call agent tools.
- Shelf selector: pure render/input state and callbacks; no direct storage writes.
- Context Aperture/common submission adapter: one source-admission and consumption transaction for local files and native references; preserve the local-file denylist.
- Existing `core/reviewable-artifacts/`, companion continuity/routing and provider authentication remain outside implementation scope except for explicit reference integration already reviewed in P0.

### Verification layers

1. Unit tests: schema and format validation, canonical project scope, atomicity, conflicts across processes, crash recovery, cancellation and size/quota failures.
2. Tool/runtime tests: real dispatch with mocked generation, producing runtime identity, no alternate generator/provider path, read-only/plan restrictions and honest saved receipts.
3. Context tests: exact source serialization, existing byte/count budgets, duplicate reference behavior, staged-version stability, blocked/corrupt sources, submit failure/retry and session/draft lifetime.
4. Preview negative tests: path traversal/symlinks, unknown IDs, invalid capabilities, unexpected methods/origins, source escaping, external-resource/navigation attempts, access to host controls and cleanup.
5. Terminal frames: empty/nonempty, own/descendant/all-project scope, long and wide titles, selected-only help, narrow width, restored focus, staged reference and visible failures. Use the real selector/composer path; qualify the frame harness because its documented overlay path is currently missing.
6. Run relevant existing source-resolution tests, package type/lint checks and the required full suite before shipping. Test outcomes do not establish independent review or Chief's real-font acceptance. Build/runtime publication only when authorized; no automatic dev server or dependency installation.

## 13. Tradeoff

**Recommended:** a first-class native object and source store, with HTML first and an external browser used only as a qualified renderer.

Gains: no third-party publishing dependency, persistent source, stable project/thread provenance, exact-version reuse and one recoverable workflow.

Costs: revision storage and cross-process consistency are more work than a link index; private app storage is less portable than files already in Git; project moves need explicit reconciliation; source limits exclude large bundles; safe preview restrictions exclude some web behavior. Ordinary source export reduces lock-in but does not make project moves automatic. Browser rendering is not an embedded Aurelian panel.

If a complete active-script preview boundary cannot be demonstrated, label the result a source/static artifact milestone—not the finished interactive artifact experience. Do not substitute a successful shelf or static screenshot for the promised loop.

## 14. Acceptance test

Use one small HTML explainer, two temporary project directories and synthetic content. No paid model call is required for the automated proof.

1. In project A, ask for the artifact through the normal agent tool path. It becomes a saved native object r1 without Claude Code, account scraping, manual file registration or source in `/tmp`.
2. Open r1 explicitly and inspect the visible revision label and preview behavior under the qualified policy.
3. Ask for one change. The object keeps its ID, gains r2 and retains r1 exactly. A stale second writer receives a conflict rather than clobbering r2.
4. End/restart the TUI session. `/artifacts` in A finds the object and originating thread reference. Project B does not see it by default; explicit all-project scope can retrieve it. A deleted conversation does not delete artifact source or invent a replacement origin.
5. Stage r2 for a new message. The composer says its title, revision, source byte count and “Not sent”; no model input is emitted by staging or previewing.
6. Produce r3 while r2 is staged. The staged reference remains r2 and discloses the newer version; Chief can explicitly replace or remove it.
7. Send a prompt about the staged version. Capture mocked-provider input and match its source bytes/digest and artifact/revision IDs to r2. There is no original transcript, screenshot claim, private credential or automatic memory admission.
8. Repeat with missing/corrupt source, oversize input, interrupted save, failed preview and failed submission. Each failure is visible and recoverable; no false success or quiet truncation. A pre-acceptance failure retains the draft/references; a post-acceptance provider failure retains the sealed message/source for explicit recovery without duplicating it in a later draft.
9. Inspect terminal frames at 60, 100 and 160 columns plus the staged-reference frame. No overflow, ownership tabs or permanent key legend; selected-row actions and return focus work.
10. Chief completes the same create → revise → reopen → attach loop in the real TUI and qualified preview. Ask whether he had to search for a file or switch to an external publisher. If he did, the product hypothesis has not yet passed.

## 15. Next move and approval boundary

**Implementation approval has been given; do not ask for the same scope again.** The source/static slice is implemented. The next gate is review of that actual slice and the remaining full-check/real-TUI evidence, not a fresh importer plan or an assumption that active rendering is qualified.

The approved bounded implementation sequence does not authorize paid probes, account access, package installation, cloud deployment, Git commits/pushes or automatic publication of the shared dirty checkout. Preview trials require the qualified local execution boundary; visual acceptance remains Chief's judgment. Review is authored/self-checked, not independent approval. The full checkout is not declared shippable while the recorded checks are failing.
