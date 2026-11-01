import { type Terminal, TUI, visibleWidth } from "@twin-sparrow/tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	type PlanApertureAction,
	PlanApertureComponent,
} from "../src/modes/interactive/components/plan-aperture.js";
import { initTheme, theme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("light");
});

function stripAnsi(s: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI strip
	return s.replace(/\x1b\[[0-9;]*m/g, "");
}

const PLAN = [
	"# Plan: Becoming a Structured Thinker",
	"",
	"## Opening",
	"A structured thinker turns a **vague** question into a shape that can be checked.",
	"",
	"## Represent",
	"- Name the object before the noun.",
	"- Draw the question as inputs, outputs and the operation between them.",
	"",
	"## Constraint-map",
	"- List what cannot move: time, money, the people it serves.",
	"",
	"## Phase TODO Ledger",
	"- [ ] Phase 1 — Map one live decision as constraints",
	"- [ ] Phase 2 — Write its assumptions, each with a test",
].join("\n");

function makeCard(
	body = "",
	rows = 40,
	actions: PlanApertureAction[] = [],
): PlanApertureComponent {
	const ui = {
		requestRender: () => {},
		terminal: { rows },
	} as unknown as TUI;
	const card = new PlanApertureComponent({
		ui,
		body,
		onAction: (action) => actions.push(action),
	});
	card.setFrameRows(rows);
	return card;
}

function screen(card: PlanApertureComponent, width = 120): string[] {
	return card.render(width).map((line) => stripAnsi(line).trimEnd());
}

/** The part of a row right of the margin index (the page column). */
function pageText(lines: string[]): string {
	return lines.join("\n");
}

describe("plan card · Folio layout", () => {
	it("has no box, crest, rails or scrollbar", () => {
		const out = screen(makeCard(PLAN)).join("\n");
		for (const glyph of ["┌", "┐", "└", "┘", "│", "▌", "< >", "▤"])
			expect(out).not.toContain(glyph);
	});

	it("titles the card from the plan's H1, once, and typesets the page", () => {
		const lines = screen(makeCard(PLAN));
		const out = pageText(lines);
		expect(lines.find((l) => l.trim().length > 0)).toMatch(
			/^\s*plan {2}Becoming a Structured Thinker/,
		);
		expect(out.match(/Becoming a Structured Thinker/g)).toHaveLength(1);
		expect(out).not.toContain("#");
		expect(out).not.toContain("**");
		expect(out).toContain("–  Name the object before the noun.");
		expect(out).toContain("[ ] Phase 1 — Map one live decision");
	});

	it("indexes the sections in the margin with § and counts the ledger's phases", () => {
		const out = pageText(screen(makeCard(PLAN)));
		expect(out).toMatch(/§1 {2}Opening/);
		expect(out).toMatch(/§2 {2}Represent/);
		expect(out).toMatch(/§3 {2}Constraint-map/);
		expect(out).toMatch(/☰ {3}2 phases/);
		// The header's state slot says what the plan holds.
		expect(out).toContain("3 sections · 2 phases");
	});

	it("while writing: names the pen's section, and holds the keys", () => {
		const actions: PlanApertureAction[] = [];
		const card = makeCard("", 40, actions);
		card.updateStreamingBody(
			PLAN.split("\n")
				.slice(0, 11)
				.join("\n")
				.replace(/serves\.$/, "ser"),
		);
		const out = pageText(screen(card));
		expect(out).toContain("writing §3");
		expect(out).toContain("Approval opens after successful completion.");
		expect(out).not.toContain("a approve");
		// The ledger heading has not been written yet.
		expect(out).not.toContain("phases");

		card.handleInput("a");
		expect(actions).toEqual([]);
		expect(pageText(screen(card))).toContain(
			"still writing · approve when the page is whole",
		);
	});

	it("does not index a heading that is still being written", () => {
		const card = makeCard();
		card.updateStreamingBody("# Plan: X\n\n## Opening\nText.\n\n## Repr");
		const out = pageText(screen(card));
		expect(out).toMatch(/§1 {2}Opening/);
		expect(out).not.toMatch(/§2/);
		expect(out).toContain("writing §1");
	});

	it("once whole: the keys arrive and the margin lights the sections in view", () => {
		const card = makeCard();
		card.updateStreamingBody(PLAN);
		card.setBody(PLAN);
		const out = pageText(screen(card));
		expect(out).toMatch(/a approve {3}e edit {3}s revise {3}c comment/);
		expect(out).not.toContain("approval opens");
	});

	it("keeps legacy status words but drops their glyphs", () => {
		const card = makeCard(PLAN);
		card.setStatus("✎  still writing · revise when plan finishes");
		const out = pageText(screen(card));
		expect(out).toContain("still writing · revise when plan finishes");
		expect(out).not.toContain("✎");
	});

	it("steps the margin aside on a narrow terminal and keeps the keys whole", () => {
		const lines = screen(makeCard(PLAN, 24), 60);
		const out = pageText(lines);
		expect(out).not.toMatch(/§1/);
		expect(out).toContain("Opening");
		expect(out).toMatch(/a approve {3}e edit {3}s revise {3}c comment/);
	});

	it("still edits raw markdown and saves it", () => {
		const actions: PlanApertureAction[] = [];
		const card = makeCard(PLAN, 40, actions);
		card.handleInput("e");
		const editing = pageText(screen(card));
		expect(editing).toContain("# Plan: Becoming a Structured Thinker");
		expect(editing).toContain("editing · L1:1");
		card.handleInput("X");
		card.handleInput("\r");
		expect(actions).toEqual(["edit_save"]);
		expect(card.getBody().startsWith("X# Plan")).toBe(true);
	});

	it("comments in the card", () => {
		const actions: PlanApertureAction[] = [];
		const card = makeCard(PLAN, 40, actions);
		card.handleInput("c");
		card.handleInput("o");
		card.handleInput("k");
		expect(pageText(screen(card))).toContain("› ok");
		card.handleInput("\r");
		expect(actions).toEqual(["comment_submit"]);
		expect(pageText(screen(card))).toContain("comment noted · ok");
	});

	it.each([
		[40, 16],
		[60, 20],
		[80, 24],
		[120, 40],
		[190, 50],
	])("fills exactly %i×%i and never exceeds the width", (width, rows) => {
		const card = makeCard(PLAN, rows);
		for (const render of [
			() => card.render(width),
			() => {
				card.updateStreamingBody(`${PLAN}\n- ${"long ".repeat(80)}`);
				return card.render(width);
			},
		]) {
			const lines = render();
			expect(lines).toHaveLength(rows);
			for (const line of lines)
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
	});
});

describe("plan card · wet ink", () => {
	const saved = { COLORTERM: process.env.COLORTERM, TERM: process.env.TERM };
	function useColour(mode: "truecolor" | "256color"): void {
		if (mode === "truecolor") {
			process.env.COLORTERM = "truecolor";
		} else {
			delete process.env.COLORTERM;
			process.env.TERM = "dumb";
		}
		initTheme("light");
	}
	afterEach(() => {
		process.env.COLORTERM = saved.COLORTERM;
		process.env.TERM = saved.TERM;
		if (saved.COLORTERM === undefined) delete process.env.COLORTERM;
		if (saved.TERM === undefined) delete process.env.TERM;
		initTheme("light");
		vi.useRealTimers();
	});

	function clocked(rows = 30) {
		let t = 0;
		const renders = { count: 0 };
		const ui = {
			requestRender: () => {
				renders.count += 1;
			},
			terminal: { rows },
		} as unknown as TUI;
		const card = new PlanApertureComponent({
			ui,
			body: "",
			onAction: () => {},
			now: () => t,
		});
		card.setFrameRows(rows);
		return {
			card,
			renders,
			at(ms: number) {
				t = ms;
			},
		};
	}

	/** The RGB painted directly before `text` on the rendered frame. */
	function inkOf(card: PlanApertureComponent, text: string): number[] {
		const raw = card.render(120).join("\n");
		const at = raw.indexOf(text);
		expect(at).toBeGreaterThan(0);
		// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI parse
		const truecolor = /\x1b\[38;2;(\d+);(\d+);(\d+)m/g;
		const last = [...raw.slice(0, at).matchAll(truecolor)].at(-1);
		expect(last).toBeDefined();
		return [Number(last?.[1]), Number(last?.[2]), Number(last?.[3])];
	}

	function themeRgb(token: "text" | "muted" | "dim"): number[] {
		const m = theme.getFgAnsi(token).match(/38;2;(\d+);(\d+);(\d+)/);
		return [Number(m?.[1]), Number(m?.[2]), Number(m?.[3])];
	}

	const luma = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

	it("draws the line being written wet, paler than dim, and whole lines in their ink", () => {
		useColour("truecolor");
		const { card, at } = clocked();
		at(0);
		card.updateStreamingBody("# Plan: X\n\n## Opening\nFirst line.\nSecond li");
		at(1000);
		const wet = inkOf(card, "Second li");
		expect(luma(wet)).toBeGreaterThan(luma(themeRgb("dim")));
		expect(inkOf(card, "First line.")).toEqual(themeRgb("muted"));
		expect(card.render(120).join("\n")).not.toContain("▍");
	});

	it("dries a finished line in four steps over 320 ms, from the moment the next begins", () => {
		useColour("truecolor");
		const { card, at } = clocked();
		at(0);
		card.updateStreamingBody("# Plan: X\n\nFirst line.");
		const wet = inkOf(card, "First line.");
		at(500);
		card.updateStreamingBody("# Plan: X\n\nFirst line.\nSecond");
		expect(inkOf(card, "First line.")).toEqual(wet);
		at(660);
		const midway = inkOf(card, "First line.");
		expect(midway).not.toEqual(wet);
		expect(midway).not.toEqual(themeRgb("muted"));
		at(820);
		expect(inkOf(card, "First line.")).toEqual(themeRgb("muted"));
		// The new line is the wet one now.
		expect(inkOf(card, "Second")).toEqual(wet);
	});

	it("arrives dry when opened whole", () => {
		useColour("truecolor");
		const { card, at } = clocked();
		at(0);
		card.setBody("# Plan: X\n\n## Opening\nFirst line.");
		expect(inkOf(card, "First line.")).toEqual(themeRgb("muted"));
	});

	it("names a pause: waiting after 1.5 s without text, writing again when it resumes", () => {
		useColour("truecolor");
		const { card, at } = clocked();
		at(0);
		card.updateStreamingBody("# Plan: X\n\n## Opening\nFirst li");
		const state = () => stripAnsi(card.render(120).join("\n"));
		at(1400);
		expect(state()).toContain("writing §1");
		at(1600);
		expect(state()).toContain("waiting §1");
		card.updateStreamingBody("# Plan: X\n\n## Opening\nFirst line");
		expect(state()).toContain("writing §1");
	});

	it("falls back to the caret where wet ink can't be shown", () => {
		useColour("256color");
		const { card, at } = clocked();
		at(0);
		card.updateStreamingBody("# Plan: X\n\n## Opening\nFirst line.\nSecond li");
		expect(stripAnsi(card.render(120).join("\n"))).toContain("Second li▍");
		card.setBody("# Plan: X\n\n## Opening\nFirst line.\nSecond line.");
		expect(stripAnsi(card.render(120).join("\n"))).not.toContain("▍");
	});

	it("renders only while ink dries or the state can change, then lets the timer go", () => {
		useColour("truecolor");
		vi.useFakeTimers();
		const ui = {
			requestRender: () => {
				renders += 1;
			},
			terminal: { rows: 30 },
		} as unknown as TUI;
		let renders = 0;
		const card = new PlanApertureComponent({
			ui,
			body: "",
			onAction: () => {},
			now: () => Date.now(),
		});
		card.updateStreamingBody("# Plan: X\n\nFirst line.\nSecond");
		vi.advanceTimersByTime(400);
		expect(renders).toBeGreaterThan(0);
		card.setBody("# Plan: X\n\nFirst line.\nSecond line.");
		vi.advanceTimersByTime(1000);
		const settled = renders;
		vi.advanceTimersByTime(2000);
		expect(renders).toBe(settled);
		card.dispose();
	});
});

describe("plan card · margin navigation", () => {
	const LONG_PLAN = [
		"# Plan: Navigation",
		"",
		...["First", "Second", "Third", "Fourth"].flatMap((name) => [
			`## ${name} section`,
			...Array.from({ length: 12 }, (_, i) => `- ${name} step ${i + 1}.`),
			"",
		]),
	].join("\n");

	/**
	 * The page column's top row: two rows below the header, right of the
	 * margin (where the first heading sits on the opening render at 120 cols).
	 */
	function pageTop(lines: string[]): string {
		const header = lines.findIndex((l) => l.includes("plan  Navigation"));
		const opening = screen(makeCard(LONG_PLAN, 24))[header + 2] ?? "";
		const pageCol = opening.lastIndexOf("First section");
		return (lines[header + 2] ?? "").slice(pageCol);
	}

	/** 1-based terminal cell of `text` on the rendered frame. */
	function cellOf(lines: string[], text: string): { col: number; row: number } {
		const row = lines.findIndex((l) => l.includes(text));
		expect(row).toBeGreaterThanOrEqual(0);
		return { col: (lines[row] ?? "").indexOf(text) + 1, row: row + 1 };
	}

	it("a click on a § entry brings that section's heading to the top of the page", () => {
		const card = makeCard(LONG_PLAN, 24);
		const before = screen(card);
		expect(pageTop(before)).toContain("First section");
		const at = cellOf(before, "§3");
		card.handleInput(`\x1b[<0;${at.col + 6};${at.row}M`);
		const after = screen(card);
		expect(pageTop(after)).toContain("Third section");
		// Once whole, the margin lights what is now in view.
		expect(after.join("\n")).toMatch(/§3 {2}Third section/);
	});

	it("a click on the page itself does nothing", () => {
		const card = makeCard(LONG_PLAN, 24);
		const before = screen(card);
		const at = cellOf(before, "First step 2.");
		card.handleInput(`\x1b[<0;${at.col};${at.row}M`);
		expect(pageTop(screen(card))).toBe(pageTop(before));
	});

	it("number keys open §1–§9, and the footer names them", () => {
		const card = makeCard(LONG_PLAN, 24);
		expect(screen(card).join("\n")).toContain(
			"1–4 section · ↑↓ scroll · q close",
		);
		card.handleInput("2");
		expect(pageTop(screen(card))).toContain("Second section");
		card.handleInput("9");
		expect(pageTop(screen(card))).toContain("Second section");
	});

	it("paints the entry under the pointer in ink, and lets it go when the pointer leaves", () => {
		const card = makeCard(LONG_PLAN, 24);
		const at = cellOf(screen(card), "§4");
		const ink = theme.getFgAnsi("text");
		card.handleInput(`\x1b[<35;${at.col};${at.row}M`);
		expect(card.render(120).join("\n")).toContain(`${ink}§4`);
		card.handleInput(`\x1b[<35;1;1M`);
		expect(card.render(120).join("\n")).not.toContain(`${ink}§4`);
	});

	it("through the real TUI: the wheel scrolls the page and a click reaches the margin", () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
		const term = {
			start() {},
			stop() {},
			async drainInput() {},
			write() {},
			columns: 120,
			rows: 24,
			kittyProtocolActive: false,
			moveBy() {},
			hideCursor() {},
			showCursor() {},
			clearLine() {},
			clearFromCursor() {},
			clearScreen() {},
			setTitle() {},
			setMouseMotionReporting() {},
		} as unknown as Terminal;
		const ui = new TUI(term, false);
		const card = new PlanApertureComponent({
			ui,
			body: LONG_PLAN,
			onAction: () => {},
		});
		card.setFrameRows(24);
		ui.showOverlay(card, {
			width: "100%",
			maxHeight: "100%",
			anchor: "top-left",
			row: 0,
			col: 0,
			margin: 0,
			exclusive: true,
		});
		const send = (data: string) =>
			(ui as unknown as { handleInput(input: string): void }).handleInput(data);
		const top = () => pageTop(screen(card));
		expect(top()).toContain("First section");
		send("\x1b[<65;60;10M");
		send("\x1b[<65;60;10M");
		expect(top()).not.toContain("First section");
		const at = cellOf(screen(card), "§3");
		send(`\x1b[<0;${at.col};${at.row}M`);
		expect(top()).toContain("Third section");
		// The last section can't reach the top: the page stops at its end.
		const last = cellOf(screen(card), "§4");
		send(`\x1b[<0;${last.col};${last.row}M`);
		expect(screen(card).join("\n")).toContain("Fourth step 12.");
		vi.unstubAllEnvs();
		ui.stop();
	});
});

describe("plan card · typesetting", () => {
	const ITALIC = "\x1b[3m";
	const BOLD = "\x1b[1m";
	const STRIKE = "\x1b[9m";

	function page(body: string, width = 120, rows = 60) {
		const card = makeCard(body, rows);
		const raw = card.render(width);
		return {
			raw: raw.join("\n"),
			lines: raw.map((l) => stripAnsi(l).trimEnd()),
		};
	}

	it("renders emphasis as terminal styles, without its marks", () => {
		const { raw, lines } = page(
			[
				"# Plan: X",
				"",
				"- Keep this map *visible and revisable* now.",
				"- **What you're building:** a map.",
				"- ***Both*** and _underscored_ and ~~struck~~.",
			].join("\n"),
		);
		const out = lines.join("\n");
		expect(out).toContain("Keep this map visible and revisable now.");
		expect(out).toContain("What you're building: a map.");
		expect(out).toContain("Both and underscored and struck.");
		expect(out).not.toMatch(/[*~]|_underscored_/);
		expect(raw).toContain(`${ITALIC}visible and revisable`);
		expect(raw).toContain(`${BOLD}What you're building:`);
		expect(raw).toContain(`${ITALIC}underscored`);
		expect(raw).toContain(`${STRIKE}struck`);
	});

	it("leaves code, escapes, globs, arithmetic and snake_case literal", () => {
		const out = page(
			[
				"# Plan: X",
				"",
				"- Run `npm run *build*` on *.ts files, 2 * 3 * 4 times.",
				"- Keep snake_case_names and \\*literal stars\\*.",
				"- See [the docs](https://example.com) and ![a chart](c.png).",
			].join("\n"),
		).lines.join("\n");
		expect(out).toContain(
			"Run npm run *build* on *.ts files, 2 * 3 * 4 times.",
		);
		expect(out).toContain("Keep snake_case_names and *literal stars*.");
		expect(out).toContain("See the docs and a chart.");
	});

	it("keeps a style that crosses a wrap on both rows, closed at each row's end", () => {
		const { raw } = page(
			`# Plan: X\n\n- *${"emphasised words ".repeat(12).trim()}* done.`,
			80,
		);
		const rows = raw
			.split("\n")
			.filter((line) => stripAnsi(line).includes("emphasised"));
		expect(rows.length).toBeGreaterThan(1);
		for (const row of rows) {
			expect(row).toContain(ITALIC);
			expect(row.lastIndexOf("\x1b[23m")).toBeGreaterThan(
				row.lastIndexOf(ITALIC),
			);
		}
	});

	it("turns blank lines and rules into one breath, and gives every heading one", () => {
		const lines = page(
			[
				"# Plan: X",
				"",
				"Intro line.",
				"",
				"---",
				"",
				"",
				"## First",
				"First body.",
				"## Second",
				"Second body.",
				"",
				"---",
				"",
			].join("\n"),
			// Narrow: no margin, so each line is the page's own.
			60,
		).lines;
		const at = (text: string) => lines.findIndex((l) => l.includes(text));
		// One breath where the source had blank, rule, blank, blank.
		expect(at("First") - at("Intro line.")).toBe(2);
		// A heading straight after prose still gets its breath.
		expect(at("Second") - at("First body.")).toBe(2);
		// No trailing breath after the last line.
		expect((lines[at("Second body.") + 1] ?? "").trim()).toBe("");
	});

	it("keeps a code block's own blank lines", () => {
		const lines = page(
			["# Plan: X", "", "```", "step one", "", "step two", "```"].join("\n"),
		).lines;
		const one = lines.findIndex((l) => l.includes("step one"));
		const two = lines.findIndex((l) => l.includes("step two"));
		expect(two - one).toBe(2);
	});

	it("says a section's number once in the margin when the heading carries it", () => {
		const out = page(
			[
				"# Plan: Critical Thinking in the Age of AI",
				"",
				"## Phase 1: Establish Your Verification Boundary",
				"- a",
				"## Phase 2 — Read Evidence Chains",
				"- b",
				"## 3. Test for Mechanism",
				"- c",
				"## Verification & Next Steps",
				"- d",
			].join("\n"),
		).lines.join("\n");
		expect(out).toMatch(/§1 {2}Establish Your/);
		expect(out).toMatch(/§2 {2}Read Evidence Chains/);
		expect(out).toMatch(/§3 {2}Test for Mechanism/);
		expect(out).toMatch(/§4 {2}Verification & Next/);
		// The page keeps the plan's own words.
		expect(out).toContain("Phase 1: Establish Your Verification Boundary");
	});

	it("keeps a heading's own number when it differs from its §", () => {
		const out = page(
			[
				"# Plan: X",
				"",
				"## Context",
				"- a",
				"## Phase 1: Setup",
				"- b",
				"## Phase 2: Build",
				"- c",
			].join("\n"),
		).lines.join("\n");
		expect(out).toMatch(/§1 {2}Context/);
		expect(out).toMatch(/§2 {2}Phase 1: Setup/);
		expect(out).toMatch(/§3 {2}Phase 2: Build/);
	});

	it("numbers 'Phase N' sections even when the plan also has a phase ledger", () => {
		const out = page(
			[
				"# Plan: X",
				"",
				"## Phase 1: Setup",
				"- a",
				"## Phase 2: Build",
				"- b",
				"## Phase TODO Ledger",
				"- [ ] Phase 1 — Setup",
				"- [ ] Phase 2 — Build",
			].join("\n"),
		).lines.join("\n");
		expect(out).toMatch(/§1 {2}Setup/);
		expect(out).toMatch(/§2 {2}Build/);
		expect(out).toMatch(/☰ {3}2 phases/);
		expect(out).toContain("2 sections · 2 phases");
	});

	it("a jump lands on the heading, not on the breath above it", () => {
		const body = [
			"# Plan: X",
			"",
			...["One", "Two", "Three"].flatMap((name) => [
				`## ${name}`,
				...Array.from({ length: 15 }, (_, i) => `- ${name} item ${i + 1}.`),
			]),
		].join("\n");
		const card = makeCard(body, 24);
		card.render(120);
		card.handleInput("2");
		const lines = screen(card);
		const header = lines.findIndex((l) => l.includes("plan  X"));
		expect(lines[header + 2]).toMatch(/Two$/);
	});
});

describe("plan card · mouse reporting", () => {
	it("asks the terminal for mouse reports on open and again on input, at most once a second", () => {
		let t = 0;
		let asks = 0;
		const ui = {
			requestRender: () => {},
			reassertMouseReporting: () => {
				asks += 1;
			},
			terminal: { rows: 24 },
		} as unknown as TUI;
		const card = new PlanApertureComponent({
			ui,
			body: "# Plan: X\n\n## One\n- a\n## Two\n- b",
			onAction: () => {},
			now: () => t,
		});
		// A host can switch reporting off behind the TUI's back; opening re-asks.
		expect(asks).toBe(1);
		t = 400;
		card.handleInput("j");
		expect(asks).toBe(1);
		t = 1500;
		card.handleInput("j");
		expect(asks).toBe(2);
	});
});

describe("plan card · mouse reporting when the plan becomes whole", () => {
	it("asks again the moment the plan becomes whole, not throttled behind the last ask", () => {
		let t = 0;
		let asks = 0;
		const ui = {
			requestRender: () => {},
			reassertMouseReporting: () => {
				asks += 1;
			},
			terminal: { rows: 24 },
		} as unknown as TUI;
		const card = new PlanApertureComponent({
			ui,
			body: "",
			onAction: () => {},
			now: () => t,
		});
		expect(asks).toBe(1);
		card.updateStreamingBody("# Plan: X\n\n## One\n- a");
		t = 300;
		card.setBody("# Plan: X\n\n## One\n- a\n## Two\n- b");
		expect(asks).toBe(2);
		card.dispose();
	});
});
