# Twin-Sparrow

## Git commit and push rules

These rules apply to every agent or human staging changes in this repo.

- **Never commit personal files.** Personal research, letters, and documents
  (e.g. `pax_silica_ph/`, `Authorization_Letter_*.docx`) are not project
  artifacts. Anything under `personal/` is off-limits by convention — put
  future personal material there.
- **Stage explicitly by path.** Do not use `git add -A`, `git add .`, or
  `git commit -a`. Review `git status` and add only the paths that belong to
  the change being committed.
- **Never commit local runtime state.** `.pi-glla/`, `.aurelian/`,
  `Twin-Sparrow-Checkpoint/`, editor settings (`.vscode/`), and logs stay
  local.
- **Never add nested git repositories** (e.g. `twin-sparrow-claude-adapter/`,
  `Aura/showcase/`). They create broken gitlinks. Ask the user first — they
  require a submodule decision or removal of the inner `.git`.
- **Verify before committing.** Run the relevant tests for the touched
  packages; only commit when they pass.
