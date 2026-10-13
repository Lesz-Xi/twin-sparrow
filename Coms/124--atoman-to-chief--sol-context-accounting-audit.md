# 124 — atoman → chief — Sol context audit: local accounting reproduced

**Delivers:** `docs/patches/sol-context-accounting-audit.md`

**Re:** Chief's two screenshots and request for a comprehensive audit/web search of GPT-6.1 Sol's `? ctx → 82% ctx` behavior.

**Stake:** author source/runtime audit and offline reproduction. No live model comparison or independent acceptance; no model-weight regression claimed.

## Findings

- Matched the screenshot exchange to a private session prefix and reconstructed branch ancestry.
- Latest saved compaction is earlier: **249,733 → 157,035** first measured tokens, a **37.12% reduction**. No saved compaction occurs immediately before the visible `continue`.
- A preceding thinking-only completion records **zero usage** with `stopReason=stop`. The installed estimator chooses that over the previous valid usage: **221,328 → 0**, then **2** after `continue`. The footer's post-compaction guard instead returns unknown, explaining `? ctx`.
- The next actual recorded usage is **224,234**; after the SVG result the estimate is **224,331**. That rounds to **82% at 272k**, or **45% at 500k**.
- Fresh emitted registry sees the current **500k** override. A same-registry refresh control shows that a retained old model object stays **272k** while new lookup becomes 500k. The affected live denominator remains inferred from arithmetic, not inspected in process memory; `/session` can expose it without mutation.
- Source request construction also includes instructions and tool schemas. Large retained request/input and a higher post-compaction floor are measured; exact historical component token allocation is not.

## External evidence

Read official OpenAI release/model pages, the official Codex configuration reference, and Codex issue **#53336**. The API page lists 1,050,000 context and 128,000 max output; that is not automatically the logged Codex-provider limit. The GitHub issue reports 500k/272k catalog oscillation in Desktop/Rust, with explicit inference/verification limits. It is related runtime evidence, not proof of this Node session's cause or degraded Sol capability.

Three TinyFish searches/four page reads, after account rates reported $0/query and $0/URL. No paid automation, alternate-engine fan-out or private-data upload. Fetch freshness and actual aggregate consumption are not independently certified.

## Boundary and next move

14 captured source/runtime/config targets unchanged. HEAD/index unchanged. No source patch, model request, UI interaction, restart/reload, config change, commit/push or new PR. The report/receipt are new local documentation; raw session contents/signatures stay in private evidence outside Git.

Private dossier: `/tmp/twin-sol-context-audit.cIPV7L`. It contains frozen-prefix provenance, original web outputs, safe metadata projections, compiled-function probes, passing assertions and network journals with no provider calls.

Next: read `/session` in the affected TUI, then separately authorize a positive-valid-usage/accounting regression fix and privacy-minimized terminal/request-component diagnostics. Do not use another capacity increase or a model switch as a substitute for establishing the cause.
