import {
	COMPACTION_GLYPH_FRAMES,
	COMPACTION_GLYPH_INTERVAL_MS,
	Loader,
	resetCapabilitiesCache,
	setCellDimensions,
	type Terminal,
	THINKING_MORPH_FRAMES,
	THINKING_MORPH_INTERVAL_MS,
	TUI,
	visibleWidth,
} from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentSessionEvent } from "../src/core/agent-session.js";
import {
	formatShapingGlyph,
	formatWorkingWave,
} from "../src/modes/interactive/components/working-wave.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const loaders: Loader[] = [];
function fixture() {
	const terminal: Terminal = {
		columns: 80,
		rows: 24,
		kittyProtocolActive: false,
		start() {},
		stop() {},
		async drainInput() {},
		write() {},
		moveBy() {},
		hideCursor() {},
		showCursor() {},
		clearLine() {},
		clearFromCursor() {},
		clearScreen() {},
		setTitle() {},
	};
	const ui = new TUI(terminal);
	const paints: string[] = [];
	const patch = vi
		.spyOn(ui, "patchLiveLine")
		.mockImplementation((_old, next) => {
			paints.push(next);
			return true;
		});
	const full = vi.spyOn(ui, "requestRender").mockImplementation(() => {});
	const options = {
		frames: THINKING_MORPH_FRAMES,
		intervalMs: THINKING_MORPH_INTERVAL_MS,
	};
	const loader = new Loader(
		ui,
		formatShapingGlyph,
		formatWorkingWave,
		"Working... (esc to interrupt)",
		options,
	);
	loaders.push(loader);
	return { loader, ui, paints, patch, full };
}

beforeEach(() => {
	vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
	vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "iterm2");
	vi.stubEnv("COLORTERM", "truecolor");
	resetCapabilitiesCache();
	setCellDimensions({ widthPx: 9, heightPx: 18 });
	initTheme("tungsten", true);
	vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
});
afterEach(() => {
	for (const loader of loaders.splice(0)) loader.stop();
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	resetCapabilitiesCache();
});

describe("text-native activity workload", () => {
	it("uses one 110ms clock and submits no activity image payloads", () => {
		const text = fixture();
		vi.advanceTimersByTime(3300);
		expect(text.patch).toHaveBeenCalledTimes(30);
		expect(
			text.paints.every(
				(line) => !line.includes("\x1b]1337;") && !line.includes("\x1b_G"),
			),
		).toBe(true);
		expect(text.full).toHaveBeenCalledTimes(1);
		expect(vi.getTimerCount()).toBe(1);
		text.loader.stop();
		expect(vi.getTimerCount()).toBe(0);
	});
	it("never retimes or advances frames because a message changes or a row resizes", () => {
		const { loader, patch } = fixture();
		vi.advanceTimersByTime(990);
		for (const width of [37, 12, 80, 24, 80]) {
			loader.setMessage("Working... (esc to interrupt)");
			for (const line of loader.render(width)) {
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
				expect(line).not.toContain("\x1b]1337;");
			}
		}
		expect(stripAnsi(loader.render(80).at(-1) ?? "")).toContain(
			` ${THINKING_MORPH_FRAMES[9]} Working`,
		);
		vi.advanceTimersByTime(110);
		expect(stripAnsi(loader.render(80).at(-1) ?? "")).toContain(
			` ${THINKING_MORPH_FRAMES[10]} Working`,
		);
		expect(vi.getTimerCount()).toBe(1);
		loader.stop();
		const count = patch.mock.calls.length;
		vi.advanceTimersByTime(4000);
		expect(patch).toHaveBeenCalledTimes(count);
	});
	it("keeps compaction on its original one-cell 80ms spinner", () => {
		expect(COMPACTION_GLYPH_INTERVAL_MS).toBe(80);
		expect(COMPACTION_GLYPH_FRAMES).toEqual([
			"⠋",
			"⠙",
			"⠹",
			"⠸",
			"⠼",
			"⠴",
			"⠦",
			"⠧",
			"⠇",
			"⠏",
		]);
		for (const frame of COMPACTION_GLYPH_FRAMES)
			expect(visibleWidth(frame)).toBe(1);
	});
});

interface CompactionHarness {
	isInitialized: boolean;
	ui: TUI;
	footer: { invalidate: () => void };
	session: { abortCompaction: () => void };
	defaultEditor: { onEscape: (() => void) | undefined };
	statusContainer: { clear: () => void; addChild: (loader: Loader) => void };
	loadingAnimation: Loader | undefined;
	autoCompactionLoader?: Loader;
	autoCompactionEscapeHandler?: () => void;
	contextSidebarVisible: boolean;
	updateBuiltInHeader: () => void;
	restoreAdmissionCreativeLoops: () => void;
	flushCompactionQueue: () => Promise<void>;
	showError: (message: string) => void;
	showStatus: (message: string) => void;
}
const rawHandler: unknown = Reflect.get(
	InteractiveMode.prototype,
	"handleEvent",
);
if (typeof rawHandler !== "function")
	throw new Error("Missing production event handler");
const handle = rawHandler as (
	this: CompactionHarness,
	event: AgentSessionEvent,
) => Promise<void>;

describe("production compaction event lifecycle with text glyphs", () => {
	it.each(["manual", "threshold", "overflow"] as const)(
		"preserves %s labels, cancellation and one live status owner",
		async (reason) => {
			const { loader, ui, patch } = fixture();
			const originalEscape = vi.fn();
			const mode: CompactionHarness = {
				isInitialized: true,
				ui,
				footer: { invalidate: vi.fn() },
				session: { abortCompaction: vi.fn() },
				defaultEditor: { onEscape: originalEscape },
				statusContainer: {
					clear: vi.fn(),
					addChild: (child) => loaders.push(child),
				},
				loadingAnimation: loader,
				contextSidebarVisible: false,
				updateBuiltInHeader: vi.fn(),
				restoreAdmissionCreativeLoops: vi.fn(),
				flushCompactionQueue: async () => {},
				showError: vi.fn(),
				showStatus: vi.fn(),
			};
			const stop = vi.spyOn(loader, "stop");
			await handle.call(mode, { type: "compaction_start", reason });
			expect(stop).toHaveBeenCalledOnce();
			expect(mode.loadingAnimation).toBeUndefined();
			expect(vi.getTimerCount()).toBe(1);
			const compact = mode.autoCompactionLoader;
			expect(compact).toBeDefined();
			const line = () => stripAnsi(compact?.render(80).at(-1) ?? "");
			expect(line()).toContain(
				reason === "manual" ? "Compacting context" : "Auto-compacting",
			);
			if (reason === "overflow")
				expect(line()).toContain("Context overflow detected");
			expect(line()).toContain("to cancel");
			expect(line().startsWith(` ${COMPACTION_GLYPH_FRAMES[0]} `)).toBe(true);
			for (let tick = 1; tick <= 13; tick++) {
				vi.advanceTimersByTime(80);
				expect(
					line().startsWith(` ${COMPACTION_GLYPH_FRAMES[tick % 10]} `),
				).toBe(true);
			}
			for (const width of [12, 24, 80]) {
				const painted = compact?.render(width).slice(1) ?? [];
				const marker = COMPACTION_GLYPH_FRAMES[3];
				expect(stripAnsi(painted[0]).startsWith(` ${marker} `)).toBe(true);
				for (const row of painted) {
					expect(visibleWidth(row)).toBeLessThanOrEqual(width);
					expect(row).not.toContain("\x1b]1337;");
				}
			}
			expect(vi.getTimerCount()).toBe(1);
			mode.defaultEditor.onEscape?.();
			expect(mode.session.abortCompaction).toHaveBeenCalledOnce();
			await handle.call(mode, {
				type: "compaction_end",
				reason,
				aborted: true,
				result: undefined,
				willRetry: false,
			});
			expect(mode.defaultEditor.onEscape).toBe(originalEscape);
			expect(mode.autoCompactionLoader).toBeUndefined();
			expect(vi.getTimerCount()).toBe(0);
			const calls = patch.mock.calls.length;
			vi.advanceTimersByTime(3960);
			expect(patch).toHaveBeenCalledTimes(calls);
		},
	);
});
