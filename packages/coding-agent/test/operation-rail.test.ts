import type { TUI } from "@twin-sparrow/tui";
import { visibleWidth } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { OperationRailComponent } from "../src/modes/interactive/components/operation-rail.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

function fakeUi(): TUI {
	return {
		requestRender: () => {},
		requestFullRedrawPreservingViewport: () => {},
	} as unknown as TUI;
}

function bash(command: string): ToolExecutionComponent {
	const tool = new ToolExecutionComponent(
		"bash",
		`call-${command.length}-${command.slice(0, 4)}`,
		{ command },
		{},
		undefined,
		fakeUi(),
		"/tmp",
	);
	tool.setArgsComplete();
	return tool;
}

function readPath(path: string): ToolExecutionComponent {
	const tool = new ToolExecutionComponent(
		"read",
		`read-${path.length}`,
		{ path },
		{},
		undefined,
		fakeUi(),
		"/tmp",
	);
	tool.setArgsComplete();
	return tool;
}

function stripAnsi(s: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI strip
	return s.replace(/\x1b\[[0-9;]*m/g, "");
}

function workingCard(): ToolTraceCardComponent {
	const card = new ToolTraceCardComponent();
	const done = bash("test -e /Users/lesz/Developer/lesz25");
	done.updateResult({
		content: [{ type: "text", text: "ok" }],
		isError: false,
	});
	const running = bash("curl -sSIL github.com/Lesz-Xi/lesz25/archive/main");
	running.markExecutionStarted();
	const queued = bash(
		"set -euo pipefail archive=/Users/lesz/Developer/lesz25.zip",
	);
	card.addTool(done);
	card.addTool(running);
	card.addTool(queued);
	return card;
}

describe("operations rail (ctrl+o)", () => {
	it("collapsed: one line with the running command, queued tail, and hint", () => {
		const rail = new OperationRailComponent({
			traceCard: workingCard(),
			ui: fakeUi(),
		});
		rail.setExpanded(false);
		const lines = rail.render(90);
		expect(lines.length).toBe(1);
		const out = stripAnsi(lines[0] ?? "");
		expect(out).toContain("⬡");
		expect(out).toContain("running");
		expect(out).toContain("curl"); // running command surfaced
		expect(out).toMatch(/1 queued/); // one op behind
		expect(out).toContain("⌃O");
		expect(out).not.toContain("$"); // $ prefix trimmed for a clean rail
	});

	it("expanded: full trail includes active and completed operations", () => {
		const rail = new OperationRailComponent({
			traceCard: workingCard(),
			ui: fakeUi(),
		});
		rail.setExpanded(true);
		const out = stripAnsi(rail.render(90).join("\n"));
		expect(out).toContain("operations");
		expect(out).toContain("│");
		expect(out).toContain("curl"); // running row
		expect(out).toContain("set -euo"); // queued row
		expect(out).toContain("test -e"); // completed row remains in the trail
		expect(out).toMatch(/close/);
		expect(out).toMatch(/active/); // "N active · M done" tally
	});

	it("expanded: handoff prompt renders the design-polish operations contract", () => {
		const card = new ToolTraceCardComponent();
		const prompt = readPath(
			"/Users/lesz/Developer/Twin-Sparrow/04-twin-sparrow-tui-handoff-prompt.md",
		);
		prompt.updateResult({
			content: [{ type: "text", text: "# high-production template polish" }],
			isError: false,
		});
		card.addTool(prompt);
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		const out = stripAnsi(rail.render(112).join("\n"));
		expect(out).toContain("operations contract");
		expect(out).toContain("operation high-production template polish");
		expect(out).toContain("gate");
		expect(out).toContain("direction unset");
		expect(out).toContain("spines");
		expect(out).toContain("value missing");
		expect(out).toContain("budget");
		expect(out).toContain("proof");
		expect(out).toContain("artifact");
		expect(out).toContain("standalone html");
		expect(out).toContain("status planning");
		expect(out).not.toContain("# high-production template polish");
	});

	it("expanded: ordinary standalone-html operations keep the generic ledger", () => {
		const card = new ToolTraceCardComponent();
		const ordinaryHtml = readPath("/tmp/standalone.html");
		ordinaryHtml.updateResult({
			content: [{ type: "text", text: "ordinary standalone html fixture" }],
			isError: false,
		});
		card.addTool(ordinaryHtml);
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		const out = stripAnsi(rail.render(112).join("\n"));
		expect(out).toContain("operations");
		expect(out).toContain("/tmp/standalone.html");
		expect(out).not.toContain("operations contract");
		expect(out).not.toContain("high-production template polish");
	});

	it("expanded: contract proof does not mark file verification from html alone", () => {
		const card = new ToolTraceCardComponent();
		const prompt = readPath(
			"/Users/lesz/Developer/Twin-Sparrow/04-twin-sparrow-tui-handoff-prompt.md",
		);
		prompt.updateResult({
			content: [{ type: "text", text: "# high-production template polish" }],
			isError: false,
		});
		const weakHtmlCheck = bash("git diff --check -- page.html");
		weakHtmlCheck.updateResult({
			content: [{ type: "text", text: "html checked" }],
			isError: false,
		});
		card.addTool(prompt);
		card.addTool(weakHtmlCheck);
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		rail.setExpanded(true);
		const out = stripAnsi(rail.render(112).join("\n"));
		expect(out).toContain("operations contract");
		expect(out).toContain("status proof open");
		expect(out).toContain("file:// unverified");
		expect(out).not.toContain("file:// pass");
	});

	it("stays visible at rest when explicitly expanded", () => {
		const card = new ToolTraceCardComponent();
		const done = bash("git status");
		done.updateResult({
			content: [{ type: "text", text: "clean" }],
			isError: false,
		});
		card.addTool(done);
		const rail = new OperationRailComponent({ traceCard: card, ui: fakeUi() });
		expect(rail.render(90)).toEqual([]); // automatic collapsed line is live-only
		rail.setExpanded(true);
		const out = stripAnsi(rail.render(90).join("\n"));
		expect(out).toContain("1 done");
		expect(out).toContain("worktree status");
		expect(out).toContain("⌃O  close");
	});

	// The engine's doRender guard throws when any painted line's visibleWidth
	// exceeds the terminal width. The expanded header used to be width + 2 (the
	// 2-space lead wasn't subtracted from the pad budget), crashing ctrl+o at
	// every width. Assert the invariant directly, both zoom states, across a
	// spread of widths including the exact 188 that crashed.
	for (const width of [24, 40, 80, 104, 188]) {
		for (const expanded of [false, true]) {
			it(`never exceeds width ${width} (${expanded ? "expanded" : "collapsed"})`, () => {
				const rail = new OperationRailComponent({
					traceCard: workingCard(),
					ui: fakeUi(),
				});
				rail.setExpanded(expanded);
				for (const line of rail.render(width)) {
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
				}
			});
		}
	}

	it("toggleExpanded flips zoom state", () => {
		const rail = new OperationRailComponent({
			traceCard: workingCard(),
			ui: fakeUi(),
		});
		expect(rail.isExpanded()).toBe(false);
		expect(rail.toggleExpanded()).toBe(true);
		expect(rail.isExpanded()).toBe(true);
		expect(rail.toggleExpanded()).toBe(false);
	});
});
