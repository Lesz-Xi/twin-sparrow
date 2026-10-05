import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { truncateToWidth, visibleWidth } from "@twin-sparrow/tui";
import {
	cardBottomBorder,
	cardRail,
	cardTopBorder,
} from "../src/modes/interactive/components/composer-card.js";
import { setTheme, theme } from "../src/modes/interactive/theme/theme.js";

/** Only printable content and SGR colours: no cursor movement or terminal modes. */
export function renderTerminalLineDiagnostic(columns = 80): readonly string[] {
	if (!Number.isInteger(columns) || columns < 24 || columns > 160) {
		throw new Error("Columns must be an integer between 24 and 160.");
	}
	const embedded = process.env.AURELIAN_EMBEDDED_TERMINAL === "1";
	const blackHint =
		process.env.AURELIAN_TERMINAL_MAIN_VIEW_THEME?.trim().toLowerCase() ===
		"black";
	const label = (theme.name ?? "unnamed").replace(/[^\p{L}\p{N} ._-]/gu, "?");
	const darkSample = theme.name === "dark" || theme.name === "tungsten";
	const band = darkSample
		? "\x1b[48;2;15;15;15m"
		: theme.getBgAnsi("editorSurfaceBg");
	const cardWidth = Math.min(columns, 60);
	const ruler = "─".repeat(columns);
	const rows = [
		theme.fg("text", "Terminal line diagnostic — source-rendered sample"),
		theme.fg(
			"muted",
			`Theme: ${label} · embedded: ${embedded} · black hint: ${blackHint}`,
		),
		theme.fg(
			"muted",
			`${darkSample ? "Black" : "Theme input"} test band; input rows use the theme's actual fill.`,
		),
		"",
		theme.fg("text", "Text: Aa Mm 0123456789 — café /commands"),
		"",
		theme.fg("muted", "Shared/decorative hairline (unchanged):"),
		theme.fg("borderMuted", ruler),
		theme.fg("muted", "Composer boundary (same glyphs, separate colour role):"),
		theme.fg("composerBorder", ruler),
		"",
		cardTopBorder(cardWidth),
		cardRail(theme.fg("text", "+ Add reference"), cardWidth),
		cardRail(theme.fg("muted", "› Think with your companion"), cardWidth),
		cardRail(theme.fg("muted", "ready · auto · 0% ctx"), cardWidth),
		cardBottomBorder(cardWidth),
		"",
		theme.fg("muted", "Startup-style junctions (existing colour role):"),
		theme.fg("borderAccent", "  │"),
		`${theme.fg("borderAccent", "  ├─")} ${theme.fg("text", "branch sample")}`,
		`${theme.fg("borderAccent", "  └─")} ${theme.fg("text", "end sample")}`,
		"",
		theme.fg(
			"muted",
			"Compare native-scale captures in each host; this is not a blur test.",
		),
	];
	const reset = "\x1b[0m";
	return rows.map((row) => {
		const bounded = truncateToWidth(row, columns, "…", true).replaceAll(
			"\x1b[49m",
			band,
		);
		// cardRail resets its input fill; resume the test band for the trailing area.
		return `${reset}${band}${bounded}${band}${" ".repeat(Math.max(0, columns - visibleWidth(bounded)))}${reset}`;
	});
}

function main(): void {
	const { values } = parseArgs({
		options: {
			theme: { type: "string", default: "tungsten" },
			columns: { type: "string", default: "80" },
			embedded: { type: "boolean" },
			standalone: { type: "boolean" },
			"main-view": { type: "string" },
		},
		strict: true,
		allowPositionals: false,
	});
	if (values.embedded && values.standalone) {
		throw new Error("Choose either --embedded or --standalone, not both.");
	}
	if (values.embedded) process.env.AURELIAN_EMBEDDED_TERMINAL = "1";
	if (values.standalone) delete process.env.AURELIAN_EMBEDDED_TERMINAL;
	if (values["main-view"] !== undefined) {
		process.env.AURELIAN_TERMINAL_MAIN_VIEW_THEME = values["main-view"];
	}
	// This sample deliberately emits 24-bit colour rather than inferring host support.
	process.env.COLORTERM = "truecolor";
	const result = setTheme(values.theme ?? "tungsten");
	if (!result.success) throw new Error(result.error ?? "Unable to load theme.");
	const columns = Number(values.columns);
	process.stdout.write(`${renderTerminalLineDiagnostic(columns).join("\n")}\n`);
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	try {
		main();
	} catch (error) {
		process.stderr.write(
			`${error instanceof Error ? error.message : "Diagnostic failed."}\n`,
		);
		process.exitCode = 1;
	}
}
