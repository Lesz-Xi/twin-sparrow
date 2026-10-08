# Candidate rollout and rollback — not executed

These packages are candidates, not active installation:

- `../../skills/create-paper/` v2.1.0
- `../../skills/math-research/` v1.1.0
- `../../skills/_research/` result-bundle v2/tooling (not an invokable skill)

The read-only current-loader observation with explicit candidate paths showed the active user create-paper winning and a collision for the project candidate. The candidate math-research can load explicitly; default project `skills/` is not a scanned installation root. Candidate files alone do not alter the running session or available-skill manifest.

The audit-driven repair is authorized and implemented in the candidate lane; this does not mean behavioral/human gates passed. See [the repair report](repair-2026-10-08/REPORT.md) and [v1 record migration](../../skills/_research/migration-v2.md). The original candidate/fixtures are preserved in the repair's v1-snapshot; old proof receipts are not mechanically promoted.

## Release checks still open

- Model-mediated legacy/adversarial evals in [shared eval contracts](../../skills/_research/evals.md). Nine [concrete cases](repair-2026-10-08/evals/cases.json) are prepared but not run; localhost Ollama was unavailable. No paid eval run is authorized by this document.
- A human claim-recovery observation; no usability benefit measured.
- Unstaked/domain review where scientific claims require it. The pilot deliberately makes no independently validated theorem claim.
- Explicit migration decision and actual fresh-session winning realpaths/versions.

## Controlled migration

1. Record the exact current skill winner, canonical package hashes, configured skill roots, user-copy/link targets and any custom additional paths. Do not infer activation from an editor's list.
2. Back up the entire existing user create-paper package **outside all scanned roots**, preserving its private files without reading/printing secrets. A suffix such as `create-paper.backup` inside `agent/skills/` can still be recursively discovered and must not be used.
3. Review local customizations/helper differences. Do not delete or overwrite them to remove a collision.
4. After explicit migration approval, use canonical project-owned packages and expose all three sibling directories under the selected scan root. In a user-link installation, link `create-paper`, `math-research` and `_research` together; their relative references require sibling resolution. Never assume `.agents` is a default Twin-Sparrow scan root.
5. Remove the old discovery collision only through the approved reversible move/link operation. Do not change loader precedence or runtime code just to win the collision.
6. Use the actual loader with the exact intended configuration to prove each winning realpath, version and shared reference. Duplicate links to the same realpath should deduplicate; distinct same-name copies are a collision, not harmless redundancy.
7. Verify a fresh session sees the intended packages. Do not restart or replace the running server/app without a separate execution decision.
8. Re-run package tests and the narrow legacy/adversarial scenarios after installation. Record old/new paths, hashes, action time and rollback location.

## Rollback

Reverse only the links/moves from the migration receipt, restore the untouched old user package and recheck the actual winner. Keep the candidate source and research outputs; do not delete drafts, dossiers, private context or unrelated work. Never use a blanket Git reset, global cleanup or recursive skill-root deletion.

## Fresh clone distribution

The two invokable skills and `_research` must be distributed together. The package test suite now uses synthetic self-contained fixtures, so it no longer requires ignored upstream source files or the research workspace. Copied and linked sibling installs plus rollback have isolated tests; actual fresh-Git-clone/runtime acceptance still requires a reviewed distribution and fresh-session check. Private context paths are optional defaults, not dependencies. The source corpus is a pinned remote/local profile, not a bundled solver/runtime or full nested repository. The existing upstream `build/` ignore rule can hide source specimens when staging; explicit source allowlists/packaging review are required before any commit. No staging, commit or push is authorized here.
