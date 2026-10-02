# Typing responsiveness investigation — 2026-10-02

## Status and scope

**Investigation only: no production typing fix, confirmed bottleneck, or key-to-pixel latency certification.** Chief reported an immediate typing/autocomplete hitch and subsequently said the stripped-down native fixture felt smoother. That observation motivates further isolation; it does not establish a cause.

This record accompanies the separately verified full-line Edit diff restoration in [Language-aware tool bodies](tui-tool-code-highlighting.md). The renderer patch changes diff appearance, not input scheduling or typing performance. No editor, autocomplete, native-host, provider, dependency, or setting change is published by this investigation. Temporary probes and raw profiles remain local, not repository artifacts.

Solo investigation and self-review; no independent review is claimed.

## Measurements and their boundaries

| Experiment | Observed result | What it does not establish |
| --- | --- | --- |
| Compiled in-process editor/TUI, fake terminal, 126 commands, Node v22.22.1 | Lookup p95 **0.027 ms**; card/menu input-to-flush p95 **0.199 ms**; simulated bottom-anchor p95 **0.296 ms** | Full-session work, macOS event dispatch, or native presentation latency |
| Authorized native fixture, 154 columns × 60 rows | 51 plain events: received-input to first-write median **0.989 ms**, max **3.774 ms**; five menu events: median **1.217 ms**, max **3.475 ms** | A statistically matched comparison or complete physical-key-to-visible-pixel measurement |
| Bounded live-session JS profile | 52 paint calls: median **10.615 ms**, p95 **20.892 ms**, max **24.479 ms**; event-loop lateness max **125.378 ms** | Typing-frame latency or the cause of the hitch: **zero keyboard events were captured** |

The native fixture loaded the existing compiled terminal/TUI/composer and builtin command catalog with a synthetic footer/session. It excluded the real conversation transcript, extensions, model calls and other full-session work. The plain sample includes additional activity of unverified origin; the two modes are not matched benchmark populations. No full-screen clears or submission attempts were recorded in that fixture. Native sample attempts were not synchronized with a verified typing burst.

The live profile used a 60-second recording, seven temporary timing wrappers, CPU sampling and 20 ms event-loop probes; the summary covers about 63 seconds. It retained timing/count data, not draft text, method arguments, heap snapshots or rendered conversation content. Its initial cached-module attachment attempt failed before hooks were installed; a corrected attachment used already-loaded, whitelisted modules. All seven installed method descriptors were restored, with none skipped, and the debugger listener closed.

## Findings versus hypotheses

- **Observed:** the simulated bottom-anchor layout caused two editor renders per key rather than one. Its measured in-process cost was small. This is not evidence that eliminating the second render would fix the live hitch.
- **Observed:** an asynchronous argument-completion request that was cancelled could keep a later lookup queued until the earlier request settled, while draft text continued updating. This is a separate reproducible queue-delay behavior, not an established explanation of the reported immediate typing hitch.
- **Observed:** the stripped-down native fixture felt smoother to Chief. **Inference:** work omitted from the full session is a useful next isolation target. Native input/presentation and workload interaction remain candidates; they have not been cleared.
- **Hypothesis only:** an idle native sample showed histogram-percentile/timing-statistics work in the Metal render queue. It was not captured during verified typing, so it does not establish a typing bottleneck and warrants no native patch on this evidence alone.
- **Unknown:** which full-session operation, if any, dominates input delay. The live profile captured repaints but no keyboard events, so it cannot answer that question.

Prior mouse-freeze work is separate history. `Coms/03--kimi-to-solaris--audit-tui-patch-concessions.md` corrects earlier overclaims: text already had memoization, and `setImmediate` scheduling does not bound one long render. This investigation does not republish those patches or convert their hypotheses into a new diagnosis.

## Cleanup and publication boundaries

The owned temporary native fixture was stopped and its window made nonvisible; the original window was restored as visible and selected. The existing conversation was not restarted or used to submit a command. The live profile restored `TUI.handleInput`, `TUI.paintFrame`, `TUI.renderContentLines`, `ProcessTerminal.write`, `CustomEditor.handleInput`, `FooterComponent.render` and `AgentSession.getContextUsage`, then closed its loopback inspector listener. No production source or settings were changed by these experiments.

The source regression command used during the original investigation was:

```sh
npx vitest run --config packages/coding-agent/vitest.source.config.ts test/tui-input-freeze.test.ts
```

It passed **13 tests in the original dirty workspace**. That is not the isolated publication parent or a live responsiveness acceptance test. The isolated Edit-publication suite and its exact scope are recorded in the renderer document.

Local evidence retained at publication time:

- `/tmp/twin-typing-probe.91Jbfm/`: `probe.mjs`, `result.json`, source-test output and unsynchronized process samples.
- `/tmp/twin-native-typing-ready.ycfNyO/`: `fixture.mjs`, `summary.json`, `report.md`, window identity and cleanup records.
- `/tmp/twin-live-typing-profile.W8v5Sc/`: attachment/probe scripts, `status.json`, `summary.json` and bounded timing/CPU records.

These temporary directories are local provenance, not portable repository dependencies; no raw draft-bearing fixture records or CPU profiles are published. The aggregate measurements and limitations above are the durable record.

## Next experiment

Capture a bounded, confirmed typing burst in the full session, without submission or loss of the existing draft. Verify the recorder captured nonzero keyboard events before interpreting any latency. Correlate input handling, transcript rendering, terminal writes and event-loop stalls; only then isolate the largest measured contributor. Physical-display latency remains a separate measurement boundary. No production performance patch is justified yet.
