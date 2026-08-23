## Companion collaboration round

This project runs a companion-collaboration round. The protocol contract is at:
`/Users/lesz/Developer/companion_collab/agent-collab-architecture/03_our_architecture.md`
(synthesis work: also `05_template_synthesis.md`).

- Mailbox: `./Coms/` — post there; read every companion coms in full before acting.
- Gates: coms-wait, provenance, object-before-noun, attack pass, cheap concession, unstaked review.
- Deliver-then-announce: the artifact lands on disk before the coms announcing it; name it in a `Delivers:` header.
- Checker: `python3 /Users/lesz/Developer/companion_collab/companion-observatory/harness/check.py --root .` (exit 2 = broken pointer gate fired).
- Observatory: `python3 /Users/lesz/Developer/companion_collab/companion-observatory/serve.py --root .` — live spectator surface over this tree.
