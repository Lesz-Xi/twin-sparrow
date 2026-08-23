---
name: record-browser-gif
description: Record browser or Web UI interaction demos as optimized GIFs, or verify/prepare an existing local downloaded GIF, using deterministic ffmpeg-based encoding and provenance checks. Use when asked to make, record, generate, optimize, verify, attach, publish, or prepare a GIF that demonstrates a browser/UI workflow, including local .gif files supplied after download.
---

# Record Browser GIF

Produce a short, truthful UI demonstration as a local GIF. There are two supported paths:

1. **Browser/Web UI recording** — capture a small storyboard of real UI states, encode frames into a GIF, verify the artifact, then optionally publish it.
2. **Local GIF preparation** — when the user supplies or downloads an existing `.gif`, verify it directly, optionally re-encode/resize it, inspect it for legibility and sensitive content, then optionally publish it. Do not require browser capture for this path.

This skill is adapted from DeepSeek's `record-browser-gif` skill and extended for Twin-Sparrow's local-GIF workflow.

## Every GUI pull request includes a GIF

A pull request that changes product-user-visible GUI behavior should include a demonstration GIF recorded or prepared with this skill. If the GIF is meant to prove behavior of a specific branch, record from that branch's real server/build when possible and state the exact commit SHA, origin, mode flags, and whether real model/tool/API flow ran.

A local downloaded GIF can be used when the user explicitly provides it as the artifact to attach or inspect. In that case, state that the GIF proves only the provided media content, not a freshly observed run, unless you separately verify the live app state.

## Keep recording separate from publication

- Recording/preparation produces a local `.gif` artifact only; it never mutates remote state.
- Publication — pushing the GIF to an assets branch and embedding it in a pull request body — is a separate final step, performed only when the task includes attaching the GIF to a pull request.
- Preserve requested recording conditions. A real-server or real-API demo must not silently substitute fixture queries, mock transports, synthetic event injection, or test-only hooks.
- Never read or expose credential values. Use the application's normal configuration path and a benign demonstration prompt.

## Path A: record a browser/Web UI flow

1. Identify the exact origin, whether the app is built or in development, the transport, and any fixture/mock mode.
2. Use the available browser-control mechanism. If browser control is unavailable, use the repository-declared Playwright dependency in an isolated headless browser; do not install another driver without authorization.
3. Choose three to six states that tell one story, such as initial, typed, running, settled, and detail. Prefer semantic state changes over continuous capture.
4. Keep one viewport and crop for every frame. Name frames lexically: `00-initial.png`, `01-typed.png`, `02-settled.png`.
5. Store frames under a gitignored scratch directory such as `.playwright-mcp/gif-frames-<label>` or another explicitly ignored local artifact directory. Create the frame directory before capture.
6. Before each screenshot, wait for a concrete UI condition: unique label, enabled control, changed document title, stable error code, completed response, or exact text sentinel. Do not use a fixed delay as proof that the state was reached.
7. Capture no secrets, personal data, unrelated tabs, or transient notifications.

Use the browser's own screenshot API. When it returns image bytes, save those bytes directly; the encoder detects image content independently of filename extension.

## Path B: prepare an existing local GIF

Use this path when Chief downloads or provides a local `.gif` file.

1. Resolve the local GIF path and confirm it exists, is a regular file, ends in `.gif`, and is not inside `node_modules`, `.git`, or another irrelevant bulk directory.
2. Verify the media before trusting it:

```sh
export GIF_SKILL_DIR=/absolute/path/to/this/skill
python3 "$GIF_SKILL_DIR/scripts/prepare_gif.py" \
  /absolute/path/to/input.gif \
  /absolute/path/to/prepared.gif \
  --max-width 1200 \
  --colors 128 \
  --fps 10
```

3. By default, the script copies the GIF when it is already within limits and re-encodes only when needed by `--max-width`, `--fps`, `--colors`, or `--force-reencode`.
4. Use `--force` only after resolving the exact output path. Never overwrite the user's original downloaded file unless explicitly asked.
5. Visually inspect the prepared GIF itself, not only the source file. Confirm legibility, ordering, final hold if relevant, and absence of sensitive content.
6. State provenance clearly: `local downloaded GIF supplied by user`, input path, prepared output path, dimensions, duration, frame count, and byte size.

## Encode browser frames into a GIF

Require `python3`, `ffmpeg`, and `ffprobe`. If either media binary is missing, report the dependency instead of installing software without authorization.

Export `GIF_SKILL_DIR` as this skill's absolute directory on its own line before the python command — an inline assignment can fail because the argument expands before the assignment takes effect:

```sh
export GIF_SKILL_DIR=/absolute/path/to/this/skill
python3 "$GIF_SKILL_DIR/scripts/encode_gif.py" \
  /absolute/path/to/frames \
  /absolute/path/to/demo.gif \
  --durations 1.5,1.5,1.5,3.5 \
  --fps 10 \
  --max-width 1200 \
  --colors 128
```

One duration applies to every frame; otherwise provide one comma-separated positive duration per frame, holding the final settled state longest. The encoder rejects fewer than two frames, mismatched dimensions or durations, invalid limits, accidental overwrite, unexpected duration, and output above `--max-bytes`.

For a large artifact, reduce `--max-width` first, then `--colors` or `--fps`; retain readable text and keep the final state long enough to inspect. Use `--force` only after resolving the exact output path.

## Verify the artifact

1. Read the script's JSON summary and confirm output path, frame count, dimensions, duration, and byte size.
2. Visually read the encoded/prepared GIF itself. If the viewer renders only the first frame, decode representative frames from the GIF with `ffmpeg` and inspect those.
3. Run `git status --short` and confirm frames and artifacts landed only under ignored or intentionally untracked paths.
4. Return the absolute GIF path, render it when the client supports local media, and state whether the artifact came from a real browser/server run, fixture/mock flow, or user-supplied local GIF. When the task does not include attaching the GIF to a pull request, stop here.

## Publish to an assets branch

Perform this step only when the task includes attaching the GIF to a pull request.

Never commit a GIF to the pull request's own branch or any branch that merges into a long-lived branch: binary media committed there bloats repository history. GIFs live on a dedicated orphan assets branch — a branch with no parent commit and nothing but media — and one assets branch serves a whole pull request series, named `<series>-assets` when possible.

Before pushing, verify that the assets branch contains media only and that the staged GIF's checksum matches the verified local artifact.

For an existing assets branch, work in a shallow single-branch scratch clone so publication cannot touch the current working tree:

```sh
git clone --branch <assets-branch> --single-branch --depth 1 <repo-url> /tmp/assets-checkout
cp /absolute/path/to/demo.gif /tmp/assets-checkout/<name>.gif
cd /tmp/assets-checkout
git add <name>.gif
git commit -m "assets: <what it shows> gif (#<pr>)"
git push origin <assets-branch>
```

For a new series, make a fresh shallow scratch clone (`git clone --depth 1 <repo-url> /tmp/assets-checkout`), create the orphan branch with `git switch --orphan <assets-branch>`, then add the GIF, commit, and push the same way.

After pushing, use authenticated GitHub API or raw requests to confirm the remote path, byte size, checksum, `200` response, and `image/gif` content type. An anonymous `404` does not disprove a private-repository asset; authenticate the verification instead.

Immediately before editing the pull-request body, re-read its live head and compare it with the commit recorded next to the GIF. Stop and re-record when it moved. After the edit, re-read the live head and require it to remain at that recorded commit.

Embed the GIF in the pull request body with the raw blob URL; the `?raw=true` suffix is required:

```markdown
![<alt text>](https://github.com/<owner>/<repo>/blob/<assets-branch>/<name>.gif?raw=true)
```

Never delete, rewrite, or force-push an assets branch. Merged pull request bodies reference its URLs forever.
