---
name: artifact
description: Create or revise Twin-Sparrow's own durable, project-bound native HTML artifacts through the artifact tool. Use for /artifact, a native artifact request, an interactive explainer or visual study intended to remain on this project's shelf. Not for ordinary repository edits, approval records, Claude account imports or cloud publication. /artifacts opens the shelf; this singular skill authors its contents.
---

# Artifact · create here, keep here

## Enforcement gate

Before authoring, confirm the user's requested work product and the available native `artifact` tool. If the subject is missing, ask what to create and stop. If the tool is unavailable, report that the native capability must be loaded; do not fabricate an artifact ID, substitute a raw `write`, scan Claude transcripts, run an account probe or claim that the skill itself is the capability.

For a revision, first read the specified artifact/version through the native tool. If multiple artifacts match and the intended one cannot be resolved from current context, ask which one rather than overwriting a guess. Do not create a second object to conceal a revision conflict.

## Authoring loop

1. Name the requested result and its behavior. Preserve an approved design; do not turn every request into a new product-design interview. Use the relevant craft skill only when its own gate applies.
2. Produce self-contained HTML with inline CSS and optional JavaScript, at most 128 KiB UTF-8. No package installation, CDN, external font, tracker, secret, Node API, shell or tool bridge. Respect the local preview restrictions. Source persistence never implies script execution.
3. Create using `artifact` with `action: "create"`, `title`, and the complete `source`. Runtime supplies the actual project and session provenance; do not supply or guess it.
4. For a change to an existing object, read it first, preserve its identity and call `action: "revise"` with `artifactId`, the observed `expectedRevision`, and complete updated `source`. On conflict, read the new head and reconcile the user's change; do not force or silently overwrite another writer.
5. Check the native receipt before reporting success. Report the title, artifact ID, revision ID and saved state concisely. If a save failed or durability confirmation is uncertain, say so and read the saved state before any retry. Never invent success from a fenced code block.
6. Offer `/artifacts` for source inspection, retrieval and exact-version staging. Staging says “Not sent”; it does not send a prompt. A source attachment means the model receives source bytes, not proof it viewed the rendered page. Do not automatically attach, export, open a browser or publish merely because creation succeeded.

## Preview boundary

The initial adapter is **inert source inspection only**. Active HTML/JavaScript rendering remains blocked pending a qualified execution host. Say this plainly. Do not describe source inspection as a working interactive preview, browser verification, a secure execution sandbox or Aurelian sidecar integration. JavaScript may be stored as source without being executed.

## Preservation and independence

- Revisions are retained; an attached reference pins an exact revision and digest, never a moving “latest”.
- Sources are kept in private project-associated agent storage, not automatically committed into the working tree. Explicit export creates a chosen `.html` file without overwriting.
- Existing reviewable plans and approval gates are separate. Native creation grants no approval, execution authority, cloud access or permission to commit.
- No automatic durable-memory promotion, transcript replay, second model provider, background generation or paid probe is part of this skill.

## Examples

- `/artifact Create a small explanation of binary search with a slider.` → create a native HTML source object; report saved IDs and the source-only preview limit, not that the slider ran.
- `/artifact Revise <artifact-id> so the example uses eight elements.` → read the object, revise the same ID with its observed head, retain the earlier source.
- `Update src/search.ts` → ordinary engineering tools; do not create a native artifact merely because a file changes.
- `Publish it publicly` → a separate request requiring an explicit supported destination and authorization; the native tool is not a publishing service.
