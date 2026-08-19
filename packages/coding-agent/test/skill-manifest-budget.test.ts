import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { DefaultResourceLoader } from "../src/core/resource-loader.js";
import {
	createSkillManifestBudgetDiagnostic,
	measureSkillManifestBudget,
} from "../src/core/skill-manifest-budget.js";
import { formatSkillsForPrompt, type Skill } from "../src/core/skills.js";
import { createSyntheticSourceInfo } from "../src/core/source-info.js";
import { countTextTokens } from "../src/core/token-budget.js";

const tempDirs: string[] = [];

afterEach(() => {
	for (const dir of tempDirs.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

function makeSkill(options: {
	readonly name: string;
	readonly description?: string;
	readonly disableModelInvocation?: boolean;
}): Skill {
	const baseDir = `/tmp/${options.name}`;
	const filePath = `${baseDir}/SKILL.md`;
	return {
		name: options.name,
		description: options.description ?? `${options.name} description`,
		filePath,
		baseDir,
		sourceInfo: createSyntheticSourceInfo(filePath, {
			source: "test",
			baseDir,
		}),
		disableModelInvocation: options.disableModelInvocation ?? false,
	};
}

describe("skill manifest budget measurement", () => {
	test("counts the final rendered XML manifest", () => {
		const skills = [makeSkill({ name: "visible-skill" })];
		const manifest = formatSkillsForPrompt(skills);
		const expected = countTextTokens(manifest);
		const measurement = measureSkillManifestBudget(skills, {
			maxTokens: expected.tokens,
		});

		expect(measurement.tokenCount).toBe(expected.tokens);
		expect(measurement.exact).toBe(expected.exact);
		expect(measurement.method).toBe(expected.method);
		expect(measurement.visibleSkillCount).toBe(1);
		expect(measurement.exceeded).toBe(false);
	});

	test("reports below, exact, and over-budget boundaries", () => {
		const skills = [makeSkill({ name: "budget-boundary" })];
		const tokenCount = measureSkillManifestBudget(skills, {
			maxTokens: Number.MAX_SAFE_INTEGER,
		}).tokenCount;

		expect(
			measureSkillManifestBudget(skills, { maxTokens: tokenCount + 1 })
				.exceeded,
		).toBe(false);
		expect(
			measureSkillManifestBudget(skills, { maxTokens: tokenCount }).exceeded,
		).toBe(false);
		expect(
			measureSkillManifestBudget(skills, { maxTokens: tokenCount - 1 })
				.exceeded,
		).toBe(true);
	});

	test("excludes user-only skills from both count and visible inventory", () => {
		const visible = makeSkill({ name: "visible-skill" });
		const userOnly = makeSkill({
			name: "user-only-skill",
			description: "x".repeat(1000),
			disableModelInvocation: true,
		});

		const visibleOnly = measureSkillManifestBudget([visible], {
			maxTokens: Number.MAX_SAFE_INTEGER,
		});
		const mixed = measureSkillManifestBudget([visible, userOnly], {
			maxTokens: Number.MAX_SAFE_INTEGER,
		});
		const allUserOnly = measureSkillManifestBudget([userOnly], {
			maxTokens: 0,
		});

		expect(mixed.tokenCount).toBe(visibleOnly.tokenCount);
		expect(mixed.visibleSkillCount).toBe(1);
		expect(allUserOnly).toMatchObject({
			tokenCount: 0,
			visibleSkillCount: 0,
			exceeded: false,
		});
	});

	test("creates a structured warning only when the budget is exceeded", () => {
		const skill = makeSkill({ name: "large-skill" });
		const withinBudget = measureSkillManifestBudget([skill], {
			maxTokens: Number.MAX_SAFE_INTEGER,
		});
		const overBudget = measureSkillManifestBudget([skill], { maxTokens: 1 });

		expect(createSkillManifestBudgetDiagnostic(withinBudget)).toBeUndefined();
		expect(createSkillManifestBudgetDiagnostic(overBudget)).toEqual({
			type: "warning",
			message: expect.stringMatching(
				/^Skill manifest exceeds token budget: .*across 1 model-visible skill \(limit 1; \d+ over; .+\)\. Classify deliberate orchestrators/,
			),
		});
	});
});

describe("resource loader skill manifest diagnostics", () => {
	test("surfaces an over-budget warning without preventing skill loading", () => {
		const root = mkdtempSync(join(tmpdir(), "resource-skill-budget-"));
		tempDirs.push(root);
		const skillDir = join(root, "large-skill");
		mkdirSync(skillDir);
		writeFileSync(
			join(skillDir, "SKILL.md"),
			[
				"---",
				"name: large-skill",
				`description: ${"architecture ".repeat(70).trim()}`,
				"---",
				"# Large Skill",
			].join("\n"),
		);
		const loader = new DefaultResourceLoader({
			cwd: root,
			agentDir: root,
			noExtensions: true,
			noPromptTemplates: true,
			noThemes: true,
		});

		loader.extendResources({
			skillPaths: [
				{
					path: skillDir,
					metadata: {
						source: "test",
						scope: "temporary",
						origin: "top-level",
						baseDir: skillDir,
					},
				},
			],
		});

		const result = loader.getSkills();
		expect(result.skills.map((skill) => skill.name)).toEqual(["large-skill"]);
		expect(result.diagnostics).toContainEqual({
			type: "warning",
			message: expect.stringContaining("Skill manifest exceeds token budget"),
		});
	});
});
