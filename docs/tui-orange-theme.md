# Tungsten-aware Shaping and Orange TUI theme

## Decision

Chief requested that the restored Shaping animation adapt to Tungsten's yellow theme and that Orange be integrated alongside the existing themes. The supplied screenshot shows Tungsten selected in the incumbent Theme menu; no live host inspection or native theme change was performed.

Keep the existing theme registry and one-cell activity row. No new selector, renderer, mode, timer or theme token is needed. Shaping now blends the current theme's authored **muted → accent** foreground; Working retains **muted → text** ink. Right-side dots and interrupt hints retain exact authored muted styling. The original ○ → dotted transition → △ → dotted transition → □ sequence is untouched.

Cut: hardcoded yellow/orange glyph colors, colorizing ordinary code/body text, a separate theme picker and native-host changes. Tradeoff: the glyph becomes a visible accent rather than fully monochrome; indexed/default terminal modes use coarser authored endpoints instead of guessed RGB interpolation.

## Implementation

- `working-wave.ts`: the shared foreground blender accepts a restricted peak role (`text` by default, `accent` for Shaping). The clock, easing, glyph visibility/reset, Working crest, suffix and narrow-width fallback are unchanged. Theme ink is read on every call; no name-only palette cache or special-case theme names.
- `theme/orange.json`: dark Tungsten-compatible neutral surfaces, warm orange accent **#d99a63**, softer accent **#b78155**, neutral body/code ink and original green/red semantic diff roles. Icon accents use the orange role. An authored **#7c7b73** composer boundary maintains the existing legibility standard without modifying other themes.
- `theme.ts`: load/register Orange as a normal built-in. Existing `getAvailableThemes`, Settings, `/theme`, preview/select and export paths discover it without new UI code. Explicit Orange startup/selection remains authoritative over inherited Tungsten hints.
- Tungsten's authored palette is unchanged; its warm yellow/brass accent **#b8a777** supplies the glyph tint. Other/custom themes use their own accent in the same way.

This adds a **TUI theme**, not an Orange native terminal/window theme. Body/code remain neutral; semantic success/error colors are not replaced by orange.

## Verification

On the existing dirty tree with installed dependencies:

- Full source-resolved suite: **92 files / 791 tests pass**.
- Focused Working/Shaping, Orange registration/selector and code-palette checks: **76 tests** (all covered by the full source suite).
- Strict scoped helper/test graph passes no-emit compilation; five scoped non-registry files pass Biome. Registry lint retains exactly its baseline multiset: **two existing control-regex errors and one informational computed-key diagnostic**. No global strict/full-repository lint claim or baseline sweep.
- Before the change, new requirements failed **10 tests**, with 22 existing tests passing. After the implementation, the new registry, actual incumbent selector, startup authority, export and accent/fallback requirements pass.
- Truecolor tests assert Shaping's exact muted/accent blend and bounds for Tungsten and Orange, not body-text peak ink. Indexed tests accept only the authored muted/accent endpoints. Custom terminal-default/indexed ink and immediate accent changes are covered; no terminal RGB guesses.
- Orange keeps all nine code syntax roles neutral, with nominal reading-surface contrast at least **4.5:1**. Its authored accent measures **5.994:1** on page, **6.481:1** on card, **5.518:1** on cardSoft and **4.918:1** on selected. Composer/input boundary measures **3.113:1**. These are nominal palette ratios, not physical-display measurements.
- Original frame data, TUI source/Loader, both compiled package trees, prior mailbox and shared staging remain unchanged in this source task. No live process mutation, native work, dependency install, commit or push.

Self-review/self-verification, not independent approval. The original physical-host animation acceptance and new accent/color appearance remain Chief's checks after activation.

## Activation boundary

**Coding-agent rebuilt successfully on Chief's authorization.** `npm run build --workspace @twin-sparrow/coding-agent` passed on the existing dirty tree. No TUI rebuild was run or needed.

- **76/76 focused tests pass against compiled outputs**, explicitly resolving helper, theme registry, selector, config and TUI imports to `dist`. This is not a full compiled-suite claim; the prior source suite remains 92 files / 791 tests and source bytes are preserved.
- A separate packaged-asset probe points the compiled config at a temporary package fixture containing only copied `dist` theme JSON assets and package metadata, **with no `src` directory**. Orange registry/path, explicit startup despite Tungsten hints, actual compiled selector render/Enter callback, dark exports and exact Orange/Tungsten glyph tints pass. This checks asset packaging without pretending to be a fresh dependency installation.
- Only eight coding-agent outputs differ from the pre-build backup: Working helper JS/declaration/maps, theme registry JS/maps and `orange.json`. Draw assets and unrelated output hashes remain unchanged.
- The compiler regenerated eight TUI JS/declaration/map siblings beside source. These were restored from exact saved pre-build bytes; the resulting source hashes match the baseline. **TUI dist is unchanged.** Tracked bytes, Git status, shared staging and prior mailbox were preserved after cleanup.

Select **orange** through the incumbent Theme control or `/theme` on the next normal launch. The running session was not patched, restarted or recolored; tests did not write Chief's settings. No native change, dependency install, commit or push occurred. Physical-host new-color acceptance remains open.

Local baseline, negative/positive tests, type checks and registry-lint comparison are retained outside Git under `/var/folders/fg/41nnqq515td4lj4c4b26m6580000gn/T/twin-orange-theme.ebc3gybc/`.

## Scoped publication verification

Prepared on `feat/tui-shaping-orange-theme`, combining the already-published composer legibility and monochrome/full-line Edit repairs before the Shaping/Orange change. No unrelated unpublished commits, other dirty source work, generated source siblings or compiled outputs are included. The registry change adds only Orange's path and loading entry; unrelated local hairline adjustments remain local.

The isolated source-resolved suite passes **85 files / 741 tests**, compared with **82 files / 684 tests** for the combined published base. Strict TUI and scoped helper/test compilation and eight-file Biome checks pass; full InteractiveMode/theme-registry diagnostic multisets match that base exactly. This is not a global strict or repository-wide lint claim.

Validation reuses installed dependencies and compiled SDK artifacts. An existing local `js-tiktoken` installation supplies an undeclared baseline dependency only in the isolated dependency overlay; manifests and lockfiles are unchanged. This is not fresh-install validation or a new build/activation. The current session remains untouched; verification is author self-review.
