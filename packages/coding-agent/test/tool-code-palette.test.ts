import { readFileSync } from "node:fs";
import stripAnsi from "strip-ansi";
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

const builtins = [
	"dark",
	"tungsten",
	"orange",
	"aurelian-dark",
	"light",
	"mercury",
	"silver",
] as const;

describe("monochrome code palettes", () => {
	it("keeps Orange accents and composer boundaries legible on its dark surfaces", () => {
		const palette: Palette = JSON.parse(
			readFileSync(
				new URL("../src/modes/interactive/theme/orange.json", import.meta.url),
				"utf8",
			),
		);
		for (const surface of ["page", "card", "cardSoft", "selected"]) {
			expect(
				ratio(palette.vars.accent, palette.vars[surface]),
			).toBeGreaterThanOrEqual(4.5);
		}
		expect(
			ratio(String(palette.colors.composerBorder), palette.vars.userInputBg),
		).toBeGreaterThanOrEqual(3);
	});

	it.each(builtins)(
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
				// Light's old toolOutput gray is only 4.45:1 on its card surface.
				// Reuse its darker neutral code-block ink without changing UI tokens.
				expect(value).toBe(
					name === "light" ? json.colors.mdCodeBlock : json.colors.toolOutput,
				);
				const foreground = json.vars[String(value)] ?? String(value);
				expect(foreground).toMatch(/^#[0-9a-f]{6}$/i);
				for (const background of surfaces)
					expect(
						ratio(foreground, background),
						`${name}.${role} on ${background}`,
					).toBeGreaterThanOrEqual(4.5);
			}
		},
	);

	it.each(
		builtins.flatMap((name) =>
			(["truecolor", "256color"] as const).map((mode) => ({ name, mode })),
		),
	)(
		"renders $name code neutrally while retaining diff colors in $mode",
		({ name, mode }) => {
			const path = new URL(
				`../src/modes/interactive/theme/${name}.json`,
				import.meta.url,
			);
			const active = loadThemeFromPath(path.pathname, mode);
			setThemeInstance(active);
			const output = active.getFgAnsi(
				name === "light" ? "mdCodeBlock" : "toolOutput",
			);
			const source =
				'/* comment\nconst hidden = 1;\n*/\nconst active: string = "value";';
			const rendered = highlightCode(source, "typescript");
			expect(rendered.map(stripAnsi).join("\n")).toBe(source);
			// biome-ignore lint/suspicious/noControlCharactersInRegex: inspect generated highlighter SGR
			const foregroundPattern = /\x1b\[38;(?:2;\d+;\d+;\d+|5;\d+)m/g;
			const foregrounds = rendered.join("\n").match(foregroundPattern);
			expect(foregrounds?.length).toBeGreaterThan(0);
			expect(new Set(foregrounds)).toEqual(new Set([output]));
			for (const role of ["toolDiffAdded", "toolDiffRemoved"] as const)
				expect(active.getFgAnsi(role)).not.toBe(output);
			expect(active.getFgAnsi("toolDiffAdded")).not.toBe(
				active.getFgAnsi("toolDiffRemoved"),
			);
		},
	);

	it("keeps neutral continuation rows styled in 256-color terminals", () => {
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
		// Independent ANSI rows must resume neutral styling after a line break.
		// biome-ignore lint/suspicious/noControlCharactersInRegex: inspect generated highlighter SGR
		const initialComment = /\x1b\[38;5;\d+m(?=\/\*)/.exec(lines[0])?.[0];
		expect(initialComment).toBeDefined();
		expect(lines[1].startsWith(initialComment ?? "missing")).toBe(true);
	});
});
