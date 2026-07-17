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

describe("continuity ribbon artifact gate signal", () => {
	it("shows blocked and stale", () => {
		const blocked = stripAnsi(
			formatContinuityRibbon(
				emptyContinuitySnapshot({
					pole: "atoman",
					artifactGate: { state: "blocked" },
				}),
				120,
			),
		);
		const stale = stripAnsi(
			formatContinuityRibbon(
				emptyContinuitySnapshot({
					pole: "atoman",
					artifactGate: { state: "stale" },
				}),
				120,
			),
		);

		expect(blocked).toContain("blocked");
		expect(stale).toContain("stale");
	});

	it("stays silent for locked and ready — never renders a verified-looking output for mere absence of evidence", () => {
		for (const state of ["locked", "ready"] as const) {
			const output = stripAnsi(
				formatContinuityRibbon(
					emptyContinuitySnapshot({
						pole: "atoman",
						artifactGate: { state },
					}),
					120,
				),
			);
			expect(output).not.toContain("blocked");
			expect(output).not.toContain("stale");
			expect(output).not.toContain("verified");
		}
	});

	it("omits the slot entirely when no artifact gate signal is present", () => {
		const output = stripAnsi(
			formatContinuityRibbon(
				emptyContinuitySnapshot({ pole: "atoman" }),
				120,
			),
		);
		expect(output).not.toContain("blocked");
		expect(output).not.toContain("stale");
	});
});
