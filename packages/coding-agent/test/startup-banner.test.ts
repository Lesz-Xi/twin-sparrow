import { visibleWidth } from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { describe, expect, it } from "vitest";
import { formatSessionDate } from "../src/modes/interactive/components/session-selector.js";
import {
	greetingForHour,
	quoteForDay,
	THRESHOLD_QUOTES,
} from "../src/modes/interactive/components/threshold-content.js";
import {
	foregroundToBackground,
	renderThresholdSparrow,
	SPARROW_HEIGHT,
	SPARROW_WIDTH,
} from "../src/modes/interactive/components/threshold-sparrow.js";
import {
	StartupBannerComponent,
	type StartupBannerOptions,
} from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const ESC = String.fromCharCode(27);
const EVENING = new Date(2026, 9, 30, 20, 15);

function banner(overrides: Partial<StartupBannerOptions> = {}) {
	return new StartupBannerComponent({
		cwd: "/tmp/Twin-Sparrow",
		version: "4.12",
		now: () => EVENING,
		...overrides,
	});
}

describe("startup banner (threshold)", () => {
	it("greets, quotes with attribution, and shows version and cwd without images", () => {
		initTheme("light");
		const rawOutput = banner().render(160).join("\n");
		const output = stripAnsi(rawOutput);

		expect(output).toContain("Good evening, Chief.");
		expect(output).toContain('"Good explanations are hard to vary."');
		expect(output).toContain("— David Deutsch");
		expect(output).toContain("4.12");
		expect(output).toContain("/tmp/Twin-Sparrow");
		expect(rawOutput).not.toContain(`${ESC}]1337;File=`);
		expect(rawOutput).not.toContain(`${ESC}_G`);
		expect(output).not.toContain("[Image:");
	});

	it("sits top left: the mark at the band inset, three identity lines beside it", () => {
		initTheme("light");
		const lines = banner({
			identity: () => "Claude Opus 5.5 with high effort",
		})
			.render(120)
			.map((line) => stripAnsi(line));
		const textCol = 2 + SPARROW_WIDTH + 2;
		const head = lines.slice(1, 1 + SPARROW_HEIGHT);
		expect(head[0]?.indexOf("Twin-Sparrow 4.12")).toBe(textCol);
		expect(head[1]?.indexOf("Claude Opus 5.5 with high effort")).toBe(textCol);
		expect(head[2]?.indexOf("/tmp/Twin-Sparrow")).toBe(textCol);
		for (const row of head) {
			expect(row.startsWith("  ")).toBe(true);
			expect(row.slice(2, 2 + SPARROW_WIDTH)).toMatch(/^[ ▀▄█]+$/);
		}
		// No rule under the head: the mark and the lines are the whole header.
		expect(lines.join("\n")).not.toContain("─");
	});

	it("lets the greeting breathe: four quiet rows above it and above the threads", () => {
		initTheme("light");
		// As in the app: the model line fills the mark's third row.
		const component = banner({
			identity: () => "Claude Opus 5.5 with high effort",
		});
		component.setRecentArcs([
			{ title: "Start-screen redesign", modified: EVENING },
		]);
		const lines = component.render(120).map((line) => stripAnsi(line));
		const cwd = lines.findIndex((line) => line.includes("/tmp/Twin-Sparrow"));
		const greeting = lines.findIndex((line) => line.includes("Good evening"));
		const author = lines.findIndex((line) => line.includes("— David Deutsch"));
		const thread = lines.findIndex((line) => line.includes("Start-screen"));
		expect(greeting - cwd - 1).toBe(4);
		expect(thread - author - 1).toBe(4);
		for (const row of [
			...lines.slice(cwd + 1, greeting),
			...lines.slice(author + 1, thread),
		])
			expect(row.trim()).toBe("");
	});

	it("drops the mark on a narrow terminal and keeps the lines", () => {
		initTheme("light");
		const lines = banner()
			.render(24)
			.map((line) => stripAnsi(line));
		expect(lines[1]?.trim()).toBe("Twin-Sparrow 4.12");
		expect(lines.join("\n")).not.toMatch(/[▀▄█]/);
	});

	it("drops the old splash: no tips, no session tree, no user@host", () => {
		initTheme("light");
		const output = stripAnsi(banner().render(160).join("\n"));
		for (const gone of ["GET STARTED", "SESSION", "@Twin-Sparrow", "wake-up"])
			expect(output).not.toContain(gone);
	});

	it("shows no arc rows until the session store supplies them", () => {
		initTheme("light");
		const component = banner();
		const before = stripAnsi(component.render(160).join("\n"));
		expect(before).not.toContain(" ago");

		component.setRecentArcs([
			{
				title: "Start-screen redesign",
				modified: new Date(EVENING.getTime() - 7 * 60_000),
			},
			{
				title: "Damasio · somatic markers",
				modified: new Date(EVENING.getTime() - 2 * 86_400_000),
			},
			{
				title: "Firecrawl routing policy",
				modified: new Date(EVENING.getTime() - 5 * 86_400_000),
			},
			{
				title: "A fourth arc",
				modified: new Date(EVENING.getTime() - 6 * 86_400_000),
			},
			{
				title: "A fifth arc",
				modified: new Date(EVENING.getTime() - 6 * 86_400_000),
			},
			{
				title: "A sixth arc",
				modified: new Date(EVENING.getTime() - 6 * 86_400_000),
			},
			{ title: "   ", modified: EVENING },
		]);
		const after = stripAnsi(component.render(160).join("\n"));
		expect(after).toContain("Start-screen redesign 7m ago");
		expect(after).toContain("Damasio · somatic markers 2d ago");
		expect(after).toContain("Firecrawl routing policy 5d ago");
		expect(after).toContain("A fourth arc");
		expect(after).toContain("A fifth arc");
		// Five threads at most.
		expect(after).not.toContain("A sixth arc");
	});

	it.each([20, 40, 80, 160])("never exceeds %i columns", (width) => {
		initTheme("light");
		const component = banner({
			cwd: "/a/very/long/path/that/keeps/going/to/Twin-Sparrow",
		});
		component.setRecentArcs([{ title: "x".repeat(300), modified: EVENING }]);
		for (const line of component.render(width))
			expect(visibleWidth(line)).toBeLessThanOrEqual(width);
	});
});

describe("threshold content", () => {
	it("greets by local hour", () => {
		expect(greetingForHour(6)).toBe("Good morning");
		expect(greetingForHour(13)).toBe("Good afternoon");
		expect(greetingForHour(20)).toBe("Good evening");
		expect(greetingForHour(2)).toBe("Good evening");
	});

	it("keeps every quote attributed and stable within a day", () => {
		expect(THRESHOLD_QUOTES.length).toBeGreaterThan(0);
		for (const quote of THRESHOLD_QUOTES) {
			expect(quote.text.trim()).not.toBe("");
			expect(quote.author.trim()).not.toBe("");
		}
		const morning = new Date(2026, 9, 30, 6);
		const night = new Date(2026, 9, 30, 23);
		expect(quoteForDay(morning)).toBe(quoteForDay(night));
		const two = [
			{ text: "a", author: "A" },
			{ text: "b", author: "B" },
		];
		expect(quoteForDay(morning, two)).not.toBe(
			quoteForDay(new Date(2026, 9, 31, 6), two),
		);
	});

	it("dates threads with the same helper as /resume, and says just now", () => {
		const now = new Date(2026, 9, 30, 12);
		const ago = (ms: number) =>
			formatSessionDate(new Date(now.getTime() - ms), now);
		expect(ago(10_000)).toBe("now");
		expect(ago(-60_000)).toBe("now");
		expect(ago(7 * 60_000)).toBe("7m");
		expect(ago(3 * 3_600_000)).toBe("3h");
		expect(ago(2 * 86_400_000)).toBe("2d");
		expect(ago(400 * 86_400_000)).toBe("1y");
		initTheme("light");
		const component = new StartupBannerComponent({
			cwd: "/tmp",
			version: "4.12",
			now: () => now,
		});
		component.setRecentArcs([{ title: "Fresh", modified: now }]);
		const text = stripAnsi(component.render(100).join("\n"));
		expect(text).toContain("Fresh just now");
		expect(text).not.toContain("now ago");
	});

	it("draws the sparrow as text in a fixed box", () => {
		initTheme("light");
		const rows = renderThresholdSparrow();
		expect(rows).toHaveLength(SPARROW_HEIGHT);
		for (const row of rows) {
			expect(visibleWidth(row)).toBe(SPARROW_WIDTH);
			expect(stripAnsi(row)).toMatch(/^[ ▀▄█]+$/);
		}
		expect(foregroundToBackground("\x1b[38;2;1;2;3m")).toBe("\x1b[48;2;1;2;3m");
		expect(foregroundToBackground("\x1b[38;5;42m")).toBe("\x1b[48;5;42m");
	});
});
