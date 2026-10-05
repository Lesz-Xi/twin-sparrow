# Shaping and Working — quiet terminal activity row

## Current restoration — original three-shape sequence

Chief clarified that the earlier animation must visibly show each of the three Shaping forms in sequence, with minimal integration. The dot-only reinterpretation is superseded.

**○ → dotted transition → △ → dotted transition → □ → dotted transition → repeat.** The frame module now matches the retrieved pre-polish module **byte-for-byte**, including six readable shape ticks and four original braille transition ticks per phase. The one-column footprint, 30 frames, 110ms clock and 3.3s loop are unchanged. No new renderer, setting, timer or layout is added.

Working-wave timing/neutral ink, right-hand ellipsis, suffixes, Loader and InteractiveMode remain unchanged. The frame restoration retained the existing brightness envelope; the subsequent theme follow-up below changes only Shaping's source peak ink to the selected theme's accent. The deliberate tradeoff is to recover readable forms and their original dotted transitions rather than insist on dot movement during every hold.

Verification: **91 source test files / 777 tests pass**, including **43 focused Working/Shaping tests**. Strict TUI and scoped helper/test no-emit checks and scoped Biome pass. New regressions require the original six-hold/four-transition phases and verify the actual Loader displays each form, transitions and repeat at the correct ticks. The preceding dot-only implementation fails these two tests while all 19 preservation tests pass. No independent review, global strict/full-repository lint or physical-host acceptance claim.

**Original three-shape sequence restored and rebuilt.** Chief authorized `npm run build --workspace @twin-sparrow/tui`, which passed on the existing dirty TUI tree.

- **43/43 focused tests pass against compiled outputs**, with TUI and existing coding-agent helper/theme imports explicitly resolved to `dist`. This is separate from the 777 source tests, not a full compiled-suite claim.
- Direct compiled checks confirm exact agreement with the authored original sequence: six readable holds and four original dotted transition frames for each of ○, △ and □; 30 one-column frames, 110ms tick and 3.3s loop. Existing Working wave, muted suffix, narrow fallback and compiled coding-agent callsite/package resolution remain compatible.
- Only three TUI outputs differ from the pre-build backup: `thinking-morph-frames.js`, its JS map and its declaration map. Loader and every other TUI output are byte-identical. Coding-agent dist is unchanged; no coding-agent rebuild was run or needed.
- Source trees/siblings, tracked bytes, Git status, shared staging and prior mailbox entries were unchanged by the build; no generated source spillover occurred.

Available to the **next normal launch**, not injected into the running session. No running session was restarted or patched, and no native change, commit or push occurred. Physical-host font/motion acceptance remains open; verification is author self-review. Pre-build dist backup and verification evidence remain outside Git.

## Theme follow-up — Tungsten and Orange (rebuilt)

Chief requested Tungsten-yellow adaptation and a new Orange option. Shaping's source formatter now blends current **muted → accent** ink; Working remains **muted → text**, and dots/hints stay authored muted. Original frame data, clock and easing are unchanged. Orange is registered through the existing Theme menu with neutral dark surfaces/code and warm orange accents; no new selector or native theme is added.

Verification and activation details are in [Tungsten-aware Shaping and Orange](tui-orange-theme.md): **92 source files / 791 tests pass**, plus **76/76 focused compiled checks**. Chief authorized the coding-agent rebuild, which passed; a packaged-assets-only probe also verifies Orange without a source-directory fallback. No further TUI rebuild was run or needed. The compiled original three-shape sequence remains intact; new colors/theme are available to the next normal launch, not patched into the running session.

## Scoped publication verification

The authorized publication is prepared on `feat/tui-shaping-orange-theme`, with the already-published composer legibility and monochrome/full-line Edit repairs combined as its base. It excludes unrelated unpublished commits, other dirty checkout work, generated source siblings and compiled output files. The theme registry delta is only the two Orange registration lines; unrelated local hairline adjustment work is not included.

- Isolated full source-resolved coding-agent suite: **85 files / 741 tests pass**; the combined published base passes **82 files / 684 tests** before adding this change.
- Strict TUI and scoped helper/test no-emit checks pass. Eight scoped files pass Biome. Full InteractiveMode and theme-registry diagnostic category/severity/description multisets exactly match the combined published base; existing whole-file lint debt is not presented as fixed.
- Verification reuses installed dependencies and compiled AI/agent/TUI SDK artifacts for extension-loader alias resolution. The baseline's undeclared `js-tiktoken` is supplied from an existing local installation in the isolated dependency overlay. No dependency/lockfile changes, new installation or clean-install claim.
- This is source publication verification, not a new build or activation. Earlier authorized builds remain separate; the live session is not restarted, patched or recolored. Review remains author self-verification, not independent approval.

The sections below record earlier iterations and their verification/activation history, not the latest restoration, theme follow-up or publication verification above.

## Historical scope

Chief selected the Thinking Orbs **Shaping** reference, then explicitly narrowed integration: replace the animated glyph to the left of Working, leave the dotted animation on the right alone.

Chief subsequently approved refining the glyph and adapting XI Lab's Text Shimmer Wave to the Working label. The existing `agent_start` path still passes `THINKING_MORPH_FRAMES` and `THINKING_MORPH_INTERVAL_MS` into `Loader`, now with the two formatters from `working-wave.ts`. No graphical/native surface was added. The initial glyph-only version and the subsequent outline-only polish/rebuild are historical stages. Chief rejected the outline-only result as too static and requested the previous dotted feel back. The subsequent dot-only version restored those motifs with sparse continuous movement. Its authorized TUI rebuild completed; that was the compiled baseline before the current three-shape restoration and authorized rebuild above.

## Earlier representation and tradeoffs

The inspected reference is the local XI Lab's `xi-demos-gated.js`: `stateToMode.shaping` selects `morph`; `drawMorph` traverses circle → triangle → square with held forms and smoothly interpolated dots. The Lab attributes its adaptation to https://github.com/Jakubantalik/thinking-orbs. This patch does not copy the canvas algorithm or add a dependency.

One terminal cell cannot carry that moving dot perimeter faithfully. The initial adaptation interleaved outline holds and braille-dot transitions; the following polish replaced those with ten-tick **○ → △ → □** outline holds. Chief's live feedback rejected that loss of dotted movement.

The superseded dot-only source retrieved the previous sparse braille motifs and made the entire cycle dotted: **arc → pointed cluster → open corners**, a coarse particle interpretation of circle → triangle → square rather than literal contours. Every frame changes, including the loop seam; each step toggles at most two dot positions. Only **2–4 dots** are lit, without solid outlines or the old dense six-dot block. The **30-frame / 110ms / 3.3s** cycle, ten-tick brightness phases and one-column footprint remain. This is a refinement based on the retrieved version, not a byte-exact rollback of its outline holds.

XI Lab's `xi-demos-core.js`, `D['text-shimmer-wave']`, supplies the second reference: staggered character brightness plus lift, scale and rotation. The terminal adaptation deliberately preserves only the brightness crest. **Working** stays fixed in its cells; a monochrome muted→text crest crosses W→g once per **1.4s**, then rests. This is the accepted slower starting choice, not proof that it feels better than 1s. Only the leading Working word participates; arbitrary pending-message labels stay static. Dots, spaces and hints retain authored muted ink.

Cut: long outline holds, dense six-dot flashes, letter lift/scale/rotation, accent-coloured neighbours, widening, multiline orbs, image planes and extra animation timers. Tradeoff: less literal shape legibility in exchange for continuous dotted movement; the 110ms sampling is not browser-smooth. Truecolor interpolates only current muted/text endpoints. Indexed/default foregrounds use authored endpoint colours instead of guessing the user's terminal palette; they are coarser. Custom colour choices remain authored rather than forcibly desaturated.

Product intent: communicate continuing activity at a glance without competing with reading. This is not telemetry about the model's cognitive state. All frames measure one column through `visibleWidth`; physical font/fallback rendering and perceptual acceptance remain separate.

## Preserved contracts

- Right-hand ellipsis frames, spaces, suffixes, width and timing.
- Existing 110ms loader interval. Its 420ms target dot step still rounds to four ticks: **440ms effective cadence**, not exactly 420ms.
- Existing padding, pending message updates, live-line patching, render fallback and stop lifecycle. Working letters and the glyph now use muted/text ink; suffix colours are preserved.
- Other loaders retain their default braille frames. Retry, compaction and summary callsites are untouched.
- No changes to composer/footer geometry, themes, input, tools, providers or native host.

## Initial glyph-only verification (historical)

Executed before the polish on the existing dirty checkout with installed dependencies:

- Full source-resolved coding-agent suite: **90 files / 745 tests pass**.
- New `test/thinking-shaping-loader.test.ts`: **11 tests pass**. Covers shape order/holds, dotted transitions, one-column frames, cycle wrap, old/new message and right-dot comparison at widths 4/8/12/24/80, effective cadence, pending messages/unicode ellipses, explicit still-message option, patch/fallback, stop cleanup and unrelated default loaders.
- Strict TUI no-emit compilation passes. A temporary strict no-emit config for the new test, with the TUI alias pointing at source, also passes. No project compiler settings were changed; no claim about global strict compilation.
- Scoped Biome and diff whitespace checks pass.
- Falsification: a temporary Vite load hook supplied the previous 16-frame module without modifying workspace files. **Two of 11 tests fail**, while all nine preservation tests pass. Removing that hook returns the new tests to **11/11 pass**. Expected attack failures are not unresolved production-test failures.
- Task-baseline hash comparison proves the frame module is the only modified tracked file during this task; loader/callsite/theme/unrelated tracked bytes and shared staging are unchanged.

Run source verification with:

```sh
./node_modules/.bin/vitest run --config packages/coding-agent/vitest.source.config.ts
```

The source config matters: old emitted JavaScript exists alongside TypeScript, and ordinary package resolution points at `dist`. Those must not mask an unbuilt change.

## Outline-polish verification (historical)

- Full source-resolved coding-agent suite: **91 files / 776 tests pass**. Focused Working/Shaping tests: **42/42**.
- Strict TUI and scoped modified-test/helper graphs pass no-emit compilation. Coding-agent package no-emit passes under unchanged inherited compiler settings; no global strict claim.
- Tests cover W→g direction/rest/repeat, visible text preservation, exact muted suffix bytes, all seven built-in palettes, truecolor/256-color/default/custom-indexed fallback, immediate theme changes, unchanged dot cadence, widths 4/8/12/24/80, resize-before-tick, shared clock, patch/fallback/cleanup and ordinary loaders.
- Narrow-width regression caught a genuine ANSI whitespace wrapping difference. The formatter now falls back to the original whole-message muted style whenever glyph+padding+message would wrap, and rechecks at resize without a timer or recursive paint. A non-finite host width uses a finite first-paint fallback rather than rendering Infinity. Both corrections are tested; existing Bash tests remain untouched.
- Clock falsification: a temporary Vite load hook froze the elapsed formatter time at zero. One clock test fails as intended; the 19 preservation tests pass. The normal source run passes. Workspace files were not reverted for this attack.
- Scoped Biome and whitespace checks pass. InteractiveMode full-file lint still reports **10 errors / 6 warnings / 1 info** (nine control-regex errors plus existing formatting debt). An initially introduced import-order diagnostic was corrected. Category, severity and exact description multisets now match the task baseline; unrelated lint debt is not swept into this change.
- `docs/previews/working-wave-before-after.png` is a nominal dark/light raster from actual source Loader frames. A temporary fixture test passed, including timer cleanup. Raster uses Menlo plus verified braille-capable Apple Symbols fallback; it is not a live Aurelian capture, font acceptance, motion video or timing benchmark.
- Self-review: no remaining task regression found. No independent approval or measured typing/render-performance improvement claimed. The terminal has no existing global reduced-motion signal; no OS/browser preference propagation or new global setting is claimed. Static narrow/pending-message fallback and loader stop lifecycle are verified.

Acceptance: the full row should feel continuous, remain readable at every phase, preserve text position/wrapping and right-dot cadence, and stop work cleanly. Chief's physical-host feel check remains open.

## Dot-only polish — source verification (historical)

- Full source-resolved coding-agent suite: **91 files / 778 tests pass**. Focused Working/Shaping tests: **44/44**.
- Strict TUI and scoped helper/test graphs pass no-emit compilation. Scoped Biome and whitespace checks pass. No compiler settings were changed; no global strict or full-repository lint claim.
- New regressions require braille-only one-column frames with 2–4 dots, movement on every tick, at most two toggled dot positions (including the loop seam), and all eight sparse motifs from the retrieved transition sequence.
- Before the fix, the outline-only source fails all three new tests while 19 preservation tests pass. Post-fix falsification uses temporary Vite load hooks, without reverting workspace files: outline-only substitution fails **3/22**, while the exact retrieved outline/braille predecessor fails **2/22**. The normal revised source passes **22/22**. These expected attack failures are not unresolved production failures.
- The latter attack shows why this is not a plain rollback: the recovered predecessor retains long outline holds and dense transitions. The current version retains its sparse dot vocabulary but removes both problems.
- Working-wave/shaping formatter implementations are unchanged; the helper file changes only its descriptive comment. Loader, InteractiveMode, theme, right-dot logic and shared staging remain unchanged from this task's baseline.
- The earlier `working-wave-before-after.png` illustrates the historical outline polish, not this restored dotted sequence. No new native capture, physical font acceptance, motion/performance measurement or independent approval is claimed.

Acceptance: dots must remain visibly in motion rather than reading as a held solid outline; the Working label and right-hand ellipsis must retain their existing behaviour. Test contracts pass; physical-host appearance still needs Chief's check after an authorized rebuild.

## Earlier activation history

Initial integration was source-only. Chief subsequently authorized the **initial glyph-only** TUI rebuild:

- `npm run build --workspace @twin-sparrow/tui` **passed**.
- Normal dist-resolved execution of `thinking-shaping-loader.test.ts`: **11/11 pass**.
- Compiled package exports verified: 30 one-column frames, circle/triangle/square order, unchanged 110ms tick.
- The existing compiled coding-agent resolves the TUI to this workspace's `packages/tui/dist/index.js` and already passes the two morph exports. No coding-agent rebuild is needed for this glyph.
- Only the four `dist/components/thinking-morph-frames` JS/declaration/map outputs differ from the pre-build backup. **Compiled `loader.js` is byte-identical**, preserving the right-side dot implementation.
- Build used the current dirty TUI tree, including pre-existing autocomplete/stdin-buffer edits; those source files were not edited by this task. Tracked bytes, source siblings, Git status, staging and prior mailbox entries were unchanged by the build.

That first build applies to the initial glyph-only version. Chief subsequently authorized rebuilding **both packages for the outline polish (now historical)**:

- `npm run build --workspace @twin-sparrow/tui` and `npm run build --workspace @twin-sparrow/coding-agent` both **passed**.
- **42/42 focused tests pass against compiled outputs**, using a temporary resolver that explicitly routes both the TUI and Working helper/theme imports to `dist`. This is separate from the earlier full source suite, not a full compiled-suite claim.
- Direct compiled checks confirm the 30 one-column outlines, 110ms tick, 1.4s wave, muted suffix, narrow fallback, both Working formatter imports/callsite, CLI/index presence and workspace TUI resolution.
- Seven TUI and seven coding-agent output files differ from the pre-build backups, all confined to Loader/Shaping, Working helper and InteractiveMode outputs. Draw assets/themes do not differ from their previous output hashes. Builds used the current dirty trees, not isolated patch-only trees.
- The coding-agent build emitted eight TUI dependency JS/declaration/map siblings beside source. Those were restored **byte-for-byte to pre-build hashes** using retained matching output backups (with source-map paths reconstructed and hash-verified). Compiled `dist` outputs were preserved. Source trees, tracked bytes, Git status, shared staging and prior mailbox entries are unchanged after cleanup.

**The restored dotted version is now rebuilt and available to the next normal agent launch.** Chief authorized the TUI-only rebuild:

- `npm run build --workspace @twin-sparrow/tui` **passed**, using the existing dirty TUI tree rather than an isolated patch-only tree.
- **44/44 focused tests pass against compiled outputs**, explicitly resolving both TUI and Working helper/theme imports to `dist`. This is not a full compiled-suite claim; the preceding source suite remains 91 files / 778 tests.
- Direct compiled checks confirm exact agreement with the authored 30-frame source sequence, one-column sparse braille frames, 2–4 dots, changes on every 110ms tick, at most two toggled positions including the loop seam, preserved 1.4s Working wave, exact muted suffix and narrow fallback.
- Only three TUI outputs differ from the pre-build backup: `components/thinking-morph-frames.js`, its JS map and its declaration map. **Compiled Loader and every other TUI output remain byte-identical.**
- Existing coding-agent formatter/callsite compatibility and workspace TUI resolution are verified. Coding-agent dist is unchanged and no coding-agent rebuild was run or needed. The helper's new source comment does not change its behaviour.
- Source trees/siblings, tracked bytes, Git status, shared staging and prior mailbox entries are unchanged by the build. No generated source spillover occurred.

No live process mutation, terminal restart, native activation, commit or push occurred. Do not terminate a live session merely to refresh this row. The rebuilt dotted version is not injected into the running session. Pre-build dist backups remain outside the repository.

Self-review/self-verification, not independent approval. Live Aurelian appearance, font support and Chief's motion acceptance remain open.
