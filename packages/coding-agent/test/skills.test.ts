import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
	formatSkillsForPrompt,
	loadSkillsFromDir,
	type Skill,
} from "../src/core/skills.js";
import { createSyntheticSourceInfo } from "../src/core/source-info.js";

const tempDirs: string[] = [];

afterEach(() => {
	for (const dir of tempDirs.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

function makeSkill(
	name: string,
	disableModelInvocation: boolean,
	description = `${name} description`,
): Skill {
	const baseDir = `/tmp/${name}`;
	const filePath = `${baseDir}/SKILL.md`;
	return {
		name,
		description,
		filePath,
		baseDir,
		sourceInfo: createSyntheticSourceInfo(filePath, {
			source: "test",
			baseDir,
		}),
		disableModelInvocation,
	};
}

describe("skill prompt manifest", () => {
	test("includes model-visible skills and excludes user-only skills", () => {
		const prompt = formatSkillsForPrompt([
			makeSkill("visible-first", false),
			makeSkill("user-only", true),
			makeSkill("visible-second", false),
		]);

		expect(prompt).toContain("<name>visible-first</name>");
		expect(prompt).toContain("<name>visible-second</name>");
		expect(prompt).not.toContain("user-only");
		expect(prompt.indexOf("visible-first")).toBeLessThan(
			prompt.indexOf("visible-second"),
		);
	});

	test("returns an empty manifest when every skill is user-only", () => {
		expect(
			formatSkillsForPrompt([
				makeSkill("private-one", true),
				makeSkill("private-two", true),
			]),
		).toBe("");
	});

	test("parses disable-model-invocation from SKILL.md frontmatter", () => {
		const root = mkdtempSync(join(tmpdir(), "skills-invocation-"));
		tempDirs.push(root);
		const visibleDir = join(root, "visible-skill");
		const userOnlyDir = join(root, "user-only-skill");
		mkdirSync(visibleDir);
		mkdirSync(userOnlyDir);
		writeFileSync(
			join(visibleDir, "SKILL.md"),
			[
				"---",
				"name: visible-skill",
				"description: Visible skill.",
				"---",
				"# Visible",
			].join("\n"),
		);
		writeFileSync(
			join(userOnlyDir, "SKILL.md"),
			[
				"---",
				"name: user-only-skill",
				"description: User-only skill.",
				"disable-model-invocation: true",
				"---",
				"# User Only",
			].join("\n"),
		);

		const result = loadSkillsFromDir({ dir: root, source: "test" });
		const byName = new Map(result.skills.map((skill) => [skill.name, skill]));

		expect(result.diagnostics).toEqual([]);
		expect(byName.get("visible-skill")?.disableModelInvocation).toBe(false);
		expect(byName.get("user-only-skill")?.disableModelInvocation).toBe(true);
		expect(formatSkillsForPrompt(result.skills)).not.toContain(
			"user-only-skill",
		);
	});
});
