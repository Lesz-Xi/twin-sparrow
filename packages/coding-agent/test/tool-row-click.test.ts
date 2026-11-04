import { Container, type TUI } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import {
	isSgrMouseEvent,
	parseSgrMouseClick,
} from "../src/modes/interactive/components/sgr-mouse.js";
import { formatThoughtAperture } from "../src/modes/interactive/components/thought-aperture.js";
import { ThoughtRowComponent } from "../src/modes/interactive/components/thought-row.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import {
	collapseAllExpandableToolsExcept,
	distinctivePathToken,
	findExpandableToolAtContentLine,
	findToolFromPaintedFrame,
	looksLikeToolHeaderLine,
	matchToolFromHeaderLine,
	resolveToolRowClick,
} from "../src/modes/interactive/components/tool-row-hit-test.js";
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

function makeReadTool(
	id: string,
	path: string,
	body: string,
): ToolExecutionComponent {
	const tool = new ToolExecutionComponent(
		"read",
		id,
		{ path },
		{},
		undefined,
		fakeUi(),
		"/tmp",
	);
	tool.setArgsComplete();
	tool.updateResult({
		content: [{ type: "text", text: body }],
		isError: false,
	});
	return tool;
}

function makeBashTool(
	id: string,
	command: string,
	result: { readonly text: string; readonly isError: boolean },
): ToolExecutionComponent {
	const tool = new ToolExecutionComponent(
		"bash",
		id,
		{ command },
		{},
		undefined,
		fakeUi(),
		"/tmp",
	);
	tool.setArgsComplete();
	tool.updateResult({
		content: [{ type: "text", text: result.text }],
		isError: result.isError,
	});
	return tool;
}

function stripAnsi(text: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI strip
	return text.replace(/\x1b\[[0-9;]*m/g, "");
}

function required<T>(value: T | undefined, label = "test fixture"): T {
	if (value === undefined) {
		throw new Error(`Missing ${label}`);
	}
	return value;
}

function requiredThoughtRow(card: ToolTraceCardComponent): ThoughtRowComponent {
	const row = required(card.getToolsForHitTest()[0], "thought row");
	if (!(row instanceof ThoughtRowComponent)) {
		throw new Error("Expected a ThoughtRowComponent in the trace card");
	}
	return row;
}

describe("parseSgrMouseClick", () => {
	it("parses left-button press", () => {
		const click = parseSgrMouseClick("\x1b[<0;12;8M");
		expect(click).toEqual({ col: 12, row: 8, press: true });
	});

	it("parses left-button release (some hosts only send release)", () => {
		const click = parseSgrMouseClick("\x1b[<0;12;8m");
		expect(click).toEqual({ col: 12, row: 8, press: false });
	});

	it("ignores wheel", () => {
		expect(parseSgrMouseClick("\x1b[<64;12;8M")).toBeUndefined();
	});

	it("detects SGR mouse events", () => {
		expect(isSgrMouseEvent("\x1b[<0;1;1M")).toBe(true);
		expect(isSgrMouseEvent("a")).toBe(false);
	});
});

describe("distinctive path / header detection", () => {
	it("distinguishes SKILL.md siblings by parent dir", () => {
		expect(distinctivePathToken("~/.x/architect-review/SKILL.md")).toBe(
			"architect-review/SKILL.md",
		);
		expect(distinctivePathToken("~/.x/expert-engineer/SKILL.md")).toBe(
			"expert-engineer/SKILL.md",
		);
	});

	it("detects tool header lines", () => {
		expect(looksLikeToolHeaderLine("▸  path/to/file  read")).toBe(true);
		// ⏵ is Chief's prompt mark: a prompt line is never a tool header.
		expect(looksLikeToolHeaderLine("⏵ Read SKILL.md and fix the footer")).toBe(
			false,
		);
		expect(looksLikeToolHeaderLine("›  path/to/file  read")).toBe(true);
		expect(looksLikeToolHeaderLine("  indented body")).toBe(false);
		// ⬡ thought-aperture rows are clickable headers now.
		expect(looksLikeToolHeaderLine("⬡  Evaluating")).toBe(true);
	});
});

describe("painted identity — SKILL.md collision (2nd must not open 6th)", () => {
	function skillStack(): {
		root: Container;
		tools: ToolExecutionComponent[];
		painted: string[];
	} {
		const names = [
			"sequential-thinking",
			"architect-review",
			"pearl-representation",
			"code-quality-skill",
			"oppus-reasoning-contract",
			"expert-engineer",
		];
		const card = new ToolTraceCardComponent();
		const tools = names.map((name, i) =>
			makeReadTool(
				`id-${i}`,
				`/Users/x/.claude/plugins/cache/twin-sparrow-marketplace/twin-sparrow/0.0.2/skills/${name}/SKILL.md`,
				`# ${name}\nbody\n`,
			),
		);
		for (const t of tools) card.addTool(t);
		const root = new Container();
		root.addChild(card);
		// Simulate painted rows (what the user sees) — full paths with ›
		const painted = tools.map((t) => {
			const item = required(t.getOperationDockItem(), "operation dock item");
			return `▸  ${item.summary}  ${item.toolName}`;
		});
		return { root, tools, painted };
	}

	it("matches the second SKILL row, not expert-engineer", () => {
		const { root, tools, painted } = skillStack();
		const secondLine = required(painted[1], "second painted line");
		const hit = matchToolFromHeaderLine(root, secondLine);
		expect(hit?.tool).toBe(tools[1]);
		expect(hit?.tool).not.toBe(tools[5]);
	});

	it("painted frame click on line 1 opens tool 1 even if structural line is wrong", () => {
		const { root, tools, painted } = skillStack();
		// Deliberately wrong contentLine for structural (999) — paint must win.
		const hit = resolveToolRowClick({
			root,
			contentWidth: 80,
			contentLine: 1,
			paintedLines: painted,
			// If someone only used structural at wrong y, they'd get nothing/wrong.
		});
		expect(hit?.tool).toBe(tools[1]);
	});

	it("does not let structural-first wrong offset steal identity", () => {
		const { root, tools, painted } = skillStack();
		// Structural at line that would map to tool 5 if y walked only tools
		// but painted line at contentLine 1 is tool 1 text.
		const structuralAt5 = findExpandableToolAtContentLine(root, 120, 5);
		// Regardless of structural, resolve uses paint first:
		const hit = resolveToolRowClick({
			root,
			contentWidth: 120,
			contentLine: 1,
			paintedLine: painted[1],
			paintedLines: painted,
		});
		expect(hit?.tool).toBe(tools[1]);
		// And painted match is independent of whatever structural said for other lines
		if (structuralAt5) {
			expect(hit?.tool).not.toBe(structuralAt5.tool);
		}
	});

	it("refuses ambiguous bare SKILL.md without parent dir", () => {
		const { root } = skillStack();
		// Basename-only line would match every tool — must refuse.
		const hit = matchToolFromHeaderLine(root, "▸  SKILL.md  read");
		expect(hit).toBeUndefined();
	});

	it("each painted skill line uniquely maps to its tool", () => {
		const { root, tools, painted } = skillStack();
		for (let i = 0; i < tools.length; i++) {
			const hit = findToolFromPaintedFrame(root, painted, i);
			expect(hit?.tool).toBe(tools[i]);
		}
	});
});

describe("painted identity — repeated visible labels", () => {
	it("maps each repeated search row by painted occurrence, including failures", () => {
		const card = new ToolTraceCardComponent();
		const first = makeBashTool("search-1", "rg -n first packages", {
			text: "first.ts:1",
			isError: false,
		});
		const second = makeBashTool("search-2", "rg -n second packages", {
			text: "no matches",
			isError: true,
		});
		card.addTool(first);
		card.addTool(second);
		const root = new Container();
		root.addChild(card);

		const painted = [
			stripAnsi(first.render(120)[0] ?? ""),
			stripAnsi(second.render(120)[0] ?? ""),
		];
		expect(painted[0]).not.toBe(painted[1]);
		// Explicit failure text now distinguishes these formerly identical headers.
		expect(matchToolFromHeaderLine(root, painted[0] ?? "")?.tool).toBe(first);
		// The complete painted frame provides the missing occurrence identity.
		expect(findToolFromPaintedFrame(root, painted, 0)?.tool).toBe(first);
		expect(findToolFromPaintedFrame(root, painted, 1)?.tool).toBe(second);

		const failedHit = findToolFromPaintedFrame(root, painted, 1);
		expect(card.toggleToolExpanded(failedHit?.tool as never)).toBe(true);
		expect(stripAnsi(second.render(120).join("\n"))).toContain("no matches");
	});

	it("maps repeated reads of the same path in component order", () => {
		const card = new ToolTraceCardComponent();
		const first = makeReadTool(
			"read-1",
			"/tmp/repo/interactive-mode.ts",
			"first",
		);
		const second = makeReadTool(
			"read-2",
			"/tmp/repo/interactive-mode.ts",
			"second",
		);
		card.addTool(first);
		card.addTool(second);
		first.setExpanded(true);
		const root = new Container();
		root.addChild(card);
		const painted = [
			stripAnsi(first.render(120)[0] ?? ""),
			stripAnsi(second.render(120)[0] ?? ""),
		];

		expect(painted[0]).toMatch(/^\s*▾/);
		expect(painted[1]).toMatch(/^\s*▸/);
		expect(findToolFromPaintedFrame(root, painted, 0)?.tool).toBe(first);
		expect(findToolFromPaintedFrame(root, painted, 1)?.tool).toBe(second);
	});
});

describe("findExpandableToolAtContentLine", () => {
	it("hits the second tool header inside a trace card", () => {
		const card = new ToolTraceCardComponent();
		const a = makeReadTool("a", "a.md", "# A\nline\n");
		const b = makeReadTool("b", "b.md", "# B\nline\n");
		card.addTool(a);
		card.addTool(b);

		const root = new Container();
		root.addChild(card);

		const width = 80;
		const cardLines = card.render(width);
		let foundB: { localRow: number } | undefined;
		for (let line = 0; line < cardLines.length; line++) {
			const hit = findExpandableToolAtContentLine(root, width, line);
			if (hit?.tool === b) {
				foundB = { localRow: hit.localRow };
				if (hit.localRow === 0) break;
			}
		}
		expect(foundB).toBeDefined();
		expect(foundB?.localRow).toBe(0);
	});

	it("returns localRow > 0 for expanded body lines", () => {
		const card = new ToolTraceCardComponent();
		const tool = makeReadTool(
			"peek",
			"SOUL.md",
			"# SOUL.md\nIdentity\nSolaris\nAtoman\nMore\nLines\nHere\n",
		);
		card.addTool(tool);
		tool.setExpanded(true);
		const root = new Container();
		root.addChild(card);
		const width = 80;
		const total = card.render(width).length;
		let bodyHit = false;
		for (let line = 0; line < total; line++) {
			const hit = findExpandableToolAtContentLine(root, width, line);
			if (hit?.tool === tool && hit.localRow > 0) {
				bodyHit = true;
				break;
			}
		}
		expect(bodyHit).toBe(true);
	});
});

describe("toggleToolExpanded accordion", () => {
	it("expands one tool and collapses siblings", () => {
		const card = new ToolTraceCardComponent();
		const a = makeReadTool("a", "a.md", "# A\n");
		const b = makeReadTool("b", "b.md", "# B\n");
		card.addTool(a);
		card.addTool(b);

		expect(card.toggleToolExpanded(a)).toBe(true);
		expect(a.isExpanded()).toBe(true);
		expect(b.isExpanded()).toBe(false);

		expect(card.toggleToolExpanded(b)).toBe(true);
		expect(a.isExpanded()).toBe(false);
		expect(b.isExpanded()).toBe(true);

		expect(card.toggleToolExpanded(b)).toBe(false);
		expect(b.isExpanded()).toBe(false);
	});
});

describe("painted body inherits parent header", () => {
	it("click on peek body line resolves to the same tool as its header", () => {
		const card = new ToolTraceCardComponent();
		const a = makeReadTool("a", "/tmp/alpha/SKILL.md", "# Alpha\nline\n");
		const b = makeReadTool("b", "/tmp/beta/SKILL.md", "# Beta\nline\n");
		card.addTool(a);
		card.addTool(b);
		const root = new Container();
		root.addChild(card);

		const headerA = `▸  ${required(a.getOperationDockItem()).summary}  read`;
		const headerB = `▸  ${required(b.getOperationDockItem()).summary}  read`;
		// Real expanded shape: header, quiet blank, indented peek.
		const painted = [
			headerA,
			"",
			"   # Alpha",
			"   line",
			headerB,
			"",
			"   # Beta",
		];

		expect(findToolFromPaintedFrame(root, painted, 2)?.tool).toBe(a);
		expect(findToolFromPaintedFrame(root, painted, 3)?.tool).toBe(a);
		expect(findToolFromPaintedFrame(root, painted, 6)?.tool).toBe(b);
	});
});

describe("bottom / footer clicks must not open last tool", () => {
	it("blank line under last › returns undefined", () => {
		const card = new ToolTraceCardComponent();
		const last = makeReadTool("last", "/tmp/repo/src", "# x\n");
		// bash-like summary via path; use a second tool with distinctive path
		const findTool = makeReadTool("find", "/tmp/find-src-tests", "# find\n");
		card.addTool(last);
		card.addTool(findTool);
		const root = new Container();
		root.addChild(card);

		const h1 = `▸  ${required(last.getOperationDockItem()).summary}  read`;
		const h2 = `▸  ${required(findTool.getOperationDockItem()).summary}  read`;
		const painted = [h1, h2, "", "", "Working..."];

		// Blank under last tool
		expect(findToolFromPaintedFrame(root, painted, 2)).toBeUndefined();
		expect(findToolFromPaintedFrame(root, painted, 3)).toBeUndefined();
		// Status / footer text
		expect(findToolFromPaintedFrame(root, painted, 4)).toBeUndefined();

		// resolve with painted frame present must not structural-fallback
		expect(
			resolveToolRowClick({
				root,
				contentWidth: 80,
				contentLine: 2,
				paintedLines: painted,
			}),
		).toBeUndefined();

		// Exact last header still works
		expect(findToolFromPaintedFrame(root, painted, 1)?.tool).toBe(findTool);
	});
});

describe("accordion regression: expanded row must not steal siblings", () => {
	it("with tool 0 expanded, painted headers for tools 1–4 still map uniquely", () => {
		const card = new ToolTraceCardComponent();
		const tools = [0, 1, 2, 3, 4].map((i) =>
			makeReadTool(
				`t${i}`,
				`/Users/x/.claude/plugins/cache/skills/skill-${i}/SKILL.md`,
				`# skill-${i}\nline1\nline2\nline3\nline4\n`,
			),
		);
		for (const t of tools) card.addTool(t);
		const root = new Container();
		root.addChild(card);

		required(tools[0], "first tool").setExpanded(true);
		// Build painted frame as user sees after expand: peek body under tool 0.
		const painted: string[] = [];
		for (const t of tools) {
			const item = required(t.getOperationDockItem(), "operation dock item");
			const header = `  ▸  ${item.summary}  ${item.toolName}`;
			painted.push(header);
			if (t === tools[0]) {
				painted.push("");
				painted.push("   # skill-0");
				painted.push("   line1");
				painted.push("   line2");
			}
		}

		// Headers for tools 1–4 must open those tools, not tool 0.
		for (let i = 1; i < tools.length; i++) {
			// Find painted line index for this tool's header
			const tool = required(tools[i], `tool ${i}`);
			const item = required(tool.getOperationDockItem(), "operation dock item");
			const lineIdx = painted.findIndex(
				(l) => l.includes(item.summary) || l.includes(`skill-${i}`),
			);
			expect(lineIdx).toBeGreaterThan(0);
			const hit = findToolFromPaintedFrame(root, painted, lineIdx);
			expect(hit?.tool).toBe(tools[i]);
			expect(hit?.localRow).toBe(0);
		}
	});

	it("ghost indented body under collapsed tool does not expand via body hit policy", () => {
		// Policy lives in interactive-mode (localRow>0 && !open → ignore).
		// Here we assert painted identity: body under a header maps to that tool
		// with localRow > 0 so the click handler can refuse expand.
		const card = new ToolTraceCardComponent();
		const a = makeReadTool("a", "/tmp/a/SKILL.md", "# A\nbody\n");
		const b = makeReadTool("b", "/tmp/b/SKILL.md", "# B\nbody\n");
		card.addTool(a);
		card.addTool(b);
		const root = new Container();
		root.addChild(card);
		// a is collapsed but ghost body remains on paint (soft accordion bug)
		const painted = [
			`▸  ${required(a.getOperationDockItem()).summary}  read`,
			"   # A ghost",
			`▸  ${required(b.getOperationDockItem()).summary}  read`,
		];
		const bodyHit = findToolFromPaintedFrame(root, painted, 1);
		expect(bodyHit?.tool).toBe(a);
		expect(bodyHit?.localRow).toBeGreaterThan(0);
		// Caller must refuse expand when !a.isExpanded() && localRow > 0
		expect(a.isExpanded()).toBe(false);
	});
});

describe("cross-card accordion", () => {
	it("collapseAllExpandableToolsExcept closes tools on other cards", () => {
		const cardA = new ToolTraceCardComponent();
		const cardB = new ToolTraceCardComponent();
		const a = makeReadTool("a", "/tmp/a/SKILL.md", "# A\n");
		const b = makeReadTool("b", "/tmp/b/SKILL.md", "# B\n");
		cardA.addTool(a);
		cardB.addTool(b);
		const root = new Container();
		root.addChild(cardA);
		root.addChild(cardB);

		a.setExpanded(true);
		expect(a.isExpanded()).toBe(true);

		// Global accordion as click path does before expanding B
		collapseAllExpandableToolsExcept(root, b);
		b.setExpanded(true);

		expect(a.isExpanded()).toBe(false);
		expect(b.isExpanded()).toBe(true);
	});
});

// Codex sends a bold heading per step and nothing more.
const CODEX_THOUGHT = "**Reading Tinyfish skill**";
// A heading over reasoning the heading doesn't already say.
const REASONED_THOUGHT = [
	"Map the render paths",
	"Inspect the diff writer, which skips rows whose width changed, so the cursor drifts by one",
	"Verify cursor bookkeeping",
].join("\n");

describe("thought rows with reasoning behind them", () => {
	function thoughtStack(): {
		root: Container;
		card: ToolTraceCardComponent;
		tool: ToolExecutionComponent;
		painted: string[];
	} {
		const card = new ToolTraceCardComponent();
		card.setTraceSummary(REASONED_THOUGHT);
		const tool = makeReadTool("t", "/tmp/render/paths.md", "# Paths\nbody\n");
		card.addTool(tool);
		const root = new Container();
		root.addChild(card);
		const thought = requiredThoughtRow(card);
		const painted = [
			stripAnsi(thought.render(120)[0] ?? ""),
			stripAnsi(tool.render(120)[0] ?? ""),
		];
		return { root, card, tool, painted };
	}

	it("resolves from its painted ▸ heading", () => {
		const { root, card, painted } = thoughtStack();
		expect(painted[0]).toMatch(/^\s*▸ Mapping the render paths/);
		const hit = findToolFromPaintedFrame(root, painted, 0);
		expect(hit?.tool).toBe(card.getToolsForHitTest()[0]);
		expect(hit?.localRow).toBe(0);
		expect(hit?.card).toBe(card);
	});

	it("card toggle opens the thought row and accordions against tools", () => {
		const { card, tool } = thoughtStack();
		const thought = requiredThoughtRow(card);

		expect(card.toggleToolExpanded(thought)).toBe(true);
		expect(thought.isExpanded()).toBe(true);

		// Expanding a tool collapses the thought row (one open proof at a time).
		expect(card.toggleToolExpanded(tool)).toBe(true);
		expect(tool.isExpanded()).toBe(true);
		expect(thought.isExpanded()).toBe(false);

		// And expanding the thought row collapses the tool.
		expect(card.toggleToolExpanded(thought)).toBe(true);
		expect(tool.isExpanded()).toBe(false);
	});

	it("opens on a quiet rail of the reasoning, without a selection slab", () => {
		const { card } = thoughtStack();
		const thought = requiredThoughtRow(card);
		thought.setExpanded(true);
		const lines = thought.render(120);
		const plain = lines.map(stripAnsi);
		expect(plain[0]).toMatch(/^\s*▾ Mapping the render paths/);
		expect(plain[1]).toMatch(
			/^\s+│ {2}Inspect the diff writer, which skips rows/,
		);
		expect(lines.some((line) => line.includes("\x1b[48;"))).toBe(false);
	});

	it("cross-type global accordion covers thought rows", () => {
		const { root, card, tool } = thoughtStack();
		const thought = requiredThoughtRow(card);
		thought.setExpanded(true);
		collapseAllExpandableToolsExcept(root, tool);
		expect(thought.isExpanded()).toBe(false);
	});
});

describe("thought row: the body is what the heading doesn't already say", () => {
	function thought(summary: string): ThoughtRowComponent {
		const row = new ThoughtRowComponent(1);
		row.setContent(formatThoughtAperture(summary), summary);
		return row;
	}

	it("has nothing to open when the heading says it all", () => {
		for (const summary of [
			CODEX_THOUGHT,
			"Prioritizing architecture review skill",
			"**Clarifying search scope**\n\nAwaiting search approval",
			"Map the render paths\nInspect the diff writer\nVerify cursor bookkeeping",
		]) {
			const row = thought(summary);
			expect(row.isExpandable(), summary).toBe(false);
			row.setExpanded(true);
			expect(row.isExpanded(), summary).toBe(false);
			expect(row.render(120)).toHaveLength(1);
		}
	});

	it("strips raw '- ' list markers from the peek body", () => {
		const row = thought(
			"Map the plan\n- inspect the render engine deeply, starting where the diff writer moves the cursor\n- verify cursor math",
		);
		row.setExpanded(true);
		const joined = row.render(120).map(stripAnsi).join("\n");
		expect(joined).not.toMatch(/│\s+- /); // no markdown bullet after the rail
		expect(joined).toContain("Inspect the render engine deeply, starting");
	});

	it("keeps a genuinely fuller first line (title truncated with …)", () => {
		const long =
			"Prioritizing the architecture review skill because the distributed hazards need a careful pass";
		const row = thought(long);
		row.setExpanded(true);
		const joined = row
			.render(90)
			.map(stripAnsi)
			.join("\n")
			.replace(/[│\s]+/g, " ");
		// Fuller reasoning survives (low title coverage → not dropped).
		expect(joined).toContain("distributed hazards");
	});
});

describe("disclosure chevron flip (▸ collapsed → ▾ expanded)", () => {
	it("renders ▾ when expanded and ▸ when collapsed", () => {
		const t = makeReadTool("d", "/tmp/dir/file.md", "# F\nbody\n");
		const collapsed = t.render(80).join("\n");
		expect(collapsed).toContain("▸");
		expect(collapsed).not.toContain("▾");
		t.setExpanded(true);
		const expanded = t.render(80).join("\n");
		expect(expanded).toContain("▾");
		expect(expanded).not.toContain("❯");
	});

	it("an expanded ▾ header still resolves as a clickable header (to collapse)", () => {
		const card = new ToolTraceCardComponent();
		const tool = makeReadTool("e", "/tmp/alpha/SKILL.md", "# A\nbody\n");
		card.addTool(tool);
		tool.setExpanded(true);
		const root = new Container();
		root.addChild(card);
		// Painted expanded header uses the rotated ▾ glyph.
		const painted = [
			`▾  ${required(tool.getOperationDockItem()).summary}  read`,
		];
		expect(
			looksLikeToolHeaderLine(required(painted[0], "expanded header")),
		).toBe(true);
		const hit = findToolFromPaintedFrame(root, painted, 0);
		expect(hit?.tool).toBe(tool);
		expect(hit?.localRow).toBe(0);
	});
});

describe("Chief's prompt is never a tool row's click target", () => {
	it("a ⏵ prompt one blank row under a tool row opens nothing, even naming that tool's file", () => {
		const card = new ToolTraceCardComponent();
		const tool = makeReadTool("p", "/tmp/skills/SKILL.md", "# S\nbody\n");
		card.addTool(tool);
		const root = new Container();
		root.addChild(card);
		const header = stripAnsi(tool.render(120)[0] ?? "");
		const painted = [header, "", " ⏵ Read SKILL.md and fix the footer"];
		expect(findToolFromPaintedFrame(root, painted, 0)?.tool).toBe(tool);
		expect(findToolFromPaintedFrame(root, painted, 2)).toBeUndefined();
	});
});

describe("thought row lead: a mark only when it opens", () => {
	it("a heading alone is one quiet line in the text column: no mark, no target", () => {
		const card = new ToolTraceCardComponent();
		card.setTraceSummary(CODEX_THOUGHT);
		const tool = makeReadTool("q", "/tmp/routing/web-tool-routing.md", "# R\n");
		card.addTool(tool);
		const lines = card.render(120).map((line) => stripAnsi(line).trimEnd());
		// The thought's text starts where the tool row's text does.
		expect(lines[0]).toBe("   Reading Tinyfish skill");
		expect(lines[1]?.indexOf("Read")).toBe(lines[0]?.indexOf("Reading"));
		expect(lines[0]).not.toMatch(/[▸▾❯⬡]/);
		// Not a click target, by any path.
		expect(card.getToolsForHitTest()).toEqual([tool]);
		for (let line = 0; line < lines.length; line += 1) {
			expect(card.hitTestLocalLine(120, line)?.tool).not.toBeInstanceOf(
				ThoughtRowComponent,
			);
		}
	});

	it("with reasoning behind it, ▸ leads it closed and ▾ open", () => {
		const row = new ThoughtRowComponent(1);
		row.setContent(formatThoughtAperture(REASONED_THOUGHT), REASONED_THOUGHT);
		expect(stripAnsi(row.render(120)[0] ?? "")).toMatch(/^ ▸ Mapping/);
		row.setExpanded(true);
		const expanded = stripAnsi(row.render(120)[0] ?? "");
		expect(expanded).toMatch(/^ ▾ Mapping/);
		expect(expanded).not.toMatch(/[❯⬡]/);
	});

	it("a quiet heading under a collapsed tool row is not that row's body", () => {
		const above = new ToolTraceCardComponent();
		above.addTool(makeReadTool("a", "/tmp/one/a.md", "# A\nbody\n"));
		const below = new ToolTraceCardComponent();
		below.setTraceSummary(CODEX_THOUGHT, { mode: "phase" });
		below.addTool(makeReadTool("b", "/tmp/two/b.md", "# B\nbody\n"));
		const root = new Container();
		root.addChild(above);
		root.addChild(below);
		const painted = root.render(120);
		const quiet = painted.findIndex((line) =>
			stripAnsi(line).includes("Reading Tinyfish skill"),
		);
		// One blank row separates it from the tool row above: the reach of a peek.
		expect(stripAnsi(painted[quiet - 1] ?? "").trim()).toBe("");
		expect(looksLikeToolHeaderLine(stripAnsi(painted[quiet - 2] ?? ""))).toBe(
			true,
		);
		expect(findToolFromPaintedFrame(root, painted, quiet)).toBeUndefined();
	});
});

describe("multi-line bash command rows are clickable (single-line summary)", () => {
	function stripAnsi3(s: string): string {
		// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI strip
		return s.replace(/\x1b\[[0-9;]*m/g, "");
	}
	it("a multi-line command renders one header line and resolves on click", () => {
		const card = new ToolTraceCardComponent();
		const tool = new ToolExecutionComponent(
			"bash",
			"b1",
			{
				command:
					"set -e\ncd /Users/lesz/Developer\nif [ -e waves ]; then\n  echo hi\nfi",
			},
			{},
			undefined,
			fakeUi(),
			"/tmp",
		);
		tool.setArgsComplete();
		card.addTool(tool);
		const root = new Container();
		root.addChild(card);

		// Summary is single-line (no newline leaks into the row).
		const item = required(tool.getOperationDockItem(), "operation dock item");
		expect(item.summary).not.toMatch(/\n/);

		// The painted header line resolves back to this tool.
		const header = stripAnsi3(tool.render(120)[0] ?? "");
		expect(looksLikeToolHeaderLine(header)).toBe(true);
		const hit = findToolFromPaintedFrame(root, [header], 0);
		expect(hit?.tool).toBe(tool);
	});
});
