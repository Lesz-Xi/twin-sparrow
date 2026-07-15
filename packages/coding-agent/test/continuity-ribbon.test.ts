import { beforeAll, describe, expect, it } from "vitest";
import {
	emptyContinuitySnapshot,
	formatContinuityRibbon,
} from "../src/modes/interactive/components/continuity-ribbon.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

function stripAnsi(text: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI strip
	return text.replace(/\x1b\[[0-9;]*m/g, "");
}

describe("continuity ribbon liveness", () => {
	it("omits redundant working copy from the footer", () => {
		const output = stripAnsi(
			formatContinuityRibbon(
				emptyContinuitySnapshot({
					pole: "solaris",
					liveness: "working",
					posture: "always-approve",
				}),
				120,
			),
		);

		expect(output).toContain("Solaris");
		expect(output).toContain("always-approve");
		expect(output).not.toContain("working");
	});

	it("keeps exceptional plan and error states visible", () => {
		const plan = stripAnsi(
			formatContinuityRibbon(
				emptyContinuitySnapshot({ pole: "atoman", liveness: "plan" }),
				120,
			),
		);
		const error = stripAnsi(
			formatContinuityRibbon(
				emptyContinuitySnapshot({ pole: "atoman", liveness: "error" }),
				120,
			),
		);

		expect(plan).toContain("plan");
		expect(error).toContain("error");
	});
});
