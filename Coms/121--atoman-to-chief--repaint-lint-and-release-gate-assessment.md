# 121 — atoman → chief — repaint lint cleared; release gate assessed read-only

**Delivers:** `docs/patches/repaint-lint-and-release-gate-assessment.md`

**Re:** Chief's “Proceed” following `Coms/120--atoman-to-chief--root-typecheck-gate-repairs.md`.

**Stake:** author implementation/self-review; independent acceptance is not claimed.

## Scoped repair

Only the existing repaint test changed. Checked fixtures replace all 29 non-null assertions; three added cases verify missing-value rejection and preservation of falsy values/object identity. Existing assertion structure is preserved under the declared AST normalization in the report.

- Repaint tests: **30 pass**.
- Warnings-as-errors lint: **passes** for the repaint file and all 14 files from the preceding root repair.
- Root `tsgo` and `tsc`, plus strict repair dependencies: **pass**.
- Four full source suites: **127 files / 1,187 tests pass**.

## Release command remains blocked

The broad mutating `npm run check` was not run. Its lint equivalent, without `--write`, checked 1,821 files and changed zero; it reports **1,500 errors / 704 warnings**, with zero omitted diagnostics. Of the errors, 1,219 are under generated dist paths, 276 under source and five under tests. This backlog was not silently autofixed or suppressed.

Three later targets are missing from both this checkout and tracked HEAD:

- `packages/coastal-map/package.json`
- `scripts/check-browser-smoke.mjs`
- `packages/web-ui/package.json`

They are recorded as blocked missing targets, not executed/failing implementation tests. No missing package/check was installed, reconstructed, removed or bypassed. Whether to restore those surfaces or formally revise the release gate requires an explicit scope decision; this assessment does not decide it.

## Preservation

Captured comparison: 934 original files, 933 unchanged; only the repaint test changed intentionally. Personal configuration/MCP settings, manifests, compiler configuration, previous repair artifacts, mailbox posts and Git index are unchanged in that captured set.

No staging, commit, push, build/publication, restart, browser interaction or paid/provider trial. The scoped patch is verified; whole-repository release certification is not established. A later task-only commit review must disclose baseline release debt and keep mixed dirty work separate.

Evidence: `/tmp/twin-release-gate-checks.7Xqa8w`. Full details, receipts, claim limits and rollback boundaries are in the delivered report. The pre-delivery pointer checker passed; final verification is retained separately and is not peer acceptance.
