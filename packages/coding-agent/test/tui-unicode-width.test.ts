import {
	truncateToWidth,
	visibleWidth,
	wrapTextWithAnsi,
} from "@twin-sparrow/tui";
import { describe, expect, it } from "vitest";

const emojiClusters = [
	"\u00a9\ufe0f",
	"1\ufe0f\u20e3",
	"\u{1f44d}\u{1f3fd}",
	"\u{1f468}\u200d\u{1f469}\u200d\u{1f467}\u200d\u{1f466}",
	"\u{1f1f5}\u{1f1ed}",
	"\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}",
] as const;

describe("Unicode terminal width under the ES2022 syntax target", () => {
	it.each(["\u0301", "\u0000", "\u200b", "\u200d", "\ufe0f", "\ud800"])(
		"keeps non-printing cluster %j zero-width",
		(cluster) => {
			expect(visibleWidth(cluster)).toBe(0);
			expect(visibleWidth(`${cluster}A`)).toBe(1);
		},
	);

	it.each(emojiClusters)(
		"keeps complete RGI emoji %s two columns wide",
		(emoji) => {
			expect(visibleWidth(emoji)).toBe(2);
			expect(visibleWidth(`A${emoji}B`)).toBe(4);
			// Repeat to exercise the width cache as well as classification.
			expect(visibleWidth(`A${emoji}B`)).toBe(4);
		},
	);

	it("preserves ordinary text, text-presentation symbols and streaming regional indicators", () => {
		expect(visibleWidth("ASCII")).toBe(5);
		expect(visibleWidth("e\u0301")).toBe(1);
		expect(visibleWidth("\u00a9")).toBe(1);
		expect(visibleWidth("\u754c")).toBe(2);
		expect(visibleWidth("\u{1f1f5}")).toBe(2);
		expect(visibleWidth("\u001b[31mA\u754c\u001b[0m\t")).toBe(6);
	});

	it.each(["31", "1;4;31", "38;5;240", "48;2;10;20;30"])(
		"preserves SGR style %s across wrapped CJK text and resets it",
		(params) => {
			const style = `\u001b[${params}m`;
			const lines = wrapTextWithAnsi(`${style}\u754c\u754c\u001b[0mZ`, 2);
			expect(lines).toHaveLength(3);
			expect(lines[0]).toContain(style);
			expect(lines[1]).toContain(style);
			expect(lines[2]).not.toContain(style);
			for (const line of lines)
				expect(visibleWidth(line)).toBeLessThanOrEqual(2);
		},
	);

	it.each(emojiClusters)(
		"does not split emoji %s at truncation and wrap boundaries",
		(emoji) => {
			const text = `A${emoji}B`;
			const clipped = truncateToWidth(text, 3, "");
			expect(visibleWidth(clipped)).toBe(3);
			expect(clipped).toContain(`A${emoji}`);
			expect(clipped).not.toContain("B");
			const lines = wrapTextWithAnsi(text, 3);
			expect(lines.some((line) => line.includes(emoji))).toBe(true);
			for (const line of lines)
				expect(visibleWidth(line)).toBeLessThanOrEqual(3);
		},
	);
});
