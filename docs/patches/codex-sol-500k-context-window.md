# Scoped Codex Sol 500k context accounting

## Result and boundary

The installed registry resolves `openai-codex/gpt-6.1-sol` to a **500,000-token local context budget** through the existing user-level model override mechanism. No registry, provider, generated catalog, compaction-policy or UI implementation change was needed.

**This is a local accounting override, not certification of backend capacity.** Backend/account acceptance above the former 272,000 budget and activation in the already-running interactive session remain unverified. No model-provider request, automatic restart, installation, staging, commit or push was performed for this integration.

## Configuration

Merged into `/Users/lesz/.twin-sparrow/agent/models.json`, preserving its previous provider configuration:

```json
{
  "providers": {
    "openai-codex": {
      "modelOverrides": {
        "gpt-6.1-sol": {
          "contextWindow": 500000
        }
      }
    }
  }
}
```

This is the override subtree, **not a replacement for the complete file**. It affects this user's selected Codex route across projects. It does not change `openai/gpt-6.1-sol` or globally upgrade all Codex models.

The existing API remains `openai-codex-responses`; the endpoint remains `https://chatgpt.com/backend-api`; `maxTokens` remains 128,000. No credentials or authentication were granted by the override. Other resolved model metadata is semantically unchanged. The existing provider-override layer may add optional properties with `undefined` values; the fresh-process comparison normalizes JSON metadata rather than claiming JavaScript own-property identity.

## Existing policy, now applied to 500k

With compaction enabled and a 4,096-token reserve:

| Context tokens | Pressure | `shouldCompact` |
| --- | --- | --- |
| 350,000 | normal | false |
| 350,001 | warning | false |
| 450,000 | warning | false |
| 450,001 | critical | true |

The inequalities remain strict: warning begins **above 70%**, critical **above 90%**. The reserve-token boundary can still trigger earlier, and disabling automatic compaction remains respected. This is not 500k available solely for conversation prose: instructions, tools and other request content also consume context.

Under the same critical-pressure policy, the nominal boundary rises from 244,800 to 450,000 tokens, approximately 84% more room before that trigger. Research can keep more connected evidence in view, but larger context does not recover discarded text, repair extraction omissions or establish correctness. Durable notes, source locations and uncertainty labels remain necessary. Larger provider requests may also carry greater latency or usage; no live cost or performance trial was run.

## Verification

Added:

- `packages/coding-agent/test/codex-sol-context-window.test.ts`
- `packages/coding-agent/test/fixtures/codex-sol-500k-models.json`

The 11 new tests cover exact model scope, catalog preservation, authentication non-grant, refresh/rollback, malformed configuration, boundary behavior, reserve/disabled safeguards, session context reporting and same-model metadata after the existing 500ms usage-cache interval.

Final source-focused run: **5 files / 25 tests passed**, including context pressure, compaction-session context, context-usage caching and automatic-compaction circuit breaker coverage. Biome checked both new test/fixture files successfully without auto-fixing unrelated files.

A fresh Node process imported installed `dist` registry and compaction modules, loaded the real default configuration with in-memory authentication, and independently checked the 500k value, unchanged endpoint/output limit, non-target metadata and pressure boundaries. No rebuild was necessary for this configuration-only runtime change. The test run used an existing network-denial preload; final journals reported no denied or allowed connection attempts. That preload is test instrumentation, not a general OS-level sandbox.

Strict no-emit checking **did not pass**. The final check and an existing `context-usage-cache.test.ts` control, excluding the new 500k test, returned identical diagnostics:

- `conversation-kernel-shadow-persistence.ts:148`: possibly undefined `entry.data`.
- `reference-image.ts:53`: incompatible Buffer generic types.
- `test/suite/harness.ts:30`: missing exported `CreateTestExtensionsResultInput`.
- `packages/tui/src/utils.ts:33,35,36`: regular-expression flags require an ES2024-or-later target.

These are reproduced dependency/workspace failures, **not an untouched-HEAD or clean-checkout certification**. They were not repaired in this scoped task. The full suite was not rerun for this integration; neither a green repository-wide gate nor independent peer acceptance is claimed.

The retained pre-integration snapshot covered 1,199 files. Final hash/mode comparison found 1,198 unchanged; only the intended user-level `models.json` differed. Newly added test/fixture/report files are outside that baseline. This proves preservation of that captured set, not every unrecorded file in the workspace.

Private evidence directory:

`/var/folders/fg/41nnqq515td4lj4c4b26m6580000gn/T/twin-codex-sol-500k-dsomhy8d`

Key receipts: `fresh-acceptance.json`, `fresh-acceptance-final.log`, `focused-recheck-tests.log`, `lint-final.log`, `strict-typecheck-final.log`, `strict-existing-test-control.log`, `preservation-final.json`, and final network journals. Private baseline configuration is not included in this report.

## Activation and rollback

A registry refresh does not mutate a model object already retained by a session. The existing selection path can also retain scoped model objects. **Start a fresh process and resume the session when convenient, then verify its displayed context budget is 500k.** No running session was restarted here. A later backend trial is a separate, explicitly authorized operation; local metadata cannot make an unsupported oversized request valid.

Rollback removes only the `contextWindow: 500000` override for `openai-codex/gpt-6.1-sol`, provided it has not been subsequently changed. Preserve later fields and work; prune empty containers only when actually empty. Refresh/reselect or start a fresh process afterward. Do not restore the whole private baseline over newer configuration.

## Self-review

This is author verification, not independent acceptance. Deliberate checks attempted to falsify model scoping, endpoint/output preservation, pressure inequalities, refresh assumptions, authentication non-grant and preservation claims. They passed within the stated offline scope. Backend support, current-process activation and the repository-wide gate remain open.
