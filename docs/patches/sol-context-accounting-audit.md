# GPT-6.1 Sol — read-only context/accounting audit

## Verdict

**The attached `? ctx → 82% ctx` transition has a reproduced local accounting explanation. It does not establish a model-quality regression.** The matched session contains a zero-usage, thinking-only completion, followed by a `continue` whose measured context is 224,234 tokens. That is 82.44% of the built-in 272,000-token Codex budget, or 44.85% of the configured 500,000 budget.

A public Codex issue independently describes context-catalog changes between turns. It is relevant external evidence, but its Rust/Desktop cache mechanism has not been shown in this Node/Twin-Sparrow session. Keep model capability, backend/account limits, local registry metadata, retained session model objects, usage accounting and compaction behavior separate.

**Stake:** author read-only source/runtime audit and offline reproduction. No independent acceptance, live provider comparison, backend identity capture, or model-regression certification.

Local source base: `32a8987ff9b41a05fa62f2e068e2a1fb5106c7ab`. Private evidence: `/tmp/twin-sol-context-audit.cIPV7L`; pointer `/tmp/twin-sol-context-audit-current.txt`. Raw session data and encrypted reasoning signatures remain private, outside Git and search requests.

## What the screenshots establish

- Image #1 shows `gpt-6.1-sol`, `82% ctx`, the continued browser-verification exchange, and `Operation aborted`.
- Image #2 shows `gpt-6.1-sol`, `? ctx`, a typed `continue`, and `Navigated to selected point`.
- Neither screenshot alone proves a newly completed compaction, a backend context-window change, or a reasoning-quality regression.
- The matching local records use provider `openai-codex` and API `openai-codex-responses`. The API model documentation is a different capacity/pricing surface; its headline context window is not automatically this TUI's denominator.

## Matched chronology

Times below are the recorded UTC timestamps, not inferred from viewport ordering. The frozen private prefix contains 2,322 parsed entries. It matches the visible browser-verification statement, SVG read and aborted continuation. Branch ancestry was reconstructed rather than treating all chronological entries as one active path.

| Recorded event | Observation |
| --- | --- |
| Latest saved compaction, 2026-10-13 10:05:33.940Z | `tokensBefore=249733`; summary bounded to 32,768 characters |
| First measured assistant after that boundary | **157,035 tokens**, a 37.12% reduction; 57.73% of 272k |
| Later browser-work request | **221,309 tokens**, followed by a short tool error; estimate becomes 221,328 |
| Completion saved at 17:33:24.188Z | `stopReason=stop`, **all usage fields zero**, no visible text/tool call; six thinking-content blocks, five carrying signatures |
| User `continue` at 17:34:24.524Z | No intervening saved compaction |
| Assistant response at 17:34:42.367Z | **224,234 tokens**: uncached input 120,058 + cached input 103,936 + output 240 |
| Following SVG tool result | Estimate **224,331 tokens**, displayed as 82% under the 272k denominator |
| Following attempt | Recorded `aborted`, not a context-overflow error |

The most recent compaction therefore did reduce the context. It did **not** occur immediately before the visible `continue`. The transcript contains 16 saved compactions overall. Earlier eight first-post-compaction usage values have median 64,953 tokens; later eight median 154,253.5. That establishes a higher retained/request floor later in this session, not its exact cause.

## Findings, severity ordered

### High — zero-usage completion displaces a valid usage baseline

**Sources:** `packages/coding-agent/src/core/compaction/compaction.ts:276–345`, `packages/coding-agent/src/core/agent-session.ts:5241–5274`. Skills: expert-engineer/debug, code-quality-skill. Assumption: Supported. Claim: Fact for reproduced local behavior; incident attribution is supported by matching records.

`getAssistantUsage()` rejects aborted/error messages but accepts a successful-looking assistant usage object whose fields are all zero. `getLastAssistantUsageInfo()` then chooses that newest object over earlier valid usage. The reconstructed branch's estimate falls from **221,328 to 0**, and to **2** after the eight-character `continue`.

The display's post-compaction check sees that newest non-error assistant, finds zero usage and stops its search. It returns `tokens:null, percent:null`, rendered as **`? ctx`** by `footer.ts:107–122`. It does not report a measured zero, but it also does not explain why previously available usage disappeared.

The same estimator feeds compaction checks (`agent-session.ts:3777`, `3896`; `compaction.ts:362–375`). A zero-success baseline can therefore understate pressure in control logic, not just presentation. This audit reproduced the underestimate; it did not establish a resulting overflow or premature compaction in the screenshot interval.

**Minimal fix direction:** treat zero/missing terminal usage as unavailable, not as a replacement for a usable baseline; select a valid positive post-compaction usage record, estimate trailing content with explicit provenance, and preserve genuine unknown state when no valid measurement exists. Add the recorded zero-usage-completion/continue sequence as a regression. Do not reset the display to a reassuring percentage merely to hide uncertainty.

### High — screenshot arithmetic is consistent with the old local denominator

**Sources:** emitted model catalog, current selected JSON override, emitted `ModelRegistry` and `AgentSession` offline probes. Assumption: Supported for registry facts; live-process denominator remains inferred. Claim: Fact/Inference kept distinct.

- Installed built-in `openai-codex/gpt-6.1-sol`: **272,000**.
- Current user override and a fresh emitted registry: **500,000**.
- Same-registry private-fixture control: load 272k, retain the model object, change the fixture to 500k and call `refresh()`. The new registry lookup is 500k; the retained old object remains 272k.
- For the matched 224,331-token estimate, raw percentages are **82.47% at 272k** and **44.87% at 500k**.

This strongly supports an old local model/budget reference or equivalent budget selection in the affected running session. The denominator was not read from its process memory or a live `/session` view; it is not proved merely by reading today's configuration file. The earlier fresh-process override verification never certified activation in an already-running session.

**Minimal confirmation:** use the existing **`/session`** command, whose renderer shows `tokens / contextWindow` or `unknown / contextWindow` (`interactive-mode.ts:12142–12149`). Do not alter the config first. If it reports 272k, distinguish activation/reselection from backend support. A larger metadata number cannot make an unsupported backend request valid. The frozen prefix also records a later switch to `gpt-6-sol`; that different ID is not covered by the scoped `gpt-6.1-sol` override. Read the diagnostic in the intended model/session, not a subsequently switched model.

### Medium — post-compaction request floor is materially larger than the visible summary

**Sources:** matched compaction transitions; emitted context builder/converter; provider envelope source. Assumption: Supported for observed sizes, Plausible for component attribution. Claim: Fact/Hypothesis.

At the latest compaction boundary, the rebuilt context has 26 messages, a message-only heuristic of 22,146 tokens, and a converted input body of 219,779 characters. The first provider usage afterward is 157,035 tokens. At the later `continue`, the context contains 117 messages; the message-only heuristic is 72,419 tokens, and converted input JSON exceeds one million characters, including an image and retained reasoning signatures.

**These character/heuristic figures are not complete request token counts.** Provider requests additionally include `context.systemPrompt` as instructions and tool definitions (`openai-codex-responses.ts:523–554`). Cached input is cheaper input, not absent context; the adapter correctly subtracts cached tokens from the uncached-input field before retaining `cacheRead` (`openai-responses-shared.ts:572–582`). The measured 224,234 total is not evidence of double-counting those fields.

The increased request floor could involve instructions, tool schemas, retained history/images, reasoning items and per-turn injected material. The historical raw HTTP payload and component tokenization were not captured, so this audit cannot assign the excess precisely to one component or claim that compaction failed to remove the selected older history.

**Fix direction:** meter the complete request components separately before applying another context-window increase or a broad prompt rewrite. Keep request-body bytes, token estimates, provider usage and configured denominator distinct.

### Medium — thinking-only completion and missing usage require a protocol-level follow-up

**Sources:** matched entry projection; `openai-responses-shared.ts:572–591,615–639`; Codex event normalization. Assumption: Supported for saved state; raw terminal-event cause Unknown. Claim: Fact/Hypothesis.

The completion preceding the unknown indicator has six thinking blocks but no visible answer or tool call and zero usage. The adapter retains default zero usage when the terminal response supplies no usage; absent/queued/in-progress status can also map to `stop`. These code paths can explain such a saved shape, but the original terminal response was not retained for this audit. Do not claim which backend event caused it, that the model generated zero tokens, or that the request cost zero.

**Follow-up:** capture a privacy-minimized terminal-event diagnostic: normalized/raw status, whether usage is present, content-item kinds, reasoning effort sent, requested/returned model metadata when available and request correlation. Do not log credentials, raw user content or encrypted reasoning signatures. Then decide whether this is an upstream omission, adapter normalization problem, or legitimate but unhelpful model completion.

### Low — browser wrapper errors are separate evidence, not a model-regression test

The matched run includes `No current controlled window. Call observe_ui first...` and `Root ref '@r6' is stale...`. These are UI state/grounding failures. They can interrupt the workflow without proving a loss of model capability. No live browser action was performed during this audit.

## Offline reproduction

`offline-probes.mjs` uses the installed emitted functions, the frozen session prefix and prototype-level fake state. It does not instantiate a live `AgentSession`, call a provider, navigate a real session or mutate user settings.

| Reconstructed point | Estimator | Display at 272k |
| --- | --- | --- |
| Latest saved compaction, before fresh provider usage | 249,733 from retained stale usage | unknown — expected boundary guard |
| Before zero completion | 221,328 | 81.37% |
| Zero-usage completion | 0 | unknown |
| `continue` before new response | 2 | unknown |
| Fresh response | 224,234 | 82.44% |
| SVG result / following aborted attempt | 224,331 | 82.47% |

At 224,331 tokens, `shouldCompact` is false for both 272k and 500k with the configured 4,096 reserve. At 272k, the nominal strict critical boundary is 244,800; 244,801 triggers. **82% itself is a warning-state percentage, not the automatic compaction threshold.**

## Public-source findings

Three TinyFish searches and four page reads were performed after an account-rate receipt reported Search/Fetch at **$0 per query/URL**. No paid automation, alternate-provider fan-out, model request or private-data upload. The CLI responses do not include an actual aggregate usage-charge receipt; rates and call counts, not inferred wallet consumption, are recorded.

1. **Official release page:** [Introducing GPT-6.1 Sol](https://openai.com/index/introducing-gpt-6-1-sol/). Describes an upgrade to Sol and vendor benchmark improvements in coding/computer use/professional work. It explicitly notes that research/API evaluations can differ from production ChatGPT because of prompts, tools and effort settings. That is evidence of reported benchmark results, not a guarantee for this workflow or an A/B regression test.
2. **Official API model page:** [GPT-6.1 Sol](https://developers.openai.com/api/docs/models/gpt-6.1-sol). Lists **1,050,000 context**, **128,000 max output**, reasoning efforts `low/medium/high/xhigh/max`, and no `none/minimal` support. It also lists increased API pricing above 272k input. Those API facts must not be silently applied to the logged Codex-provider budget or subscription accounting.
3. **Related user report in the official Codex repository:** [Issue #53336](https://github.com/openai/codex/issues/53336). Reports successive-turn effective windows **475,000 → 258,400** and compaction limits **450,000 → 244,800**, consistent with 500k/272k catalogs at a 95% effective-window factor. The author documents a suspected shared in-memory/disk-cache overwrite path in Desktop/Rust and explicitly distinguishes inference from captured catalog evidence. Other commenters report related Windows/macOS observations. The fetched issue is open; no maintainer confirmation or controlled patch validation is established by that page. **Relevant external runtime-regression evidence, not proof of Twin-Sparrow's cause or a model-weight regression.**
4. **Official configuration reference:** [Codex configuration reference](https://developers.openai.com/codex/config-reference), resolved by the reader to [ChatGPT Learn's reference](https://learn.chatgpt.com/docs/config-file/config-reference). Documents `model_context_window`, `model_auto_compact_token_limit` and threshold scope. These are official Codex configuration controls, not automatically controls of this Node/Twin-Sparrow registry. Copying them into a Codex TOML file is not a verified fix for this session.

The overly restrictive official-domain/context search returned no results. That miss is retained, not treated as absence of the model. The model's existence/documented API properties were subsequently established by reading the original official pages. Search snippets were not used as the substantive source. Retrieval/cache freshness was not independently verified beyond the returned source records.

## Evidence and limits

Private evidence includes original search/fetch outputs, `session-discovery.json`, the frozen session prefix and its digest, metadata/content-size projections without disclosed thinking text, `compaction-transitions.json`, `offline-probe-results.json`, probe code and network journals. The recorded timestamps are preserved verbatim; no timezone/date correction was inferred from the prompt's date label.

Captured source/runtime/config hashes are unchanged; HEAD/index remain unchanged. The offline Node guard journals show no network calls. The private snapshot is not the current live leaf, a complete HTTP trace, or proof of backend account capacity. No performance benchmark, fresh controlled model comparison, live process inspection, UI capture, restart, reload, patch, commit, push or new PR was performed.

## Recommended order

1. Read **`/session`** in the affected TUI to establish the actual active denominator without changing anything.
2. Patch/test **positive usable usage selection** and unknown-state provenance before changing compaction thresholds. Include the captured zero-success completion case.
3. Confirm whether the selected session model is the old object; if so, reselect/resume through the supported path under explicit activation authority. Do not promise backend capacity from a local override.
4. Add privacy-minimized complete-request component and terminal-usage diagnostics to explain the high post-compaction floor and thinking-only completion.
5. Only then run a separately authorized, cost-bounded model comparison with the same harness, tools, context and actual reasoning effort. Until then, **Sol capability regression remains unestablished**.
