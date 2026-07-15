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
