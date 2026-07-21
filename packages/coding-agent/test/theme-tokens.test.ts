import { describe, expect, it } from "vitest";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.js";

const BUILTIN_THEMES = [
	"dark",
	"light",
	"mercury",
	"silver",
	"tungsten",
	"amber",
	"aurelian-dark",
] as const;

describe("builtin themes resolve instrument tokens", () => {
	for (const name of BUILTIN_THEMES) {
		it(`${name} loads with iconAccent / railLine / selectedBg`, () => {
			initTheme(name, true);
			expect(theme.fg("iconAccent", "x")).toContain("\x1b[");
			expect(theme.fg("railLine", "x")).toContain("\x1b[");
			expect(theme.bg("selectedBg", "x")).toContain("\x1b[");
		});
	}
});
