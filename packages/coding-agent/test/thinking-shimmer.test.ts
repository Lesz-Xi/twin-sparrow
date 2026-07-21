import { beforeAll, describe, expect, it } from "vitest";
import {
	computeShimmerFrame,
	ThinkingShimmerText,
} from "../src/modes/interactive/components/thinking-shimmer.js";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

function stripAnsi(text: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI stripping
	return text.replace(/\x1b\[[0-9;]*m/g, "");
}

describe("computeShimmerFrame", () => {
	const LABEL = "Thinking...";
	const LETTERS = 8; // T h i n k i n g
	const PERIOD = 2 * LETTERS - 2; // ping-pong period

	it("preserves the visible label text at every phase", () => {
		for (let phase = 0; phase < PERIOD + 3; phase++) {
			expect(stripAnsi(computeShimmerFrame(LABEL, phase))).toBe(LABEL);
		}
	});

	it("sweeps the bright band from T to g and back (ping-pong)", () => {
		const brightAnsi = theme.getFgAnsi("text");
		const centerAt = (phase: number): number => {
			const frame = computeShimmerFrame(LABEL, phase);
			// Find which letter carries the bright color.
			let visibleIndex = -1;
			let count = 0;
			for (const segment of frame.split(brightAnsi).slice(0, -1)) {
				count += stripAnsi(segment).length;
			}
			visibleIndex = count;
			return visibleIndex;
		};
		expect(centerAt(0)).toBe(0); // T
		expect(centerAt(LETTERS - 1)).toBe(LETTERS - 1); // g
		// Past the far end the sweep returns toward T.
		expect(centerAt(LETTERS)).toBe(LETTERS - 2);
		// Full period lands back on T.
		expect(centerAt(PERIOD)).toBe(0);
	});

	it("keeps the trailing dots outside the sweep at every phase", () => {
		const brightAnsi = theme.getFgAnsi("text");
		const accentAnsi = theme.getFgAnsi("iconAccent");
		for (let phase = 0; phase < PERIOD; phase++) {
			const frame = computeShimmerFrame(LABEL, phase);
			// The dots are the final 3 visible chars; no band color may start
			// after the last letter.
			const afterLetters = frame.slice(frame.lastIndexOf("g") + 1);
			expect(afterLetters).not.toContain(brightAnsi);
			expect(afterLetters).not.toContain(accentAnsi);
		}
	});

	it("handles a label with no letters without sweeping", () => {
		expect(stripAnsi(computeShimmerFrame("...", 5))).toBe("...");
	});
});

describe("ThinkingShimmerText", () => {
	it("renders the static italic label when inactive", () => {
		const shimmer = new ThinkingShimmerText("Thinking...", 0, 0);
		const lines = shimmer.render(80);
		expect(stripAnsi(lines.join(""))).toContain("Thinking...");
		// Static form carries no bright band.
		expect(lines.join("")).not.toContain(theme.getFgAnsi("text"));
	});

	it("animates while active and freezes static when deactivated", () => {
		const shimmer = new ThinkingShimmerText("Thinking...", 0, 0);
		shimmer.setActive(true);
		const active = shimmer.render(80).join("");
		expect(active).toContain(theme.getFgAnsi("text"));
		shimmer.setActive(false);
		const frozen = shimmer.render(80).join("");
		expect(frozen).not.toContain(theme.getFgAnsi("text"));
		expect(stripAnsi(frozen)).toContain("Thinking...");
	});
});
