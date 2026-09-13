import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectSystemAppearance } from "../src/modes/interactive/theme/system-appearance.js";
import {
	getEditorTheme,
	initTheme,
	setTheme,
	theme,
} from "../src/modes/interactive/theme/theme.js";

vi.mock("../src/modes/interactive/theme/system-appearance.js", () => ({
	detectSystemAppearance: vi.fn(() => "light"),
}));

beforeEach(() => {
	vi.stubEnv("AURELIAN_TUI_THEME", "");
	vi.stubEnv("AURELIAN_TERMINAL_MAIN_VIEW_THEME", "");
	vi.mocked(detectSystemAppearance).mockReturnValue("light");
});
afterEach(() => vi.unstubAllEnvs());

describe("startup theme authority", () => {
	it("restarts Mercury with the same prompt surface despite stale host dark hints", () => {
		setTheme("mercury");
		const surface = getEditorTheme().surfaceColor?.("prompt");
		vi.stubEnv("AURELIAN_TUI_THEME", "dark");
		vi.stubEnv("AURELIAN_TERMINAL_MAIN_VIEW_THEME", "black");
		initTheme("mercury");
		expect(theme.name).toBe("mercury");
		expect(getEditorTheme().surfaceColor?.("prompt")).toBe(surface);
	});
	it("does not replace an explicit dark selection with system light", () => {
		initTheme("dark");
		expect(theme.name).toBe("dark");
	});
	it("uses host hints only without a saved preference", () => {
		vi.stubEnv("AURELIAN_TERMINAL_MAIN_VIEW_THEME", "mercury");
		initTheme();
		expect(theme.name).toBe("mercury");
	});
	it("detects system appearance on startup and when system is selected", () => {
		vi.stubEnv("AURELIAN_TUI_THEME", "dark");
		initTheme("system");
		expect(theme.name).toBe("light");
		vi.mocked(detectSystemAppearance).mockReturnValue("dark");
		expect(setTheme("system").success).toBe(true);
		expect(theme.name).toBe("dark");
	});
	it("uses detection instead of unconditional dark without any preference or hint", () => {
		initTheme();
		expect(theme.name).toBe("light");
	});
});
