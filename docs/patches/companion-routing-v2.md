# Companion routing v2 — implementation and qualification

**Date:** 2026-11-01

**Status:** historical source-implementation checkpoint. The subsequent [main TUI integration](companion-routing-v2-main-integration.md) resolves the frame fixture environment leak, qualifies the task-only source candidate and publishes the routing v2 outputs into the actual installed runtime while preserving concurrent Plan work. That newer record supersedes the unpublished-runtime and blocked-frame status below. No independent release approval or default-branch merge is claimed.

**Contract:** [routing policy v2](../architecture/companion-routing-policy-v2.md). **Approved plan:** [repair + Auto](../architecture/companion-routing-auto-plan-2026-11-01.md). The original audit evidence remains a starting-point characterization and was not rewritten to make the patch appear green.

## What changed

### One decision at the authored-input boundary

- `routing-policy.ts` is the dependency-free canonical policy. Manual selection, inferred concrete work mode, explicit companion scope and source authority are separate inputs/results.
- Session prompting retains the authored request separately from expanded skills/templates. Extension-generated `sendUserMessage` text preserves routing rather than posing as Chief's override. Unregistered supporting user-role messages do not acquire routing authority.
- The same consumed message is not routed again on repeated message events. Decisions are frozen and receive stable decision/arc IDs. Assistant metadata stores `companionDecisionId` alongside the legacy `companion` stamp.
- Enqueueing steering/follow-up text no longer mutates the live decision. A new Agent `prepareModelRequest` seam runs after queued intent is consumed and before context transformation/provider access. It refreshes the relation and extension overlays for that consumed input.
- Initial request preparation is reserved against competing unqueued prompts; a prompt cannot replace another decision while its before-start hooks await.
- Tool continuations and retries retain the consumed decision. `/twin` is response-scoped and restores its prior arc; its override cannot leak into queued authored requests. Response-scoped commands reject competing active requests rather than silently corrupting them.

### Deliberate manual focus and opt-in Auto

- Manual Curious stays Solaris-led for the screenshot wording and grammar synonyms. A deliberate selection/reassertion wins over stale continuity, including on “Yes.”
- Affirmative explicit companion requests, current personal distress and genuine urgent action remain bounded exceptions. Quotations, fenced examples, negation and hypothetical mentions do not get ordinary command authority.
- Auto is selectable via `/focus-mode auto`, the picker and cycle key. It chooses a concrete mode; it has no arbitrary sixth mode doctrine/lead.
- The resolver uses authored task intent, prior effective work/arc state and, for an implementation continuation, an existing human approval tied to the current plan digest. It never creates approval. Ambiguous requests and local wording edits conservatively preserve continuity.
- The actual footer shows `auto · reading focus` (for example), compacted to `auto:reading` on very narrow lines. It remains clickable. `/focus-mode status` explains selected/effective focus, reason, policy version and doctrine path. Generated next-mode tags cannot change Auto's selection policy.
- Existing defaults are preserved. Focus selection does not modify autonomy, tool availability or spending authorization.

### Recovery, adapter and doctrine

- Versioned routing/control entries restore session/branch-local selection, effective mode, arc and explicit scope. Legacy/malformed records do not acquire invented provenance. Tests cover resume-style reconstruction, branch navigation, fork reconstruction, compaction, retries and cancelled queues.
- The adapter uses a generated copy of the canonical resolver. Drift checking compares bytes; 1,440 prompt/state/selection/revision combinations compare entire decisions, not only lead enums. Adapter state preserves effective mode, selected focus, explicit scope and manual control revision.
- The adapter's check-in no longer calls a Solaris streak stalled progress. Its capsule discloses selected/effective work.
- SOUL, SYSTEM and APPEND_SYSTEM routing excerpts were reconciled and backed up before editing. Authority order is distinguished from physical loading. Runtime prompt metadata includes the decision/policy and selected/effective distinction; persisted diagnostics retain base-prompt and actually loaded context-file digests.
- Runtime-context delimiters prevent duplicated stale relation sections when a before-start extension modifies the system prompt. Unreadable custom doctrine falls back to the built-in doctrine instead of crashing.

## Verification

| Check | Result |
|---|---|
| Root TypeScript, `tsgo --noEmit` | Pass |
| Adapter TypeScript, `tsgo --noEmit -p .../tsconfig.json` | Pass |
| Focused routing/session/compaction/TUI suites | **138/138** pass, 9 files |
| Agent source suite | **28/28** pass, 7 files |
| Adapter source suite, run directly through `tsx --test` without building | **134/134** pass |
| Canonical/generated policy drift check | Pass |
| Strict check of new policy/state/parity modules and generator | Pass |
| Task source whitespace check | Pass |
| Wider coding-agent source suite, 4 workers | **1511 pass, 10 fail, 1 skipped**, 143 files |

The 43-test policy/lifecycle file includes screenshot/manual-focus regression, quotation/negation/hypothetical boundaries, skill/extension authority, exact decision-object consistency, queued prompt/stamp/ID agreement, concurrent preparation, retry, cancellation, `/twin` restoration, recorded approval context, resume/branch/fork/compaction and unreadable doctrine. The other targeted suites exercise real footer/selector/command paths and existing prompt/compaction contracts.

Both agent test configurations now explicitly resolve TypeScript source: old emitted `.js` files otherwise shadowed the new request seam. No emitted runtime files were rebuilt to make tests pass.

### Wider-suite baseline control

The remaining ten failures are:

- six golden frame snapshots in `frame-proof.test.ts`;
- one image-lifecycle assertion in `grinding-image.test.ts`;
- one local research-skill version/scope assertion;
- two terminal-line diagnostic assertions.

A control replay loads HEAD versions of the originally clean routing/agent/footer sources while preserving unrelated dirty working-tree code. It reproduces the **same ten named failures**. This is bounded evidence that this routing patch is not needed for those failures, not a claim that the entire tree was pristine or fully qualified. Do not update snapshots or unrelated skills to hide these failures.

An earlier highly parallel run also hit a graphical test timeout and an MCP progress timing failure; the bounded-worker final run returns to the ten-failure baseline. The graphical timeout also occurred in a baseline-source control. Full output is retained in the named temporary logs; bounded summaries and their SHA-256 identities are in the evidence bundle.

Repository-wide lint is not green: the shared interactive-mode file contains nine control-character regex errors also present in HEAD, and existing `any` warnings remain in older agent/session code. This patch adds no `any`; the strict owned-policy-module check passes. Those unrelated failures were not suppressed or repaired here.

## Evidence

- [Bounded test summaries](companion-routing-v2-evidence/test-summary.txt)
- [Source/log/doctrine-backup identities](companion-routing-v2-evidence/source-manifest.json)
- [Reproducible baseline-control config](companion-routing-v2-evidence/baseline-control.config.mts)
- [Actual source footer frames](companion-routing-v2-evidence/footer-frames.txt)
- [Footer-frame reproduction](companion-routing-v2-evidence/render-footer.mts)

The frame artifact is headless source rendering at 120, 80, 48 and 24 columns. It is not a screenshot or a qualification of the installed terminal host.

Useful commands from the repository root:

```sh
node scripts/sync-routing-policy.mjs --check
node_modules/.bin/tsgo --noEmit
node_modules/.bin/tsgo --noEmit -p twin-sparrow-claude-adapter/tsconfig.json
(cd packages/agent && ../../node_modules/.bin/vitest run)
(cd packages/coding-agent && ../../node_modules/.bin/vitest run --config vitest.source.config.ts --maxWorkers=4)
(cd twin-sparrow-claude-adapter && ../node_modules/.bin/tsx --test tests/**/*.test.ts)
```

## Remaining release gates and limitations

1. **Independent review is owed.** This implementation and its tests were authored and checked in one seat; lead/witness prose is not a second reviewer. The handoff should attack request preparation ordering, scoped-command restoration, source authority and recovery.
2. **The wider suite/lint remain red at the stated baseline.** Source correctness evidence is not a clean release gate. No commit or shipping claim is made.
3. **The installed runtime and cached Claude hook were not rebuilt or exercised.** The running app still uses its previously loaded code. AI metadata, Agent request lifecycle and coding-agent consumers must be rebuilt consistently before runtime acceptance; rebuilding only the final package against stale dependencies is insufficient. Build/install require the applicable explicit request.
4. **Auto is a conservative local heuristic.** It does not guarantee unrestricted natural-language intent recognition. The corpus tests specific behavior and cross-surface equivalence, not general psychological understanding.
5. **Source parity is not host-session parity.** Adapter deployment/cache identity, real host prompt provenance, and session isolation with settings changed from multiple simultaneous hosts still need native acceptance. The persisted control revision and local resolver do not prove those external boundaries.
6. **Downgrade must be deliberate.** Select a supported manual focus before returning to an old runtime and retain backups. Old clients cannot be retroactively prevented from treating unknown Auto as their historical fallback.
7. **No real provider calls or paid inference were used.** Native voice quality and operator experience are still human acceptance questions. Existing sessions do not auto-reload the edited global doctrine.

## Next reasonable move

An unstaked source review of the owned changes, followed by resolving the stated release gates and a separately requested coordinated rebuild/native acceptance. The approved implementation plan does not need to be approved again.
