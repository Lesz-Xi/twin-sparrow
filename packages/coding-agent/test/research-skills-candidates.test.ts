import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	renameSync,
	rmSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, test } from "vitest";
import { loadSkills } from "../src/core/skills.js";

const packages = fileURLToPath(new URL("../../../skills/", import.meta.url));
const names = ["create-paper", "math-research"] as const;
const temporary: string[] = [];

function workspace(): { root: string; agentDir: string; project: string } {
	const root = mkdtempSync(join(tmpdir(), "research-skill-discovery-"));
	temporary.push(root);
	const agentDir = join(root, "agent");
	const project = join(root, "project");
	mkdirSync(join(agentDir, "skills"), { recursive: true });
	mkdirSync(join(project, ".twin-sparrow", "skills"), { recursive: true });
	return { root, agentDir, project };
}

function copyPackages(destination: string): void {
	for (const name of [...names, "_research"]) {
		cpSync(join(packages, name), join(destination, name), { recursive: true });
	}
}

afterEach(() => {
	for (const root of temporary.splice(0)) {
		rmSync(root, { recursive: true, force: true });
	}
});

describe("research skill candidates: actual loader, isolated roots", () => {
	test("parses both candidates without default installation or warnings", () => {
		const { agentDir, project } = workspace();
		const result = loadSkills({
			cwd: project,
			agentDir,
			includeDefaults: false,
			skillPaths: names.map((name) => join(packages, name)),
		});
		expect(result.diagnostics).toEqual([]);
		expect(result.skills.map((skill) => skill.name).sort()).toEqual(
			[...names].sort(),
		);
		for (const skill of result.skills) {
			expect(realpathSync(skill.filePath)).toBe(
				realpathSync(join(packages, skill.name, "SKILL.md")),
			);
		}
	});

	test("discovers a copied project install with all shared references intact", () => {
		const { agentDir, project } = workspace();
		copyPackages(join(project, ".twin-sparrow", "skills"));
		const result = loadSkills({ cwd: project, agentDir });
		expect(result.diagnostics).toEqual([]);
		expect(result.skills.map((skill) => skill.name).sort()).toEqual(
			[...names].sort(),
		);
		for (const skill of result.skills) {
			expect(
				existsSync(resolve(skill.baseDir, "../_research/result-bundle.md")),
			).toBe(true);
		}
		const paper = result.skills.find((skill) => skill.name === "create-paper");
		expect(paper).toBeDefined();
		if (!paper) throw new Error("create-paper was not discovered");
		expect(
			existsSync(
				resolve(
					paper.baseDir,
					"../math-research/references/openai-math-corpus.md",
				),
			),
		).toBe(true);
	});

	test("exposes a legacy user copy shadowing a project candidate", () => {
		const { agentDir, project } = workspace();
		copyPackages(join(project, ".twin-sparrow", "skills"));
		const user = join(agentDir, "skills", "create-paper");
		mkdirSync(user);
		writeFileSync(
			join(user, "SKILL.md"),
			"---\nname: create-paper\ndescription: Legacy user-scope fixture.\n---\n# Legacy\n",
		);
		const result = loadSkills({ cwd: project, agentDir });
		expect(
			result.skills.find((skill) => skill.name === "create-paper")?.filePath,
		).toBe(join(user, "SKILL.md"));
		expect(
			result.diagnostics.some(
				(entry) =>
					entry.type === "collision" &&
					entry.collision?.name === "create-paper",
			),
		).toBe(true);
	});

	test("deduplicates user and project links to the same canonical realpath", () => {
		const { agentDir, project } = workspace();
		for (const name of [...names, "_research"]) {
			symlinkSync(join(packages, name), join(agentDir, "skills", name), "dir");
			symlinkSync(
				join(packages, name),
				join(project, ".twin-sparrow", "skills", name),
				"dir",
			);
		}
		const result = loadSkills({ cwd: project, agentDir });
		expect(result.skills.map((skill) => skill.name).sort()).toEqual(
			[...names].sort(),
		);
		expect(
			result.diagnostics.filter((entry) => entry.type === "collision"),
		).toEqual([]);
		for (const skill of result.skills) {
			expect(
				existsSync(resolve(skill.baseDir, "../_research/result-bundle.md")),
			).toBe(true);
			expect(
				existsSync(resolve(skill.baseDir, "../_research/validate_bundle.py")),
			).toBe(true);
		}
	});

	test("simulates reversible user-link migration without modifying canonical packages", () => {
		const { root, agentDir, project } = workspace();
		const userRoot = join(agentDir, "skills");
		const old = join(userRoot, "create-paper");
		mkdirSync(old);
		const legacy =
			"---\nname: create-paper\ndescription: Legacy rollback fixture.\n---\n# Old package\n";
		writeFileSync(join(old, "SKILL.md"), legacy);
		const backup = join(root, "outside-scanned-roots");
		renameSync(old, backup);
		for (const name of [...names, "_research"]) {
			symlinkSync(join(packages, name), join(userRoot, name), "dir");
		}
		const installed = loadSkills({ cwd: project, agentDir });
		expect(installed.diagnostics).toEqual([]);
		expect(installed.skills.map((skill) => skill.name).sort()).toEqual(
			[...names].sort(),
		);
		for (const skill of installed.skills) {
			expect(realpathSync(skill.filePath)).toBe(
				realpathSync(join(packages, skill.name, "SKILL.md")),
			);
			expect(
				existsSync(resolve(skill.baseDir, "../_research/migration-v2.md")),
			).toBe(true);
		}
		for (const name of [...names, "_research"])
			unlinkSync(join(userRoot, name));
		renameSync(backup, old);
		const restored = loadSkills({ cwd: project, agentDir });
		expect(restored.skills.map((skill) => skill.name)).toEqual([
			"create-paper",
		]);
		expect(restored.skills[0]?.filePath).toBe(join(old, "SKILL.md"));
		expect(readFileSync(join(old, "SKILL.md"), "utf8")).toBe(legacy);
		expect(existsSync(join(packages, "_research", "validate_bundle.py"))).toBe(
			true,
		);
	});

	test("does not mistake plain project skills/ candidates for default activation", () => {
		const { agentDir, project } = workspace();
		copyPackages(join(project, "skills"));
		const result = loadSkills({ cwd: project, agentDir });
		expect(result.skills).toEqual([]);
		expect(result.diagnostics).toEqual([]);
	});

	test("retains candidate versions and procedural scope warnings", () => {
		const paper = readFileSync(
			join(packages, "create-paper", "SKILL.md"),
			"utf8",
		);
		const math = readFileSync(
			join(packages, "math-research", "SKILL.md"),
			"utf8",
		);
		expect(paper).toContain("version: 2.1.0");
		expect(math).toContain("version: 1.1.0");
		expect(paper).toContain("not a runtime consent verifier");
		expect(math).toContain("not general agent reliability");
	});
});
