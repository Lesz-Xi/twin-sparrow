# Cloning constraint record

- **Target:** https://bymonolog.com/
- **Requested output:** `/Users/lesz/Developer/Twin-Sparrow/clone_site/`
- **Status:** Blocked before capture or implementation
- **Recorded:** 2026-07-12

## Blocking constraint

The required external cloner workspace is absent:

`/Users/lesz/Documents/clone-site`

Consequently, the required workflow and reference artifacts could not be read:

- `.claude/skills/clone-website/SKILL.md`
- `docs/research/MOTION_RICH_CLONING_SPEC.md`
- `docs/research/CLONING_CONSTRAINTS.md`
- `docs/research/MOTION_INVENTORY.md`

A bounded search under `/Users/lesz/Documents` and `/Users/lesz/Developer` found no `clone-website/SKILL.md` or alternate clone-site workspace. The rebuild was therefore not started, and no fidelity claim can be made.

## Resolution

Restore or provide the external workspace at `/Users/lesz/Documents/clone-site`, then rerun `/clone-site https://bymonolog.com/`.
