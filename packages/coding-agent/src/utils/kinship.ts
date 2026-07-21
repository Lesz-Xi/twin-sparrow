import { execCommand } from "../core/exec.js";

/**
 * Result of a kinship lookup.
 */
export interface KinshipResult {
	file: string;
	score: number; // Number of times co-committed
}

/**
 * Identify files that are "Evolutionary Kin" to the target file.
 * Uses git history to find files that are frequently committed together.
 */
export async function getKinship(
	targetFile: string,
	projectRoot: string,
	maxCommits: number = 100,
): Promise<KinshipResult[]> {
	try {
		// 1. Get the list of commits that touched the target file
		// %H is the commit hash
		const { stdout: commitList } = await execCommand(
			"git",
			[
				"log",
				`--max-count=${maxCommits}`,
				"--pretty=format:%H",
				"--",
				targetFile,
			],
			projectRoot,
		);

		const commits = commitList.trim().split("\n").filter(Boolean);
		if (commits.length === 0) return [];

		const kinshipMap = new Map<string, number>();

		// 2. For each of those commits, find what other files were changed
		for (const commitHash of commits) {
			const { stdout: fileList } = await execCommand(
				"git",
				["show", "--pretty=format:", "--name-only", commitHash],
				projectRoot,
			);

			const files = fileList
				.trim()
				.split("\n")
				.filter((f) => f && f !== targetFile);

			for (const file of files) {
				kinshipMap.set(file, (kinshipMap.get(file) || 0) + 1);
			}
		}

		// 3. Sort and return the top 5 kin
		return Array.from(kinshipMap.entries())
			.map(([file, score]) => ({ file, score }))
			.sort((a, b) => b.score - a.score)
			.slice(0, 5);
	} catch (_err) {
		// If not a git repo or other error, return empty
		return [];
	}
}
