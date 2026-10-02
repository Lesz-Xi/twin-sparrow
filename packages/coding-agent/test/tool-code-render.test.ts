import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TUI, visibleWidth } from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToolCodePreview } from "../scripts/preview-tool-code.js";
import {
	cleanToolReadingText,
	renderToolCodePage,
} from "../src/modes/interactive/components/tool-code-render.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { ToolReadingView } from "../src/modes/interactive/components/tool-reading-view.js";
import {
	initTheme,
	loadThemeFromPath,
	setTheme,
	setThemeInstance,
	theme,
} from "../src/modes/interactive/theme/theme.js";

let coloredThemeDirectory: string;
let coloredThemePath: string;
beforeEach(() => {
	vi.stubEnv("COLORTERM", "truecolor");
	initTheme("tungsten", true);
	// Distinct custom colors make routing/lexical regressions observable even
	// though the built-in palettes intentionally render all syntax neutrally.
	const json: {
		name: string;
		colors: Record<string, string | number>;
		readonly [key: string]: unknown;
	} = JSON.parse(
		readFileSync(
			new URL("../src/modes/interactive/theme/tungsten.json", import.meta.url),
			"utf8",
		),
	);
	json.name = "tool-code-test-colors";
	Object.assign(json.colors, {
		syntaxComment: "#b0a18f",
		syntaxKeyword: "#ff7866",
		syntaxFunction: "#83a598",
		syntaxVariable: "#ebdbb2",
		syntaxString: "#b8bb26",
		syntaxNumber: "#d3869b",
		syntaxType: "#fabd2f",
		syntaxOperator: "#d5c4a1",
		syntaxPunctuation: "#d5c4a1",
	});
	coloredThemeDirectory = mkdtempSync(join(tmpdir(), "tool-code-test-colors-"));
	coloredThemePath = join(coloredThemeDirectory, "colored.json");
	writeFileSync(coloredThemePath, JSON.stringify(json));
	setThemeInstance(loadThemeFromPath(coloredThemePath, "truecolor"));
});
afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(coloredThemeDirectory, { recursive: true, force: true });
});
function row(
	name: string,
	args: Readonly<Record<string, unknown>>,
	output: string,
	details?: Readonly<Record<string, unknown>>,
	error = false,
): ToolExecutionComponent {
	const ui = { requestRender: vi.fn() } as unknown as TUI;
	const component = new ToolExecutionComponent(
		name,
		"syntax-test",
		args,
		{},
		undefined,
		ui,
		"/tmp",
	);
	component.setArgsComplete();
	component.updateResult({
		content: [{ type: "text", text: output }],
		details,
		isError: error,
	});
	component.setExpanded(true);
	return component;
}
function line(component: ToolExecutionComponent, text: string): string {
	const found = component
		.render(120)
		.find(
			(value) =>
				stripAnsi(value).includes("│") && stripAnsi(value).includes(text),
		);
	expect(found, text).toBeDefined();
	return found ?? "";
}
function paint(
	source: string,
	kind: "code" | "diff" | "replacements" = "code",
	language = "typescript",
): string {
	return renderToolCodePage(
		source,
		{ start: 0, end: source.length, language, kind },
		0,
		source.length,
	);
}

// Empty prefix/suffix spans can emit neutral SGR without painting any text.
// Check visible characters, not the mere presence of a color instruction.
function visibleForegrounds(value: string): ReadonlySet<string | undefined> {
	const colors = new Set<string | undefined>();
	let foreground: string | undefined;
	let cursor = 0;
	// biome-ignore lint/suspicious/noControlCharactersInRegex: inspect generated foreground styling
	const sgr = /\x1b\[([\d;]*)m/g;
	for (const match of value.matchAll(sgr)) {
		if (value.slice(cursor, match.index).trim()) colors.add(foreground);
		const codes = match[1].split(";").map(Number);
		for (let index = 0; index < codes.length; index++) {
			const code = codes[index];
			if (code === 0 || code === 39) foreground = undefined;
			else if (code === 38 && codes[index + 1] === 2) {
				foreground = `\x1b[${codes.slice(index, index + 5).join(";")}m`;
				index += 4;
			} else if (code === 38 && codes[index + 1] === 5) {
				foreground = `\x1b[${codes.slice(index, index + 3).join(";")}m`;
				index += 2;
			}
		}
		cursor = match.index + match[0].length;
	}
	if (value.slice(cursor).trim()) colors.add(foreground);
	return colors;
}

describe("language-aware tool bodies", () => {
	it.each([
		["main.swift", 'private let label = "scheduler"', "syntaxKeyword"],
		["contract.json", '{"version": 42}', "syntaxNumber"],
		["probe.py", "def probe(): return True", "syntaxKeyword"],
	] as const)("highlights a known %s read", (path, content, role) => {
		const component = row("read", { path }, content);
		expect(component.render(120).join("\n")).toContain(theme.getFgAnsi(role));
		expect(stripAnsi(component.render(120).join("\n"))).toContain(content);
	});

	it("keeps write receipts separate, including sanitized offset shifts", () => {
		const component = row(
			"write",
			{ path: "a.ts", content: "const answer = 42;" },
			"\x1b[31mconst receipt\x1b[0m\r\nSuccessfully wrote.",
		);
		expect(line(component, "const receipt")).not.toContain(
			theme.getFgAnsi("syntaxKeyword"),
		);
		expect(line(component, "const answer")).toContain(
			theme.getFgAnsi("syntaxKeyword"),
		);
		expect(line(component, "const answer")).toContain(
			theme.getFgAnsi("syntaxNumber"),
		);
	});

	it("highlights the shell command but never interprets logs as code", () => {
		const component = row(
			"bash",
			{ command: "if true; then printf 'ok'; fi" },
			"const logged = 42;",
		);
		expect(line(component, "$ if true")).toContain(
			theme.getFgAnsi("syntaxKeyword"),
		);
		expect(line(component, "const logged")).not.toContain(
			theme.getFgAnsi("syntaxKeyword"),
		);
	});

	it("keeps failed reads/edits and unknown-extension prose plain", () => {
		for (const component of [
			row("read", { path: "a.py" }, "def failure", undefined, true),
			row("read", { path: "notes.txt" }, "const prose = 42;"),
			row(
				"edit",
				{ path: "a.ts" },
				"const failure",
				{ diff: "+1 const changed = 1;" },
				true,
			),
		]) {
			const frame = component.render(120).join("\n");
			expect(frame).not.toContain(theme.getFgAnsi("syntaxKeyword"));
			expect(stripAnsi(frame)).not.toContain("Applied diff");
		}
	});

	it.each([
		"[Showing lines 1-2 of 99. Use offset=3 to continue.]",
		"[99 more lines in file. Use offset=3 to continue.]",
	])("keeps native Read continuation metadata plain: %s", (footer) => {
		const component = row(
			"read",
			{ path: "a.ts" },
			`const value = 42;\n\n${footer}`,
		);
		expect(line(component, "const value")).toContain(
			theme.getFgAnsi("syntaxNumber"),
		);
		expect(line(component, footer)).not.toContain(
			theme.getFgAnsi("syntaxNumber"),
		);
	});

	it("does not highlight a Read size-limit message as file code", () => {
		const component = row(
			"read",
			{ path: "a.py" },
			"[Line 1 exceeds limit. Use bash: ...]",
			{ truncation: { firstLineExceedsLimit: true } },
		);
		expect(line(component, "[Line 1")).not.toContain(
			theme.getFgAnsi("syntaxNumber"),
		);
	});

	it("bounds highlighting for a giant known-language line", () => {
		const component = row(
			"read",
			{ path: "a.ts" },
			`const payload = "${"x".repeat(100_000)}END-OF-CAPTURE";`,
		);
		const frame = component.render(48);
		expect(frame.length).toBeLessThan(250);
		expect(frame.map(stripAnsi).join("\n")).not.toContain("END-OF-CAPTURE");
	});

	it("colors complete changed Edit lines instead of only their gutters", () => {
		const component = row("edit", { path: "a.ts" }, "Replaced one block.", {
			diff: " 40 // context\n-41 const old = 1;\n+41 const next = 2;\n 42 done();",
		});
		const added = line(component, "+41 const next");
		expect(added).toContain(theme.fg("toolDiffAdded", "+41 const next = 2;"));
		expect(added).not.toContain(theme.getFgAnsi("syntaxKeyword"));
		expect(line(component, "-41 const old")).toContain(
			theme.fg("toolDiffRemoved", "-41 const old = 1;"),
		);
		expect(line(component, "Replaced one block.")).not.toContain(
			theme.getFgAnsi("toolDiffAdded"),
		);
		expect(stripAnsi(added)).toContain("+41 const next = 2;");
	});

	it("does not mistake numeric replacements for line-number gutters", () => {
		const component = row(
			"edit",
			{ path: "a.ts", oldText: "41", newText: "42" },
			"Replaced block.",
		);
		expect(line(component, "+ 42")).toContain(
			theme.fg("toolDiffAdded", "+ 42"),
		);
		expect(line(component, "- 41")).toContain(
			theme.fg("toolDiffRemoved", "- 41"),
		);
		expect(component.render(120).map(stripAnsi).join("\n")).toContain(
			"no contextual diff returned",
		);
	});

	it.each(["truecolor", "256color"] as const)(
		"retains new-revision context state without deleted-line contamination in %s",
		(mode) => {
			setThemeInstance(loadThemeFromPath(coloredThemePath, mode));
			const source =
				"-1 /* removed opener\n+1 const active = 1;\n 2 const context = 1;\n+3 /* new comment\n 4 const hidden = 2;\n+5 */\n 6 const visible = 3;";
			const frame = paint(source, "diff").split("\n");
			expect(stripAnsi(frame.join("\n"))).toBe(source);
			expect(frame[0]).toContain(
				theme.fg("toolDiffRemoved", "-1 /* removed opener"),
			);
			expect(visibleForegrounds(frame[0])).toEqual(
				new Set([theme.getFgAnsi("toolDiffRemoved")]),
			);
			expect(frame[1]).toContain(
				theme.fg("toolDiffAdded", "+1 const active = 1;"),
			);
			expect(visibleForegrounds(frame[1])).toEqual(
				new Set([theme.getFgAnsi("toolDiffAdded")]),
			);
			expect(frame[2]).toContain(theme.getFgAnsi("syntaxKeyword"));
			expect(frame[2]).not.toContain(theme.getFgAnsi("syntaxComment"));
			expect(frame[4]).toContain(theme.getFgAnsi("syntaxComment"));
			expect(frame[4]).not.toContain(theme.getFgAnsi("syntaxKeyword"));
			expect(frame[6]).toContain(theme.getFgAnsi("syntaxKeyword"));
		},
	);

	it("resets syntax state at elided hunk gaps and leaves metadata plain", () => {
		const frame = paint(
			"+1 /* opener\n   ...\n 40 const recovered = 1;\n+500 lines, -400 lines (diff omitted for large file)",
			"diff",
		).split("\n");
		expect(frame[2]).toContain(theme.getFgAnsi("syntaxKeyword"));
		expect(frame[3]).not.toContain(theme.getFgAnsi("syntaxNumber"));
	});

	it.each(["truecolor", "256color"] as const)(
		"gives change color precedence for numbered and replacement diffs in %s",
		(mode) => {
			setThemeInstance(loadThemeFromPath(coloredThemePath, mode));
			for (const kind of ["diff", "replacements"] as const) {
				const source =
					kind === "diff"
						? '-41 const café = "old";\n+41 const café = "λ";'
						: "- 41\n+ 42";
				const result = paint(source, kind);
				const [removed, added] = source.split("\n");
				expect(result).toContain(theme.fg("toolDiffRemoved", removed));
				expect(result).toContain(theme.fg("toolDiffAdded", added));
				const rows = result.split("\n");
				expect(visibleForegrounds(rows[0])).toEqual(
					new Set([theme.getFgAnsi("toolDiffRemoved")]),
				);
				expect(visibleForegrounds(rows[1])).toEqual(
					new Set([theme.getFgAnsi("toolDiffAdded")]),
				);
				expect(stripAnsi(result)).toBe(source);
			}
			const unknown = paint("+1 const unknown = 1;", "diff", "not-a-language");
			expect(unknown).toContain(
				theme.fg("toolDiffAdded", "+1 const unknown = 1;"),
			);
			expect(visibleForegrounds(unknown)).toEqual(
				new Set([theme.getFgAnsi("toolDiffAdded")]),
			);
		},
	);

	it.each([32, 60, 120])(
		"retains full-line change colors on wrapped continuations at %s columns",
		(width) => {
			for (const mode of ["truecolor", "256color"] as const) {
				setThemeInstance(loadThemeFromPath(coloredThemePath, mode));
				for (const [marker, role] of [
					["+", "toolDiffAdded"],
					["-", "toolDiffRemoved"],
				] as const) {
					const source = `${marker}41 const payload = "${"WRAPPED_TOKEN ".repeat(24)}ENDING";`;
					const view = new ToolReadingView({
						header: "Edit wrapped.ts",
						source,
						expanded: true,
						diff: true,
						code: {
							start: 0,
							end: source.length,
							language: "typescript",
							kind: "diff",
						},
					});
					const frame = view.render(width);
					for (const value of frame)
						expect(visibleWidth(value)).toBeLessThanOrEqual(width);
					const bodies = frame.filter((value) =>
						stripAnsi(value).includes("│  "),
					);
					expect(bodies.length).toBeGreaterThan(1);
					for (const value of bodies) {
						const body = value.slice(value.indexOf("│") + 1);
						expect(visibleForegrounds(body)).toEqual(
							new Set([theme.getFgAnsi(role)]),
						);
					}
					expect(frame.map(stripAnsi).join("\n")).toContain("ENDING");
				}
			}
		},
	);

	it("preserves payloads, indentation and excludes terminal control instructions", () => {
		const source =
			'const café = "λ";\n\t// indented\n\x1b[2J\x1b]0;forged title\x07payload';
		const cleaned = cleanToolReadingText(source);
		const rendered = paint(cleaned);
		expect(stripAnsi(rendered)).toBe(cleaned.replace(/\t/g, "    "));
		expect(rendered).not.toContain("\x1b[2J");
		expect(rendered).not.toContain("\x1b]");
	});

	it("falls back safely for malformed ranges and unsupported languages", () => {
		const source = "const value = 42;";
		const invalid = renderToolCodePage(
			source,
			{ start: -1, end: 999, kind: "code", language: "typescript" },
			0,
			source.length,
		);
		expect(stripAnsi(invalid)).toBe(source);
		expect(invalid).not.toContain(theme.getFgAnsi("syntaxKeyword"));
		expect(stripAnsi(paint(source, "code", "not-a-language"))).toBe(source);
	});

	it("repaints a same-width cached reading view after theme changes", () => {
		const source = "const answer = 42;";
		const view = new ToolReadingView({
			header: "Read a.ts",
			expanded: true,
			source,
			code: {
				start: 0,
				end: source.length,
				kind: "code",
				language: "typescript",
			},
		});
		const dark = view.render(90);
		setTheme("light");
		const light = view.render(90);
		expect(light).not.toBe(dark);
		expect(light.join("\n")).toContain(theme.getFgAnsi("syntaxKeyword"));
	});

	it("retains the explicit full-capture raw paging path", () => {
		const content = Array.from(
			{ length: 130 },
			(_, index) => `const entry${index} = ${index};`,
		).join("\n");
		const component = row("write", { path: "a.ts", content }, "Wrote file.");
		let frame = component.render(90);
		const full = frame.findIndex(
			(value) => stripAnsi(value).trim() === "[≡] Full captured output (paged)",
		);
		expect(component.handleBodyAction(full, frame[full])).toBe(true);
		frame = component.render(90);
		expect(frame.join("\n")).not.toContain(theme.getFgAnsi("syntaxKeyword"));
		while (true) {
			const next = frame.findIndex(
				(value) => stripAnsi(value).trim() === "[>] Next page",
			);
			if (next < 0) break;
			expect(component.handleBodyAction(next, frame[next])).toBe(true);
			frame = component.render(90);
		}
		expect(frame.map(stripAnsi).join("\n")).toContain("entry129");
	});

	it("respects explicit custom syntax colors", () => {
		const directory = mkdtempSync(join(tmpdir(), "tool-code-theme-"));
		try {
			const json: {
				name: string;
				colors: Record<string, string | number>;
				readonly [key: string]: unknown;
			} = JSON.parse(
				readFileSync(
					new URL(
						"../src/modes/interactive/theme/tungsten.json",
						import.meta.url,
					),
					"utf8",
				),
			);
			json.name = "custom";
			json.colors.syntaxKeyword = "#123abc";
			const path = join(directory, "custom.json");
			writeFileSync(path, JSON.stringify(json));
			setThemeInstance(loadThemeFromPath(path, "truecolor"));
			expect(paint("const custom = 42;")).toContain("38;2;18;58;188m");
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});

	it.each([32, 60, 120])(
		"keeps highlighted previews bounded at %s columns",
		(width) => {
			const frame = renderToolCodePreview(width);
			for (const value of frame)
				expect(visibleWidth(value)).toBeLessThanOrEqual(width);
			expect(frame.join("\n")).not.toContain("\x1b[48;");
		},
	);
	it("rejects invalid preview widths", () => {
		for (const width of [0, 31, 161, 42.5, NaN])
			expect(() => renderToolCodePreview(width)).toThrow();
	});
});
