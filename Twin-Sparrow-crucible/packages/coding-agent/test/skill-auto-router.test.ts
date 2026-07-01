import { describe, expect, it } from "vitest";
import { routeAutoSkills } from "../src/core/skill-auto-router.js";
import type { Skill } from "../src/core/skills.js";

describe("Skill Auto-Router Pruning", () => {
	const mockSkills: Skill[] = [
		{
			name: "expert-engineer",
			description: "Implement, build, fix, debug refactor typescript backend",
			filePath: "ee.md",
			baseDir: ".",
		} as any,
		{
			name: "lesz-design",
			description: "design language visual layout spacing restyle reference",
			filePath: "ld.md",
			baseDir: ".",
		} as any,
		{
			name: "code-quality-skill",
			description: "quality maintainability cleanup refactor testability harden",
			filePath: "cq.md",
			baseDir: ".",
		} as any,
	];

	it("should prune when there is a Clear Winner", () => {
		// A prompt that strongly favors expert-engineer but might weakly trigger quality
		const task = "Fix the login bug and debug the typescript backend";
		const selected = routeAutoSkills(task, mockSkills);

		// expert-engineer should have a high score because of "fix", "debug", "typescript", "backend"
		// It should be a clear winner, pruning others.
		expect(selected).toHaveLength(1);
		expect(selected[0].name).toBe("expert-engineer");
	});

	it("should NOT prune when there are Close Competitors", () => {
		// A prompt that maps to both engineering and quality refactoring
		const task = "Refactor the module for better quality and fix the cleanup logic";
		const selected = routeAutoSkills(task, mockSkills);

		// Both expert-engineer and code-quality-skill share "refactor" and map to "fix" vs "quality"
		// They should be close enough to both be loaded.
		expect(selected.length).toBeGreaterThan(1);
		expect(selected.map((s) => s.name)).toContain("expert-engineer");
		expect(selected.map((s) => s.name)).toContain("code-quality-skill");
	});

	it("should return empty if no skills match", () => {
		const task = "lorem ipsum dolor sit amet";
		const selected = routeAutoSkills(task, mockSkills);
		expect(selected).toHaveLength(0);
	});
});
