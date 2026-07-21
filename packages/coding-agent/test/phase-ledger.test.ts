import { beforeAll, describe, expect, it } from "vitest";
import {
	formatSkillGateLines,
	type SkillGateLine,
} from "../src/modes/interactive/components/skill-gate-display.js";
import {
	formatPhaseMark,
	formatThoughtAperture,
} from "../src/modes/interactive/components/thought-aperture.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

describe("skill gate merge (phase ledger)", () => {
	it("merges protocol + roles for the same skill into one ✦ block", () => {
		const gates: SkillGateLine[] = [
			{
				kind: "protocol",
				name: "architect-review",
				details: ["oppus-reasoning-contract", "expert-engineer"],
			},
			{
				kind: "roles",
				name: "architect-review",
				details: [
					"backend",
					"typescript",
					"review",
					"refactoring",
					"security auditor",
				],
			},
		];
		const formatted = formatSkillGateLines(gates);
		const glyphCount = (formatted.match(/✦/g) ?? []).length;
		// One craft mark, not dual ✦ lines
		expect(glyphCount).toBe(1);
		expect(formatted).toContain("architect-review");
		expect(formatted).toContain("oppus-reasoning-contract");
		expect(formatted).toMatch(/backend|typescript|review/);
	});
});

describe("phase mark vs aperture", () => {
	it("aperture uses ⬡ and may include chips", () => {
		const aperture = formatThoughtAperture(
			["Inspect files", "- Check directories", "- Read package details"].join(
				"\n",
			),
		);
		expect(aperture).toContain("⬡");
		expect(aperture).toContain("Inspect");
	});

	it("phase mark is one quiet thinking line with ⬡, not monologue chips", () => {
		const phase = formatPhaseMark(
			[
				"Reading package info",
				"- Take a look at the core package JSON file",
				"- This is important because it will help us",
				"- By analyzing this we learn more",
			].join("\n"),
		);
		expect(phase).toContain("⬡");
		expect(phase).not.toMatch(/^\s*·/);
		expect(phase).not.toContain("important because");
		expect(phase.split("\n").length).toBe(1);
	});
});

describe("tool-trace summary modes", () => {
	it("renders aperture then phase without stacking monologue chips on phase", () => {
		const card = new ToolTraceCardComponent();
		card.setTraceSummary(
			[
				"Assessing architecture review options",
				"- Decide approach",
				"- Read skills",
			].join("\n"),
			{ mode: "aperture" },
		);
		const open = card.render(100).join("\n");
		expect(open).toContain("⬡");

		card.setTraceSummary(
			["Inspect files", "- Check directories", "- Use ls commands"].join("\n"),
			{ mode: "phase" },
		);
		const mid = card.render(100).join("\n");
		expect(mid).toContain("⬡");
		expect(mid).toContain("Inspect");
		// Phase is title-only — no monologue chips
		expect(mid).not.toMatch(/Check directories|Use ls/i);
		expect(mid.split("\n").filter((l) => l.includes("⬡")).length).toBe(1);
	});
});
