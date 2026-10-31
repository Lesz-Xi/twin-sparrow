/**
 * Minimal TUI implementation with differential rendering
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { resolveHostScrollProfile } from "./host-profile.js";
import { isKeyRelease, matchesKey } from "./keys.js";
import type { Terminal } from "./terminal.js";
import {
	getCapabilities,
	isImageLine,
	setCellDimensions,
} from "./terminal-image.js";
import {
	extractSegments,
	sliceByColumn,
	sliceWithWidth,
	truncateToWidth,
	visibleWidth,
} from "./utils.js";

/**
 * Component interface - all components must implement this
 */
export interface Component {
	/**
	 * Render the component to lines for the given viewport width
	 * @param width - Current viewport width
	 * @returns Array of strings, each representing a line
	 */
	render(width: number): string[];

	/**
	 * Optional handler for keyboard input when component has focus
	 */
	handleInput?(data: string): void;

	/**
	 * Optional scroll handler. When focused, mouse wheel routes here before
	 * the main transcript viewport (e.g. Plan Aperture document scroll).
	 */
	scrollBy?(delta: number): void;

	/**
	 * Optional horizontal scroll (trackpad left/right wheel, Shift+wheel).
	 * Used by exclusive instruments with wide truncated content.
	 */
	scrollByHorizontal?(delta: number): void;

	/**
	 * If true, component receives key release events (Kitty protocol).
	 * Default is false - release events are filtered out.
	 */
	wantsKeyRelease?: boolean;

	/**
	 * Invalidate any cached rendering state.
	 * Called when theme changes or when component needs to re-render from scratch.
	 */
	invalidate(): void;

	/**
	 * Optional lifecycle hook before a terminal resize redraw.
	 * Components that manage external terminal-side resources, such as inline images,
	 * can re-arm themselves before the TUI performs its clear full redraw.
	 */
	prepareForTerminalResize?(): void;

	/**
	 * When true, TUI force-clears after this component handles input.
	 * Use for settings/select lists whose up/down navigation rewrites a large
	 * window of lines — soft differential leaves ghost rows (dual (i/N) lists).
	 */
	requiresStructuralRender?: boolean;
}

type InputListenerResult = { consume?: boolean; data?: string } | undefined;
type InputListener = (data: string) => InputListenerResult;

export interface RenderRequestOptions {
	force?: boolean;
	preserveViewport?: boolean;
	viewportOnly?: boolean;
	/**
	 * Repaint the whole visible frame in place (absolute per-row rewrite) rather
	 * than a clear-based full redraw. Realigns every row and clears vacated rows
	 * for a mid-transcript height change (expand/collapse) without the full-screen
	 * ED 2 blank that flickers on terminals not honoring DEC 2026 synchronized
	 * output. Falls back to the clear path when an inline image row is involved.
	 */
	repaint?: boolean;
}

export type ViewportFollowState = "following" | "reading";

export interface ViewportMetrics {
	contentLines: number;
	height: number;
	top: number;
	bottomTop: number;
	atBottom: boolean;
	percent: number;
}

export type ViewportRidgeMarkerTone = "default" | "error";

export interface ViewportRidgeMarker {
	readonly id: string;
	readonly component?: Component;
	readonly label: string;
	readonly description?: string;
	/** Structural beginning of the represented transcript epoch. */
	readonly root?: boolean;
	readonly current?: boolean;
	readonly tone?: ViewportRidgeMarkerTone;
}

export interface ViewportRidgeStyles {
	readonly tick: (text: string) => string;
	readonly marker: (text: string) => string;
	readonly active: (text: string) => string;
	readonly current: (text: string) => string;
	readonly unseen: (text: string) => string;
	readonly error: (text: string) => string;
	readonly previewBorder: (text: string) => string;
	readonly previewText: (text: string) => string;
	readonly returnControl: (text: string) => string;
}

export interface ViewportRidgeModel {
	readonly markers: () => readonly ViewportRidgeMarker[];
	readonly styles: ViewportRidgeStyles;
	readonly onSelect?: (marker: ViewportRidgeMarker) => void;
	readonly minWidth?: number;
	/** Optional semantic cap applied before physical viewport capacity. */
	readonly maxMarkers?: number;
}

const VIEWPORT_SCROLL_IDLE_MS = 120;
const VIEWPORT_TOP_SNAP_LINES = 0;
const DEFAULT_MOUSE_WHEEL_SCROLL_LINES = 4;
const AURELIAN_MOUSE_WHEEL_SCROLL_LINES = 3;
// A medium-weight stem remains quiet but does not disappear at high-DPI text sizes.
const VIEWPORT_RETURN_GLYPH = "\x1b[1m↓\x1b[22m";

/**
 * Convert a physical cursor row after a full paint into the logical row used by
 * differential soft updates.
 *
 * Tall clear paints write only the bottom `height` lines. Physical rows
 * `0..height-1` map to logical `[len-height, len)`. Leaving a physical-only
 * cursor makes `hardwareCursorRow - previousViewportTop` largely negative and
 * stacks dual Working/Thinking lines on the next Loader tick.
 */
export function toLogicalHardwareCursorRow(args: {
	readonly outputLineCount: number;
	readonly height: number;
	readonly clear: boolean;
	readonly physicalCursorRow: number;
}): number {
	const { outputLineCount, height, clear, physicalCursorRow } = args;
	if (!clear || outputLineCount <= height || height <= 0) {
		return Math.max(0, physicalCursorRow);
	}
	const writeLineCount = Math.min(height, outputLineCount);
	const logicalStart = Math.max(0, outputLineCount - writeLineCount);
	const clampedPhysical = Math.max(
		0,
		Math.min(physicalCursorRow, writeLineCount - 1),
	);
	return logicalStart + clampedPhysical;
}

type TwinScrollTracePayload = Record<string, unknown>;

function traceTwinScroll(
	stage: string,
	payload: TwinScrollTracePayload = {},
): void {
	if (process.env.TWIN_SCROLL_TRACE !== "1") return;
	try {
		const dir = path.join(os.homedir(), ".twin-sparrow");
		fs.mkdirSync(dir, { recursive: true });
		fs.appendFileSync(
			path.join(dir, "scroll-trace.ndjson"),
			`${JSON.stringify({ source: "twin-tui", stage, ts: Date.now(), hrtimeNs: process.hrtime.bigint().toString(), ...payload })}\n`,
		);
	} catch {
		// Trace must never affect terminal behavior.
	}
}

function shouldStripImagePayloadsFromViewportCache(): boolean {
	return process.env.PI_TUI_STRIP_IMAGE_PAYLOADS_FROM_VIEWPORT_CACHE === "1";
}

function stripImagePayloadsForViewportCache(lines: string[]): string[] {
	if (!shouldStripImagePayloadsFromViewportCache()) {
		return lines;
	}
	return lines.map((line) => (isImageLine(line) ? "" : line));
}

function stripImagePayloadsAboveVisibleViewport(
	lines: string[],
	height: number,
): string[] {
	const visibleTop = Math.max(0, lines.length - Math.max(1, height));
	const stripOffscreen = shouldStripImagePayloadsFromViewportCache();
	return lines.map((line, index) => {
		if (!isImageLine(line)) return line;
		if (index < visibleTop) return stripOffscreen ? "" : line;
		// A payload at the image's last row moves up to its first row. If that
		// first row was sliced off, CUU clamps at the viewport top and the host
		// paints the WHOLE image over later text. Do not replay clipped images;
		// keep their reserved rows and restore the preview when it fits again.
		// biome-ignore lint/suspicious/noControlCharactersInRegex: image cursor-up prefix
		const match = line.match(/\x1b\[(\d+)A/);
		const up = match ? Number.parseInt(match[1] ?? "0", 10) : 0;
		return index - up < visibleTop ? "" : line;
	});
}

function getMouseWheelScrollLines(): number {
	const parsed = Number.parseInt(
		process.env.PI_TUI_MOUSE_SCROLL_LINES ?? "",
		10,
	);
	if (Number.isFinite(parsed) && parsed > 0) {
		return Math.min(20, parsed);
	}
	return resolveHostScrollProfile().id === "aurelian"
		? AURELIAN_MOUSE_WHEEL_SCROLL_LINES
		: DEFAULT_MOUSE_WHEEL_SCROLL_LINES;
}

/** Vertical and/or horizontal wheel deltas from an SGR mouse event. */
type MouseWheelDeltas = { vertical?: number; horizontal?: number };

/**
 * Complete SGR mouse event (`ESC[<Cb;Cx;CyM/m`). Events no listener consumed
 * and no overlay owns must never reach the editor as literal text.
 */
// biome-ignore lint/suspicious/noControlCharactersInRegex: SGR mouse escape prefix
const SGR_MOUSE_EVENT_RE = /^\x1b\[<\d+;\d+;\d+[Mm]$/;

/**
 * Decapitated SGR mouse debris. An event-loop stall (expensive render at high
 * context) splits the sequence after `ESC`/`ESC[`, and the tail — e.g.
 * `<65;34;28M` — arrives as its own chunk. It is mouse input, not typed text.
 */
const SGR_MOUSE_DEBRIS_RE = /^\[?<\d+;\d+;\d+[Mm]?$/;

type SgrPointerEvent = {
	readonly col: number;
	readonly row: number;
	readonly kind: "press" | "release" | "move";
};

function parseSgrPointerEvent(data: string): SgrPointerEvent | undefined {
	if (!data.startsWith("\x1b[<")) return undefined;
	const match = data.slice(3).match(/^(\d+);(\d+);(\d+)([Mm])$/);
	if (!match) return undefined;
	const buttonCode = Number.parseInt(match[1] ?? "", 10);
	const col = Number.parseInt(match[2] ?? "", 10);
	const row = Number.parseInt(match[3] ?? "", 10);
	if (![buttonCode, col, row].every(Number.isFinite)) return undefined;
	// Wheel events share SGR framing but belong to transcript scrolling, not
	// marker activation. Likewise, only the primary button may select a state.
	if ((buttonCode & 64) !== 0) return undefined;
	const motion = (buttonCode & 32) !== 0;
	if (!motion && match[4] === "M" && (buttonCode & 3) !== 0) return undefined;
	return {
		col,
		row,
		kind: motion ? "move" : match[4] === "M" ? "press" : "release",
	};
}

/** Indexes of lines that carry Kitty/iTerm2 inline image payloads. */
function imageLineIndexes(lines: readonly string[]): number[] {
	const indexes: number[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (isImageLine(lines[i] ?? "")) {
			indexes.push(i);
		}
	}
	return indexes;
}

/**
 * Full host image-plane footprint: the Kitty/iTerm sequence row plus the
 * empty spacer rows reserved by multi-row images (`CSI n A` on the payload line).
 * Soft differential must never EL/rewrite these — Aurelian re-composites the
 * Metal image plane when those cells are dirtied (Working-loader blink).
 */
function imagePlaneRowSet(lines: readonly string[]): Set<number> {
	const rows = new Set<number>();
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		if (!isImageLine(line)) continue;
		rows.add(i);
		const match = line.match(/\x1b\[(\d+)A/);
		const up = match ? Number.parseInt(match[1] ?? "0", 10) : 0;
		if (!Number.isFinite(up) || up <= 0) continue;
		for (let j = 1; j <= up && i - j >= 0; j++) {
			rows.add(i - j);
		}
	}
	return rows;
}

/** Soft-diff equality: image-plane rows are never a reason to soft-rewrite. */
function softDiffLinesEqual(
	oldLine: string,
	newLine: string,
	row: number,
	oldImagePlane: Set<number>,
	newImagePlane: Set<number>,
): boolean {
	if (oldLine === newLine) return true;
	if (oldImagePlane.has(row) || newImagePlane.has(row)) {
		// Same plane footprint — leave host placement alone on soft paints.
		return oldImagePlane.has(row) && newImagePlane.has(row);
	}
	return false;
}

function parseSgrMouseWheelScroll(data: string): MouseWheelDeltas | undefined {
	const match = data.match(/^\x1b\[<(\d+);\d+;\d+([Mm])$/);
	if (!match || match[2] !== "M") {
		return undefined;
	}

	const buttonCode = Number.parseInt(match[1], 10);
	if (!Number.isFinite(buttonCode)) {
		return undefined;
	}

	// Xterm SGR: 64/65 vertical, 66/67 horizontal; bits 4/8/16 = shift/meta/ctrl.
	const modifiers = buttonCode & 0b11100;
	const baseButton = buttonCode & ~0b11100;
	const lines = getMouseWheelScrollLines();
	const shiftHeld = (modifiers & 0b00100) !== 0;

	// Explicit horizontal wheel (trackpad side scroll)
	if (baseButton === 66) return { horizontal: -lines };
	if (baseButton === 67) return { horizontal: lines };

	// Vertical wheel; Shift+wheel pans horizontally (common trackpad mapping)
	if (baseButton === 64) {
		return shiftHeld ? { horizontal: -lines } : { vertical: -lines };
	}
	if (baseButton === 65) {
		return shiftHeld ? { horizontal: lines } : { vertical: lines };
	}
	return undefined;
}

/**
 * Interface for components that can receive focus and display a hardware cursor.
 * When focused, the component should emit CURSOR_MARKER at the cursor position
 * in its render output. TUI will find this marker and position the hardware
 * cursor there for proper IME candidate window positioning.
 */
export interface Focusable {
	/** Set by TUI when focus changes. Component should emit CURSOR_MARKER when true. */
	focused: boolean;
}

/** Type guard to check if a component implements Focusable */
export function isFocusable(
	component: Component | null,
): component is Component & Focusable {
	return component !== null && "focused" in component;
}

/**
 * Cursor position marker - APC (Application Program Command) sequence.
 * This is a zero-width escape sequence that terminals ignore.
 * Components emit this at the cursor position when focused.
 * TUI finds and strips this marker, then positions the hardware cursor there.
 */
export const CURSOR_MARKER = "\x1b_pi:c\x07";

export { visibleWidth };

/**
 * Anchor position for overlays
 */
export type OverlayAnchor =
	| "center"
	| "top-left"
	| "top-right"
	| "bottom-left"
	| "bottom-right"
	| "top-center"
	| "bottom-center"
	| "left-center"
	| "right-center";

/**
 * Margin configuration for overlays
 */
export interface OverlayMargin {
	top?: number;
	right?: number;
	bottom?: number;
	left?: number;
}

/** Value that can be absolute (number) or percentage (string like "50%") */
export type SizeValue = number | `${number}%`;

/** Parse a SizeValue into absolute value given a reference size */
function parseSizeValue(
	value: SizeValue | undefined,
	referenceSize: number,
): number | undefined {
	if (value === undefined) return undefined;
	if (typeof value === "number") return value;
	// Parse percentage string like "50%"
	const match = value.match(/^(\d+(?:\.\d+)?)%$/);
	if (match) {
		return Math.floor((referenceSize * parseFloat(match[1])) / 100);
	}
	return undefined;
}

function isTermuxSession(): boolean {
	return Boolean(process.env.TERMUX_VERSION);
}

function isAurelianEmbeddedViewportSession(): boolean {
	return (
		process.env.AURELIAN_EMBEDDED_TERMINAL === "1" ||
		process.env.AURELIAN_EVENT_BRIDGE === "1"
	);
}

function shouldClearTerminalScrollbackOnFullRedraw(): boolean {
	return (
		process.env.AURELIAN_EMBEDDED_TERMINAL === "1" ||
		process.env.PI_TUI_CLEAR_SCROLLBACK_ON_FULL_REDRAW === "1"
	);
}

/**
 * Options for overlay positioning and sizing.
 * Values can be absolute numbers or percentage strings (e.g., "50%").
 */
export interface OverlayOptions {
	// === Sizing ===
	/** Width in columns, or percentage of terminal width (e.g., "50%") */
	width?: SizeValue;
	/** Minimum width in columns */
	minWidth?: number;
	/** Maximum height in rows, or percentage of terminal height (e.g., "50%") */
	maxHeight?: SizeValue;

	// === Positioning - anchor-based ===
	/** Anchor point for positioning (default: 'center') */
	anchor?: OverlayAnchor;
	/** Horizontal offset from anchor position (positive = right) */
	offsetX?: number;
	/** Vertical offset from anchor position (positive = down) */
	offsetY?: number;

	// === Positioning - percentage or absolute ===
	/** Row position: absolute number, or percentage (e.g., "25%" = 25% from top) */
	row?: SizeValue;
	/** Column position: absolute number, or percentage (e.g., "50%" = centered horizontally) */
	col?: SizeValue;

	// === Margin from terminal edges ===
	/** Margin from terminal edges. Number applies to all sides. */
	margin?: OverlayMargin | number;

	// === Visibility ===
	/**
	 * Control overlay visibility based on terminal dimensions.
	 * If provided, overlay is only rendered when this returns true.
	 * Called each render cycle with current terminal dimensions.
	 */
	visible?: (termWidth: number, termHeight: number) => boolean;
	/** If true, don't capture keyboard focus when shown */
	nonCapturing?: boolean;
	/**
	 * If true, this overlay replaces the base frame instead of compositing over it.
	 * Use for exclusive instruments (e.g. plan aperture) that must not bleed transcript chrome.
	 */
	exclusive?: boolean;
}

/**
 * Handle returned by showOverlay for controlling the overlay
 */
export interface OverlayHandle {
	/** Permanently remove the overlay (cannot be shown again) */
	hide(): void;
	/** Temporarily hide or show the overlay */
	setHidden(hidden: boolean): void;
	/** Check if overlay is temporarily hidden */
	isHidden(): boolean;
	/** Focus this overlay and bring it to the visual front */
	focus(): void;
	/** Release focus to the previous target */
	unfocus(): void;
	/** Check if this overlay currently has focus */
	isFocused(): boolean;
}

/**
 * Container - a component that contains other components
 */
export class Container implements Component {
	children: Component[] = [];
	private renderCache:
		| {
				width: number;
				childArrays: readonly (readonly string[])[];
				lines: string[];
		  }
		| undefined;

	addChild(component: Component): void {
		this.children.push(component);
		this.renderCache = undefined;
	}

	removeChild(component: Component): void {
		const index = this.children.indexOf(component);
		if (index !== -1) {
			this.children.splice(index, 1);
			this.renderCache = undefined;
		}
	}

	clear(): void {
		this.children = [];
		this.renderCache = undefined;
	}

	invalidate(): void {
		this.renderCache = undefined;
		for (const child of this.children) {
			child.invalidate?.();
		}
	}

	prepareForTerminalResize(): void {
		this.renderCache = undefined;
		for (const child of this.children) {
			child.prepareForTerminalResize?.();
		}
	}

	protected renderChild(component: Component, width: number): string[] {
		return component.render(width);
	}

	render(width: number): string[] {
		const childArrays: string[][] = [];
		let cacheHit =
			this.renderCache !== undefined &&
			this.renderCache.width === width &&
			this.renderCache.childArrays.length === this.children.length;
		for (let i = 0; i < this.children.length; i++) {
			const childLines = this.renderChild(this.children[i]!, width);
			childArrays.push(childLines);
			if (cacheHit && childLines !== this.renderCache!.childArrays[i]) {
				cacheHit = false;
			}
		}
		if (cacheHit && this.renderCache) {
			return this.renderCache.lines;
		}
		const lines: string[] = [];
		for (const childLines of childArrays) {
			for (const line of childLines) {
				lines.push(line);
			}
		}
		this.renderCache = { width, childArrays, lines };
		return lines;
	}
}

/**
 * TUI - Main class for managing terminal UI with differential rendering
 */
export class TUI extends Container {
	public terminal: Terminal;
	// Width is allocated at the root: transcript children keep the navigation
	// gutter; explicitly opted-in controls receive the whole terminal width.
	private readonly fullWidthComponents = new Set<Component>();
	private fullWidthLineRanges: { start: number; end: number }[] = [];
	private renderedChildLineCount = 0;

	override addChild(
		component: Component,
		options?: { readonly fullWidth?: boolean },
	): void {
		if (options?.fullWidth) this.fullWidthComponents.add(component);
		super.addChild(component);
	}

	override removeChild(component: Component): void {
		super.removeChild(component);
		if (!this.children.includes(component))
			this.fullWidthComponents.delete(component);
	}

	override clear(): void {
		super.clear();
		this.fullWidthComponents.clear();
	}

	/** Use the same width for control-height measurement and actual painting. */
	getComponentRenderWidth(component: Component, contentWidth: number): number {
		return this.fullWidthComponents.has(component)
			? Math.max(1, this.terminal.columns)
			: contentWidth;
	}

	protected override renderChild(
		component: Component,
		width: number,
	): string[] {
		const lines = component.render(
			this.getComponentRenderWidth(component, width),
		);
		const start = this.renderedChildLineCount;
		this.renderedChildLineCount += lines.length;
		if (this.fullWidthComponents.has(component) && lines.length > 0) {
			this.fullWidthLineRanges.push({
				start,
				end: this.renderedChildLineCount,
			});
		}
		return lines;
	}

	override render(width: number): string[] {
		this.fullWidthLineRanges = [];
		this.renderedChildLineCount = 0;
		return super.render(width);
	}

	private previousLines: string[] = [];
	/**
	 * Stable hit-test snapshot of the last fully painted *logical* content frame.
	 * Survives force-clear gaps (previousLines is wiped before nextTick paint) so
	 * mouse clicks during Working / redraw still map to the rows the user sees.
	 */
	private hitTestFrame:
		| {
				lines: string[];
				contentWidth: number;
		  }
		| undefined;
	private previousWidth = 0;
	private previousHeight = 0;
	private focusedComponent: Component | null = null;
	private inputListeners = new Set<InputListener>();

	/** Global callback for debug key (Shift+Ctrl+D). Called before input is forwarded to focused component. */
	public onDebug?: () => void;
	private renderRequested = false;
	/** Last paint duration in ms. Hosts (Aurelian) drop mouse reporting after long stalls. */
	lastDoRenderMs = 0;
	/** Re-send `?1000h?1006h` after paints this slow. Tests may lower this. */
	static mouseReassertAfterMs = 50;
	private cursorRow = 0; // Logical cursor row (end of rendered content)
	private hardwareCursorRow = 0; // Actual terminal cursor row (may differ due to IME positioning)
	private showHardwareCursor = process.env.PI_HARDWARE_CURSOR === "1";
	private clearOnShrink = process.env.PI_CLEAR_ON_SHRINK === "1"; // Clear empty rows when content shrinks (default: off)
	private maxLinesRendered = 0; // Track terminal's working area (max lines ever rendered)
	private previousViewportTop = 0; // Track previous viewport top for resize-aware cursor moves
	private manualViewportTop: number | undefined;
	private viewportFollowState: ViewportFollowState = "following";
	private pendingViewportUpdateCount = 0;
	private viewportRidgeModel: ViewportRidgeModel | undefined;
	private viewportRidgeMotionReporting = false;
	private viewportRidgeHoverId: string | undefined;
	private viewportRidgeSelectedId: string | undefined;
	private viewportRidgeKeyboardFocused = false;
	private viewportRidgePressHandled = false;
	private paintedViewportRidge:
		| {
				readonly startCol: number;
				readonly endCol: number;
				readonly rowIds: ReadonlyMap<number, string>;
				readonly markers: readonly ViewportRidgeMarker[];
		  }
		| undefined;
	private paintedViewportReturnControl:
		| {
				readonly startCol: number;
				readonly endCol: number;
				readonly startRow: number;
				readonly endRow: number;
		  }
		| undefined;
	private viewportReturnControlHovered = false;
	private viewportNeedsFullRedraw = false;
	private viewportOnlyRenderRequested = false;
	private contentRenderPending = false;
	private viewportScrollIdleTimer: NodeJS.Timeout | undefined;
	private deferredContentRenderTimer: NodeJS.Timeout | undefined;
	private viewportScrollActiveUntil = 0;
	private cachedViewportContent:
		| {
				width: number;
				height: number;
				contentWidth: number;
				lines: string[];
				fullWidthLineRanges: readonly {
					readonly start: number;
					readonly end: number;
				}[];
				scrollbarReserved: boolean;
		  }
		| undefined;
	private lastContentLineCount = 0;
	private fullRedrawCount = 0;
	/**
	 * Next content render should repaint the whole visible frame in place (absolute
	 * per-row EL) instead of a clear-based full redraw, so a coherent height change
	 * (click-to-expand accordion) refreshes every row without the ED 2 blank flash.
	 */
	private pendingInPlaceRepaint = false;
	private stopped = false;
	/** Coalesce rapid sidebar open/close resize storms into one redraw. */
	private resizeDebounceTimer: NodeJS.Timeout | undefined;
	private aurelianResizeSettleTimer: NodeJS.Timeout | undefined;
	private static readonly RESIZE_DEBOUNCE_MS = 100;
	private static readonly AURELIAN_RESIZE_SETTLE_MS = 140;

	// Overlay stack for modal components rendered on top of base content
	private focusOrderCounter = 0;
	private overlayStack: {
		component: Component;
		options?: OverlayOptions;
		preFocus: Component | null;
		hidden: boolean;
		focusOrder: number;
	}[] = [];

	constructor(terminal: Terminal, showHardwareCursor?: boolean) {
		super();
		this.terminal = terminal;
		if (showHardwareCursor !== undefined) {
			this.showHardwareCursor = showHardwareCursor;
		}
	}

	get fullRedraws(): number {
		return this.fullRedrawCount;
	}

	getShowHardwareCursor(): boolean {
		return this.showHardwareCursor;
	}

	setShowHardwareCursor(enabled: boolean): void {
		if (this.showHardwareCursor === enabled) return;
		this.showHardwareCursor = enabled;
		if (!enabled) {
			this.terminal.hideCursor();
		}
		this.requestRender();
	}

	getClearOnShrink(): boolean {
		return this.clearOnShrink;
	}

	/**
	 * Set whether to trigger full re-render when content shrinks.
	 * When true (default), empty rows are cleared when content shrinks.
	 * When false, empty rows remain (reduces redraws on slower terminals).
	 */
	setClearOnShrink(enabled: boolean): void {
		this.clearOnShrink = enabled;
	}

	getViewportScrollTop(): number | undefined {
		return this.manualViewportTop;
	}

	getViewportFollowState(): ViewportFollowState {
		return this.viewportFollowState;
	}

	getPendingViewportUpdateCount(): number {
		return this.pendingViewportUpdateCount;
	}

	setViewportRidge(model: ViewportRidgeModel | undefined): void {
		const geometryChanged = Boolean(this.viewportRidgeModel) !== Boolean(model);
		this.viewportRidgeModel = model;
		this.updateViewportRidgeMotionReporting(
			Boolean(model) && this.hasViewportRidge(this.terminal.columns),
		);
		if (!model) {
			this.viewportRidgeHoverId = undefined;
			this.viewportRidgeSelectedId = undefined;
			this.viewportRidgeKeyboardFocused = false;
			this.paintedViewportRidge = undefined;
			this.paintedViewportReturnControl = undefined;
			this.viewportReturnControlHovered = false;
		}
		if (geometryChanged) {
			this.requestRender({ force: true, preserveViewport: true });
		} else {
			this.requestRender({ viewportOnly: true });
		}
	}

	refreshViewportRidge(): void {
		if (!this.viewportRidgeModel) return;
		this.requestRender({ viewportOnly: true });
	}

	noteViewportOutputPending(): void {
		if (this.viewportFollowState !== "reading") return;
		this.pendingViewportUpdateCount += 1;
		this.refreshViewportRidge();
	}

	isViewportScrollActive(): boolean {
		return Date.now() < this.viewportScrollActiveUntil;
	}

	getViewportMetrics(): ViewportMetrics {
		const height = Math.max(1, this.terminal.rows);
		const contentLines = Math.max(0, this.lastContentLineCount);
		const bottomTop = Math.max(0, contentLines - height);
		const top = Math.max(
			0,
			Math.min(this.manualViewportTop ?? bottomTop, bottomTop),
		);
		const atBottom = this.viewportFollowState === "following";
		const percent = bottomTop === 0 ? 1 : top / bottomTop;
		return { contentLines, height, top, bottomTop, atBottom, percent };
	}

	/**
	 * Last fully painted content frame — use for mouse hit-testing so width and
	 * line indices match what the user sees. contentWidth is the transcript budget;
	 * full-width control rows may extend beyond it, up to the terminal width.
	 *
	 * Always returns FULL logical content lines. `viewportTop` is a full-content
	 * coordinate (metrics.top), so callers compute `viewportTop + screenRow` as a
	 * full-content index — the returned lines must be indexed the same way.
	 * Viewport-diff renders leave `previousLines` as a height-sized physical
	 * SLICE (the diff reference frame), which made scrolled clicks index past the
	 * array and die. Prefer the sources that hold the full frame:
	 * cachedViewportContent (rebuilt every content render, length matches
	 * metrics.contentLines by construction), then previousLines / hitTestFrame
	 * only when their length matches full content.
	 */
	getPaintedContentFrame(): {
		lines: readonly string[];
		contentWidth: number;
		viewportTop: number;
		height: number;
	} | null {
		const metrics = this.getViewportMetrics();
		const fullLength = metrics.contentLines;
		const cachedLines = this.cachedViewportContent?.lines;
		const termWidth =
			this.cachedViewportContent?.width ??
			(this.previousWidth > 0 ? this.previousWidth : this.terminal.columns);
		const contentWidthFromCache =
			this.cachedViewportContent?.contentWidth ?? Math.max(1, termWidth);

		let lines: readonly string[] | undefined;
		let contentWidth = contentWidthFromCache;
		if (cachedLines && cachedLines.length === fullLength) {
			lines = cachedLines;
		} else if (this.previousLines.length === fullLength && fullLength > 0) {
			lines = this.previousLines;
		} else if (
			this.hitTestFrame &&
			this.hitTestFrame.lines.length === fullLength
		) {
			lines = this.hitTestFrame.lines;
			contentWidth = this.hitTestFrame.contentWidth;
		} else if (cachedLines && cachedLines.length > 0) {
			// Length drifted mid-render — the cache is still the full logical frame.
			lines = cachedLines;
		} else if (this.previousLines.length > 0) {
			lines = this.previousLines;
		} else if (this.hitTestFrame && this.hitTestFrame.lines.length > 0) {
			lines = this.hitTestFrame.lines;
			contentWidth = this.hitTestFrame.contentWidth;
		}
		if (!lines || lines.length === 0) {
			return null;
		}
		return {
			lines,
			contentWidth,
			viewportTop: metrics.top,
			height: metrics.height,
		};
	}

	/** Record logical content lines for mouse hit-testing (no scrollbar cells). */
	private rememberHitTestFrame(lines: string[], contentWidth: number): void {
		if (lines.length === 0) {
			return;
		}
		this.hitTestFrame = {
			lines: lines.slice(),
			contentWidth: Math.max(1, contentWidth),
		};
	}

	private applyViewportScroll(lines: number): void {
		const metrics = this.getViewportMetrics();
		const currentTop = this.manualViewportTop ?? metrics.bottomTop;
		const rawNextTop = Math.max(
			0,
			Math.min(metrics.bottomTop, currentTop + lines),
		);
		const nextTop =
			lines < 0 && rawNextTop <= VIEWPORT_TOP_SNAP_LINES ? 0 : rawNextTop;
		const nextFollowState: ViewportFollowState =
			lines > 0 && nextTop >= metrics.bottomTop
				? "following"
				: lines < 0 && metrics.contentLines > metrics.height
					? "reading"
					: this.viewportFollowState;
		const nextManualViewportTop =
			nextFollowState === "following" ? undefined : nextTop;
		if (
			this.manualViewportTop === nextManualViewportTop &&
			this.viewportFollowState === nextFollowState
		) {
			traceTwinScroll("viewportScroll.noop", {
				lines,
				currentTop,
				nextTop,
				metrics,
			});
			return;
		}
		const previousManualViewportTop = this.manualViewportTop;
		const previousFollowState = this.viewportFollowState;
		this.manualViewportTop = nextManualViewportTop;
		this.viewportFollowState = nextFollowState;
		if (nextFollowState === "following") {
			this.pendingViewportUpdateCount = 0;
			this.viewportRidgeKeyboardFocused = false;
			this.viewportRidgeHoverId = undefined;
			this.viewportRidgeSelectedId = undefined;
			this.viewportReturnControlHovered = false;
		}
		traceTwinScroll("viewportScroll.applied", {
			lines,
			previousManualViewportTop,
			nextManualViewportTop,
			previousFollowState,
			nextFollowState,
			currentTop,
			rawNextTop,
			nextTop,
			snappedToTop: rawNextTop !== nextTop,
			metricsBefore: metrics,
		});
		this.markViewportScrollActive();
		this.viewportNeedsFullRedraw = true;
		if (nextFollowState === "following" && this.contentRenderPending) {
			// Reaching the end is explicit consent to release the held transcript
			// snapshot. Supersede any queued viewport-only paint so the first frame
			// back at live includes every coalesced prompt/tool/compaction mutation.
			this.viewportOnlyRenderRequested = false;
			this.requestRender();
		} else {
			this.requestRender({ viewportOnly: true });
		}
	}

	private markViewportScrollActive(): void {
		this.viewportScrollActiveUntil = Date.now() + VIEWPORT_SCROLL_IDLE_MS;
		if (this.viewportScrollIdleTimer) {
			clearTimeout(this.viewportScrollIdleTimer);
		}
		this.viewportScrollIdleTimer = setTimeout(() => {
			this.viewportScrollIdleTimer = undefined;
			this.viewportScrollActiveUntil = 0;
			if (
				this.contentRenderPending &&
				this.viewportFollowState === "following" &&
				!this.stopped
			) {
				this.requestRender();
			}
		}, VIEWPORT_SCROLL_IDLE_MS);
	}

	private scheduleDeferredContentRender(): void {
		if (
			this.deferredContentRenderTimer ||
			this.viewportFollowState === "reading" ||
			this.stopped
		)
			return;
		const delay = Math.max(0, this.viewportScrollActiveUntil - Date.now());
		this.deferredContentRenderTimer = setTimeout(() => {
			this.deferredContentRenderTimer = undefined;
			if (
				this.contentRenderPending &&
				this.viewportFollowState === "following" &&
				!this.stopped
			) {
				this.requestRender();
			}
		}, delay);
	}

	scrollViewport(lines: number): void {
		this.applyViewportScroll(lines);
	}

	queueViewportScroll(lines: number): void {
		if (lines === 0) return;
		traceTwinScroll("viewportScroll.queued", {
			lines,
			metrics: this.getViewportMetrics(),
		});
		this.applyViewportScroll(lines);
	}

	scrollViewportToBottom(): void {
		if (
			this.viewportFollowState === "following" &&
			this.manualViewportTop === undefined &&
			this.pendingViewportUpdateCount === 0
		) {
			return;
		}
		this.viewportFollowState = "following";
		this.manualViewportTop = undefined;
		this.pendingViewportUpdateCount = 0;
		this.viewportRidgeKeyboardFocused = false;
		this.viewportRidgeHoverId = undefined;
		this.viewportRidgeSelectedId = undefined;
		this.viewportReturnControlHovered = false;
		this.viewportNeedsFullRedraw = true;
		// A cached reader paint may already be queued. Explicit return-to-live must
		// supersede it and render the coalesced current component tree immediately.
		this.viewportOnlyRenderRequested = false;
		this.requestRender();
	}

	scrollViewportToLine(line: number, contextRows = 2): void {
		const metrics = this.getViewportMetrics();
		if (metrics.contentLines <= metrics.height) return;
		const targetTop = Math.max(
			0,
			Math.min(metrics.bottomTop, Math.floor(line) - Math.max(0, contextRows)),
		);
		this.viewportFollowState = "reading";
		this.manualViewportTop = targetTop;
		this.markViewportScrollActive();
		this.viewportNeedsFullRedraw = true;
		this.requestRender({ viewportOnly: true });
	}

	/**
	 * Stop auto-following the bottom so live growth / loader ticks do not slide
	 * rows under the cursor (click-to-expand while Working).
	 * Pins the currently visible top. Scroll to bottom to resume follow.
	 */
	freezeViewport(): void {
		const metrics = this.getViewportMetrics();
		if (metrics.contentLines <= metrics.height) {
			// Short frame: entire content is visible; nothing to pin yet.
			return;
		}
		// Pin exact visible top — including when we were following the bottom.
		// The explicit state prevents a render at the current bottom from silently
		// clearing the pin before new output arrives.
		this.viewportFollowState = "reading";
		this.manualViewportTop = metrics.top;
	}

	/** True when the reader, rather than live output, owns the viewport. */
	isViewportFrozen(): boolean {
		return this.viewportFollowState === "reading";
	}

	setFocus(component: Component | null): void {
		// Clear focused flag on old component
		if (isFocusable(this.focusedComponent)) {
			this.focusedComponent.focused = false;
		}

		this.focusedComponent = component;

		// Set focused flag on new component
		if (isFocusable(component)) {
			component.focused = true;
		}
	}

	/**
	 * Show an overlay component with configurable positioning and sizing.
	 * Returns a handle to control the overlay's visibility.
	 */
	showOverlay(component: Component, options?: OverlayOptions): OverlayHandle {
		const entry = {
			component,
			options,
			preFocus: this.focusedComponent,
			hidden: false,
			focusOrder: ++this.focusOrderCounter,
		};
		this.overlayStack.push(entry);
		// Only focus if overlay is actually visible
		if (!options?.nonCapturing && this.isOverlayVisible(entry)) {
			this.setFocus(component);
		}
		this.terminal.hideCursor();
		this.requestRender();

		// Return handle for controlling this overlay
		return {
			hide: () => {
				const index = this.overlayStack.indexOf(entry);
				if (index !== -1) {
					this.overlayStack.splice(index, 1);
					// Restore focus if this overlay had focus
					if (this.focusedComponent === component) {
						const topVisible = this.getTopmostVisibleOverlay();
						this.setFocus(topVisible?.component ?? entry.preFocus);
					}
					if (this.overlayStack.length === 0) this.terminal.hideCursor();
					this.requestRender();
				}
			},
			setHidden: (hidden: boolean) => {
				if (entry.hidden === hidden) return;
				entry.hidden = hidden;
				// Update focus when hiding/showing
				if (hidden) {
					// If this overlay had focus, move focus to next visible or preFocus
					if (this.focusedComponent === component) {
						const topVisible = this.getTopmostVisibleOverlay();
						this.setFocus(topVisible?.component ?? entry.preFocus);
					}
				} else {
					// Restore focus to this overlay when showing (if it's actually visible)
					if (!options?.nonCapturing && this.isOverlayVisible(entry)) {
						entry.focusOrder = ++this.focusOrderCounter;
						this.setFocus(component);
					}
				}
				this.requestRender();
			},
			isHidden: () => entry.hidden,
			focus: () => {
				if (!this.overlayStack.includes(entry) || !this.isOverlayVisible(entry))
					return;
				if (this.focusedComponent !== component) {
					this.setFocus(component);
				}
				entry.focusOrder = ++this.focusOrderCounter;
				this.requestRender();
			},
			unfocus: () => {
				if (this.focusedComponent !== component) return;
				const topVisible = this.getTopmostVisibleOverlay();
				this.setFocus(
					topVisible && topVisible !== entry
						? topVisible.component
						: entry.preFocus,
				);
				this.requestRender();
			},
			isFocused: () => this.focusedComponent === component,
		};
	}

	/** Hide the topmost overlay and restore previous focus. */
	hideOverlay(): void {
		const overlay = this.overlayStack.pop();
		if (!overlay) return;
		if (this.focusedComponent === overlay.component) {
			// Find topmost visible overlay, or fall back to preFocus
			const topVisible = this.getTopmostVisibleOverlay();
			this.setFocus(topVisible?.component ?? overlay.preFocus);
		}
		if (this.overlayStack.length === 0) this.terminal.hideCursor();
		this.requestRender();
	}

	/** Check if there are any visible overlays */
	hasOverlay(): boolean {
		return this.overlayStack.some((o) => this.isOverlayVisible(o));
	}

	/**
	 * True when a visible exclusive overlay owns the full terminal frame
	 * (e.g. Plan Aperture). Soft range-diffs are unsafe here: chrome can
	 * reflow while streaming and leave ghost Phase TODO / dual cards.
	 */
	hasVisibleExclusiveOverlay(): boolean {
		return this.overlayStack.some(
			(o) => this.isOverlayVisible(o) && o.options?.exclusive === true,
		);
	}

	/** Check if an overlay entry is currently visible */
	private isOverlayVisible(entry: (typeof this.overlayStack)[number]): boolean {
		if (entry.hidden) return false;
		if (entry.options?.visible) {
			return entry.options.visible(this.terminal.columns, this.terminal.rows);
		}
		return true;
	}

	/** Find the topmost visible capturing overlay, if any */
	private getTopmostVisibleOverlay():
		| (typeof this.overlayStack)[number]
		| undefined {
		for (let i = this.overlayStack.length - 1; i >= 0; i--) {
			if (this.overlayStack[i].options?.nonCapturing) continue;
			if (this.isOverlayVisible(this.overlayStack[i])) {
				return this.overlayStack[i];
			}
		}
		return undefined;
	}

	override invalidate(): void {
		super.invalidate();
		for (const overlay of this.overlayStack) overlay.component.invalidate?.();
	}

	/**
	 * @param options.deferFirstRender - When true, start the terminal without painting.
	 *   Use for resume/continue so the first frame is the full transcript, not an empty
	 *   chrome frame that later stacks a second dump in primary-screen scrollback.
	 */
	start(options?: { deferFirstRender?: boolean }): void {
		this.stopped = false;
		this.terminal.start(
			(data) => this.handleInput(data),
			() => this.handleTerminalResize(),
		);
		// Terminal start resets private modes; reassert only when the state ruler is
		// actually visible rather than emitting motion traffic on narrow layouts.
		this.viewportRidgeMotionReporting = false;
		this.updateViewportRidgeMotionReporting(
			this.hasViewportRidge(this.terminal.columns),
		);
		this.terminal.hideCursor();
		this.queryCellSize();
		if (!options?.deferFirstRender) {
			this.requestRender();
		}
	}

	private handleTerminalResize(): void {
		if (isTermuxSession()) {
			this.requestRender();
			return;
		}

		// Sidebar open/close fires many resize events in a short burst. Debounce so
		// we do one clear+repaint instead of thrashing the mascot image plane.
		if (this.resizeDebounceTimer) {
			clearTimeout(this.resizeDebounceTimer);
		}
		this.resizeDebounceTimer = setTimeout(() => {
			this.resizeDebounceTimer = undefined;
			this.performTerminalResizeRedraw();
		}, TUI.RESIZE_DEBOUNCE_MS);
	}

	/**
	 * One settled resize frame after column/row change (sidebar, font zoom, etc.).
	 * Mascot prepare is soft when image cell budget is unchanged — avoids PNG re-encode.
	 */
	private performTerminalResizeRedraw(): void {
		if (this.stopped) return;

		// Soft prepare: text components reflow; mascot keeps emit-once when geometry fits.
		this.prepareForTerminalResize();
		this.requestFullRedrawPreservingViewport();

		// Aurelian/xterm may clear host image tiles after layout settles. One delayed
		// re-place of the *cached* sequence (no hard re-arm) is enough — the old
		// 50ms+180ms double re-arm was the repeated sidebar flicker.
		if (process.env.AURELIAN_EMBEDDED_TERMINAL === "1") {
			if (this.aurelianResizeSettleTimer) {
				clearTimeout(this.aurelianResizeSettleTimer);
			}
			const settledCols = this.terminal.columns;
			const settledRows = this.terminal.rows;
			this.aurelianResizeSettleTimer = setTimeout(() => {
				this.aurelianResizeSettleTimer = undefined;
				if (this.stopped) return;
				// Size still changing — another debounced resize will handle it.
				if (
					this.terminal.columns !== settledCols ||
					this.terminal.rows !== settledRows
				) {
					return;
				}
				// Re-place without prepareForTerminalResize (keep mascot emit-once).
				this.requestFullRedrawPreservingViewport();
			}, TUI.AURELIAN_RESIZE_SETTLE_MS);
		}
	}

	addInputListener(listener: InputListener): () => void {
		this.inputListeners.add(listener);
		return () => {
			this.inputListeners.delete(listener);
		};
	}

	removeInputListener(listener: InputListener): void {
		this.inputListeners.delete(listener);
	}

	private queryCellSize(): void {
		// Only query if terminal supports images (cell size is only used for image rendering)
		if (!getCapabilities().images) {
			return;
		}
		// Query terminal for cell size in pixels: CSI 16 t
		// Response format: CSI 6 ; height ; width t
		this.terminal.write("\x1b[16t");
	}

	stop(): void {
		this.stopped = true;
		if (this.viewportScrollIdleTimer) {
			clearTimeout(this.viewportScrollIdleTimer);
			this.viewportScrollIdleTimer = undefined;
		}
		if (this.deferredContentRenderTimer) {
			clearTimeout(this.deferredContentRenderTimer);
			this.deferredContentRenderTimer = undefined;
		}
		if (this.resizeDebounceTimer) {
			clearTimeout(this.resizeDebounceTimer);
			this.resizeDebounceTimer = undefined;
		}
		if (this.aurelianResizeSettleTimer) {
			clearTimeout(this.aurelianResizeSettleTimer);
			this.aurelianResizeSettleTimer = undefined;
		}
		this.viewportScrollActiveUntil = 0;
		// Move cursor to the end of the content to prevent overwriting/artifacts on exit
		if (this.previousLines.length > 0) {
			const targetRow = this.previousLines.length; // Line after the last content
			const lineDiff = targetRow - this.hardwareCursorRow;
			if (lineDiff > 0) {
				this.terminal.write(`\x1b[${lineDiff}B`);
			} else if (lineDiff < 0) {
				this.terminal.write(`\x1b[${-lineDiff}A`);
			}
			this.terminal.write("\r\n");
		}

		this.terminal.showCursor();
		this.updateViewportRidgeMotionReporting(false);
		this.terminal.stop();
	}

	requestRender(options: boolean | RenderRequestOptions = false): void {
		const force =
			typeof options === "boolean" ? options : options.force === true;
		const preserveViewport =
			typeof options === "boolean" ? false : options.preserveViewport === true;
		const viewportOnly =
			typeof options !== "boolean" && options.viewportOnly === true && !force;
		const repaint =
			typeof options !== "boolean" && options.repaint === true && !force;
		const readerHoldsContentSnapshot =
			this.viewportFollowState === "reading" &&
			!force &&
			!repaint &&
			!this.pendingInPlaceRepaint &&
			!viewportOnly &&
			this.cachedViewportContent !== undefined;
		if (repaint) {
			// Coherent in-place repaint of the visible frame — no state wipe (the real
			// previous frame is needed for vacated-row clearing and image-row safety).
			this.pendingInPlaceRepaint = true;
			// An explicit expansion/navigation repaint must supersede a queued
			// scroll-only paint, otherwise hit-test consumers see the old layout.
			this.viewportOnlyRenderRequested = false;
		}
		traceTwinScroll("render.requested", {
			force,
			preserveViewport,
			viewportOnly,
			readerHoldsContentSnapshot,
			alreadyRequested: this.renderRequested,
			contentRenderPending: this.contentRenderPending,
			viewportOnlyRenderRequested: this.viewportOnlyRenderRequested,
			metrics: this.getViewportMetrics(),
		});
		if (force) {
			// Full clear rebuilds the terminal surface. Do NOT call prepareForTerminalResize
			// here — that re-arms managed inline images (mascot) and is only correct on a
			// true host resize. Force frames re-emit the existing emit-once image lines
			// after clear; re-arming on every force was the Shift+~ / soft-update flicker.
			this.previousLines = [];
			this.previousWidth = -1; // -1 triggers widthChanged, forcing a full clear
			this.previousHeight = -1; // -1 triggers heightChanged, forcing a full clear
			this.cursorRow = 0;
			this.hardwareCursorRow = 0;
			this.maxLinesRendered = 0;
			this.previousViewportTop = 0;
			if (!preserveViewport) {
				this.manualViewportTop = undefined;
				this.viewportFollowState = "following";
				this.pendingViewportUpdateCount = 0;
				this.lastContentLineCount = 0;
			}
			this.viewportNeedsFullRedraw = false;
			this.cachedViewportContent = undefined;
		}
		if (!viewportOnly) {
			this.contentRenderPending = true;
		}
		if (viewportOnly || readerHoldsContentSnapshot) {
			// Reader ownership freezes the last painted logical transcript, not just
			// its numeric top row. Model/component mutations keep accumulating behind
			// this cache until an explicit return-to-live releases them.
			this.viewportOnlyRenderRequested = true;
		}
		if (this.renderRequested) return;
		this.renderRequested = true;
		// setImmediate, not process.nextTick: nextTick callbacks run before the
		// event loop reaches poll, so back-to-back expensive renders (full
		// transcript re-render at high context) starve stdin and timers — dead
		// prompt, frozen loader, escape sequences split mid-byte. setImmediate
		// lets pending input and loader ticks interleave between renders.
		setImmediate(() => {
			this.renderRequested = false;
			this.doRender();
		});
	}

	/** Re-enable xterm SGR mouse reporting. Recover from a host that turned it off. */
	reassertMouseReporting(): void {
		this.terminal.reassertMouseReporting?.();
	}

	requestFullRedrawPreservingViewport(): void {
		this.requestRender({ force: true, preserveViewport: true });
	}

	/** Transcript width, excluding navigation. Controls use getComponentRenderWidth. */
	get contentRenderWidth(): number {
		const cached = this.cachedViewportContent;
		if (cached) {
			return cached.contentWidth;
		}
		return this.terminal.columns;
	}

	/**
	 * Replace one already-painted line in the cached frame without walking the
	 * transcript tree. Used by the Working loader so morph ticks stay off the
	 * event-loop critical path. Returns false when a full render is required.
	 */
	patchLiveLine(previousLine: string, nextLine: string): boolean {
		if (this.stopped || this.contentRenderPending) {
			return false;
		}
		if (this.hasVisibleExclusiveOverlay()) {
			return false;
		}
		const cached = this.cachedViewportContent;
		if (!cached || cached.lines.length === 0) {
			return false;
		}
		if (isImageLine(previousLine) || isImageLine(nextLine)) {
			return false;
		}

		const patchWidth = cached.contentWidth;
		const normalizedPreviousLine = this.normalizeLivePatchLine(
			previousLine,
			patchWidth,
		);
		const normalizedNextLine = this.normalizeLivePatchLine(
			nextLine,
			patchWidth,
		);
		if (normalizedPreviousLine === normalizedNextLine) {
			return true;
		}

		let idx = -1;
		for (let i = cached.lines.length - 1; i >= 0; i--) {
			if (cached.lines[i] === normalizedPreviousLine) {
				idx = i;
				break;
			}
		}
		if (idx === -1) {
			return false;
		}

		cached.lines[idx] = normalizedNextLine;
		if (this.previousLines[idx] === normalizedPreviousLine) {
			this.previousLines[idx] = normalizedNextLine;
		}
		if (
			this.hitTestFrame &&
			this.hitTestFrame.lines[idx] === normalizedPreviousLine
		) {
			this.hitTestFrame.lines[idx] = normalizedNextLine;
		}

		const height = this.terminal.rows;
		const contentLines = cached.lines.length;
		const viewportTop =
			this.manualViewportTop ?? Math.max(0, contentLines - height);
		const screenRow = idx - viewportTop;
		if (screenRow < 0 || screenRow >= height) {
			return true;
		}

		if (cached.scrollbarReserved) {
			// Viewport chrome (semantic state ruler or classic scrollbar) owns the
			// reserved gutter beyond contentWidth. Patch only the content span —
			// padding to the content width overwrites the previous frame without a
			// full-row clear — so loader ticks never disturb painted chrome and
			// stay off the render queue even while the ruler is visible.
			const padded =
				normalizedNextLine +
				" ".repeat(
					Math.max(0, patchWidth - visibleWidth(normalizedNextLine)),
				);
			this.terminal.write(
				`\x1b[?2026h\x1b7\x1b[${screenRow + 1};1H${padded}\x1b8\x1b[?2026l`,
			);
			return true;
		}
		this.terminal.write(
			`\x1b[?2026h\x1b7\x1b[${screenRow + 1};1H\x1b[2K${normalizedNextLine}\x1b8\x1b[?2026l`,
		);
		return true;
	}

	private findComponentLineRange(
		target: Component,
		width: number,
	): { start: number; end: number } | undefined {
		let found: { start: number; end: number } | undefined;
		const visit = (
			container: Container,
			start: number,
			containerWidth: number,
		): number => {
			let cursor = start;
			for (const child of container.children) {
				const childWidth =
					container === this
						? this.getComponentRenderWidth(child, containerWidth)
						: containerWidth;
				const childLines = child.render(childWidth);
				const end = cursor + childLines.length;
				if (child === target) {
					found = { start: cursor, end };
					return end;
				}
				if (child instanceof Container) {
					visit(child, cursor, childWidth);
					if (found) return end;
				}
				cursor = end;
			}
			return cursor;
		};
		visit(this, 0, width);
		return found;
	}

	private nearestViewportRidgeMarkerId(row: number): string | undefined {
		const painted = this.paintedViewportRidge;
		if (!painted || painted.rowIds.size === 0) return undefined;
		let nearest: { id: string; distance: number } | undefined;
		for (const [paintedRow, id] of painted.rowIds) {
			const distance = Math.abs(paintedRow - row);
			if (!nearest || distance < nearest.distance) {
				nearest = { id, distance };
			}
		}
		return nearest?.id;
	}

	private activateViewportRidgeMarker(id: string): void {
		const painted = this.paintedViewportRidge;
		const marker = painted?.markers.find((candidate) => candidate.id === id);
		if (!marker) return;
		this.viewportRidgeSelectedId = id;
		if (marker.root) {
			this.scrollViewportToLine(0, 0);
		} else if (marker.current) {
			this.scrollViewportToBottom();
		} else if (marker.component) {
			const contentWidth =
				this.cachedViewportContent?.contentWidth ?? this.contentRenderWidth;
			const range = this.findComponentLineRange(marker.component, contentWidth);
			if (range) this.scrollViewportToLine(range.start);
		}
		this.viewportRidgeModel?.onSelect?.(marker);
	}

	private handleViewportRidgeInput(data: string): boolean {
		const painted = this.paintedViewportRidge;
		const returnControl = this.paintedViewportReturnControl;
		const pointer = parseSgrPointerEvent(data);
		const pointerCol = pointer ? pointer.col - 1 : -1;
		const pointerInRuler = Boolean(
			pointer &&
				painted &&
				pointerCol >= painted.startCol &&
				pointerCol < painted.endCol &&
				painted.rowIds.has(pointer.row),
		);
		const pointerInReturnControl = Boolean(
			pointer &&
				returnControl &&
				pointerCol >= returnControl.startCol &&
				pointerCol < returnControl.endCol &&
				pointer.row >= returnControl.startRow &&
				pointer.row <= returnControl.endRow,
		);

		if (pointer?.kind === "move") {
			const nextReturnHover = pointerInReturnControl;
			const nextRulerHover = pointerInRuler
				? this.nearestViewportRidgeMarkerId(pointer.row)
				: undefined;
			if (
				nextReturnHover !== this.viewportReturnControlHovered ||
				nextRulerHover !== this.viewportRidgeHoverId
			) {
				this.viewportReturnControlHovered = nextReturnHover;
				this.viewportRidgeHoverId = nextRulerHover;
				this.refreshViewportRidge();
			}
			return true;
		}

		if (pointer?.kind === "press" && pointerInReturnControl) {
			this.viewportRidgePressHandled = true;
			this.scrollViewportToBottom();
			return true;
		}
		if (pointer && painted && pointerInRuler) {
			const id = this.nearestViewportRidgeMarkerId(pointer.row);
			if (pointer.kind === "press") {
				this.viewportRidgePressHandled = true;
				this.viewportRidgeKeyboardFocused = true;
				if (id) this.activateViewportRidgeMarker(id);
			} else if (this.viewportRidgePressHandled) {
				this.viewportRidgePressHandled = false;
			}
			return true;
		}
		if (pointer?.kind === "release" && this.viewportRidgePressHandled) {
			this.viewportRidgePressHandled = false;
			return true;
		}

		if (!this.viewportRidgeKeyboardFocused || !painted) return false;
		if (matchesKey(data, "escape")) {
			this.viewportRidgeKeyboardFocused = false;
			this.viewportRidgeSelectedId = undefined;
			this.viewportRidgeHoverId = undefined;
			this.refreshViewportRidge();
			return true;
		}
		if (matchesKey(data, "up") || matchesKey(data, "down")) {
			const markers = painted.markers;
			const current = Math.max(
				0,
				markers.findIndex(
					(marker) => marker.id === this.viewportRidgeSelectedId,
				),
			);
			const delta = matchesKey(data, "up") ? -1 : 1;
			const next = Math.max(0, Math.min(markers.length - 1, current + delta));
			this.viewportRidgeSelectedId = markers[next]?.id;
			this.viewportRidgeHoverId = undefined;
			this.refreshViewportRidge();
			return true;
		}
		if (matchesKey(data, "enter")) {
			if (this.viewportRidgeSelectedId) {
				this.activateViewportRidgeMarker(this.viewportRidgeSelectedId);
			}
			return true;
		}
		// Ordinary input belongs to the editor; ruler focus is deliberately cheap.
		this.viewportRidgeKeyboardFocused = false;
		return false;
	}

	private handleInput(data: string): void {
		// Mouse debris from a sequence split across an event-loop stall — swallow
		// before listeners or the editor can mistake it for typed text.
		if (SGR_MOUSE_DEBRIS_RE.test(data)) {
			return;
		}
		// The state ruler and return control own their hit zones and pointer motion.
		// Handle them before transcript listeners, whose catch-all left-click guard
		// would otherwise consume navigation as a normal body click.
		if (this.handleViewportRidgeInput(data)) {
			return;
		}
		if (this.inputListeners.size > 0) {
			let current = data;
			for (const listener of this.inputListeners) {
				const result = listener(current);
				if (result?.consume) {
					return;
				}
				if (result?.data !== undefined) {
					current = result.data;
				}
			}
			if (current.length === 0) {
				return;
			}
			data = current;
		}

		// Consume terminal cell size responses without blocking unrelated input.
		if (this.consumeCellSizeResponse(data)) {
			return;
		}

		// Global debug key handler (Shift+Ctrl+D)
		if (matchesKey(data, "shift+ctrl+d") && this.onDebug) {
			this.onDebug();
			return;
		}

		const mouseWheel = parseSgrMouseWheelScroll(data);
		if (mouseWheel !== undefined) {
			// Prefer focused component scroll (exclusive instruments like Plan Aperture)
			// before falling back to the main transcript viewport.
			const focused = this.focusedComponent;
			let handled = false;
			if (mouseWheel.horizontal !== undefined && focused?.scrollByHorizontal) {
				focused.scrollByHorizontal(mouseWheel.horizontal);
				handled = true;
			}
			if (mouseWheel.vertical !== undefined) {
				if (focused?.scrollBy) {
					focused.scrollBy(mouseWheel.vertical);
					handled = true;
				} else {
					// The viewport schedules its own cached paint only when its top
					// changes. Re-requesting content here defeats that path and turns
					// wheel-down at the live edge into redundant full-frame work.
					this.queueViewportScroll(mouseWheel.vertical);
				}
			}
			// Horizontal-only wheel with no consumer: ignore (don't scroll transcript sideways)
			if (handled) {
				this.requestRender();
			}
			return;
		}

		// End is an explicit return to current while the transcript is reader-held.
		// Exclusive overlays retain their own document-navigation semantics.
		if (
			this.viewportFollowState === "reading" &&
			!this.hasVisibleExclusiveOverlay() &&
			matchesKey(data, "end")
		) {
			this.scrollViewportToBottom();
			return;
		}

		// Complete SGR mouse events nothing consumed (right/middle buttons, button
		// releases over the transcript): drop them unless the focused component is
		// an overlay that owns mouse handling (Plan Aperture, help card). The
		// editor must never receive them as literal text.
		if (SGR_MOUSE_EVENT_RE.test(data)) {
			const focusedIsOverlay = this.overlayStack.some(
				(o) => o.component === this.focusedComponent,
			);
			if (!focusedIsOverlay) {
				return;
			}
		}

		// If focused component is an overlay, verify it's still visible
		// (visibility can change due to terminal resize or visible() callback)
		const focusedOverlay = this.overlayStack.find(
			(o) => o.component === this.focusedComponent,
		);
		if (focusedOverlay && !this.isOverlayVisible(focusedOverlay)) {
			// Focused overlay is no longer visible, redirect to topmost visible overlay
			const topVisible = this.getTopmostVisibleOverlay();
			if (topVisible) {
				this.setFocus(topVisible.component);
			} else {
				// No visible overlays, restore to preFocus
				this.setFocus(focusedOverlay.preFocus);
			}
		}

		// Pass input to focused component (including Ctrl+C)
		// The focused component can decide how to handle Ctrl+C
		if (this.focusedComponent?.handleInput) {
			// Filter out key release events unless component opts in
			if (isKeyRelease(data) && !this.focusedComponent.wantsKeyRelease) {
				return;
			}
			this.focusedComponent.handleInput(data);
			// Structural force only when the focused component opts in (settings).
			// Autocomplete never opts in — full clear re-composites Aurelian's mascot plane.
			if (this.focusedComponent.requiresStructuralRender) {
				this.requestRender(true);
			} else {
				this.requestRender();
			}
		}
	}

	private consumeCellSizeResponse(data: string): boolean {
		// Response format: ESC [ 6 ; height ; width t
		const match = data.match(/^\x1b\[6;(\d+);(\d+)t$/);
		if (!match) {
			return false;
		}

		const heightPx = parseInt(match[1], 10);
		const widthPx = parseInt(match[2], 10);
		if (heightPx <= 0 || widthPx <= 0) {
			return true;
		}

		setCellDimensions({ widthPx, heightPx });
		// Aurelian's embedded iTerm2 image host stores inline image tiles separately from text cells.
		// Re-invalidating after the first cell-size response re-emits startup images and can leave
		// duplicate tiles behind. Keep the existing first frame stable in that host.
		if (process.env.AURELIAN_TERMINAL_IMAGES?.toLowerCase() === "iterm2") {
			return true;
		}
		// Invalidate all components so images re-render with correct dimensions.
		this.invalidate();
		this.requestRender();
		return true;
	}

	/**
	 * Resolve overlay layout from options.
	 * Returns { width, row, col, maxHeight } for rendering.
	 */
	private resolveOverlayLayout(
		options: OverlayOptions | undefined,
		overlayHeight: number,
		termWidth: number,
		termHeight: number,
	): {
		width: number;
		row: number;
		col: number;
		maxHeight: number | undefined;
	} {
		const opt = options ?? {};

		// Parse margin (clamp to non-negative)
		const margin =
			typeof opt.margin === "number"
				? {
						top: opt.margin,
						right: opt.margin,
						bottom: opt.margin,
						left: opt.margin,
					}
				: (opt.margin ?? {});
		const marginTop = Math.max(0, margin.top ?? 0);
		const marginRight = Math.max(0, margin.right ?? 0);
		const marginBottom = Math.max(0, margin.bottom ?? 0);
		const marginLeft = Math.max(0, margin.left ?? 0);

		// Available space after margins
		const availWidth = Math.max(1, termWidth - marginLeft - marginRight);
		const availHeight = Math.max(1, termHeight - marginTop - marginBottom);

		// === Resolve width ===
		let width =
			parseSizeValue(opt.width, termWidth) ?? Math.min(80, availWidth);
		// Apply minWidth
		if (opt.minWidth !== undefined) {
			width = Math.max(width, opt.minWidth);
		}
		// Clamp to available space
		width = Math.max(1, Math.min(width, availWidth));

		// === Resolve maxHeight ===
		let maxHeight = parseSizeValue(opt.maxHeight, termHeight);
		// Clamp to available space
		if (maxHeight !== undefined) {
			maxHeight = Math.max(1, Math.min(maxHeight, availHeight));
		}

		// Effective overlay height (may be clamped by maxHeight)
		const effectiveHeight =
			maxHeight !== undefined
				? Math.min(overlayHeight, maxHeight)
				: overlayHeight;

		// === Resolve position ===
		let row: number;
		let col: number;

		if (opt.row !== undefined) {
			if (typeof opt.row === "string") {
				// Percentage: 0% = top, 100% = bottom (overlay stays within bounds)
				const match = opt.row.match(/^(\d+(?:\.\d+)?)%$/);
				if (match) {
					const maxRow = Math.max(0, availHeight - effectiveHeight);
					const percent = parseFloat(match[1]) / 100;
					row = marginTop + Math.floor(maxRow * percent);
				} else {
					// Invalid format, fall back to center
					row = this.resolveAnchorRow(
						"center",
						effectiveHeight,
						availHeight,
						marginTop,
					);
				}
			} else {
				// Absolute row position
				row = opt.row;
			}
		} else {
			// Anchor-based (default: center)
			const anchor = opt.anchor ?? "center";
			row = this.resolveAnchorRow(
				anchor,
				effectiveHeight,
				availHeight,
				marginTop,
			);
		}

		if (opt.col !== undefined) {
			if (typeof opt.col === "string") {
				// Percentage: 0% = left, 100% = right (overlay stays within bounds)
				const match = opt.col.match(/^(\d+(?:\.\d+)?)%$/);
				if (match) {
					const maxCol = Math.max(0, availWidth - width);
					const percent = parseFloat(match[1]) / 100;
					col = marginLeft + Math.floor(maxCol * percent);
				} else {
					// Invalid format, fall back to center
					col = this.resolveAnchorCol("center", width, availWidth, marginLeft);
				}
			} else {
				// Absolute column position
				col = opt.col;
			}
		} else {
			// Anchor-based (default: center)
			const anchor = opt.anchor ?? "center";
			col = this.resolveAnchorCol(anchor, width, availWidth, marginLeft);
		}

		// Apply offsets
		if (opt.offsetY !== undefined) row += opt.offsetY;
		if (opt.offsetX !== undefined) col += opt.offsetX;

		// Clamp to terminal bounds (respecting margins)
		row = Math.max(
			marginTop,
			Math.min(row, termHeight - marginBottom - effectiveHeight),
		);
		col = Math.max(marginLeft, Math.min(col, termWidth - marginRight - width));

		return { width, row, col, maxHeight };
	}

	private resolveAnchorRow(
		anchor: OverlayAnchor,
		height: number,
		availHeight: number,
		marginTop: number,
	): number {
		switch (anchor) {
			case "top-left":
			case "top-center":
			case "top-right":
				return marginTop;
			case "bottom-left":
			case "bottom-center":
			case "bottom-right":
				return marginTop + availHeight - height;
			case "left-center":
			case "center":
			case "right-center":
				return marginTop + Math.floor((availHeight - height) / 2);
		}
	}

	private resolveAnchorCol(
		anchor: OverlayAnchor,
		width: number,
		availWidth: number,
		marginLeft: number,
	): number {
		switch (anchor) {
			case "top-left":
			case "left-center":
			case "bottom-left":
				return marginLeft;
			case "top-right":
			case "right-center":
			case "bottom-right":
				return marginLeft + availWidth - width;
			case "top-center":
			case "center":
			case "bottom-center":
				return marginLeft + Math.floor((availWidth - width) / 2);
		}
	}

	/** Composite all overlays into content lines (sorted by focusOrder, higher = on top). */
	private compositeOverlays(
		lines: string[],
		termWidth: number,
		termHeight: number,
		paintWidth = termWidth,
	): string[] {
		if (this.overlayStack.length === 0) return lines;

		const visibleEntries = this.overlayStack.filter((e) =>
			this.isOverlayVisible(e),
		);
		if (visibleEntries.length === 0) return lines;
		visibleEntries.sort((a, b) => a.focusOrder - b.focusOrder);

		// Exclusive overlay: replace the entire frame (no transcript composite bleed)
		const exclusiveEntry = [...visibleEntries]
			.reverse()
			.find((e) => e.options?.exclusive);
		if (exclusiveEntry) {
			const { width, maxHeight } = this.resolveOverlayLayout(
				exclusiveEntry.options,
				0,
				termWidth,
				termHeight,
			);
			let overlayLines = exclusiveEntry.component.render(width);
			const targetHeight = maxHeight ?? termHeight;
			if (overlayLines.length > targetHeight) {
				overlayLines = overlayLines.slice(0, targetHeight);
			}
			while (overlayLines.length < targetHeight) {
				overlayLines.push(" ".repeat(Math.max(1, width)));
			}
			// Ensure every line fills terminal width so nothing ghosts beside the card
			return overlayLines.map((line) => {
				const w = visibleWidth(line);
				if (w >= termWidth) {
					return w > termWidth ? sliceByColumn(line, 0, termWidth, true) : line;
				}
				return `${line}${" ".repeat(termWidth - w)}`;
			});
		}

		const result = [...lines];

		// Pre-render all visible overlays and calculate positions
		const rendered: {
			overlayLines: string[];
			row: number;
			col: number;
			w: number;
		}[] = [];
		let minLinesNeeded = result.length;

		for (const entry of visibleEntries) {
			const { component, options } = entry;

			// Get layout with height=0 first to determine width and maxHeight
			// (width and maxHeight don't depend on overlay height)
			const { width, maxHeight } = this.resolveOverlayLayout(
				options,
				0,
				termWidth,
				termHeight,
			);

			// Render component at calculated width
			let overlayLines = component.render(width);

			// Apply maxHeight if specified
			if (maxHeight !== undefined && overlayLines.length > maxHeight) {
				overlayLines = overlayLines.slice(0, maxHeight);
			}

			// Get final row/col with actual overlay height
			const { row, col } = this.resolveOverlayLayout(
				options,
				overlayLines.length,
				termWidth,
				termHeight,
			);

			rendered.push({ overlayLines, row, col, w: width });
			minLinesNeeded = Math.max(minLinesNeeded, row + overlayLines.length);
		}

		// Pad to at least terminal height so overlays have screen-relative positions.
		// Excludes maxLinesRendered: the historical high-water mark caused self-reinforcing
		// inflation that pushed content into scrollback on terminal widen.
		const workingHeight = Math.max(result.length, termHeight, minLinesNeeded);

		// Extend result with empty lines if content is too short for overlay placement or working area
		while (result.length < workingHeight) {
			result.push("");
		}

		const viewportStart = Math.max(0, workingHeight - termHeight);

		// Composite each overlay
		for (const { overlayLines, row, col, w } of rendered) {
			for (let i = 0; i < overlayLines.length; i++) {
				const idx = viewportStart + row + i;
				if (idx >= 0 && idx < result.length) {
					// Defensive: truncate overlay line to declared width before compositing
					// (components should already respect width, but this ensures it)
					const truncatedOverlayLine =
						visibleWidth(overlayLines[i]) > w
							? sliceByColumn(overlayLines[i], 0, w, true)
							: overlayLines[i];
					result[idx] = this.compositeLineAt(
						result[idx],
						truncatedOverlayLine,
						col,
						w,
						paintWidth,
					);
				}
			}
		}

		return result;
	}

	private static readonly SEGMENT_RESET = "\x1b[0m\x1b]8;;\x07";

	private applyLineResets(lines: string[]): string[] {
		const reset = TUI.SEGMENT_RESET;
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			if (!isImageLine(line)) {
				lines[i] = line + reset;
			}
		}
		return lines;
	}

	private normalizeLivePatchLine(line: string, width: number): string {
		const bounded =
			visibleWidth(line) > width ? sliceByColumn(line, 0, width, true) : line;
		return bounded.endsWith(TUI.SEGMENT_RESET)
			? bounded
			: bounded + TUI.SEGMENT_RESET;
	}

	/** Splice overlay content into a base line at a specific column. Single-pass optimized. */
	private compositeLineAt(
		baseLine: string,
		overlayLine: string,
		startCol: number,
		overlayWidth: number,
		totalWidth: number,
	): string {
		if (isImageLine(baseLine)) return baseLine;

		// Single pass through baseLine extracts both before and after segments
		const afterStart = startCol + overlayWidth;
		const base = extractSegments(
			baseLine,
			startCol,
			afterStart,
			totalWidth - afterStart,
			true,
		);

		// Extract overlay with width tracking (strict=true to exclude wide chars at boundary)
		const overlay = sliceWithWidth(overlayLine, 0, overlayWidth, true);

		// Pad segments to target widths
		const beforePad = Math.max(0, startCol - base.beforeWidth);
		const overlayPad = Math.max(0, overlayWidth - overlay.width);
		const actualBeforeWidth = Math.max(startCol, base.beforeWidth);
		const actualOverlayWidth = Math.max(overlayWidth, overlay.width);
		const afterTarget = Math.max(
			0,
			totalWidth - actualBeforeWidth - actualOverlayWidth,
		);
		const afterPad = Math.max(0, afterTarget - base.afterWidth);

		// Compose result
		const r = TUI.SEGMENT_RESET;
		const result =
			base.before +
			" ".repeat(beforePad) +
			r +
			overlay.text +
			" ".repeat(overlayPad) +
			r +
			base.after +
			" ".repeat(afterPad);

		// CRITICAL: Always verify and truncate to terminal width.
		// This is the final safeguard against width overflow which would crash the TUI.
		// Width tracking can drift from actual visible width due to:
		// - Complex ANSI/OSC sequences (hyperlinks, colors)
		// - Wide characters at segment boundaries
		// - Edge cases in segment extraction
		const resultWidth = visibleWidth(result);
		if (resultWidth <= totalWidth) {
			return result;
		}
		// Truncate with strict=true to ensure we don't exceed totalWidth
		return sliceByColumn(result, 0, totalWidth, true);
	}

	/**
	 * Find and extract cursor position from rendered lines.
	 * Searches for CURSOR_MARKER, calculates its position, and strips it from the output.
	 * Only scans the bottom terminal height lines (visible viewport).
	 * @param lines - Rendered lines to search
	 * @param height - Terminal height (visible viewport size)
	 * @returns Cursor position { row, col } or null if no marker found
	 */
	private extractCursorPosition(
		lines: string[],
		height: number,
	): { row: number; col: number } | null {
		// Only scan the bottom `height` lines (visible viewport)
		const viewportTop = Math.max(0, lines.length - height);
		for (let row = lines.length - 1; row >= viewportTop; row--) {
			const line = lines[row];
			const markerIndex = line.indexOf(CURSOR_MARKER);
			if (markerIndex !== -1) {
				// Calculate visual column (width of text before marker)
				const beforeMarker = line.slice(0, markerIndex);
				const col = visibleWidth(beforeMarker);

				// Strip marker from the line
				lines[row] =
					line.slice(0, markerIndex) +
					line.slice(markerIndex + CURSOR_MARKER.length);

				return { row, col };
			}
		}
		return null;
	}

	private sliceManualViewport(lines: string[], height: number): string[] {
		const bottomTop = Math.max(0, lines.length - height);
		const top = Math.max(
			0,
			Math.min(this.manualViewportTop ?? bottomTop, bottomTop),
		);
		this.manualViewportTop =
			this.viewportFollowState === "reading" ? top : undefined;
		const slice = lines.slice(top, top + height);
		while (slice.length < height) {
			slice.push("");
		}
		return stripImagePayloadsAboveVisibleViewport(slice, height);
	}

	private static readonly VIEWPORT_SCROLLBAR_GAP_COLS = 1;
	private static readonly VIEWPORT_SCROLLBAR_TRACK_COLS = 1;
	private static readonly VIEWPORT_SCROLLBAR_RESERVED_COLS =
		TUI.VIEWPORT_SCROLLBAR_GAP_COLS + TUI.VIEWPORT_SCROLLBAR_TRACK_COLS;
	private static readonly VIEWPORT_RIDGE_RESERVED_COLS = 4;
	private static readonly VIEWPORT_RIDGE_DEFAULT_MIN_WIDTH = 72;
	private static readonly VIEWPORT_RIDGE_PREVIEW_MAX_WIDTH = 42;
	private static readonly VIEWPORT_RIDGE_PREVIEW_MAX_BODY_ROWS = 5;
	private static readonly VIEWPORT_SCROLLBAR_TRACK =
		"\x1b[0m\x1b[48;2;58;57;53m \x1b[0m";
	private static readonly VIEWPORT_SCROLLBAR_THUMB =
		"\x1b[0m\x1b[48;2;93;91;84m \x1b[0m";

	private overlayRightEdgeCell(
		line: string,
		width: number,
		cell: string,
	): string {
		if (width <= 0 || isImageLine(line)) return line;
		const prefix = sliceWithWidth(line, 0, Math.max(0, width - 1), true);
		return `${prefix.text}${" ".repeat(Math.max(0, width - 1 - prefix.width))}\x1b[0m${cell}`;
	}

	private updateViewportRidgeMotionReporting(enabled: boolean): void {
		if (enabled === this.viewportRidgeMotionReporting) return;
		this.viewportRidgeMotionReporting = enabled;
		this.terminal.setMouseMotionReporting?.(enabled);
	}

	private hasViewportRidge(width: number): boolean {
		const model = this.viewportRidgeModel;
		if (!model || this.hasVisibleExclusiveOverlay()) return false;
		const minWidth = Math.max(
			TUI.VIEWPORT_RIDGE_RESERVED_COLS + 1,
			model.minWidth ?? TUI.VIEWPORT_RIDGE_DEFAULT_MIN_WIDTH,
		);
		return (
			width >= minWidth && model.markers().some((marker) => marker.component)
		);
	}

	private limitViewportRidgeMarkers(
		markers: readonly ViewportRidgeMarker[],
		capacity: number,
	): readonly ViewportRidgeMarker[] {
		const boundedCapacity = Math.max(1, Math.floor(capacity));
		if (markers.length <= boundedCapacity) return markers;
		const root = markers.find((marker) => marker.root);
		if (!root) return markers.slice(-boundedCapacity);
		if (boundedCapacity === 1) return [root];
		const tail = markers
			.filter((marker) => marker.id !== root.id)
			.slice(-(boundedCapacity - 1));
		return [root, ...tail];
	}

	private viewportRidgeMarkers(): readonly ViewportRidgeMarker[] {
		// While a marker is hovered, its painted snapshot owns interaction geometry.
		// Live output may append checkpoints, but it must not move the target or swap
		// the preview underneath a stationary pointer. Admit updates when hover exits.
		if (
			this.viewportRidgeHoverId &&
			this.paintedViewportRidge?.markers.some(
				(marker) => marker.id === this.viewportRidgeHoverId,
			)
		) {
			return this.paintedViewportRidge.markers;
		}
		const markers = this.viewportRidgeModel?.markers() ?? [];
		const configuredLimit = this.viewportRidgeModel?.maxMarkers;
		return configuredLimit === undefined
			? markers
			: this.limitViewportRidgeMarkers(markers, configuredLimit);
	}

	private isFullWidthContentLine(line: number): boolean {
		return (
			this.cachedViewportContent?.fullWidthLineRanges.some(
				(range) => line >= range.start && line < range.end,
			) ?? false
		);
	}

	private renderViewportScrollbar(
		lines: string[],
		metrics: ViewportMetrics,
		width: number,
		reserved: boolean,
	): string[] {
		if (
			!reserved ||
			width <= 0 ||
			metrics.contentLines <= metrics.height ||
			metrics.atBottom
		) {
			return lines;
		}

		const trackHeight = Math.max(1, Math.min(lines.length, metrics.height));
		const thumbHeight = Math.max(
			1,
			Math.min(
				trackHeight,
				Math.round((metrics.height / metrics.contentLines) * trackHeight),
			),
		);
		const maxThumbTop = Math.max(0, trackHeight - thumbHeight);
		const thumbTop = Math.max(
			0,
			Math.min(maxThumbTop, Math.round(metrics.percent * maxThumbTop)),
		);
		const visibleOffset = Math.max(0, lines.length - metrics.height);
		return lines.map((line, index) => {
			const screenRow = index - visibleOffset;
			if (
				screenRow < 0 ||
				screenRow >= trackHeight ||
				this.isFullWidthContentLine(metrics.top + screenRow)
			)
				return line;
			const cell =
				screenRow >= thumbTop && screenRow < thumbTop + thumbHeight
					? TUI.VIEWPORT_SCROLLBAR_THUMB
					: TUI.VIEWPORT_SCROLLBAR_TRACK;
			return this.overlayRightEdgeCell(line, width, cell);
		});
	}

	private viewportPreviewBody(
		marker: ViewportRidgeMarker,
		innerWidth: number,
	): string[] {
		const rendered = marker.component?.render(innerWidth) ?? [
			this.viewportRidgeModel?.styles.previewText(marker.label) ?? marker.label,
			...(marker.description
				? [
						this.viewportRidgeModel?.styles.previewText(marker.description) ??
							marker.description,
					]
				: []),
		];
		const bounded = rendered.map((line) =>
			isImageLine(line)
				? (this.viewportRidgeModel?.styles.previewText("[image]") ?? "[image]")
				: truncateToWidth(line, innerWidth, "…", true),
		);
		while (bounded.length > 1 && visibleWidth(bounded[0] ?? "") === 0) {
			bounded.shift();
		}
		while (
			bounded.length > 1 &&
			visibleWidth(bounded[bounded.length - 1] ?? "") === 0
		) {
			bounded.pop();
		}
		if (!bounded.some((line) => visibleWidth(line) > 0)) {
			return [
				this.viewportRidgeModel?.styles.previewText(marker.label) ??
					marker.label,
			];
		}
		return bounded.slice(0, TUI.VIEWPORT_RIDGE_PREVIEW_MAX_BODY_ROWS);
	}

	private renderViewportRidgePreview(
		lines: string[],
		marker: ViewportRidgeMarker,
		markerRow: number,
		visibleOffset: number,
		trackHeight: number,
		width: number,
		viewportTop: number,
	): string[] {
		const model = this.viewportRidgeModel;
		// A preview may cover transcript rows, never a full-width input/control.
		let firstRow = markerRow;
		let endRow = markerRow + 1;
		while (
			firstRow > 0 &&
			!this.isFullWidthContentLine(viewportTop + firstRow - 1)
		)
			firstRow--;
		while (
			endRow < trackHeight &&
			!this.isFullWidthContentLine(viewportTop + endRow)
		)
			endRow++;
		const previewHeight = endRow - firstRow;
		if (!model || previewHeight < 3) return lines;
		const previewWidth = Math.min(
			TUI.VIEWPORT_RIDGE_PREVIEW_MAX_WIDTH,
			width - TUI.VIEWPORT_RIDGE_RESERVED_COLS - 4,
		);
		const previewCol =
			width - TUI.VIEWPORT_RIDGE_RESERVED_COLS - 2 - previewWidth;
		if (previewWidth < 20) return lines;
		const innerWidth = previewWidth - 4;
		const body = this.viewportPreviewBody(marker, innerWidth).slice(
			0,
			Math.max(1, previewHeight - 2),
		);
		const cardHeight = body.length + 2;
		const top = Math.max(
			firstRow,
			Math.min(endRow - cardHeight, markerRow - Math.floor(cardHeight / 2)),
		);
		const border = model.styles.previewBorder;
		const card = [
			border(`╭${"─".repeat(previewWidth - 2)}╮`),
			...body.map((line) => {
				const clipped = sliceWithWidth(line, 0, innerWidth, true);
				return `${border("│")} ${clipped.text}${" ".repeat(
					Math.max(0, innerWidth - clipped.width),
				)} ${border("│")}`;
			}),
			border(`╰${"─".repeat(previewWidth - 2)}╯`),
		];
		const result = [...lines];
		const previewGap = 2;
		for (let row = 0; row < card.length; row += 1) {
			const index = visibleOffset + top + row;
			const separated = this.compositeLineAt(
				result[index] ?? "",
				" ".repeat(previewGap),
				previewCol + previewWidth,
				previewGap,
				width,
			);
			result[index] = this.compositeLineAt(
				separated,
				card[row] ?? "",
				previewCol,
				previewWidth,
				width,
			);
		}
		return result;
	}

	private renderViewportReturnControl(
		lines: string[],
		metrics: ViewportMetrics,
		width: number,
	): string[] {
		this.paintedViewportReturnControl = undefined;
		if (
			this.viewportFollowState !== "reading" ||
			!this.viewportRidgeModel ||
			this.hasVisibleExclusiveOverlay() ||
			lines.length === 0
		) {
			return lines;
		}
		// The ↓ return control only appears once the live bottom screenful is
		// fully out of view — a small scroll within the most recent section is
		// still "at the edge" and must not nag, even while output streams in.
		if (metrics.bottomTop - metrics.top < metrics.height) {
			return lines;
		}
		const result = [...lines];
		const visibleOffset = Math.max(0, result.length - metrics.height);
		// Invisible padding preserves the click target without enclosing the icon.
		const control =
			width >= 5 && metrics.height >= 3
				? ["     ", `  ${VIEWPORT_RETURN_GLYPH}  `, "     "]
				: [VIEWPORT_RETURN_GLYPH];
		const controlWidth = visibleWidth(control[0] ?? VIEWPORT_RETURN_GLYPH);
		const startCol = Math.max(0, Math.floor((width - controlWidth) / 2));
		let startScreenRow = Math.max(0, metrics.height - control.length);
		while (
			startScreenRow >= 0 &&
			control.some((_, row) =>
				this.isFullWidthContentLine(metrics.top + startScreenRow + row),
			)
		) {
			startScreenRow--;
		}
		if (startScreenRow < 0) return lines;
		const style = this.viewportReturnControlHovered
			? this.viewportRidgeModel.styles.active
			: this.pendingViewportUpdateCount > 0
				? this.viewportRidgeModel.styles.unseen
				: this.viewportRidgeModel.styles.returnControl;
		for (let row = 0; row < control.length; row += 1) {
			const index = visibleOffset + startScreenRow + row;
			result[index] = this.compositeLineAt(
				result[index] ?? "",
				style(control[row] ?? ""),
				startCol,
				controlWidth,
				width,
			);
		}
		this.paintedViewportReturnControl = {
			startCol,
			endCol: startCol + controlWidth,
			startRow: startScreenRow + 1,
			endRow: startScreenRow + control.length,
		};
		return result;
	}

	private renderViewportRidge(
		lines: string[],
		metrics: ViewportMetrics,
		width: number,
	): string[] {
		const model = this.viewportRidgeModel;
		let result = [...lines];
		const trackHeight = Math.max(1, Math.min(metrics.height, result.length));
		const transcriptRows = Array.from(
			{ length: trackHeight },
			(_, row) => row,
		).filter((row) => !this.isFullWidthContentLine(metrics.top + row));
		if (transcriptRows.length === 0) {
			this.paintedViewportRidge = undefined;
			return this.renderViewportReturnControl(lines, metrics, width);
		}
		const edgeInset = transcriptRows.length >= 7 ? 2 : 0;
		const firstSlot = edgeInset;
		const lastSlot = Math.max(firstSlot, transcriptRows.length - edgeInset - 1);
		const markerCapacity = lastSlot - firstSlot + 1;
		const markers = this.limitViewportRidgeMarkers(
			this.viewportRidgeMarkers(),
			markerCapacity,
		);
		if (!model || markers.length === 0 || width < 1) {
			this.paintedViewportRidge = undefined;
			return this.renderViewportReturnControl(lines, metrics, width);
		}

		const visibleOffset = Math.max(0, result.length - metrics.height);
		const centerSlot = Math.floor((transcriptRows.length - 1) / 2);
		const upwardCapacity = centerSlot - firstSlot + 1;
		// Early checkpoints grow upward without moving the latest target. Once that
		// half is full, later prompts continue downward until physical capacity.
		const markerTop =
			markers.length <= upwardCapacity
				? centerSlot - markers.length + 1
				: firstSlot;
		const startCol = width - TUI.VIEWPORT_RIDGE_RESERVED_COLS;
		const rowIds = new Map<number, string>();
		const markerRows = new Map<string, number>();

		for (let index = 0; index < markers.length; index += 1) {
			const marker = markers[index]!;
			const row = transcriptRows[markerTop + index];
			if (row === undefined) continue;
			rowIds.set(row + 1, marker.id);
			markerRows.set(marker.id, row);
		}

		const activeId = this.viewportRidgeHoverId ?? this.viewportRidgeSelectedId;
		const activeRow = activeId ? markerRows.get(activeId) : undefined;
		for (const row of markerRows.values()) {
			const markerId = rowIds.get(row + 1);
			const marker = markerId
				? markers.find((candidate) => candidate.id === markerId)
				: undefined;
			const distance =
				activeRow === undefined
					? Number.POSITIVE_INFINITY
					: Math.abs(row - activeRow);
			const tickLength = distance === 0 ? 3 : distance === 1 ? 2 : 1;
			const selected = activeId !== undefined && marker?.id === activeId;
			const unseen =
				marker?.current &&
				this.viewportFollowState === "reading" &&
				this.pendingViewportUpdateCount > 0;
			const style = selected
				? model.styles.active
				: marker?.tone === "error"
					? model.styles.error
					: unseen
						? model.styles.unseen
						: marker?.current
							? model.styles.current
							: marker
								? model.styles.marker
								: model.styles.tick;
			const glyph = style(
				`${" ".repeat(3 - tickLength)}${"─".repeat(tickLength)} `,
			);
			const lineIndex = visibleOffset + row;
			result[lineIndex] = this.compositeLineAt(
				result[lineIndex] ?? "",
				glyph,
				startCol,
				TUI.VIEWPORT_RIDGE_RESERVED_COLS,
				width,
			);
		}

		this.paintedViewportRidge = {
			startCol,
			endCol: width,
			rowIds,
			markers,
		};
		const hovered = markers.find(
			(marker) => marker.id === this.viewportRidgeHoverId,
		);
		const hoveredRow = hovered ? markerRows.get(hovered.id) : undefined;
		if (hovered && hoveredRow !== undefined) {
			result = this.renderViewportRidgePreview(
				result,
				hovered,
				hoveredRow,
				visibleOffset,
				trackHeight,
				width,
				metrics.top,
			);
		}
		return this.renderViewportReturnControl(result, metrics, width);
	}

	private renderViewportChrome(
		lines: string[],
		metrics: ViewportMetrics,
		width: number,
		reserved: boolean,
	): string[] {
		if (this.hasViewportRidge(width)) {
			return this.renderViewportRidge(lines, metrics, width);
		}
		this.paintedViewportRidge = undefined;
		if (this.viewportRidgeModel && !this.hasVisibleExclusiveOverlay()) {
			return this.renderViewportReturnControl(lines, metrics, width);
		}
		this.paintedViewportReturnControl = undefined;
		return this.renderViewportScrollbar(lines, metrics, width, reserved);
	}

	private renderContentLines(width: number, height: number): string[] {
		let lines = this.render(width);
		if (this.overlayStack.length > 0) {
			lines = this.compositeOverlays(
				lines,
				width,
				height,
				this.terminal.columns,
			);
		}
		return lines;
	}

	private resolveViewportContent(
		width: number,
		height: number,
	): { lines: string[]; contentWidth: number; scrollbarReserved: boolean } {
		const hasRidge = this.hasViewportRidge(width);
		this.updateViewportRidgeMotionReporting(hasRidge);
		if (hasRidge) {
			const contentWidth = Math.max(
				1,
				width - TUI.VIEWPORT_RIDGE_RESERVED_COLS,
			);
			return {
				lines: this.renderContentLines(contentWidth, height),
				contentWidth,
				scrollbarReserved: true,
			};
		}

		// Below the ruler threshold, preserve the full transcript width and show
		// only the centered return-to-live control while the reader owns the view.
		if (this.viewportRidgeModel && !this.hasVisibleExclusiveOverlay()) {
			return {
				lines: this.renderContentLines(width, height),
				contentWidth: Math.max(1, width),
				scrollbarReserved: false,
			};
		}

		if (isAurelianEmbeddedViewportSession()) {
			return {
				lines: this.renderContentLines(width, height),
				contentWidth: Math.max(1, width),
				scrollbarReserved: false,
			};
		}

		if (width <= TUI.VIEWPORT_SCROLLBAR_RESERVED_COLS) {
			return {
				lines: this.renderContentLines(width, height),
				contentWidth: Math.max(1, width),
				scrollbarReserved: false,
			};
		}

		// Always lay out content at the scrollbar-gutter width on standalone terminals.
		// Flipping between width and width−2 when content crosses the viewport height
		// (slash skill type/delete loops) reflows the entire frame — including mascot
		// padding — and re-emits Kitty/iTerm image sequences (delayed banner flicker).
		// Draw the track only when content actually exceeds the viewport.
		const reservedContentWidth = width - TUI.VIEWPORT_SCROLLBAR_RESERVED_COLS;
		const reservedWidthLines = this.renderContentLines(
			reservedContentWidth,
			height,
		);
		return {
			lines: reservedWidthLines,
			contentWidth: reservedContentWidth,
			scrollbarReserved: reservedWidthLines.length > height,
		};
	}

	private renderCachedViewportContent(width: number, height: number): boolean {
		const cached = this.cachedViewportContent;
		const rulerWidth = this.hasViewportRidge(width)
			? Math.max(1, width - TUI.VIEWPORT_RIDGE_RESERVED_COLS)
			: Math.max(1, width);
		if (
			!cached ||
			cached.width !== width ||
			cached.height !== height ||
			(this.viewportRidgeModel &&
				!this.hasVisibleExclusiveOverlay() &&
				cached.contentWidth !== rulerWidth)
		) {
			traceTwinScroll("renderCachedViewportContent.miss", {
				width,
				height,
				hasCachedContent: Boolean(cached),
				cachedWidth: cached?.width,
				cachedHeight: cached?.height,
			});
			return false;
		}

		this.viewportOnlyRenderRequested = false;
		this.viewportNeedsFullRedraw = false;
		this.lastContentLineCount = cached.lines.length;

		const manualViewportActive = this.viewportFollowState === "reading";
		let renderedLines = manualViewportActive
			? this.sliceManualViewport(cached.lines, height)
			: cached.lines;
		renderedLines = this.renderViewportChrome(
			renderedLines,
			this.getViewportMetrics(),
			width,
			cached.scrollbarReserved,
		);
		const forceStandaloneViewportFrame =
			process.env.TWIN_VIEWPORT_STANDALONE_FRAMES === "1";
		const wroteViewportDiff =
			manualViewportActive &&
			!forceStandaloneViewportFrame &&
			this.writeViewportDiff(
				renderedLines,
				this.getPreviousViewportLines(height),
				width,
				height,
			);
		if (wroteViewportDiff) {
			traceTwinScroll("render.path.selected", {
				path: "cached-viewport-diff",
				manualViewportActive,
				metrics: this.getViewportMetrics(),
			});
			this.previousLines = renderedLines;
			this.previousWidth = width;
			this.previousHeight = height;
			this.previousViewportTop = 0;
			this.cursorRow = Math.max(0, renderedLines.length - 1);
			this.maxLinesRendered = Math.max(
				this.maxLinesRendered,
				renderedLines.length,
			);
		} else {
			traceTwinScroll("render.path.selected", {
				path: forceStandaloneViewportFrame
					? "cached-viewport-standalone-full"
					: "cached-viewport-full",
				manualViewportActive,
				metrics: this.getViewportMetrics(),
			});
			// Rejoining follow-tail must not blank the screen. The existing
			// in-place writer bounds output to the visible window and preserves
			// cursor bookkeeping; moved image planes still take its clear fallback.
			this.writeFullRender(
				renderedLines,
				width,
				height,
				null,
				true,
				!forceStandaloneViewportFrame &&
					this.previousWidth === width &&
					this.previousHeight === height &&
					this.previousLines.length > 0,
			);
		}

		// Both paths above may leave previousLines / writeFullRender's internal
		// hit-test frame holding a viewport SLICE. Mouse hit-testing needs the
		// full logical frame — refresh it from the cache (which is full content).
		this.rememberHitTestFrame(cached.lines, cached.contentWidth);

		if (this.contentRenderPending && this.viewportFollowState === "following") {
			this.scheduleDeferredContentRender();
		}
		return true;
	}

	private getPreviousViewportLines(height: number): string[] {
		const viewportTop = Math.max(0, this.previousViewportTop);
		const source =
			viewportTop > 0 && this.previousLines.length > height
				? this.previousLines.slice(viewportTop, viewportTop + height)
				: [...this.previousLines];
		while (source.length < height) {
			source.push("");
		}
		return source.slice(0, height);
	}

	private writeViewportDiff(
		renderedLines: string[],
		previousLines: string[],
		width: number,
		height: number,
	): boolean {
		if (this.previousWidth !== width || this.previousHeight !== height) {
			traceTwinScroll("writeViewportDiff.bailed", {
				reason: "size-changed",
				previousWidth: this.previousWidth,
				previousHeight: this.previousHeight,
				width,
				height,
			});
			return false;
		}

		// Stable inline images (mascot banner) must not force a full clear redraw.
		// If any image row moved or changed payload, fall back to full render.
		// If image rows are identical at the same indices, skip rewriting them
		// (rewriting Kitty/iTerm sequences causes flicker / plane restack).
		const rowCount = Math.max(
			height,
			renderedLines.length,
			previousLines.length,
		);
		for (let row = 0; row < rowCount; row++) {
			const nextLine = row < renderedLines.length ? renderedLines[row] : "";
			const previousLine = row < previousLines.length ? previousLines[row] : "";
			const nextIsImage = isImageLine(nextLine);
			const prevIsImage = isImageLine(previousLine);
			if (nextIsImage || prevIsImage) {
				if (nextLine !== previousLine) {
					traceTwinScroll("writeViewportDiff.bailed", {
						reason: "image-line-changed",
						row,
						width,
						height,
					});
					return false;
				}
			}
		}

		let buffer = "\x1b[?2026h";
		let changed = false;
		let finalCursorRow = this.hardwareCursorRow;
		for (let row = 0; row < rowCount; row++) {
			const nextLine = row < renderedLines.length ? renderedLines[row] : "";
			const previousLine = row < previousLines.length ? previousLines[row] : "";
			if (nextLine === previousLine) continue;
			// Never clear/rewrite a stable image row (handled above as match-only)
			if (isImageLine(nextLine) || isImageLine(previousLine)) {
				continue;
			}
			if (visibleWidth(nextLine) > width) {
				traceTwinScroll("writeViewportDiff.bailed", {
					reason: "wide-line",
					row,
					visibleWidth: visibleWidth(nextLine),
					width,
				});
				return false;
			}
			buffer += `\x1b[${row + 1};1H\x1b[2K${nextLine}`;
			changed = true;
			finalCursorRow = row;
		}
		buffer += "\x1b[?2026l";

		if (changed) {
			traceTwinScroll("terminalOutput.emitted", {
				type: "viewport-diff",
				bytes: buffer.length,
				rowCount,
			});
			this.terminal.write(buffer);
			this.hardwareCursorRow = finalCursorRow;
		}
		this.terminal.hideCursor();
		return true;
	}

	/**
	 * Exclusive overlay owns the full surface. Home + per-line EL rewrite every
	 * physical row so streaming plan reflow cannot leave ghost chrome. Avoids
	 * CSI 3J/2J (no mascot plane while exclusive; no scrollback purge thrash).
	 */
	private writeExclusiveOverlayFrame(
		renderedLines: string[],
		width: number,
		height: number,
		effectiveCursorPos: { row: number; col: number } | null,
	): void {
		const writeLines =
			renderedLines.length > height
				? renderedLines.slice(0, height)
				: renderedLines;
		let buffer = "\x1b[?2026h";
		// Absolute origin — never cursor-relative (desync → dual cards)
		buffer += "\x1b[H";
		for (let i = 0; i < height; i++) {
			if (i > 0) buffer += "\r\n";
			buffer += "\x1b[2K";
			const line = writeLines[i] ?? "";
			if (line.length > 0) {
				if (visibleWidth(line) > width) {
					buffer += sliceByColumn(line, 0, width, true);
				} else {
					buffer += line;
				}
			}
		}
		buffer += "\x1b[?2026l";
		traceTwinScroll("terminalOutput.emitted", {
			type: "exclusive-overlay-frame",
			bytes: buffer.length,
			lineCount: height,
			logicalLineCount: renderedLines.length,
			width,
			height,
		});
		this.terminal.write(buffer);

		this.hardwareCursorRow = Math.max(0, height - 1);
		this.cursorRow = this.hardwareCursorRow;
		this.previousViewportTop = 0;
		this.positionHardwareCursor(effectiveCursorPos, height);
		// Exclusive frames are physical-height; keep logical cursor in-frame.
		if (!effectiveCursorPos) {
			this.hardwareCursorRow = Math.max(0, height - 1);
			this.cursorRow = this.hardwareCursorRow;
		} else {
			this.hardwareCursorRow = Math.max(
				0,
				Math.min(height - 1, effectiveCursorPos.row),
			);
			this.cursorRow = this.hardwareCursorRow;
		}
	}

	private writeFullRender(
		renderedLines: string[],
		width: number,
		height: number,
		effectiveCursorPos: { row: number; col: number } | null,
		clear: boolean,
		inPlace = false,
	): void {
		this.fullRedrawCount += 1;
		// If a full frame is taller than the viewport, top rows are not part of the
		// final visible app screen. Strip image payloads from those offscreen rows so
		// the mascot behaves like startup-banner content instead of a sticky overlay.
		const outputLines = stripImagePayloadsAboveVisibleViewport(
			renderedLines,
			height,
		);

		// Tall clear paints: emit only the visible bottom slice. Writing the full
		// transcript into primary-screen scrollback on every full redraw is what
		// stacks dump1's footer above dump2's first message after resume / theme /
		// settings repaints. Logical previousLines still store the full frame so
		// differential growth and TUI viewport scroll keep working.
		const contentExceedsViewport = outputLines.length > height;
		const writeLines =
			clear && contentExceedsViewport
				? outputLines.slice(outputLines.length - height)
				: outputLines;

		// In-place repaint: overwrite each physical row (absolute address + EL) and
		// clear vacated rows without a full-screen ED 2/3. Removes the blank-then-fill
		// flash of clear-based full redraws (click-to-expand accordion while Working)
		// on terminals that don't honor DEC 2026 synchronized output.
		//
		// Image policy (mirrors writeViewportDiff): rewriting a Kitty/iTerm image row
		// restacks the host image plane, so STABLE image rows (identical content at
		// the identical physical index on both sides) are skipped, not rewritten.
		// Any image row that moved / changed / appeared / vanished falls back to the
		// clear path — the only coherent way to relocate an image plane.
		const previousVisible = this.getPreviousViewportLines(height);
		let inPlaceSafe = inPlace && clear;
		let skipImageRows: Set<number> | undefined;
		if (inPlaceSafe) {
			// Skip the FULL plane footprint (payload row + reserved spacer rows) —
			// EL on a spacer row dirties cells the host image plane occupies.
			const nextPlane = imagePlaneRowSet(writeLines);
			const prevPlane = imagePlaneRowSet(previousVisible);
			if (nextPlane.size > 0 || prevPlane.size > 0) {
				for (let row = 0; row < height; row++) {
					const inNext = nextPlane.has(row);
					const inPrev = prevPlane.has(row);
					if (!inNext && !inPrev) {
						continue;
					}
					// Plane footprint must be identical row-for-row, and payload
					// rows must carry identical bytes — otherwise the image moved
					// or changed, and only a clear can relocate it coherently.
					if (
						inNext &&
						inPrev &&
						(writeLines[row] ?? "") === (previousVisible[row] ?? "")
					) {
						continue;
					}
					inPlaceSafe = false;
					break;
				}
				if (inPlaceSafe) {
					skipImageRows = nextPlane;
				}
			}
		}

		let buffer = "\x1b[?2026h"; // Begin synchronized output
		if (inPlaceSafe) {
			for (let row = 0; row < height; row++) {
				if (skipImageRows?.has(row)) {
					continue;
				}
				buffer += `\x1b[${row + 1};1H\x1b[2K`;
				buffer += writeLines[row] ?? "";
			}
			// Park the physical cursor where the clear path leaves it (end of
			// writeLines). The loop ends at the BOTTOM viewport row; on short
			// frames that desyncs hardwareCursorRow (recorded as N-1) from the
			// real cursor (height-1), and every later RELATIVE move (soft
			// differential stream rows, IME positioning) lands height-N rows too
			// low — new content clamps invisibly at the bottom line while the
			// frame looks frozen. Absolute park restores row parity.
			buffer += `\x1b[${Math.max(1, writeLines.length)};1H`;
		} else {
			if (clear) {
				// ED 2 always clears the grid. ED 3 (3J) also marks the entire grid dirty
				// and purges scrollback on Aurelian — necessary for theme/session rebuilds
				// that would otherwise stack dump1 under dump2, but never for soft bottom
				// chrome (autocomplete). Gate 3J to hosts that need scrollback purge.
				if (shouldClearTerminalScrollbackOnFullRedraw()) {
					buffer += "\x1b[3J\x1b[2J\x1b[H";
				} else {
					buffer += "\x1b[2J\x1b[H";
				}
			}
			for (let i = 0; i < writeLines.length; i++) {
				if (i > 0) buffer += "\r\n";
				buffer += writeLines[i];
			}
		}
		buffer += "\x1b[?2026l"; // End synchronized output
		traceTwinScroll("terminalOutput.emitted", {
			type: "full-render",
			bytes: buffer.length,
			clear,
			lineCount: writeLines.length,
			logicalLineCount: outputLines.length,
			viewportOnlyWrite: clear && contentExceedsViewport,
			fullRedrawCount: this.fullRedrawCount,
			width,
			height,
		});
		this.terminal.write(buffer);

		// After the physical write, the terminal cursor sits at the end of writeLines
		// (physical index). IME positioning also works in physical space for this frame.
		// Differential soft updates (Loader ticks, streaming) treat hardwareCursorRow as a
		// LOGICAL index into previousLines with previousViewportTop as the logical top of
		// the visible slice. Leaving a physical-only cursor after a viewport-sliced clear
		// makes computeLineDiff go largely negative → dual Working/Thinking ghosts on the
		// next soft tick (ctrl+o expand on tall transcripts).
		const viewportSlicedWrite = clear && contentExceedsViewport;
		const logicalStart = viewportSlicedWrite
			? Math.max(0, outputLines.length - writeLines.length)
			: 0;
		const physicalEnd = Math.max(0, writeLines.length - 1);
		this.hardwareCursorRow = physicalEnd;
		this.cursorRow = physicalEnd;

		// Logical max tracks full content height for viewport metrics / scroll.
		if (clear) {
			this.maxLinesRendered = outputLines.length;
		} else {
			this.maxLinesRendered = Math.max(
				this.maxLinesRendered,
				outputLines.length,
			);
		}
		const bufferLength = Math.max(height, outputLines.length);
		this.previousViewportTop = Math.max(0, bufferLength - height);

		// Map logical IME cursor onto the physical write, position, then restore logical.
		const mappedCursor =
			effectiveCursorPos && viewportSlicedWrite
				? {
						row: Math.max(0, effectiveCursorPos.row - logicalStart),
						col: effectiveCursorPos.col,
					}
				: effectiveCursorPos;
		this.positionHardwareCursor(mappedCursor, writeLines.length);

		// Invariant: hardwareCursorRow is always a logical index into previousLines.
		// Full-frame writes already used logical coordinates for IME positioning.
		// Viewport-sliced writes must lift the physical IME row back into logical space.
		if (viewportSlicedWrite) {
			this.hardwareCursorRow = toLogicalHardwareCursorRow({
				outputLineCount: outputLines.length,
				height,
				clear: true,
				physicalCursorRow: this.hardwareCursorRow,
			});
		} else if (!effectiveCursorPos) {
			this.hardwareCursorRow = Math.max(0, outputLines.length - 1);
		}
		this.cursorRow = this.hardwareCursorRow;
		this.previousLines = outputLines;
		this.previousWidth = width;
		this.previousHeight = height;
		// Hit-test uses logical content (pre-scrollbar). Width is the content render width.
		const hitWidth =
			this.cachedViewportContent?.contentWidth ?? Math.max(1, width);
		// Prefer un-sliced full frame for line indices when write sliced a viewport.
		// outputLines here is already the logical full frame passed into writeFullRender
		// after image strip — same line count as content.
		this.rememberHitTestFrame(outputLines, hitWidth);
	}

	private doRender(): void {
		if (this.stopped) return;
		const renderStartedAt = Date.now();
		this.paintFrame(renderStartedAt);
		const durationMs = Date.now() - renderStartedAt;
		this.lastDoRenderMs = durationMs;
		if (process.env.TWIN_TUI_RENDER_TRACE === "1") {
			traceTwinScroll("render.frame", {
				durationMs,
				metrics: this.getViewportMetrics(),
			});
		}
		if (durationMs >= TUI.mouseReassertAfterMs) {
			this.reassertMouseReporting();
		}
	}

	private paintFrame(renderStartedAt: number): void {
		if (this.stopped) return;
		const width = this.terminal.columns;
		const height = this.terminal.rows;
		traceTwinScroll("render.started", {
			width,
			height,
			viewportOnlyRenderRequested: this.viewportOnlyRenderRequested,
			viewportNeedsFullRedraw: this.viewportNeedsFullRedraw,
			contentRenderPending: this.contentRenderPending,
			metrics: this.getViewportMetrics(),
		});
		if (
			this.viewportOnlyRenderRequested &&
			this.renderCachedViewportContent(width, height)
		) {
			traceTwinScroll("render.completed", {
				path: "cached-viewport",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}
		this.viewportOnlyRenderRequested = false;
		this.contentRenderPending = false;
		const widthChanged =
			this.previousWidth !== 0 && this.previousWidth !== width;
		const heightChanged =
			this.previousHeight !== 0 && this.previousHeight !== height;
		const previousBufferLength =
			this.previousHeight > 0
				? this.previousViewportTop + this.previousHeight
				: height;
		let prevViewportTop = heightChanged
			? Math.max(0, previousBufferLength - height)
			: this.previousViewportTop;
		let viewportTop = prevViewportTop;
		let hardwareCursorRow = this.hardwareCursorRow;
		const computeLineDiff = (targetRow: number): number => {
			const currentScreenRow = hardwareCursorRow - prevViewportTop;
			const targetScreenRow = targetRow - viewportTop;
			return targetScreenRow - currentScreenRow;
		};

		// Render all components to get new lines. When the viewport is scrollable,
		// reserve a Codex-style right gutter: one blank gap column plus one scrollbar column.
		// Keeping the reservation in the content render width prevents horizontal reflow when
		// the scrollbar appears while the user is reading scrollback.
		const viewportContent = this.resolveViewportContent(width, height);
		let newLines = viewportContent.lines;

		// Extract cursor position before applying line resets (marker must be found first)
		const cursorPos = this.extractCursorPosition(newLines, height);

		newLines = this.applyLineResets(newLines);
		this.lastContentLineCount = newLines.length;
		this.cachedViewportContent = {
			width,
			height,
			contentWidth: viewportContent.contentWidth,
			// Keep inline image payloads in the viewport cache by default. Aurelian can clear
			// host-side image planes during sidecar resize/scroll redraws; if the cache only
			// retains blank geometry, returning to the startup banner cannot repaint the real
			// mascot PNG. The renderer already strips image payloads that are above the visible
			// viewport, so retaining them here does not make the mascot a sticky overlay.
			lines: stripImagePayloadsForViewportCache(newLines),
			fullWidthLineRanges: this.fullWidthLineRanges,
			scrollbarReserved: viewportContent.scrollbarReserved,
		};
		const manualViewportActive = this.viewportFollowState === "reading";
		let renderedLines = manualViewportActive
			? this.sliceManualViewport(newLines, height)
			: newLines;
		const viewportMetrics = this.getViewportMetrics();
		renderedLines = this.renderViewportChrome(
			renderedLines,
			viewportMetrics,
			width,
			viewportContent.scrollbarReserved,
		);
		const effectiveCursorPos = manualViewportActive ? null : cursorPos;

		// Helper to clear the viewport and render all rendered lines.
		// In regular terminals this intentionally preserves scrollback so users
		// don't lose history during a mid-stream redraw. In Aurelian embedded mode,
		// app-screen scrollback stores stale full-screen frames, so writeFullRender
		// clears that terminal-side history on clear redraws.
		const contentHitWidth = viewportContent.contentWidth;
		const fullRender = (clear: boolean, inPlace = false): void => {
			this.writeFullRender(
				renderedLines,
				width,
				height,
				effectiveCursorPos,
				clear,
				inPlace,
			);
			// Invariant: previousLines mirrors the PHYSICAL frame that was written.
			// In manual-scroll mode writeFullRender received a viewport slice and
			// left previousLines = slice with previousViewportTop = 0 — overriding
			// it with full content here made the next writeViewportDiff compare the
			// visible window against the TOP of the document, skipping rows that
			// happened to match and leaving cleared cells unpainted ("stays black").
			// Full-content mouse hit-testing is served by cachedViewportContent /
			// hitTestFrame (refreshed below), not previousLines.
			if (!manualViewportActive) {
				this.previousLines = newLines;
			}
			this.lastContentLineCount = newLines.length;
			this.rememberHitTestFrame(newLines, contentHitWidth);
		};

		// Consume the in-place repaint request captured at requestRender time. A
		// coherent height change (expand/collapse accordion) must repaint the whole
		// visible frame — realign rows below the toggled row and clear vacated rows —
		// but without the ED 2 blank of a clear-based redraw. writeFullRender emits an
		// absolute per-row rewrite when image-safe and falls back to the clear path
		// otherwise, so this stays ghost-free (unlike a bottom-window soft diff).
		const inPlaceRepaint = this.pendingInPlaceRepaint;
		this.pendingInPlaceRepaint = false;

		const debugRedraw = process.env.PI_DEBUG_REDRAW === "1";
		const logRedraw = (reason: string): void => {
			if (!debugRedraw) return;
			const logPath = path.join(os.homedir(), ".pi", "agent", "pi-debug.log");
			const msg = `[${new Date().toISOString()}] fullRender: ${reason} (prev=${this.previousLines.length}, new=${newLines.length}, height=${height})\n`;
			fs.appendFileSync(logPath, msg);
		};

		// Exclusive instruments (Plan Aperture) own the entire terminal surface.
		// Mid-stream body growth / Phase TODO chrome reflow changes many rows; soft
		// firstChanged..lastChanged range paints (and cursor-relative moves) leave
		// ghost footers and dual cards. Esc+reopen force-clears — that is the proof.
		// Rewrite every physical row from absolute home without ED 3/2 thrash so
		// streaming stays smooth while remaining ghost-free.
		if (this.hasVisibleExclusiveOverlay() && !widthChanged && !heightChanged) {
			logRedraw("exclusive-overlay full-frame rewrite");
			traceTwinScroll("render.path.selected", {
				path: "exclusive-overlay-full-frame",
				lineCount: renderedLines.length,
				height,
			});
			this.writeExclusiveOverlayFrame(
				renderedLines,
				width,
				height,
				effectiveCursorPos,
			);
			this.previousLines = newLines;
			this.lastContentLineCount = newLines.length;
			this.previousWidth = width;
			this.previousHeight = height;
			this.previousViewportTop = 0;
			this.maxLinesRendered = Math.max(this.maxLinesRendered, newLines.length);
			this.rememberHitTestFrame(newLines, contentHitWidth);
			traceTwinScroll("render.completed", {
				path: "exclusive-overlay-full-frame",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}

		// Requested in-place repaint (expand/collapse accordion). Repaint the visible
		// frame coherently — every row rewritten, vacated rows cleared — but via an
		// absolute per-row rewrite instead of ED 2, so the surface never blanks. Reads
		// the real previous frame for image-row safety, so it must run before any state
		// reset. writeFullRender falls back to the clear path when images are present.
		if (inPlaceRepaint && !widthChanged && !heightChanged) {
			logRedraw("in-place repaint (accordion)");
			traceTwinScroll("render.path.selected", {
				path: "in-place-repaint",
				lineCount: renderedLines.length,
				height,
			});
			fullRender(true, true);
			traceTwinScroll("render.completed", {
				path: "in-place-repaint",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}

		// Content taller than the viewport while a startup/mascot image is present.
		// Only full-clear when image *rows moved* (true offscreen transition). If the
		// image payload is still on the same line indices (agent started working, bottom
		// grew), fall through to differential updates to avoid banner flicker.
		if (
			!manualViewportActive &&
			newLines.length > height &&
			this.previousLines.some(isImageLine)
		) {
			const prevImageRows = imageLineIndexes(this.previousLines);
			const nextImageRows = imageLineIndexes(newLines);
			const imagesMoved =
				prevImageRows.length !== nextImageRows.length ||
				prevImageRows.some((row, i) => row !== nextImageRows[i]);
			if (imagesMoved) {
				logRedraw(
					`startup image moved above visible viewport (${newLines.length} > ${height})`,
				);
				traceTwinScroll("render.path.selected", {
					path: "image-offscreen-full-clear",
					lineCount: newLines.length,
					height,
					prevImageRows,
					nextImageRows,
				});
				fullRender(true);
				traceTwinScroll("render.completed", {
					path: "image-offscreen-full-clear",
					durationMs: Date.now() - renderStartedAt,
					metrics: this.getViewportMetrics(),
				});
				return;
			}
			traceTwinScroll("render.path.selected", {
				path: "image-stable-fallthrough-diff",
				lineCount: newLines.length,
				height,
			});
			// Fall through to differential render — bottom grew, mascot rows unchanged.
		}

		if (manualViewportActive || this.viewportNeedsFullRedraw) {
			// Scrolled + streaming: content renders (loader ticks, stream growth)
			// land here on EVERY frame. A clear-based redraw emitted \x1b[2J each
			// time — the repeated black flash while reading scrollback. Same-geometry
			// frames repaint in place (absolute per-row rewrite, stable image rows
			// skipped); geometry changes / empty prev keep the coherent clear.
			const manualInPlace =
				!widthChanged && !heightChanged && this.previousLines.length > 0;
			traceTwinScroll("render.path.selected", {
				path: manualInPlace
					? "manual-viewport-in-place"
					: "manual-viewport-full",
				manualViewportActive,
				viewportNeedsFullRedraw: this.viewportNeedsFullRedraw,
				metrics: viewportMetrics,
			});
			this.viewportNeedsFullRedraw = false;
			fullRender(true, manualInPlace);
			traceTwinScroll("render.completed", {
				path: "manual-viewport-full",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}

		// First render always clear+home. Primary-screen hosts otherwise keep shell
		// residue, quit/suspend recipes, and prior session frames above a resumed
		// transcript. Tall first frames also purge scrollback via writeFullRender.
		if (this.previousLines.length === 0 && !widthChanged && !heightChanged) {
			logRedraw("first render");
			traceTwinScroll("render.path.selected", {
				path: "first-full-render",
				clear: true,
			});
			fullRender(true);
			traceTwinScroll("render.completed", {
				path: "first-full-render",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}

		// Tall frames never use differential updates. Theme recolor, settings open/
		// close, and force paints change lines across the whole transcript; diffing
		// against a prior tall frame (or a viewport-only physical write) appends a
		// second dump under the footer. Clear + viewport slice is the only safe path.
		// Streaming growth that only touches the bottom window is handled below once
		// we know firstChanged — but any tall previous/new content with uncertainty
		// takes the clear path here when either side exceeds the viewport.
		if (
			!manualViewportActive &&
			(newLines.length > height || this.previousLines.length > height)
		) {
			// Soft differential when the mascot/image plane is stable and changes
			// land in the visible window (Working ticks, streaming tail, slash filter).
			// Full clear re-emits Kitty/iTerm sequences → mascot blink on Aurelian.
			// Image-plane payload byte churn is ignored for soft firstChanged (host
			// keeps the placement); only true row-index moves force a clear.
			const prevImagePlane = imagePlaneRowSet(this.previousLines);
			const nextImagePlane = imagePlaneRowSet(newLines);
			let firstChangedTall = -1;
			const maxTall = Math.max(newLines.length, this.previousLines.length);
			let imageRowsStable = true;
			const prevImageRows = imageLineIndexes(this.previousLines);
			const nextImageRows = imageLineIndexes(newLines);
			if (
				prevImageRows.length !== nextImageRows.length ||
				prevImageRows.some((row, i) => row !== nextImageRows[i])
			) {
				imageRowsStable = false;
			}
			for (let i = 0; i < maxTall; i++) {
				const oldLine =
					i < this.previousLines.length ? this.previousLines[i] : "";
				const newLine = i < newLines.length ? newLines[i] : "";
				if (
					firstChangedTall === -1 &&
					!softDiffLinesEqual(
						oldLine,
						newLine,
						i,
						prevImagePlane,
						nextImagePlane,
					)
				) {
					firstChangedTall = i;
				}
			}
			const bottomTop = Math.max(0, newLines.length - height);
			const prevBottomTop = Math.max(0, this.previousLines.length - height);
			const heightDelta = Math.abs(newLines.length - this.previousLines.length);

			const prevBottom = this.previousLines.slice(-height);
			const nextBottom = newLines.slice(-height);
			const bottomCompare = Math.max(prevBottom.length, nextBottom.length);
			let bottomDiffs = 0;
			for (let i = 0; i < bottomCompare; i++) {
				if ((prevBottom[i] ?? "") !== (nextBottom[i] ?? "")) {
					bottomDiffs += 1;
				}
			}
			const bottomRewriteRatio =
				bottomCompare > 0 ? bottomDiffs / bottomCompare : 0;

			const changesOnlyInBottomWindow =
				firstChangedTall >= 0 &&
				firstChangedTall >= Math.min(bottomTop, prevBottomTop);
			// Soft when image plane is fixed and the first real change is still in
			// the currently visible viewport (Working morph / stream tail).
			const changesInVisibleWindow =
				firstChangedTall >= 0 && firstChangedTall >= prevViewportTop;
			const allowSoftDifferential =
				imageRowsStable &&
				(firstChangedTall === -1 ||
					changesOnlyInBottomWindow ||
					changesInVisibleWindow);

			if (!allowSoftDifferential) {
				logRedraw(
					`tall-frame full clear (firstChanged=${firstChangedTall}, bottomTop=${bottomTop}, heightDelta=${heightDelta}, bottomRewrite=${bottomRewriteRatio.toFixed(2)}, imagesStable=${imageRowsStable}, prev=${this.previousLines.length}, new=${newLines.length})`,
				);
				traceTwinScroll("render.path.selected", {
					path: "tall-frame-full-clear",
					firstChanged: firstChangedTall,
					bottomTop,
					heightDelta,
					bottomRewriteRatio,
					imageRowsStable,
					previousLines: this.previousLines.length,
					newLines: newLines.length,
					height,
				});
				fullRender(true);
				traceTwinScroll("render.completed", {
					path: "tall-frame-full-clear",
					durationMs: Date.now() - renderStartedAt,
					metrics: this.getViewportMetrics(),
				});
				return;
			}
			// else: fall through to differential for bottom-only filter/stream updates
		}

		// Width changes always need a full re-render because wrapping changes.
		if (widthChanged) {
			logRedraw(`terminal width changed (${this.previousWidth} -> ${width})`);
			traceTwinScroll("render.path.selected", {
				path: "width-change-full",
				previousWidth: this.previousWidth,
				width,
			});
			fullRender(true);
			traceTwinScroll("render.completed", {
				path: "width-change-full",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}

		// Height changes normally need a full re-render to keep the visible viewport aligned,
		// but Termux changes height when the software keyboard shows or hides.
		// In that environment, a full redraw causes the entire history to replay on every toggle.
		if (heightChanged && !isTermuxSession()) {
			logRedraw(
				`terminal height changed (${this.previousHeight} -> ${height})`,
			);
			traceTwinScroll("render.path.selected", {
				path: "height-change-full",
				previousHeight: this.previousHeight,
				height,
			});
			fullRender(true);
			traceTwinScroll("render.completed", {
				path: "height-change-full",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}

		// Content shrunk below the working area and no overlays - re-render to clear empty rows
		// (overlays need the padding, so only do this when no overlays are active)
		// Configurable via setClearOnShrink() or PI_CLEAR_ON_SHRINK=0 env var
		if (
			this.clearOnShrink &&
			newLines.length < this.maxLinesRendered &&
			this.overlayStack.length === 0
		) {
			logRedraw(`clearOnShrink (maxLinesRendered=${this.maxLinesRendered})`);
			traceTwinScroll("render.path.selected", {
				path: "clear-on-shrink-full",
				maxLinesRendered: this.maxLinesRendered,
			});
			fullRender(true);
			traceTwinScroll("render.completed", {
				path: "clear-on-shrink-full",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}

		// Find first and last changed lines (image plane ignored for soft paints)
		let firstChanged = -1;
		let lastChanged = -1;
		const maxLines = Math.max(newLines.length, this.previousLines.length);
		const prevImagePlaneSoft = imagePlaneRowSet(this.previousLines);
		const nextImagePlaneSoft = imagePlaneRowSet(newLines);
		for (let i = 0; i < maxLines; i++) {
			const oldLine =
				i < this.previousLines.length ? this.previousLines[i] : "";
			const newLine = i < newLines.length ? newLines[i] : "";

			if (
				!softDiffLinesEqual(
					oldLine,
					newLine,
					i,
					prevImagePlaneSoft,
					nextImagePlaneSoft,
				)
			) {
				if (firstChanged === -1) {
					firstChanged = i;
				}
				lastChanged = i;
			}
		}
		const appendedLines = newLines.length > this.previousLines.length;
		if (appendedLines) {
			if (firstChanged === -1) {
				firstChanged = this.previousLines.length;
			}
			lastChanged = newLines.length - 1;
		}
		const appendStart =
			appendedLines &&
			firstChanged === this.previousLines.length &&
			firstChanged > 0;

		// No changes - but still need to update hardware cursor position if it moved
		if (firstChanged === -1) {
			this.positionHardwareCursor(cursorPos, newLines.length);
			this.previousViewportTop = prevViewportTop;
			this.previousHeight = height;
			traceTwinScroll("render.completed", {
				path: "no-change",
				durationMs: Date.now() - renderStartedAt,
				metrics: this.getViewportMetrics(),
			});
			return;
		}

		// All changes are in deleted lines (nothing to render, just clear)
		if (firstChanged >= newLines.length) {
			if (this.previousLines.length > newLines.length) {
				let buffer = "\x1b[?2026h";
				// Move to end of new content (clamp to 0 for empty content)
				const targetRow = Math.max(0, newLines.length - 1);
				if (targetRow < prevViewportTop) {
					logRedraw(
						`deleted lines moved viewport up (${targetRow} < ${prevViewportTop})`,
					);
					fullRender(true);
					return;
				}
				const lineDiff = computeLineDiff(targetRow);
				if (lineDiff > 0) buffer += `\x1b[${lineDiff}B`;
				else if (lineDiff < 0) buffer += `\x1b[${-lineDiff}A`;
				buffer += "\r";
				// Clear extra lines without scrolling
				const extraLines = this.previousLines.length - newLines.length;
				if (extraLines > height) {
					logRedraw(`extraLines > height (${extraLines} > ${height})`);
					fullRender(true);
					return;
				}
				if (extraLines > 0) {
					buffer += "\x1b[1B";
				}
				for (let i = 0; i < extraLines; i++) {
					buffer += "\r\x1b[2K";
					if (i < extraLines - 1) buffer += "\x1b[1B";
				}
				if (extraLines > 0) {
					buffer += `\x1b[${extraLines}A`;
				}
				buffer += "\x1b[?2026l";
				this.terminal.write(buffer);
				this.cursorRow = targetRow;
				this.hardwareCursorRow = targetRow;
			}
			this.positionHardwareCursor(cursorPos, newLines.length);
			this.previousLines = newLines;
			this.previousWidth = width;
			this.previousHeight = height;
			this.previousViewportTop = prevViewportTop;
			const hitWidth = viewportContent.contentWidth;
			this.rememberHitTestFrame(newLines, hitWidth);
			return;
		}

		// Differential rendering can only touch what was actually visible.
		// If the first changed line is above the previous viewport, we need a full redraw.
		if (firstChanged < prevViewportTop) {
			logRedraw(
				`firstChanged < viewportTop (${firstChanged} < ${prevViewportTop})`,
			);
			fullRender(true);
			return;
		}

		// Render from first changed line to end
		// Build buffer with all updates wrapped in synchronized output
		let buffer = "\x1b[?2026h"; // Begin synchronized output
		const prevViewportBottom = prevViewportTop + height - 1;
		const moveTargetRow = appendStart ? firstChanged - 1 : firstChanged;
		if (moveTargetRow > prevViewportBottom) {
			const currentScreenRow = Math.max(
				0,
				Math.min(height - 1, hardwareCursorRow - prevViewportTop),
			);
			const moveToBottom = height - 1 - currentScreenRow;
			if (moveToBottom > 0) {
				buffer += `\x1b[${moveToBottom}B`;
			}
			const scroll = moveTargetRow - prevViewportBottom;
			buffer += "\r\n".repeat(scroll);
			prevViewportTop += scroll;
			viewportTop += scroll;
			hardwareCursorRow = moveTargetRow;
		}

		// Move cursor to first changed line (use hardwareCursorRow for actual position)
		const lineDiff = computeLineDiff(moveTargetRow);
		if (lineDiff > 0) {
			buffer += `\x1b[${lineDiff}B`; // Move down
		} else if (lineDiff < 0) {
			buffer += `\x1b[${-lineDiff}A`; // Move up
		}

		buffer += appendStart ? "\r\n" : "\r"; // Move to column 0

		// Only render changed lines (firstChanged to lastChanged), not all lines to end
		// This reduces flicker when only a single line changes (e.g., spinner animation)
		const renderEnd = Math.min(lastChanged, newLines.length - 1);
		for (let i = firstChanged; i <= renderEnd; i++) {
			if (i > firstChanged) buffer += "\r\n";
			const line = newLines[i] ?? "";
			const prevLine =
				i < this.previousLines.length ? this.previousLines[i] : "";
			const isImage = isImageLine(line);
			// Never EL/rewrite the host image plane on soft paints — including spacer
			// rows and payload byte churn. Working-loader ticks used to re-dirty these
			// and blink the mascot on Aurelian Metal.
			if (
				prevImagePlaneSoft.has(i) ||
				nextImagePlaneSoft.has(i) ||
				isImage ||
				isImageLine(prevLine)
			) {
				continue;
			}
			buffer += "\x1b[2K"; // Clear current line
			if (!isImage && visibleWidth(line) > width) {
				// Log all lines to crash file for debugging
				const crashLogPath = path.join(
					os.homedir(),
					".pi",
					"agent",
					"pi-crash.log",
				);
				const crashData = [
					`Crash at ${new Date().toISOString()}`,
					`Terminal width: ${width}`,
					`Line ${i} visible width: ${visibleWidth(line)}`,
					"",
					"=== All rendered lines ===",
					...newLines.map((l, idx) => `[${idx}] (w=${visibleWidth(l)}) ${l}`),
					"",
				].join("\n");
				fs.mkdirSync(path.dirname(crashLogPath), { recursive: true });
				fs.writeFileSync(crashLogPath, crashData);

				// Clean up terminal state before throwing
				this.stop();

				const errorMsg = [
					`Rendered line ${i} exceeds terminal width (${visibleWidth(line)} > ${width}).`,
					"",
					"This is likely caused by a custom TUI component not truncating its output.",
					"Use visibleWidth() to measure and truncateToWidth() to truncate lines.",
					"",
					`Debug log written to: ${crashLogPath}`,
				].join("\n");
				throw new Error(errorMsg);
			}
			buffer += line;
		}

		// Track where cursor ended up after rendering
		let finalCursorRow = renderEnd;

		// If we had more lines before, clear them and move cursor back
		if (this.previousLines.length > newLines.length) {
			// Move to end of new content first if we stopped before it
			if (renderEnd < newLines.length - 1) {
				const moveDown = newLines.length - 1 - renderEnd;
				buffer += `\x1b[${moveDown}B`;
				finalCursorRow = newLines.length - 1;
			}
			const extraLines = this.previousLines.length - newLines.length;
			for (let i = newLines.length; i < this.previousLines.length; i++) {
				buffer += "\r\n\x1b[2K";
			}
			// Move cursor back to end of new content
			buffer += `\x1b[${extraLines}A`;
		}

		buffer += "\x1b[?2026l"; // End synchronized output

		if (process.env.PI_TUI_DEBUG === "1") {
			const debugDir = "/tmp/tui";
			fs.mkdirSync(debugDir, { recursive: true });
			const debugPath = path.join(
				debugDir,
				`render-${Date.now()}-${Math.random().toString(36).slice(2)}.log`,
			);
			const debugData = [
				`firstChanged: ${firstChanged}`,
				`viewportTop: ${viewportTop}`,
				`cursorRow: ${this.cursorRow}`,
				`height: ${height}`,
				`lineDiff: ${lineDiff}`,
				`hardwareCursorRow: ${hardwareCursorRow}`,
				`renderEnd: ${renderEnd}`,
				`finalCursorRow: ${finalCursorRow}`,
				`cursorPos: ${JSON.stringify(cursorPos)}`,
				`newLines.length: ${newLines.length}`,
				`previousLines.length: ${this.previousLines.length}`,
				"",
				"=== newLines ===",
				JSON.stringify(newLines, null, 2),
				"",
				"=== previousLines ===",
				JSON.stringify(this.previousLines, null, 2),
				"",
				"=== buffer ===",
				JSON.stringify(buffer),
			].join("\n");
			fs.writeFileSync(debugPath, debugData);
		}

		// Write entire buffer at once
		traceTwinScroll("terminalOutput.emitted", {
			type: "differential-render",
			bytes: buffer.length,
			firstChanged,
			lastChanged,
			renderEnd,
		});
		this.terminal.write(buffer);

		// Track cursor position for next render
		// cursorRow tracks end of content (for viewport calculation)
		// hardwareCursorRow tracks actual terminal cursor position (for movement)
		this.cursorRow = Math.max(0, newLines.length - 1);
		this.hardwareCursorRow = finalCursorRow;
		// Track terminal's working area (grows but doesn't shrink unless cleared)
		this.maxLinesRendered = Math.max(this.maxLinesRendered, newLines.length);
		this.previousViewportTop = Math.max(
			prevViewportTop,
			finalCursorRow - height + 1,
		);

		// Position hardware cursor for IME
		this.positionHardwareCursor(cursorPos, newLines.length);

		// Preserve previously emitted image-plane payloads in the soft cache so the
		// next tick still treats those rows as stable (component may re-encode).
		const softCachedLines = newLines.slice();
		for (const row of prevImagePlaneSoft) {
			if (row < this.previousLines.length && row < softCachedLines.length) {
				const prev = this.previousLines[row] ?? "";
				if (isImageLine(prev) || prevImagePlaneSoft.has(row)) {
					softCachedLines[row] = prev;
				}
			}
		}
		this.previousLines = softCachedLines;
		this.previousWidth = width;
		this.previousHeight = height;
		this.rememberHitTestFrame(softCachedLines, contentHitWidth);
		traceTwinScroll("render.completed", {
			path: "differential-render",
			durationMs: Date.now() - renderStartedAt,
			metrics: this.getViewportMetrics(),
		});
	}

	/**
	 * Position the hardware cursor for IME candidate window.
	 * @param cursorPos The cursor position extracted from rendered output, or null
	 * @param totalLines Total number of rendered lines
	 */
	private positionHardwareCursor(
		cursorPos: { row: number; col: number } | null,
		totalLines: number,
	): void {
		if (!cursorPos || totalLines <= 0) {
			this.terminal.hideCursor();
			return;
		}

		// Clamp cursor position to valid range
		const targetRow = Math.max(0, Math.min(cursorPos.row, totalLines - 1));
		const targetCol = Math.max(0, cursorPos.col);

		// Move cursor from current position to target
		const rowDelta = targetRow - this.hardwareCursorRow;
		let buffer = "";
		if (rowDelta > 0) {
			buffer += `\x1b[${rowDelta}B`; // Move down
		} else if (rowDelta < 0) {
			buffer += `\x1b[${-rowDelta}A`; // Move up
		}
		// Move to absolute column (1-indexed)
		buffer += `\x1b[${targetCol + 1}G`;

		if (buffer) {
			this.terminal.write(buffer);
		}

		this.hardwareCursorRow = targetRow;
		if (this.showHardwareCursor) {
			this.terminal.showCursor();
		} else {
			this.terminal.hideCursor();
		}
	}
}
