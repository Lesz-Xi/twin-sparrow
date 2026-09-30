import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	highlightCode,
	loadThemeFromPath,
	setThemeInstance,
} from "../src/modes/interactive/theme/theme.js";

interface Palette {
	readonly vars: Readonly<Record<string, string>>;
	readonly colors: Readonly<Record<string, string | number>>;
}
function luminance(hex: string): number {
	const channels = [1, 3, 5].map((start) => {
		const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function ratio(first: string, second: string): number {
	const a = luminance(first),
		b = luminance(second);
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
afterEach(() => vi.unstubAllEnvs());

describe("Gruvbox-inspired code palettes", () => {
	it.each(["dark", "tungsten", "aurelian-dark", "light", "mercury", "silver"])(
		"keeps all %s syntax roles legible on nominal reading surfaces",
		(name) => {
			const json: Palette = JSON.parse(
				readFileSync(
					new URL(
						`../src/modes/interactive/theme/${name}.json`,
						import.meta.url,
					),
					"utf8",
				),
			);
			const surfaces = [
				"page",
				"card",
				"cardSoft",
				"canvas",
				"panel",
				"surface",
			].flatMap((key) => (json.vars[key] ? [json.vars[key]] : []));
			expect(surfaces.length).toBeGreaterThan(0);
			const syntax = Object.entries(json.colors).filter(([role]) =>
				role.startsWith("syntax"),
			);
			expect(syntax).toHaveLength(9);
			for (const [role, value] of syntax) {
				expect(typeof value).toBe("string");
				const foreground = String(value);
				expect(foreground).toMatch(/^#[0-9a-f]{6}$/i);
				for (const background of surfaces)
					expect(
						ratio(foreground, background),
						`${name}.${role} on ${background}`,
					).toBeGreaterThanOrEqual(4.5);
			}
		},
	);

	it("preserves multiline comment colors in 256-color terminals", () => {
		const path = new URL(
			"../src/modes/interactive/theme/tungsten.json",
			import.meta.url,
		);
		setThemeInstance(loadThemeFromPath(path.pathname, "256color"));
		const lines = highlightCode(
			"/* comment\nconst hidden = 1;\n*/\nconst active = 2;",
			"typescript",
		);
		expect(lines[1]).toContain("38;5;");
		expect(lines.join("\n")).not.toContain("38;2;");
		// Independent ANSI rows must resume the comment, not the default foreground.
		// biome-ignore lint/suspicious/noControlCharactersInRegex: inspect generated highlighter SGR
		const initialComment = /\x1b\[38;5;\d+m(?=\/\*)/.exec(lines[0])?.[0];
		expect(initialComment).toBeDefined();
		expect(lines[1].startsWith(initialComment ?? "missing")).toBe(true);
	});
});
