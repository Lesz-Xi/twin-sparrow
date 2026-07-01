import { getKinship } from "../utils/kinship.js";
import { countTextTokens } from "./token-budget.js";
import type { WorkingState } from "./working-state.js";

export interface KinshipContextOptions {
	projectRoot: string;
	maxKinPerFile?: number;
	maxTotalKin?: number;
	maxTokens?: number;
}

/**
 * KinshipContextProvider identifies "Evolutionary Kin" for active files
 * and generates a context block to guide the agent's attention.
 */
export class KinshipContextProvider {
	constructor(private options: KinshipContextOptions) {}

	async buildContext(workingState: WorkingState): Promise<string | null> {
		const activeFiles = workingState.activeFiles
			.filter((f) => f.status === "editing" || f.status === "reading")
			.map((f) => f.path);

		if (activeFiles.length === 0) return null;

		const kinshipMap = new Map<string, number>();

		for (const filePath of activeFiles) {
			try {
				const kin = await getKinship(
					filePath,
					this.options.projectRoot,
					50, // Analyze last 50 commits for speed
				);

				for (const k of kin) {
					kinshipMap.set(k.file, (kinshipMap.get(k.file) || 0) + k.score);
				}
			} catch (_err) {
				// Skip files that fail kinship lookup (e.g. not in git)
			}
		}

		// Remove the active files themselves from kinship results
		for (const filePath of activeFiles) {
			kinshipMap.delete(filePath);
		}

		if (kinshipMap.size === 0) return null;

		const sortedKin = Array.from(kinshipMap.entries())
			.map(([file, score]) => ({ file, score }))
			.sort((a, b) => b.score - a.score)
			.slice(0, this.options.maxTotalKin ?? 5);

		const lines: string[] = [
			"━━━ EVOLUTIONARY KINSHIP (co-committed files) ━━━",
			"These files have frequently changed together with your active files. They may contain related logic or types:",
		];

		for (const k of sortedKin) {
			lines.push(`- ${k.file} (strength: ${k.score})`);
		}

		lines.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

		const result = lines.join("\n");

		if (this.options.maxTokens) {
			const { tokens } = countTextTokens(result);
			if (tokens > this.options.maxTokens) {
				// Very basic truncation if needed, though kinship blocks are small
				return result.slice(0, this.options.maxTokens * 4);
			}
		}

		return result;
	}
}
