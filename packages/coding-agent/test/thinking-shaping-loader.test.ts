import {
	Loader,
	type LoaderOptions,
	type Terminal,
	THINKING_MORPH_FRAMES,
	THINKING_MORPH_INTERVAL_MS,
	TUI,
	visibleWidth,
} from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	formatShapingGlyph,
	formatWorkingWave,
} from "../src/modes/interactive/components/working-wave.js";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.js";

// Historical left-hand glyphs, used only to compare the unchanged message/dots.
const PREVIOUS_FRAMES = [
	"✶",
	"✷",
	"✸",
	"✹",
	"✺",
	"✹",
	"✸",
	"✷",
	"⬡",
	"⬢",
	"⬡",
	"⬡",
	"◎",
	"⊙",
	"∘",
	"·",
] as const;
const shapingOptions: LoaderOptions = {
	frames: THINKING_MORPH_FRAMES,
	intervalMs: THINKING_MORPH_INTERVAL_MS,
};
const loaders: Loader[] = [];

function makeLoader(
	message = "Working...",
	options = shapingOptions,
	width = 80,
	presentation: "plain" | "static" | "polished" = "plain",
) {
	const terminal: Terminal = {
		columns: width,
		rows: 24,
		kittyProtocolActive: false,
		start: vi.fn(),
		stop: vi.fn(),
		drainInput: async () => {},
		write: vi.fn(),
		moveBy: vi.fn(),
		hideCursor: vi.fn(),
		showCursor: vi.fn(),
		clearLine: vi.fn(),
		clearFromCursor: vi.fn(),
		clearScreen: vi.fn(),
		setTitle: vi.fn(),
	};
	const ui = new TUI(terminal);
	const requestRender = vi
		.spyOn(ui, "requestRender")
		.mockImplementation(() => {});
	const patchLiveLine = vi.spyOn(ui, "patchLiveLine").mockReturnValue(true);
	const loader = new Loader(
		ui,
		presentation === "polished"
			? formatShapingGlyph
			: presentation === "static"
				? (text) => theme.fg("accent", text)
				: (text) => text,
		presentation === "polished"
			? formatWorkingWave
			: presentation === "static"
				? (text) => theme.fg("muted", text)
				: (text) => text,
		message,
		options,
	);
	loaders.push(loader);
	return { loader, requestRender, patchLiveLine, terminal };
}

function content(loader: Loader, width = 80): string[] {
	return loader.render(width).slice(1);
}

function withoutLeftGlyph(loader: Loader, width: number): string[] {
	return content(loader, width).map((line, index) =>
		index === 0 ? line.replace(/^ \S+/u, "") : line,
	);
}

beforeEach(() => {
	initTheme("dark", true);
	vi.useFakeTimers();
});

afterEach(() => {
	for (const loader of loaders.splice(0)) loader.stop();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe("restored original star-like Working glyph", () => {
	it("recovers the exact sixteen original frames at 110ms without adding shapes", () => {
		expect(THINKING_MORPH_INTERVAL_MS).toBe(110);
		expect(THINKING_MORPH_FRAMES).toEqual(PREVIOUS_FRAMES);
		expect(THINKING_MORPH_FRAMES).toHaveLength(16);
		for (const frame of THINKING_MORPH_FRAMES) {
			expect(visibleWidth(frame)).toBe(1);
			expect(["●", "▲", "■", "◆"]).not.toContain(frame);
		}
	});

	it("plays starbursts, hexagons and dissolving dots, then repeats at 1.76s", () => {
		const { loader } = makeLoader();
		for (let tick = 0; tick <= 16; tick++) {
			expect(content(loader)[0].slice(1, 2)).toBe(PREVIOUS_FRAMES[tick % 16]);
			vi.advanceTimersByTime(110);
		}
	});

	it("wraps its cycle without moving the Working label", () => {
		const { loader } = makeLoader();
		for (let tick = 0; tick <= THINKING_MORPH_FRAMES.length; tick++) {
			const line = content(loader)[0];
			expect(
				line.startsWith(` ${THINKING_MORPH_FRAMES[tick % 16]} Working`),
			).toBe(true);
			expect(visibleWidth(line)).toBe(80);
			vi.advanceTimersByTime(110);
		}
	});

	it.each([4, 8, 12, 24, 80])(
		"keeps message, dots and wrapping byte-identical to the original one-cell marker at width %i",
		(width) => {
			const message = "Working... (esc to interrupt)";
			const { loader } = makeLoader(message, shapingOptions, width);
			const { loader: previous } = makeLoader(
				message,
				{
					frames: PREVIOUS_FRAMES,
					intervalMs: 110,
				},
				width,
			);
			// Multiple left-hand and ellipsis cycles, including their wrap boundaries.
			for (let tick = 0; tick <= 240; tick++) {
				expect(withoutLeftGlyph(loader, width)).toEqual(
					withoutLeftGlyph(previous, width),
				);
				vi.advanceTimersByTime(110);
			}
		},
	);

	it("keeps the same one-cell original mark on narrow, wide and multiline labels", () => {
		const { loader } = makeLoader("Working...");
		vi.advanceTimersByTime(330);
		for (const width of [16, 15, 80, 4, 16]) {
			const marker = THINKING_MORPH_FRAMES[3];
			expect(content(loader, width)[0]).toContain(marker);
			for (const line of content(loader, width))
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
		loader.setMessage("Working...\n(esc)");
		expect(content(loader)[0]).toContain(THINKING_MORPH_FRAMES[3]);
		loader.setMessage("Working...");
		expect(content(loader)[0]).toContain(THINKING_MORPH_FRAMES[3]);
		expect(vi.getTimerCount()).toBe(1);
	});

	it("retains generic wide-marker budgeting without using it for Working", () => {
		const options: LoaderOptions = {
			frames: ["xyz"],
			fallbackFrames: ["·"],
			intervalMs: 110,
		};
		const { loader } = makeLoader("Working...", options, 16, "polished");
		expect(stripAnsi(content(loader, 16)[0]).startsWith(" xyz Working")).toBe(
			true,
		);
		expect(visibleWidth(content(loader, 16)[0])).toBe(16);
		expect(stripAnsi(content(loader, 15)[0]).startsWith(" · Working")).toBe(
			true,
		);
	});

	it("preserves the existing 440ms effective dot step (420ms rounded to four ticks)", () => {
		const { loader } = makeLoader();
		const message = () => content(loader)[0].slice(3, 13);
		expect(message()).toBe("Working   ");
		vi.advanceTimersByTime(439);
		expect(message()).toBe("Working   ");
		vi.advanceTimersByTime(1);
		expect(message()).toBe("Working.  ");
		vi.advanceTimersByTime(440);
		expect(message()).toBe("Working.. ");
		vi.advanceTimersByTime(440);
		expect(message()).toBe("Working...");
		vi.advanceTimersByTime(440);
		expect(message()).toBe("Working   ");
	});

	it("retains pending-message updates, unicode ellipses and an explicit still-message option", () => {
		const { loader } = makeLoader("Working… (esc)");
		vi.advanceTimersByTime(440);
		loader.setMessage("Inspecting... (esc)");
		expect(content(loader)[0]).toContain("Inspecting.   (esc)");
		const { loader: still } = makeLoader("Working...", {
			...shapingOptions,
			animateDots: false,
		});
		vi.advanceTimersByTime(1100);
		expect(content(still)[0]).toContain("Working...");
	});

	it("keeps the live-line patch path, render fallback and timer cleanup", () => {
		const { loader, requestRender, patchLiveLine, terminal } = makeLoader();
		expect(requestRender).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(660);
		expect(patchLiveLine).toHaveBeenCalledTimes(6);
		expect(requestRender).toHaveBeenCalledTimes(1);
		patchLiveLine.mockReturnValueOnce(false);
		vi.advanceTimersByTime(110);
		expect(requestRender).toHaveBeenCalledTimes(2);
		const stopped = content(loader);
		loader.stop();
		loader.stop();
		expect(vi.getTimerCount()).toBe(0);
		vi.advanceTimersByTime(3300);
		expect(content(loader)).toEqual(stopped);
		expect(patchLiveLine).toHaveBeenCalledTimes(7);
		expect(terminal.clearScreen).not.toHaveBeenCalled();
	});

	it.each([4, 8, 12, 24, 80])(
		"preserves polished text, wrapping and dot steps with one timer at width %i",
		(width) => {
			const message = "Working... (esc to interrupt)";
			const { loader, patchLiveLine, requestRender } = makeLoader(
				message,
				shapingOptions,
				width,
				"polished",
			);
			const { loader: baseline } = makeLoader(
				message,
				shapingOptions,
				width,
				"static",
			);
			expect(vi.getTimerCount()).toBe(2); // One per loader; no wave timer.
			for (let tick = 0; tick <= 240; tick++) {
				expect(content(loader, width).map(stripAnsi)).toEqual(
					content(baseline, width).map(stripAnsi),
				);
				vi.advanceTimersByTime(110);
			}
			expect(requestRender).toHaveBeenCalledTimes(1);
			expect(patchLiveLine).toHaveBeenCalledTimes(241);
			loader.setMessage("Inspecting... (esc)");
			expect(content(loader, 80).map(stripAnsi).join("")).toContain(
				"Inspecting",
			);
			loader.stop();
			baseline.stop();
			expect(vi.getTimerCount()).toBe(0);
		},
	);

	it("passes shared tick time to formatters without advancing it on message updates", () => {
		const { loader } = makeLoader();
		const spinner = vi.fn(
			(text: string, elapsedMs: number) => `${text}:${elapsedMs}`,
		);
		const message = vi.fn(
			(text: string, elapsedMs: number) => `${text}:${elapsedMs}`,
		);
		// Reuse the existing test terminal and suppress paint scheduling.
		const { terminal } = makeLoader();
		const ui = new TUI(terminal);
		vi.spyOn(ui, "requestRender").mockImplementation(() => {});
		vi.spyOn(ui, "patchLiveLine").mockReturnValue(true);
		const timed = new Loader(
			ui,
			spinner,
			message,
			"Working...",
			shapingOptions,
		);
		loaders.push(timed);
		expect(spinner).toHaveBeenLastCalledWith(THINKING_MORPH_FRAMES[0], 0, 80);
		vi.advanceTimersByTime(330);
		expect(message).toHaveBeenLastCalledWith("Working   ", 330, 80);
		timed.setMessage("Working... (esc)");
		expect(message).toHaveBeenLastCalledWith("Working    (esc)", 330, 80);
		loader.stop();
	});

	it("re-evaluates the static wrapping fallback on resize before another tick", () => {
		const message = "Working... (esc to interrupt)";
		const { loader } = makeLoader(message, shapingOptions, 80, "polished");
		const { loader: baseline } = makeLoader(
			message,
			shapingOptions,
			80,
			"static",
		);
		vi.advanceTimersByTime(330);
		for (const width of [12, 4, 24, 80]) {
			expect(content(loader, width).map(stripAnsi)).toEqual(
				content(baseline, width).map(stripAnsi),
			);
		}
		expect(vi.getTimerCount()).toBe(2);
	});

	it.each([NaN, Infinity])(
		"uses a finite first-paint width when a host reports %s",
		(width) => {
			expect(() =>
				makeLoader("Working...", shapingOptions, width, "polished"),
			).not.toThrow();
		},
	);

	it("leaves other loaders on their original default braille spinner", () => {
		const { loader } = makeLoader("Compacting...", {});
		expect(content(loader)[0]).toContain("⠋ Compacting");
		vi.advanceTimersByTime(80);
		expect(content(loader)[0]).toContain("⠙ Compacting");
	});
});
