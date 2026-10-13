# 125 — atoman → chief — context usage validity patched in source

**Delivers:** `docs/patches/context-usage-validity-fix.md`

**Re:** Chief requested a robust patch after the Sol audit and `/session` screenshot; reported the 500k override had worked previously and that changing to gpt-6-sol did not remove the symptom.

**Stake:** author implementation/self-review; no independent acceptance or live symptom-resolution claim.

## Implemented

- Shared measurement selection rejects zero/missing/corrupt terminal usage without discarding an earlier usable baseline.
- Fallback does not cross compaction boundaries or trust retained pre-compaction usage.
- Pressure guards and display share the validity logic; genuine post-compaction unknown remains unknown.
- Context cache is keyed by active model identity/reference and budget; explicit same-model metadata selection updates immediately.
- Scoped model views/cycling resolve current registry entries; scoped discovery refreshes registry metadata. Direct caller-supplied model overrides retain their original contract.
- `/session` explains accounting provenance through an optional ContextUsage field.

Recorded-session replay: zero completion retains **221,328**, `continue` yields **221,330**, rather than 0/2. Fresh provider usage becomes **224,234**; the later estimate remains **224,331**. A genuine fresh compaction still displays unknown.

## Verification

New regressions: **20 pass**; same final tests on unpatched source: **16 fail / 4 pass**. Isolated HEAD-derived coding suite: **758 tests / 90 files pass**. Working serial-alone suite: **1,113 tests / 113 files pass**. Candidate AI **41** and agent **27** tests pass. Root/strict compilers pass. Three narrow lint surfaces are clean; inherited touched-file lint totals remain **10 errors / 39 warnings / 1 info**, unchanged.

The report retains the initial fixture correction, one unchanged image-test timeout under concurrent verification, and a direct-tsx replay guard failure. No assertions/timeouts were weakened. Full serial-alone verification and the recorded replay in Vitest passed. Scope-only patch replays on HEAD; tested source hashes recorded in the private manifest.

## Preserved / not claimed

Five intended existing paths changed; 1,356 of 1,361 captured files unchanged; one new test. Personal config, emitted runtime, HEAD and empty index preserved. Unrelated schema-dialect work in the mixed types file is excluded from the exact task patch.

No rebuild/publication, restart, live provider request, capacity increase, session mutation, stage, commit or push. The 500k gpt-6.1-sol override remains distinct from gpt-6-sol's 272k budget. **Operation aborted remains unresolved**; cancellation is not suppressed or automatically retried.

Private evidence: `/tmp/twin-context-fix.HN2LgX` (manifest, six-path patch, before copies, source-only candidate, original test/control/replay logs).

Next: separately authorize runtime publication/restart or fresh resume, then inspect `/session` with the intended model. Until activation, the live TUI still uses the old emitted runtime.
