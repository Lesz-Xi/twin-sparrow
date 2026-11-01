// Core TUI interfaces and classes

// Autocomplete support
export {
	type AutocompleteItem,
	type AutocompleteProvider,
	type AutocompleteSuggestions,
	CombinedAutocompleteProvider,
	type SlashCommand,
} from "./autocomplete.js";
export {
	type ActivityCrop,
	type ActivityDot,
	type ActivityRect,
	type ActivityRGB,
	renderActivityPng,
} from "./components/activity-image-raster.js";
// Components
export { Box } from "./components/box.js";
export { CancellableLoader } from "./components/cancellable-loader.js";
export {
	Editor,
	type EditorOptions,
	type EditorTheme,
} from "./components/editor.js";
export {
	Image,
	type ImageOptions,
	type ImageTheme,
} from "./components/image.js";
export { Input } from "./components/input.js";
export { Loader, type LoaderOptions } from "./components/loader.js";
export {
	type DefaultTextStyle,
	Markdown,
	type MarkdownTheme,
} from "./components/markdown.js";
export {
	type SelectItem,
	SelectList,
	type SelectListLayoutOptions,
	type SelectListTheme,
	type SelectListTruncatePrimaryContext,
} from "./components/select-list.js";
export {
	type SettingDisplay,
	type SettingItem,
	SettingsList,
	type SettingsListOptions,
	type SettingsListTheme,
} from "./components/settings-list.js";
export { Spacer } from "./components/spacer.js";
export { Text } from "./components/text.js";
export {
	COMPACTION_GLYPH_FALLBACK_FRAMES,
	COMPACTION_GLYPH_FRAMES,
	COMPACTION_GLYPH_INTERVAL_MS,
	THINKING_MORPH_FALLBACK_FRAMES,
	THINKING_MORPH_FRAMES,
	THINKING_MORPH_INTERVAL_MS,
} from "./components/thinking-morph-frames.js";
export { TruncatedText } from "./components/truncated-text.js";
// Editor component interface (for custom editors)
export type { EditorComponent } from "./editor-component.js";
// Fuzzy matching
export { type FuzzyMatch, fuzzyFilter, fuzzyMatch } from "./fuzzy.js";
// Host scroll profile (alt-screen / mouse / PageUp routing per terminal host)
export {
	type HostScrollProfile,
	type HostScrollProfileId,
	isWarpHost,
	resolveHostScrollProfile,
	shouldEnableMouseScrollReporting,
	shouldUseAlternateScreen,
} from "./host-profile.js";
// Keybindings
export {
	getKeybindings,
	type Keybinding,
	type KeybindingConflict,
	type KeybindingDefinition,
	type KeybindingDefinitions,
	type Keybindings,
	type KeybindingsConfig,
	KeybindingsManager,
	setKeybindings,
	TUI_KEYBINDINGS,
} from "./keybindings.js";
// Keyboard input handling
export {
	decodeKittyPrintable,
	isKeyRelease,
	isKeyRepeat,
	isKittyProtocolActive,
	Key,
	type KeyEventType,
	type KeyId,
	matchesKey,
	parseKey,
	setKittyProtocolActive,
} from "./keys.js";
export {
	isActivityImageLine,
	planningStripSuffix,
	withoutActivityImage,
} from "./live-activity-image.js";
// Input buffering for batch splitting
export {
	SGR_MOUSE_HOLD_CAP_MS,
	StdinBuffer,
	type StdinBufferEventMap,
	type StdinBufferOptions,
} from "./stdin-buffer.js";
// Terminal interface and implementations
export { ProcessTerminal, type Terminal } from "./terminal.js";
// Terminal image support
export {
	allocateImageId,
	type CellDimensions,
	calculateImageRows,
	deleteAllKittyImages,
	deleteKittyImage,
	detectCapabilities,
	encodeITerm2,
	encodeKitty,
	getCapabilities,
	getCellDimensions,
	getGifDimensions,
	getImageDimensions,
	getJpegDimensions,
	getPngDimensions,
	getWebpDimensions,
	type ImageDimensions,
	type ImageProtocol,
	type ImageRenderOptions,
	imageFallback,
	renderImage,
	resetCapabilitiesCache,
	setCellDimensions,
	type TerminalCapabilities,
} from "./terminal-image.js";
// Twin Sparrow terminal doctrine tokens
export {
	getTwinPanelPadding,
	TWIN_LAYOUT,
	type TwinDensity,
	type TwinLayoutDoctrine,
	type TwinPanelPadding,
} from "./theme/twin-layout.js";
export {
	TWIN_AURA_THEME,
	TWIN_DEFAULT_THEME,
	type TwinStyle,
	type TwinTerminalBackgroundPalette,
	type TwinTerminalPalette,
	type TwinTerminalSurface,
	type TwinTerminalTextPalette,
	type TwinTerminalTheme,
	type TwinTerminalTone,
} from "./theme/twin-theme.js";
export {
	type Component,
	Container,
	CURSOR_MARKER,
	type Focusable,
	isFocusable,
	type OverlayAnchor,
	type OverlayHandle,
	type OverlayMargin,
	type OverlayOptions,
	type SizeValue,
	TUI,
	toLogicalHardwareCursorRow,
	type ViewportFollowState,
	type ViewportMetrics,
	type ViewportRidgeMarker,
	type ViewportRidgeMarkerTone,
	type ViewportRidgeModel,
	type ViewportRidgeStyles,
} from "./tui.js";
// Utilities
export {
	sliceByColumn,
	truncateToWidth,
	visibleWidth,
	wrapTextWithAnsi,
} from "./utils.js";
