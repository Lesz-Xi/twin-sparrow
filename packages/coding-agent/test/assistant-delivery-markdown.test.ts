import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import { beforeAll, describe, expect, it } from "vitest";
import {
	AssistantMessageComponent,
	formatDeliveryNoteForDisplay,
} from "../src/modes/interactive/components/assistant-message.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => initTheme("dark", true));

const report = `Intro stays before the sections.

## RESULTS
The experiment is **implemented**, not independently verified.

### Real-model results

| Case | Publications |
| --- | ---: |
| Denied | 0 |

## WHAT CHANGED
- Added the adapter.
  - Preserved the source obligation.

## VERIFICATION
Not run. [Evidence](https://example.com/evidence)

## NEXT REASONABLE MOVE
Review the evidence.`;

function render(text: string, width = 100): string[] {
	return new AssistantMessageComponent(fauxAssistantMessage(fauxText(text)))
		.render(width)
		.map(stripAnsiForHitTest);
}

describe("delivery notes preserve authored Markdown", () => {
	it("keeps wording, order, nested headings, links, tables and emphasis", () => {
		const formatted = formatDeliveryNoteForDisplay(report);
		expect(formatted).toContain("## Results");
		expect(formatted).toContain("## What changed");
		expect(formatted).toContain("## Verification");
		expect(formatted).toContain("## Next reasonable move");
		expect(formatted).toContain("### Real-model results");
		expect(formatted).toContain("| --- | ---: |");
		expect(formatted).toContain("**implemented**");
		expect(formatted).toContain("[Evidence](https://example.com/evidence)");
		expect(formatted?.indexOf("Intro stays")).toBe(0);
		expect(formatted).not.toContain("✓");
	});

	it.each([48, 100])(
		"renders real Markdown with quiet headings at width %s",
		(width) => {
			const lines = render(report, width);
			const text = lines.join("\n");
			expect(text).toContain("Real-model results");
			expect(text).not.toContain("###");
			expect(text).not.toContain("| --- | ---: |");
			expect(text).not.toContain("[Evidence](");
			expect(text).not.toContain("**implemented**");
			expect(text).not.toContain("✓");
			for (const title of [
				"Results",
				"What changed",
				"Verification",
				"Next reasonable move",
			]) {
				const index = lines.findIndex((line) => line.trim() === title);
				expect(index).toBeGreaterThan(0);
				expect(lines[index - 1].trim()).toBe("");
				expect(lines[index - 2].trim()).not.toBe("");
				expect(lines[index + 1].trim()).toBe("");
				expect(lines[index + 2].trim()).not.toBe("");
			}
		},
	);

	it("preserves code, reference definitions, lists and blockquotes verbatim", () => {
		const body = `## RESULTS\nBefore.\n\n~~~text\nRESULTS\n\n\nCHANGED\n~~~\n\n> VERIFIED\n\n- NEXT\n\n    RESULT\n\n## CHANGED\n[Evidence][proof]\n\n[proof]: https://example.com/proof`;
		const formatted = formatDeliveryNoteForDisplay(body);
		expect(formatted).toContain("~~~text\nRESULTS\n\n\nCHANGED\n~~~");
		expect(formatted).toContain("> VERIFIED");
		expect(formatted).toContain("- NEXT");
		expect(formatted).toContain("    RESULT");
		expect(formatted).toContain("[proof]: https://example.com/proof");
	});

	it("supports bare and bold section labels without renaming them", () => {
		const formatted = formatDeliveryNoteForDisplay(
			"SUMMARY\nA summary.\n\n**Verification passed**\n- An authored claim.",
		);
		expect(formatted).toContain("## Summary\n\nA summary.");
		expect(formatted).toContain(
			"## Verification passed\n\n- An authored claim.",
		);
		expect(formatted).not.toContain("✓");
	});

	it("keeps authored status symbols and ordered/nested list syntax", () => {
		const body =
			"# RESULT\n✓ An explicitly authored success.\n\n# CHANGED\n1. First\n   - Child\n2. Second";
		const formatted = formatDeliveryNoteForDisplay(body);
		expect(formatted).toContain("✓ An explicitly authored success.");
		expect(formatted).toContain("1. First\n   - Child\n2. Second");
		const component = new AssistantMessageComponent(
			fauxAssistantMessage(fauxText(body)),
		);
		const lines = component.render(90);
		const heading = lines.find(
			(line) => stripAnsiForHitTest(line).trim() === "Result",
		);
		expect(heading).toBeDefined();
		expect(heading).not.toContain("\x1b[4m");
		expect(lines.join("\n").match(/✓/g)).toHaveLength(1);
	});

	it("leaves ordinary Markdown outside delivery reports unchanged", () => {
		const body = "### Reading notes\nA normal explanation.";
		expect(formatDeliveryNoteForDisplay(body)).toBeUndefined();
		const rendered = render(body).join("\n");
		expect(rendered).toContain("Reading notes");
		expect(rendered).not.toContain("###");
	});

	it("does not classify headings inside code or lists as a delivery report", () => {
		expect(
			formatDeliveryNoteForDisplay(
				"```\nResult\nChanged\n```\n\nA normal explanation.",
			),
		).toBeUndefined();
		expect(formatDeliveryNoteForDisplay("- Result\n- Changed")).toBeUndefined();
	});
});
