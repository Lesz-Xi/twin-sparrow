# Native artifacts

Twin-Sparrow can keep an intentional HTML work product independently of its conversation. An artifact has a stable ID, immutable source revisions, a digest and runtime-bound project/thread provenance. The shelf is a view over those records, not a second source store.

**Current milestone: source creation, retention, inspection and exact-revision reuse. Active HTML/JavaScript rendering is blocked.** This is not yet a qualified interactive artifact preview.

## Create and revise

`/artifact` is the singular authoring skill. For example:

```text
/artifact Create a self-contained HTML explainer for binary search.
```

The bundled skill lives at `packages/coding-agent/skills/artifact/SKILL.md`. The default resource loader discovers it; the public skill route expands it through the normal agent request path. It requires the real `artifact` tool. It must not simulate a saved artifact with a raw file write, invented ID or published URL.

Ordinary conversation can also request creation or revision. A revision uses the observed artifact ID and expected revision ID. A stale writer receives a conflict; existing source is retained. Creation saves source but does not open a browser, attach it to another request, execute it, approve a plan or publish anything.

Read-only tool sets allow native `read` and `list`, not `create` or `revise`. SDK construction and reload preserve the supported native factories' read-only/store configuration while rebinding actual session provenance. Supply native SDK tools through `createArtifactTool` or the built-in tool factories, not copied/custom objects in the built-in `tools` option; unsupported objects are rejected rather than silently changing policy. Existing autonomy postures are soft prompt policy, not a newly invented filesystem permission system. Artifact calls use the existing tool/extension dispatch path; a saved receipt conveys no review approval or execution authority.

## Find and attach

`/artifacts` is the plural, local retrieval command.

- It starts with current-folder artifacts and child-folder groups.
- `↑` / `↓` select a row; `→` or `↵` enters a child group.
- `←` widens to all projects, or returns from a selected project.
- `/` starts an in-place filter; `?` shows row help.
- On an artifact row: `o` opens **source inspection**, `↵` stages the selected saved revision, and `c` copies its reference.
- `Esc` returns to the same editor and draft. Cancelling an in-flight attach must not stage source later.

A copied `native-artifact:<id>@<revision>` string is a locator, not proof that a model received the source. Explicit staging admits source through the existing Context Aperture. The composer shows its title, revision, bytes and **Not sent**. Source admission remains bounded by the shared count/byte budgets; private app paths are not generally admitted as ordinary files.

Once staged, use an ordinary prompt to send the source. Local slash commands do not consume staged references; the authoring skill can be invoked separately. `/artifacts` remains available with references staged. Use the existing reference controls to inspect or remove a staged item.

A later saved head does not replace staged bytes: the composer marks **newer available; pinned**. Send-time validation rechecks the saved revision and digest. Rejection before queue/transcript acceptance retains the draft and references. Acceptance consumes them once; a subsequent provider error does not silently attach them to a different draft. The sealed source remains with the accepted request or queue payload for explicit recovery.

## Inspect without executing

Opening source is explicit. The adapter serves escaped source, not the artifact's HTML document, on a loopback-only server with random expiring capability paths. It applies restrictive CSP, host/origin/method checks, a bounded page cache and application-owned shutdown. Saving or browsing the shelf does not start this host.

The inspector is deliberately not called an active-script sandbox. Its current boundary is simpler: source stays text. It does not render the artifact's CSS, execute JavaScript, provide screenshots of the rendered artifact or grant access to agent tools. A future active renderer needs separate technical qualification under the approved plan.

## Export a deliberate copy

```text
/artifacts export <artifact-id> <revision-id> /chosen/existing/folder/study.html
```

Use an explicit absolute or cwd-relative `.html` destination. The parent must already exist. Export rejects sensitive destinations and existing files; it does not create directories or overwrite. It writes and syncs a private temporary file, then atomically links the complete source into place without replacing a destination. Exporting does not open or execute that copy. A later manual browser opening is outside the inert inspector's execution boundary.

The displayed `r1`/`r2` is a sequence label; export needs the actual revision ID from the saved receipt or copied reference.

## Retention and limits

Records live under `<getAgentDir()>/artifacts/native/`, outside the project Git tree. Each artifact has a manifest and revision source/metadata directories. The atomic head-manifest rename is the save boundary. Writers contend through a process-owned lease; release atomically moves the nonempty lease away from the shared writer path before removing it. Dead leases are quarantined, not silently overwritten.

Current limits: 128 KiB UTF-8 source per revision, 128 MiB declared retained source, 512 artifacts and 128 revisions per artifact. There is no automatic eviction. Source/control/credential checks and corrupt-record recovery notices are enforced. Project scope uses canonical paths and component boundaries; moving a project does not automatically rebind its records. The origin stores runtime session/entry references when available, not a transcript or a fabricated replacement thread.

## Verification boundary

Offline tests exercise native store safety, separate OS writers, tool dispatch through a real `AgentSession` with a synthetic provider, bundled skill discovery, exact source delivery, queue/transcript acceptance, cancellation, export/HTTP negatives and selector draft/focus restoration. They require no paid model call.

Painted TUI fixtures at 60, 100 and 160 columns, including staged-source frames, are retained in `packages/coding-agent/test/__frames__/native-artifacts/` (`.ansi` and `.txt`). Automated frames do not establish Chief's real-font acceptance. Paper parity, interactive JavaScript execution and live real-TUI acceptance are not claimed. See `docs/architecture/native-artifacts-plan.md` for the current execution receipt and remaining release gates. No build, installation, commit, push or publication follows automatically from these source changes.
