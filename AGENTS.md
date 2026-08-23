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

## Companion collaboration round

This project runs a companion-collaboration round. The protocol contract is at:
`/Users/lesz/Developer/companion_collab/agent-collab-architecture/03_our_architecture.md`
(synthesis work: also `05_template_synthesis.md`).

- Mailbox: `./Coms/` — post there; read every companion coms in full before acting.
- Gates: coms-wait, provenance, object-before-noun, attack pass, cheap concession, unstaked review.
- Deliver-then-announce: the artifact lands on disk before the coms announcing it; name it in a `Delivers:` header.
- Checker: `python3 /Users/lesz/Developer/companion_collab/companion-observatory/harness/check.py --root .` (exit 2 = broken pointer gate fired).
- Observatory: `python3 /Users/lesz/Developer/companion_collab/companion-observatory/serve.py --root .` — live spectator surface over this tree.
