import { visibleWidth } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { formatThoughtAperture } from "../src/modes/interactive/components/thought-aperture.js";
import { ThoughtRowComponent } from "../src/modes/interactive/components/thought-row.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

// A monologue that compresses into a title + three branches joined by " · " —
// the shape that crashed the TUI (the branches overran a 104-col terminal). The engine render guard throws when any painted
// line's visibleWidth exceeds the terminal width; this asserts the invariant it
// enforces directly at the component, so the crash cannot recur.
const VERBOSE_THINKING = [
	"Planning the shader and interaction simplifications for the ocean view",
	"- Planning a full star field color and brightness update pass",
	"- Implementing a reduced-motion uniform and guarding the WebGL context",
	"- Rebuilding the sky and water material with a centered amber nucleus",
	"- Wiring the metallic pointer hover field across the wave surface",
].join("\n");

function assertWithinWidth(lines: string[], width: number): void {
	for (const line of lines) {
		expect(visibleWidth(line)).toBeLessThanOrEqual(width);
	}
}

describe("ThoughtRowComponent width invariant", () => {
	// Computed inside tests — formatThoughtAperture reads the theme, which
	// beforeAll initializes after describe collection.
	it("gives verbose thinking a heading wider than 104 columns, with more to open", () => {
		// Guard the fixture: if compression ever shortens the heading, or the
		// row stops opening, the tests below would pass vacuously.
		const heading = formatThoughtAperture(VERBOSE_THINKING);
		expect(heading.split(" · ").length).toBeGreaterThanOrEqual(3);
		expect(visibleWidth(heading)).toBeGreaterThan(104);
		const row = new ThoughtRowComponent();
		row.setContent(heading, VERBOSE_THINKING);
		expect(row.isExpandable()).toBe(true);
	});

	it("expanded detail shows cleaned reasoning sentences without a full-width fill", () => {
		const detail = [
			"Keeping the reading position stable",
			"- Objective: keep Chief's reading position stable",
			"- Inspect tui.ts and interactive-mode.ts",
			"- Next separate reading from follow-tail",
			"- **Bold emphasis renders clean**",
		].join("\n");
		const row = new ThoughtRowComponent();
		row.setContent(formatThoughtAperture(detail), detail);
		row.setExpanded(true);
		const rendered = row.render(80).join("\n");
		const plain = stripAnsiForHitTest(rendered);
		expect(plain).toContain("keep Chief's reading position stable");
		expect(plain).toContain("tui.ts and interactive-mode.ts");
		expect(plain).toContain("Bold emphasis renders clean");
		expect(plain).not.toContain("**");
		// No synthetic form labels — the sentence carries the structure.
		expect(plain).not.toContain("Context");
		expect(plain).not.toContain("Detail");
		expect(rendered).not.toContain("\u001b[48;2;");
	});

	for (const width of [60, 80, 104]) {
		it(`collapsed render never exceeds width ${width}`, () => {
			const row = new ThoughtRowComponent();
			row.setContent(formatThoughtAperture(VERBOSE_THINKING), VERBOSE_THINKING);
			row.setExpanded(false);
			assertWithinWidth(row.render(width), width);
		});

		it(`expanded render never exceeds width ${width}`, () => {
			const row = new ThoughtRowComponent();
			row.setContent(formatThoughtAperture(VERBOSE_THINKING), VERBOSE_THINKING);
			row.setExpanded(true);
			assertWithinWidth(row.render(width), width);
		});
	}
});
