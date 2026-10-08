import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	formatShapingGlyph,
	formatWorkingWave,
	WORKING_WAVE_DURATION_MS,
	workingWaveStrength,
} from "../src/modes/interactive/components/working-wave.js";
import {
	loadThemeFromPath,
	setThemeInstance,
	theme,
} from "../src/modes/interactive/theme/theme.js";

let selectedTheme: ReturnType<typeof loadThemeFromPath>;

function selectTheme(
	name: string,
	mode: "truecolor" | "256color" = "truecolor",
) {
	selectedTheme = loadThemeFromPath(
		new URL(`../src/modes/interactive/theme/${name}.json`, import.meta.url)
			.pathname,
		mode,
	);
	setThemeInstance(selectedTheme);
}

function foregrounds(text: string): readonly string[] {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: inspect generated foreground SGR
	return [...text.matchAll(/\x1b\[38;(?:2;\d+;\d+;\d+|5;\d+)m/gu)].map(
		(match) => match[0],
	);
}

function rgb(ansi: string): readonly number[] {
	return ansi.slice(2, -1).split(";").slice(2).map(Number);
}

beforeEach(() => selectTheme("dark"));
afterEach(() => vi.restoreAllMocks());

describe("Working brightness wave", () => {
	it("crosses W to g once, rests, and repeats at 1.4 seconds without bouncing", () => {
		expect(WORKING_WAVE_DURATION_MS).toBe(1400);
		const peaks = Array.from({ length: 7 }, (_, index) => {
			let peakTime = 0,
				max = -1;
			for (let time = 0; time < 1400; time += 10) {
				const value = workingWaveStrength(index, time);
				if (value > max) {
					max = value;
					peakTime = time;
				}
			}
			expect(max).toBeGreaterThan(0.99);
			return peakTime;
		});
		for (const [index, time] of peaks.entries()) {
			expect(Math.abs(time - (210 + 105 * index))).toBeLessThanOrEqual(5);
		}
		for (let index = 0; index < 7; index++) {
			expect(workingWaveStrength(index, 1200)).toBe(0);
			expect(workingWaveStrength(index, 1400)).toBe(
				workingWaveStrength(index, 0),
			);
		}
	});

	it("preserves every visible character and keeps dots/hints in exact authored muted ink", () => {
		for (const suffix of [
			"   ",
			".  ",
			".. ",
			"...",
			"… (esc)",
			"... (ctrl+c to interrupt)",
			" on résumé 👩‍💻",
		]) {
			for (let time = 0; time <= 4200; time += 110) {
				const message = `Working${suffix}`;
				const frame = formatWorkingWave(message, time);
				expect(stripAnsi(frame)).toBe(message);
				expect(frame.slice(frame.lastIndexOf("g") + 1)).toBe(
					theme.fg("muted", suffix),
				);
				// Foreground only, no layout/cursor/bold/background/whole-line reset.
				expect(frame).not.toContain("\x1b[0m");
				expect(frame).not.toContain("\x1b[1m");
			}
		}
	});

	it.each([
		"Inspecting...",
		"Compacting...",
		"WorkingSet...",
		"Working_foo",
		"Not Working...",
		"",
		"...",
	])("leaves non-Working message %j byte-identical", (message) => {
		expect(formatWorkingWave(message, 600)).toBe(theme.fg("muted", message));
	});

	it.each([
		"dark",
		"tungsten",
		"aurelian-dark",
		"light",
		"mercury",
		"silver",
		"amber",
	])(
		"interpolates only %s muted/text ink, without accent or dimmer-than-base colours",
		(name) => {
			selectTheme(name);
			const base = rgb(theme.getFgAnsi("muted"));
			const peak = rgb(theme.getFgAnsi("text"));
			const all = new Set<string>();
			for (let time = 0; time < 1400; time += 110) {
				for (const ansi of foregrounds(formatWorkingWave("Working...", time))) {
					all.add(ansi);
					for (const [index, channel] of rgb(ansi).entries()) {
						expect(channel).toBeGreaterThanOrEqual(
							Math.min(base[index], peak[index]),
						);
						expect(channel).toBeLessThanOrEqual(
							Math.max(base[index], peak[index]),
						);
					}
				}
			}
			expect(all.size).toBeGreaterThan(2);
		},
	);

	it.each(["dark", "light"])(
		"uses only authored indexed endpoints for %s in 256-color mode",
		(name) => {
			selectTheme(name, "256color");
			const allowed = [theme.getFgAnsi("muted"), theme.getFgAnsi("text")];
			for (let time = 0; time < 1400; time += 110) {
				const frame = formatWorkingWave("Working...", time);
				expect(frame).not.toContain("38;2;");
				for (const ansi of foregrounds(frame)) expect(allowed).toContain(ansi);
			}
		},
	);

	it("honours terminal-default/custom indexed foregrounds without guessing their RGB", () => {
		const active = selectedTheme;
		vi.spyOn(active, "getFgAnsi").mockImplementation((role) =>
			role === "muted" ? "\x1b[39m" : "\x1b[38;5;11m",
		);
		const frame = formatWorkingWave("Working", 210);
		expect(frame.startsWith("\x1b[38;5;11mW")).toBe(true);
		expect(frame).not.toContain("38;2;");
		expect(stripAnsi(frame)).toBe("Working");
	});

	it("reflects a theme change immediately, without a stale name-only palette cache", () => {
		const dark = formatWorkingWave("Working...", 500);
		selectTheme("light");
		const light = formatWorkingWave("Working...", 500);
		expect(light).not.toBe(dark);
		expect(stripAnsi(light)).toBe("Working...");
	});

	it("handles invalid clock inputs as the resting first frame", () => {
		for (const time of [-1, NaN, Infinity]) {
			expect(formatWorkingWave("Working...", time)).toBe(
				formatWorkingWave("Working...", 0),
			);
		}
	});
});

describe("Shaping brightness envelope", () => {
	it.each(["tungsten", "light"])(
		"tints %s Shaping between authored muted and accent ink, not body text",
		(name) => {
			selectTheme(name);
			const base = rgb(theme.getFgAnsi("muted"));
			const peak = rgb(theme.getFgAnsi("accent"));
			const text = rgb(theme.getFgAnsi("text"));
			const held = rgb(foregrounds(formatShapingGlyph("○", 330))[0]);
			expect(held).toEqual(
				base.map((channel, index) =>
					Math.round(channel + (peak[index] - channel) * 0.7),
				),
			);
			expect(held).not.toEqual(text);
			for (let time = 0; time <= 3300; time += 110) {
				const frame = formatShapingGlyph("○", time);
				expect(stripAnsi(frame)).toBe("○");
				for (const [index, channel] of rgb(foregrounds(frame)[0]).entries()) {
					expect(channel).toBeGreaterThanOrEqual(
						Math.min(base[index], peak[index]),
					);
					expect(channel).toBeLessThanOrEqual(
						Math.max(base[index], peak[index]),
					);
				}
			}
		},
	);

	it.each(["tungsten", "light"])(
		"uses only authored muted/accent endpoints for %s in 256-color mode",
		(name) => {
			selectTheme(name, "256color");
			const allowed = [theme.getFgAnsi("muted"), theme.getFgAnsi("accent")];
			for (let time = 0; time < 3300; time += 110) {
				const frame = formatShapingGlyph("△", time);
				expect(frame).not.toContain("38;2;");
				for (const ansi of foregrounds(frame)) expect(allowed).toContain(ansi);
			}
			expect(
				formatShapingGlyph("△", 330).startsWith(theme.getFgAnsi("accent")),
			).toBe(true);
		},
	);

	it("reflects an accent change immediately and honours custom terminal-default/indexed ink", () => {
		selectTheme("tungsten");
		const active = selectedTheme;
		const getInk = vi.spyOn(active, "getFgAnsi");
		getInk.mockImplementation((role) =>
			role === "muted"
				? "\x1b[39m"
				: role === "accent"
					? "\x1b[38;5;208m"
					: "\x1b[38;5;250m",
		);
		expect(formatShapingGlyph("□", 330)).toBe("\x1b[38;5;208m□\x1b[39m");
		expect(formatShapingGlyph("□", 0)).toBe("\x1b[39m□\x1b[39m");
		getInk.mockImplementation((role) =>
			role === "muted" ? "\x1b[39m" : "\x1b[38;5;209m",
		);
		expect(formatShapingGlyph("□", 330)).toBe("\x1b[38;5;209m□\x1b[39m");
	});

	it("keeps dots visible and quiets brightness at each formation boundary", () => {
		const initial = formatShapingGlyph("⠊", 0);
		const held = formatShapingGlyph("⠊", 330);
		const edge = formatShapingGlyph("⠊", 990);
		expect(held).not.toBe(initial);
		expect(edge).not.toBe(held);
		expect(foregrounds(formatShapingGlyph("⠢", 1100))[0]).toBe(
			foregrounds(initial)[0],
		);
		for (const time of [0, 110, 330, 990, 1100, 3300]) {
			expect(stripAnsi(formatShapingGlyph("⠊", time))).toBe("⠊");
			expect(formatShapingGlyph("⠊", time).endsWith("\x1b[39m")).toBe(true);
		}
	});
});
