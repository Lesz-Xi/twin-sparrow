import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { visibleWidth } from "@twin-sparrow/tui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	cardBottomBorder,
	cardRail,
	cardTopBorder,
} from "../src/modes/interactive/components/composer-card.js";
import {
	getEditorTheme,
	initTheme,
	loadThemeFromPath,
	Theme,
	type ThemeBg,
	type ThemeColor,
	theme,
} from "../src/modes/interactive/theme/theme.js";

const directories: string[] = [];

beforeEach(() => {
	vi.stubEnv("COLORTERM", "truecolor");
	vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
	vi.stubEnv("AURELIAN_TERMINAL_MAIN_VIEW_THEME", "");
});
afterEach(() => {
	vi.unstubAllEnvs();
	for (const directory of directories.splice(0)) {
		rmSync(directory, { recursive: true, force: true });
	}
});

function builtinPalette() {
	return JSON.parse(
		readFileSync(
			new URL("../src/modes/interactive/theme/tungsten.json", import.meta.url),
			"utf8",
		),
	) as {
		name: string;
		colors: Record<string, string | number>;
	};
}

function customTheme(composerBorder?: string | number) {
	const builtin = builtinPalette();
	// Deliberately keep a builtin display name: names are not provenance.
	if (composerBorder !== undefined)
		builtin.colors.composerBorder = composerBorder;
	const directory = mkdtempSync(join(tmpdir(), "twin-composer-theme-"));
	directories.push(directory);
	const file = join(directory, "custom.json");
	writeFileSync(file, JSON.stringify(builtin));
	return loadThemeFromPath(file, "truecolor");
}

function luminance(hex: string): number {
	const channel = (offset: number): number => {
		const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	};
	return channel(1) * 0.2126 + channel(3) * 0.7152 + channel(5) * 0.0722;
}

function contrast(foreground: string, background: string): number {
	const a = luminance(foreground);
	const b = luminance(background);
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("scoped composer legibility", () => {
	it.each(["dark", "tungsten"])(
		"gives embedded %s a legible boundary without changing transcript or startup rails",
		(name) => {
			vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "");
			initTheme(name);
			const separator = theme.fg("borderMuted", "rail");
			const startup = theme.fg("borderAccent", "rail");
			const text = theme.fg("text", "body");
			const surface = theme.bg("editorSurfaceBg", "surface");
			vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
			initTheme(name);
			expect(theme.fg("composerBorder", "rail")).toContain("38;2;124;123;115m");
			expect(theme.fg("borderMuted", "rail")).toBe(separator);
			expect(theme.fg("borderAccent", "rail")).toBe(startup);
			expect(theme.fg("text", "body")).toBe(text);
			expect(theme.bg("editorSurfaceBg", "surface")).toBe(surface);
		},
	);

	it("keeps a black-pane hint independent of the composer and preserves shared roles", () => {
		vi.stubEnv("AURELIAN_TERMINAL_MAIN_VIEW_THEME", "black");
		const legacy = customTheme();
		initTheme("tungsten");
		expect(theme.fg("borderMuted", "rail")).toBe(
			legacy.fg("borderMuted", "rail"),
		);
		expect(theme.fg("composerBorder", "rail")).toContain("38;2;124;123;115m");
		expect(theme.fg("borderAccent", "rail")).toBe(
			legacy.fg("borderAccent", "rail"),
		);
	});

	it.each(["light", "mercury", "silver"])("preserves embedded %s", (name) => {
		initTheme(name);
		expect(theme.fg("composerBorder", "rail")).toBe(
			theme.fg("borderMuted", "rail"),
		);
	});

	it.each(["dark", "tungsten"])("preserves standalone %s", (name) => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "");
		vi.stubEnv("AURELIAN_TERMINAL_MAIN_VIEW_THEME", "black");
		initTheme(name);
		expect(theme.fg("composerBorder", "rail")).toBe(
			theme.fg("borderMuted", "rail"),
		);
	});

	it("falls back for legacy custom themes, even with a builtin display name", () => {
		const custom = customTheme();
		expect(custom.fg("composerBorder", "rail")).toBe(
			custom.fg("borderMuted", "rail"),
		);
	});

	it.each(["#123456", "accent", 245, ""])(
		"honours an authored custom composer colour %s",
		(value) => {
			const custom = customTheme(value);
			if (value === "accent") {
				expect(custom.fg("composerBorder", "rail")).toBe(
					custom.fg("accent", "rail"),
				);
			} else if (value === "") {
				expect(custom.fg("composerBorder", "rail")).toBe(
					"\x1b[39mrail\x1b[39m",
				);
			} else if (value === "#123456") {
				expect(custom.fg("composerBorder", "rail")).toContain("38;2;18;52;86m");
			} else {
				expect(custom.fg("composerBorder", "rail")).toContain("\x1b[38;");
			}
		},
	);

	it("shares the boundary role across top, rails, footer and narrow editor", () => {
		initTheme("tungsten");
		const line = "─".repeat(10);
		expect(getEditorTheme().borderColor(line)).toBe(
			theme.fg("composerBorder", line),
		);
		expect(cardTopBorder(12)).toBe(theme.fg("composerBorder", `╭${line}╮`));
		expect(cardBottomBorder(12)).toBe(theme.fg("composerBorder", `╰${line}╯`));
		expect(cardRail("draft", 12)).toBe(
			theme.fg("composerBorder", "│") +
				theme.bg("editorSurfaceBg", "draft     ") +
				theme.fg("composerBorder", "│"),
		);
		for (const width of [2, 12, 72, 100]) {
			expect(visibleWidth(cardTopBorder(width))).toBe(width);
			expect(visibleWidth(cardBottomBorder(width))).toBe(width);
			expect(visibleWidth(cardRail("", width))).toBe(width);
		}
	});

	it("preserves the old directly constructed extension-theme contract", () => {
		const backgroundKeys: readonly ThemeBg[] = [
			"selectedBg",
			"editorSurfaceBg",
			"userMessageBg",
			"customMessageBg",
			"toolPendingBg",
			"toolSuccessBg",
			"toolErrorBg",
		];
		const foreground = Object.fromEntries(
			Object.keys(builtinPalette().colors)
				.filter((key) => !backgroundKeys.includes(key as ThemeBg))
				.map((key) => [key, 245]),
		) as Record<Exclude<ThemeColor, "composerBorder">, number>;
		const background = Object.fromEntries(
			backgroundKeys.map((key) => [key, 0]),
		) as Record<ThemeBg, number>;
		for (const colours of [
			foreground,
			{ ...foreground, composerBorder: undefined },
		]) {
			const legacy = new Theme(colours, background, "truecolor");
			expect(legacy.fg("composerBorder", "rail")).toBe(
				legacy.fg("borderMuted", "rail"),
			);
		}
	});

	it("retains an optional role in 256-colour mode", () => {
		const custom = customTheme("#123456");
		if (!custom.sourcePath) throw new Error("expected custom source path");
		const indexed = loadThemeFromPath(custom.sourcePath, "256color");
		expect(indexed.fg("composerBorder", "rail")).toContain("\x1b[38;5;");
	});

	it("provides at least 3:1 nominal boundary contrast against both dark input surfaces", () => {
		for (const name of ["dark", "tungsten"]) {
			initTheme(name);
			expect(theme.fg("composerBorder", "rail")).toContain("38;2;124;123;115m");
			for (const surface of ["#0f0f0f", "#1e1e1e", "#30302d"]) {
				expect(contrast("#7c7b73", surface)).toBeGreaterThanOrEqual(3);
			}
		}
	});
});
