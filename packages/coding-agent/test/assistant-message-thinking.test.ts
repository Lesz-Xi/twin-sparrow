import { beforeAll, describe, expect, test } from "vitest";
import { formatThinkingForDisplay } from "../src/modes/interactive/components/assistant-message.js";
import { formatThoughtAperture } from "../src/modes/interactive/components/thought-aperture.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

describe("assistant thinking display formatting", () => {
	test("drops synthetic HTML comment separators from multi-line thinking summaries", () => {
		const formatted = formatThinkingForDisplay(
			[
				"**Planning implementation approach**",
				"<!-- -->",
				"Inspecting codebase and dependencies",
				"<!-- -->",
			].join("\n"),
			"atoman",
		);

		expect(formatted.toLowerCase()).toContain("planning");
		expect(formatted.toLowerCase()).toContain("inspect");
		expect(formatted).not.toContain("<!--");
	});

	test("returns an empty summary for separator-only thinking", () => {
		expect(formatThinkingForDisplay("<!-- -->", "atoman")).toBe("");
	});
});

describe("formatThoughtAperture", () => {
	test("does not lead with generic Reasoning when content exists", () => {
		const aperture = formatThoughtAperture(
			[
				"- Considering architecture review skills",
				"- Need to inspect packages",
				"- Write one MD map",
			].join("\n"),
		);
		expect(aperture).not.toMatch(/Reasoning/i);
		expect(aperture).toContain("⬡");
	});

	test("renders title plus chip line for multiple branches", () => {
		const aperture = formatThoughtAperture(
			[
				"Map monorepo architecture",
				"- Inspect packages",
				"- Write one MD artifact",
				"- Drop stale Aurelian anchors",
			].join("\n"),
		);
		expect(aperture).toContain("Mapping monorepo architecture");
		// Chip mode: branches on one line joined by ·
		expect(aperture).toMatch(/·/);
		const lines = aperture.split("\n");
		expect(lines.length).toBeLessThanOrEqual(2);
	});

	test("focuses a compound imperative on its active operation", () => {
		const aperture = formatThoughtAperture(
			"Inspect viewport ownership and preserve the reader anchor",
		);
		const title = aperture.split("\n")[0] ?? "";
		expect(title).toContain("Inspecting viewport ownership");
		expect(title).not.toContain("and preserve");
	});

	test("compresses hedge-heavy monologue into short concepts", () => {
		const aperture = formatThoughtAperture(
			[
				"- We think we need to take action now.",
				"- There's a possibility of focusing on architecture review skills.",
				"- Should consider utilizing an architect review.",
			].join("\n"),
		);
		expect(aperture.toLowerCase()).not.toContain("we think");
		expect(aperture.toLowerCase()).not.toContain("possibility of");
		expect(aperture).toContain("architecture review skills");
		expect(aperture).toContain("⬡");
	});

	test("strips corporate monologue theater from wake-up chips", () => {
		const aperture = formatThoughtAperture(
			[
				"Reviewing file access",
				"- Read the files in a specific order",
				"- It's crucial to follow a systematic approach to the wake-up chain",
				"- Will utilize commentary tools to document what was restored",
			].join("\n"),
		);
		expect(aperture).toContain("Reviewing file access");
		expect(aperture.toLowerCase()).not.toContain("crucial");
		expect(aperture.toLowerCase()).not.toContain("utilize");
		expect(aperture.toLowerCase()).not.toContain("systematic approach");
		// At most title + one chip line
		expect(aperture.split("\n").length).toBeLessThanOrEqual(2);
	});
});
