import { describe, expect, test } from "vitest";
import {
	describeAutoSkillDecision,
	routeAutoSkills,
} from "../src/core/skill-auto-router.js";
import type { Skill } from "../src/core/skills.js";
import { createSyntheticSourceInfo } from "../src/core/source-info.js";

function makeSkill(options: {
	readonly name: string;
	readonly description: string;
	readonly disableModelInvocation?: boolean;
}): Skill {
	const baseDir = `/tmp/${options.name}`;
	const filePath = `${baseDir}/SKILL.md`;
	return {
		name: options.name,
		description: options.description,
		filePath,
		baseDir,
		sourceInfo: createSyntheticSourceInfo(filePath, {
			source: "test",
			baseDir,
		}),
		disableModelInvocation: options.disableModelInvocation ?? false,
	};
}

describe("automatic skill routing", () => {
	test("never selects a user-only skill even when it is the strongest match", () => {
		const userOnly = makeSkill({
			name: "expert-engineer",
			description:
				"Implement, build, fix, debug, refactor, and ship TypeScript.",
			disableModelInvocation: true,
		});

		const selected = routeAutoSkills(
			"Implement and debug this TypeScript backend now",
			[userOnly],
		);

		expect(selected).toEqual([]);
	});

	test("continues to select an enabled matching skill", () => {
		const enabled = makeSkill({
			name: "expert-engineer",
			description: "Implement and debug TypeScript systems.",
		});

		expect(
			routeAutoSkills("Implement this TypeScript backend", [enabled]).map(
				(skill) => skill.name,
			),
		).toEqual(["expert-engineer"]);
	});

	test("selects update-journal for continuity and notebook journal requests", () => {
		const skill = makeSkill({
			name: "update-journal",
			description:
				"Update durable daily, Creative Loop, Twin Notebook, and collaboration journal continuity.",
		});

		expect(
			routeAutoSkills(
				"Please update our creative journal and Twin Notebook after working with other agents",
				[skill],
			).map((selected) => selected.name),
		).toEqual(["update-journal"]);
	});

	test("excludes user-only skills from reported candidate counts", () => {
		const visible = makeSkill({
			name: "expert-engineer",
			description: "Implement systems.",
		});
		const userOnly = makeSkill({
			name: "private-mode",
			description: "Private mode.",
			disableModelInvocation: true,
		});

		const description = describeAutoSkillDecision(
			{ taskText: "", selectedSkills: [], invoked: true },
			[visible, userOnly],
		);

		expect(description).toContain("1 available skills");
	});
});
