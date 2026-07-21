import { randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type ExecResult, execCommand } from "../exec.js";

export interface PromotionOptions {
	sandboxRoot: string;
	originalFiles: string[];
	filesToPromote?: string[];
	message: string;
	trace: {
		sandboxId: string;
		probesPassed: string[];
	};
}

export interface Checkpoint {
	id: string;
	originalBranch: string;
	shadowBranch: string;
}

/**
 * SCMManager provides high-level Git operations for the Crucible architecture.
 * It handles the safe manifestation of verified code from simulation to production.
 */
export class SCMManager {
	constructor(private projectRoot: string) {}

	/**
	 * Check if the repository has uncommitted changes.
	 */
	async isDirty(): Promise<boolean> {
		const result = await this.git(["status", "--porcelain"]);
		return result.stdout.trim().length > 0;
	}

	/**
	 * Create an ephemeral checkpoint by creating a shadow branch.
	 */
	async createCheckpoint(): Promise<Checkpoint> {
		const id = randomUUID().slice(0, 8);
		const currentBranchResult = await this.git([
			"rev-parse",
			"--abbrev-ref",
			"HEAD",
		]);
		const originalBranch = currentBranchResult.stdout.trim();
		const shadowBranch = `pi/crucible-shadow-${id}`;

		// Create the shadow branch from current HEAD
		await this.git(["checkout", "-b", shadowBranch]);

		// Return to original branch
		await this.git(["checkout", originalBranch]);

		return { id, originalBranch, shadowBranch };
	}

	/**
	 * Manifest verified changes from a sandbox into the main repository.
	 */
	async promote(options: PromotionOptions): Promise<void> {
		const { sandboxRoot, originalFiles, filesToPromote, message, trace } =
			options;
		const promotionFiles = Array.from(
			new Set(filesToPromote ?? originalFiles),
		).sort();

		// 1. Ensure repo is clean
		if (await this.isDirty()) {
			throw new Error(
				"Cannot promote changes: repository has uncommitted changes. Please stash or commit them first.",
			);
		}

		// 2. Copy files from sandbox to project root
		for (const file of promotionFiles) {
			const sourcePath = path.join(sandboxRoot, file);
			const targetPath = path.join(this.projectRoot, file);

			await fs.mkdir(path.dirname(targetPath), { recursive: true });
			await fs.copyFile(sourcePath, targetPath);
		}

		// 3. Stage changes
		await this.git(["add", ...promotionFiles]);

		// 4. Commit with verification trace
		const extendedMessage = `${message}\n\n[Crucible Verification Trace]\nSandbox ID: ${trace.sandboxId}\nProbes Passed: ${trace.probesPassed.join(", ")}`;
		await this.git(["commit", "-m", extendedMessage]);
	}

	/**
	 * Restore a checkpoint (abort promotion).
	 */
	async restoreCheckpoint(checkpoint: Checkpoint): Promise<void> {
		await this.git(["checkout", checkpoint.originalBranch]);
		await this.git(["branch", "-D", checkpoint.shadowBranch]);
	}

	private async git(args: string[]): Promise<ExecResult> {
		const result = await execCommand("git", args, this.projectRoot);
		if (result.code !== 0) {
			throw new Error(
				`Git command failed: git ${args.join(" ")}\n${result.stderr}`,
			);
		}
		return result;
	}
}
