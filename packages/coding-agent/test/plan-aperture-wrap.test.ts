import { visibleWidth } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { PlanApertureComponent } from "../src/modes/interactive/components/plan-aperture.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";
import type { TUI } from "@twin-sparrow/tui";

beforeAll(() => {
	initTheme("dark", true);
});

function fakeUi(rows = 40): TUI {
	return {
		requestRender: () => {},
		requestFullRedrawPreservingViewport: () => {},
		terminal: { rows },
	} as unknown as TUI;
}

function stripAnsi(s: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI strip
	return s.replace(/\x1b\[[0-9;]*m/g, "");
}

function makeCard(body = ""): PlanApertureComponent {
	return new PlanApertureComponent({
		ui: fakeUi(),
		body,
		onAction: () => {},
	});
}

// One long streaming paragraph — a single logical line. Before wrapping, this
// rendered as ONE ellipsized row and the card looked frozen while text
// streamed invisibly past the "…" (the "stuck on one sentence" symptom).
const LONG_PARAGRAPH =
	"I'll turn this into one coherent visual system rather than stacking effects: " +
	"the centered amber star core, clean deep-space atmosphere, realistic wave " +
	"materials, and a localized metallic hover response that reads as attention " +
	"changing the water rather than an overlay pasted on top of the TERMINUS scene.";

const PHASED_PLAN = [
	"Rebuild the night sky as one coherent system.",
	"",
	"### 1. Remove the noise pass",
	"Strip the grain post-process.",
	"",
	"### 2. Star field",
	"Realistic distribution with an amber core.",
	"",
	"### 3. Metallic hover",
	"Localized specular response.",
].join("\n");

describe("plan aperture live-write wrapping", () => {
	it("wraps a long streaming paragraph into visible flowing rows (not one ellipsized line)", () => {
		const card = makeCard();
		card.updateStreamingBody(LONG_PARAGRAPH);
		const out = stripAnsi(card.render(120).join("\n"));
		// Words from the middle and END of the paragraph are visible — before
		// the wrap they lived past the ellipsis of a single clipped row.
		expect(out).toContain("metallic hover");
		expect(out).toContain("TERMINUS");
	});

	it("streaming growth stays visible (follow-tail reaches the newest text)", () => {
		const card = makeCard();
		let body = LONG_PARAGRAPH;
		card.updateStreamingBody(body);
		for (let i = 0; i < 30; i++) {
			body += `\nStep line ${i} — additional plan detail being written live.`;
			card.updateStreamingBody(body);
		}
		const out = stripAnsi(card.render(120).join("\n"));
		expect(out).toContain("Step line 29"); // the newest text, not the intro
	});

	it("never emits a line wider than the frame", () => {
		for (const width of [80, 120, 190]) {
			const card = makeCard();
			card.updateStreamingBody(`${LONG_PARAGRAPH}\n${PHASED_PLAN}`);
			for (const line of card.render(width)) {
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
			}
		}
	});

	it("wrapped rows survive write completion (setBody keeps flowing text)", () => {
		const card = makeCard();
		card.updateStreamingBody(LONG_PARAGRAPH);
		card.setBody(LONG_PARAGRAPH);
		const out = stripAnsi(card.render(120).join("\n"));
		expect(out).toContain("TERMINUS");
	});
});

describe("plan aperture footer hierarchy", () => {
	it("one breath between phase register and letter commands", () => {
		const card = makeCard();
		card.setBody(PHASED_PLAN);
		const lines = card.render(120).map(stripAnsi);
		const actionsIdx = lines.findIndex((l) => l.includes("a approve"));
		expect(actionsIdx).toBeGreaterThan(0);
		// The row above the letter commands is blank card space (ma), and the
		// row above THAT is the last phase entry — phases and commands are
		// separate registers, not a cram.
		const above = lines[actionsIdx - 1] ?? "";
		expect(above.replace(/[│]/g, "").trim()).toBe("");
		const phaseRow = lines[actionsIdx - 2] ?? "";
		expect(phaseRow).toMatch(/Metallic hover|\+\d+/);
	});

	it("status line keeps its own breath below the letter commands", () => {
		const card = makeCard();
		card.setBody(PHASED_PLAN);
		const lines = card.render(120).map(stripAnsi);
		const actionsIdx = lines.findIndex((l) => l.includes("a approve"));
		const below = lines[actionsIdx + 1] ?? "";
		expect(below.replace(/[│]/g, "").trim()).toBe("");
		expect(lines[actionsIdx + 2] ?? "").toContain("waiting");
	});
});
