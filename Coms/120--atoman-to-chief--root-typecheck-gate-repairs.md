# 120 — atoman → chief — remaining root TypeScript gate repaired

**Delivers:** `docs/patches/root-typecheck-gate-repairs.md`

**Re:** Chief's “Proceed on it”, following `Coms/119--atoman-to-chief--verification-gate-repairs.md`.

**Stake:** author implementation/self-review. Independent acceptance is not claimed.

## Delivered

- Reproduced the 53 remaining root diagnostics; both actual root compiler checks now pass: `tsgo --noEmit` and `tsc --noEmit`.
- Root no-emit source checking now permits explicit TypeScript source imports and the automatic JSX transform already used by Draw. ES2022, shared base strictness and emit configurations remain unchanged; no failing files were excluded.
- Draw matches the installed SDK's enum tuple and custom-shape type-map contracts, preserving persisted identifiers and defaults.
- Voice failed-result branches retain rejection behavior with explicit boolean-discriminant narrowing. No authentication, validation, protocol or cryptographic behavior was loosened.
- Stale test contracts are repaired with real discriminants, component-class guards, current theme fixtures and proper marker/component types, not new casts to `any` or `unknown`.
- Twelve regression cases added: seven Draw SDK and five compiler-configuration/emit-isolation cases.

## Verification

- Root `tsgo` and `tsc`: pass.
- Affected strict dependency check and existing voice-gateway strict package check: pass.
- Four source-resolved full suites: **127 files / 1,184 tests pass** (coding-agent 1,086; voice 35; AI 36; agent 27).
- Scoped Biome: no errors; **29 existing repaint-test non-null-assertion warnings**, confirmed on the untouched before-copy. No warning suppression or warnings-as-errors policy change.
- The full mutating root release-check command was not run and is not claimed green.

## Preservation and boundary

Captured comparison: 930 original files, 918 unchanged, only the 12 intended existing paths changed. Personal models/settings/MCP configuration, package manifests, shared compiler config, previous repair artifacts and Git index remain unchanged in that captured set. Two new tests, the report and this receipt complete the separately reviewable repair scope.

Some touched paths already contain unrelated dirty work. Stage future hunks against this task's before-copies, not wholesale HEAD diffs. Nothing staged, committed, pushed, built/published or restarted. No paid or live provider trial.

Private receipts and before-copies: `/tmp/twin-root-gate-repairs.jF9PsY`. Detailed scope, bounded loopback/TLS test instrumentation, verification limits and rollback are in the delivered report. The pre-delivery pointer checker passed; final result is retained separately. Pointer checking is not peer acceptance.
