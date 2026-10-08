// Regression boundary: the rejected dot-contour implementation must not return.
import {
	COMPACTION_GLYPH_FRAMES,
	COMPACTION_GLYPH_INTERVAL_MS,
	THINKING_MORPH_FRAMES,
	THINKING_MORPH_INTERVAL_MS,
	visibleWidth,
} from "@twin-sparrow/tui";
import { describe, expect, it } from "vitest";

describe("original Working and compaction motion, not custom dot contours", () => {
	it("retains the complete eight-frame twinkling starburst", () => {
		expect(THINKING_MORPH_FRAMES.slice(0, 8)).toEqual([
			"✶",
			"✷",
			"✸",
			"✹",
			"✺",
			"✹",
			"✸",
			"✷",
		]);
	});
	it("coalesces into the original hexagon sequence", () => {
		expect(THINKING_MORPH_FRAMES.slice(8, 12)).toEqual(["⬡", "⬢", "⬡", "⬡"]);
	});
	it("dissolves through the original rings and final dot", () => {
		expect(THINKING_MORPH_FRAMES.slice(12)).toEqual(["◎", "⊙", "∘", "·"]);
	});
	it("closes the exact 1.76s loop without injecting other shapes", () => {
		expect(THINKING_MORPH_INTERVAL_MS).toBe(110);
		expect(THINKING_MORPH_FRAMES.length * THINKING_MORPH_INTERVAL_MS).toBe(
			1760,
		);
		for (const frame of THINKING_MORPH_FRAMES)
			expect(["●", "▲", "■", "◆", "○", "△", "□"]).not.toContain(frame);
	});
	it("restores the original compaction spinner at 80ms", () => {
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
		expect(COMPACTION_GLYPH_INTERVAL_MS).toBe(80);
	});
	it("keeps both motifs one cell wide without image or escape payloads", () => {
		for (const frame of [
			...THINKING_MORPH_FRAMES,
			...COMPACTION_GLYPH_FRAMES,
		]) {
			expect(Array.from(frame)).toHaveLength(1);
			expect(visibleWidth(frame)).toBe(1);
			expect(frame).not.toContain("\x1b");
		}
	});
	it("keeps frame tables immutable", () => {
		expect(Object.isFrozen(THINKING_MORPH_FRAMES)).toBe(true);
		expect(Object.isFrozen(COMPACTION_GLYPH_FRAMES)).toBe(true);
	});
});
