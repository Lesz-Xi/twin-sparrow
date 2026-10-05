import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getThemesDir } from "../src/config.js";
import { ThemeSelectorComponent } from "../src/modes/interactive/components/theme-selector.js";
import {
	getAvailableThemes,
	getAvailableThemesWithPaths,
	getThemeExportColors,
	initTheme,
	isLightTheme,
	loadThemeFromPath,
	setTheme,
	theme,
} from "../src/modes/interactive/theme/theme.js";

beforeEach(() => {
	vi.stubEnv("COLORTERM", "truecolor");
	vi.stubEnv("AURELIAN_TUI_THEME", "tungsten");
	vi.stubEnv("AURELIAN_TERMINAL_MAIN_VIEW_THEME", "tungsten");
});
afterEach(() => vi.unstubAllEnvs());

describe("Orange built-in theme", () => {
	it("is discoverable through the existing theme registry and asset path", () => {
		expect(getAvailableThemes()).toContain("orange");
		expect(
			getAvailableThemesWithPaths().find((entry) => entry.name === "orange")
				?.path,
		).toBe(`${getThemesDir()}/orange.json`);
	});

	it("loads explicitly at startup and in Settings despite inherited Tungsten hints", () => {
		initTheme("orange");
		expect(theme.name).toBe("orange");
		expect(setTheme("orange").success).toBe(true);
		expect(theme.name).toBe("orange");
		expect(theme.getFgAnsi("accent")).toBe("\x1b[38;2;217;154;99m");
	});

	it("renders and selects Orange using the incumbent selector", () => {
		initTheme("tungsten");
		const onSelect = vi.fn();
		const selector = new ThemeSelectorComponent(
			"orange",
			onSelect,
			vi.fn(),
			vi.fn(),
		);
		expect(selector.getSelectList().getSelectedItem()?.value).toBe("orange");
		expect(stripAnsi(selector.render(80).join("\n"))).toContain("orange");
		selector.getSelectList().handleInput("\r");
		expect(onSelect).toHaveBeenCalledWith("orange");
	});

	it("keeps dark export surfaces and neutral body/code ink", () => {
		const orange = loadThemeFromPath(
			`${getThemesDir()}/orange.json`,
			"truecolor",
		);
		expect(orange.name).toBe("orange");
		expect(isLightTheme("orange")).toBe(false);
		expect(getThemeExportColors("orange")).toEqual({
			pageBg: "#2a2a28",
			cardBg: "#242422",
			infoBg: "#30302d",
		});
		expect(orange.getFgAnsi("text")).not.toBe(orange.getFgAnsi("accent"));
		expect(orange.getFgAnsi("syntaxKeyword")).toBe(
			orange.getFgAnsi("toolOutput"),
		);
		expect(orange.getFgAnsi("toolDiffAdded")).not.toBe(
			orange.getFgAnsi("toolDiffRemoved"),
		);
	});
});
