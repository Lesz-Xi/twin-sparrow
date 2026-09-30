import { visibleWidth } from "@twin-sparrow/tui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderTerminalLineDiagnostic } from "../scripts/diagnose-terminal-lines.js";
import { StartupBannerComponent } from "../src/modes/interactive/interactive-mode.js";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.js";

beforeEach(() => {
	vi.stubEnv("COLORTERM", "truecolor");
	vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
	vi.stubEnv("AURELIAN_TERMINAL_MAIN_VIEW_THEME", "black");
});
afterEach(() => vi.unstubAllEnvs());

describe("terminal line diagnostic", () => {
	it.each([24, 80, 160])(
		"bounds the actual source sample at %i columns",
		(columns) => {
			initTheme("tungsten");
			const rows = renderTerminalLineDiagnostic(columns);
			const output = rows.join("\n");
			expect(output).toContain(theme.fg("borderMuted", "─".repeat(columns)));
			expect(output).toContain(theme.fg("composerBorder", "─".repeat(columns)));
			for (const row of rows) {
				expect(visibleWidth(row)).toBe(columns);
				expect(row.startsWith("\x1b[0m")).toBe(true);
				expect(row.endsWith("\x1b[0m")).toBe(true);
				// Only SGR styling is permitted, not OSC/cursor movement/input modes.
				const withoutStyling = row.replace(
					new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, "g"),
					"",
				);
				expect(withoutStyling).not.toContain(String.fromCharCode(27));
			}
			const startup = new StartupBannerComponent(
				"/sample/workspace",
				"diagnostic-model",
			)
				.render(columns)
				.join("\n");
			for (const branch of ["  │", "  ├─", "  └─"]) {
				const styled = theme.fg("borderAccent", branch);
				expect(startup).toContain(styled);
				expect(output).toContain(styled);
			}
		},
	);

	it("keeps light-theme text on the authored light input background", () => {
		initTheme("light");
		const rows = renderTerminalLineDiagnostic(24);
		for (const row of rows) {
			expect(row).toContain(theme.getBgAnsi("editorSurfaceBg"));
			expect(row).not.toContain("\x1b[48;2;15;15;15m");
		}
	});

	it.each([0, 23, 161, Number.NaN, 80.5])(
		"refuses invalid width %s",
		(columns) => {
			initTheme("tungsten");
			expect(() => renderTerminalLineDiagnostic(columns)).toThrow(
				"Columns must be an integer",
			);
		},
	);
});
