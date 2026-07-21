import { beforeAll, describe, expect, it } from "vitest";
import {
	compressRoleLabel,
	extractSkillGateFromText,
	formatSkillGateLine,
	parseSkillGateLine,
} from "../src/modes/interactive/components/skill-gate-display.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

describe("parseSkillGateLine", () => {
	it("parses protocol engaged lines", () => {
		const gate = parseSkillGateLine(
			"[architect-review] Protocol engaged. Source skills required: oppus-reasoning-contract, expert-engineer.",
		);
		expect(gate).toEqual({
			kind: "protocol",
			name: "architect-review",
			details: ["oppus-reasoning-contract", "expert-engineer"],
		});
	});

	it("parses active roles lines", () => {
		const gate = parseSkillGateLine(
			"[expert-engineer] Active roles: Senior Backend Engineer, Full-Stack Engineer, TypeScript Specialist, Code Reviewer.",
		);
		expect(gate?.kind).toBe("roles");
		expect(gate?.name).toBe("expert-engineer");
		expect(gate?.details).toEqual([
			"backend",
			"full-stack",
			"typescript",
			"review",
		]);
	});

	it("ignores ordinary prose", () => {
		expect(
			parseSkillGateLine("I'll map the repo architecture."),
		).toBeUndefined();
	});
});

describe("compressRoleLabel", () => {
	it("compresses formal role titles to short tokens", () => {
		expect(compressRoleLabel("Senior Backend Engineer")).toBe("backend");
		expect(compressRoleLabel("TypeScript Specialist")).toBe("typescript");
		expect(compressRoleLabel("Code Reviewer")).toBe("review");
	});
});

describe("extractSkillGateFromText", () => {
	it("peels gates and leaves prose", () => {
		const text = [
			"I'll map the repo architecture from the actual files.",
			"",
			"[architect-review] Protocol engaged. Source skills required: oppus-reasoning-contract, expert-engineer.",
			"",
			"[expert-engineer] Active roles: Senior Backend Engineer, TypeScript Specialist.",
			"",
			"This repo is a package-based monorepo.",
		].join("\n");

		const { gates, remainder } = extractSkillGateFromText(text);
		expect(gates).toHaveLength(2);
		expect(gates[0]?.name).toBe("architect-review");
		expect(gates[1]?.name).toBe("expert-engineer");
		expect(remainder).toContain("I'll map the repo architecture");
		expect(remainder).toContain("package-based monorepo");
		expect(remainder).not.toContain("Protocol engaged");
		expect(remainder).not.toContain("Active roles");
	});
});

describe("formatSkillGateLine", () => {
	it("renders quiet craft chrome without protocol costume", () => {
		const line = formatSkillGateLine({
			kind: "protocol",
			name: "architect-review",
			details: ["oppus-reasoning-contract", "expert-engineer"],
		});
		expect(line).toContain("architect-review");
		expect(line).toContain("oppus-reasoning-contract");
		expect(line).not.toContain("Protocol engaged");
		expect(line).not.toContain("Source skills required");
		expect(line).not.toMatch(/\[architect-review\]/);
	});
});
