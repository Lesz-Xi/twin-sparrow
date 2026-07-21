import { randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { type ExecOptions, execCommand } from "./exec.js";

export interface CausalReport {
	success: boolean;
	stdout: string;
	stderr: string;
	code: number;
}

export interface HindsightRecord {
	sessionId: string;
	timestamp: number;
	proposedChanges: string; // Brief description or diff of what was attempted
	errorTrace: string;
	causalAnalysis?: string; // Why it failed (inferred)
}

export interface SandboxSession {
	id: string;
	root: string;
	originalFiles: string[];
}

export interface CreateSandboxSessionOptions {
	files?: string[];
	includePaths?: string[];
	excludePaths?: string[];
}

export class SandboxManager {
	private sandboxRoot: string;
	private projectRoot: string;

	constructor(projectRoot: string) {
		this.projectRoot = projectRoot;
		this.sandboxRoot = path.join(projectRoot, ".twin-sparrow", "sandbox");
	}

	async createSession(
		filesOrOptions: string[] | CreateSandboxSessionOptions = [],
	): Promise<SandboxSession> {
		const options = Array.isArray(filesOrOptions)
			? { files: filesOrOptions }
			: filesOrOptions;
		const sessionId = randomUUID();
		const sessionDir = path.join(this.sandboxRoot, sessionId);
		const requestedFiles = Array.from(new Set(options.files ?? [])).sort();

		await fs.mkdir(sessionDir, { recursive: true });
		await this.copyProjectTree(sessionDir, {
			includePaths: options.includePaths,
			excludePaths: options.excludePaths,
		});

		return {
			id: sessionId,
			root: sessionDir,
			originalFiles: requestedFiles,
		};
	}

	async runInSandbox(
		session: SandboxSession,
		command: string,
		args: string[],
		options?: ExecOptions,
	): Promise<CausalReport> {
		// Execute command with the session directory as the CWD
		const result = await execCommand(command, args, session.root, options);
		return {
			success: result.code === 0,
			stdout: result.stdout,
			stderr: result.stderr,
			code: result.code,
		};
	}

	async cleanupSession(session: SandboxSession): Promise<void> {
		await fs.rm(session.root, { recursive: true, force: true });
	}

	async clearAllSessions(): Promise<void> {
		try {
			await fs.rm(this.sandboxRoot, { recursive: true, force: true });
			await fs.mkdir(this.sandboxRoot, { recursive: true });
		} catch (_err) {
			// Ignore errors if directory doesn't exist
		}
	}

	async writeToSandbox(
		session: SandboxSession,
		filePath: string,
		content: string,
	): Promise<void> {
		const targetPath = path.join(session.root, filePath);
		await fs.mkdir(path.dirname(targetPath), { recursive: true });
		await fs.writeFile(targetPath, content);
	}

	private async copyProjectTree(
		targetRoot: string,
		options: { includePaths?: string[]; excludePaths?: string[] } = {},
	): Promise<void> {
		const includePaths = Array.from(new Set(options.includePaths ?? []));
		const excludePaths = new Set([
			".git",
			"node_modules",
			"dist",
			"coverage",
			".twin-sparrow/sandbox",
			...(options.excludePaths ?? []),
		]);

		if (includePaths.length > 0) {
			for (const includePath of includePaths) {
				await this.copyIncludedPath(
					targetRoot,
					includePath,
					excludePaths,
					includePath,
				);
			}
			return;
		}

		await this.copyDirectoryRecursive(targetRoot, "", excludePaths);
	}

	private async copyDirectoryRecursive(
		targetRoot: string,
		relativeDir: string,
		excludePaths: Set<string>,
		allowedRoot?: string,
	): Promise<void> {
		const sourceDir = path.join(this.projectRoot, relativeDir);
		const entries = await fs.readdir(sourceDir, { withFileTypes: true });
		for (const entry of entries) {
			const relativePath = relativeDir
				? path.posix.join(relativeDir, entry.name)
				: entry.name;
			if (this.isExcluded(relativePath, excludePaths, allowedRoot)) {
				continue;
			}
			const sourcePath = path.join(this.projectRoot, relativePath);
			const targetPath = path.join(targetRoot, relativePath);
			await this.copyResolvedEntry(
				sourcePath,
				targetPath,
				relativePath,
				excludePaths,
				allowedRoot,
			);
		}
	}

	private async copyResolvedEntry(
		sourcePath: string,
		targetPath: string,
		relativePath: string,
		excludePaths: Set<string>,
		allowedRoot?: string,
	): Promise<void> {
		const stats = await fs.lstat(sourcePath);
		if (stats.isSymbolicLink()) {
			const linkTarget = await fs.readlink(sourcePath);

			if (
				!path.isAbsolute(linkTarget) &&
				relativePath.startsWith("node_modules/.bin/")
			) {
				await this.writeBinWrapper(targetPath, linkTarget);
				return;
			}

			// Preserve relative symlinks as-is. They usually point to other parts of the
			// project or are self-contained within a package.
			if (!path.isAbsolute(linkTarget)) {
				await fs.mkdir(path.dirname(targetPath), { recursive: true });
				try {
					await fs.symlink(linkTarget, targetPath);
					return;
				} catch (_err) {
					// Fall back to dereferencing if symlink creation fails (e.g. unsupported filesystem)
				}
			}

			// For absolute symlinks or failed relative links, dereference them.
			const resolvedPath = await fs.realpath(sourcePath);
			const resolvedStats = await fs.stat(resolvedPath);
			if (resolvedStats.isDirectory()) {
				await this.copyDirectoryFromResolvedPath(
					resolvedPath,
					targetPath,
					relativePath,
					excludePaths,
					allowedRoot,
				);
				return;
			}
			if (resolvedStats.isFile()) {
				await fs.mkdir(path.dirname(targetPath), { recursive: true });
				await fs.copyFile(resolvedPath, targetPath);
			}
			return;
		}
		if (stats.isDirectory()) {
			await this.copyDirectoryFromResolvedPath(
				sourcePath,
				targetPath,
				relativePath,
				excludePaths,
				allowedRoot,
			);
			return;
		}
		if (!stats.isFile()) {
			return;
		}
		await fs.mkdir(path.dirname(targetPath), { recursive: true });
		await fs.copyFile(sourcePath, targetPath);
	}

	private async copyDirectoryFromResolvedPath(
		sourceDir: string,
		targetDir: string,
		logicalRelativeDir: string,
		excludePaths: Set<string>,
		allowedRoot?: string,
	): Promise<void> {
		const entries = await fs.readdir(sourceDir, { withFileTypes: true });
		for (const entry of entries) {
			const logicalRelativePath = logicalRelativeDir
				? path.posix.join(logicalRelativeDir, entry.name)
				: entry.name;
			if (this.isExcluded(logicalRelativePath, excludePaths, allowedRoot)) {
				continue;
			}
			const entrySourcePath = path.join(sourceDir, entry.name);
			const entryTargetPath = path.join(targetDir, entry.name);
			if (entry.isDirectory()) {
				await this.copyDirectoryFromResolvedPath(
					entrySourcePath,
					entryTargetPath,
					logicalRelativePath,
					excludePaths,
					allowedRoot,
				);
				continue;
			}
			if (entry.isSymbolicLink()) {
				await this.copyResolvedEntry(
					entrySourcePath,
					entryTargetPath,
					logicalRelativePath,
					excludePaths,
					allowedRoot,
				);
				continue;
			}
			if (!entry.isFile()) {
				continue;
			}
			await fs.mkdir(path.dirname(entryTargetPath), { recursive: true });
			await fs.copyFile(entrySourcePath, entryTargetPath);
		}
	}

	private async writeBinWrapper(
		targetPath: string,
		linkTarget: string,
	): Promise<void> {
		await fs.mkdir(path.dirname(targetPath), { recursive: true });
		const normalizedTarget = linkTarget.replace(/\\/g, "/");
		const content = `#!/bin/sh
basedir=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
exec "$basedir/${normalizedTarget}" "$@"
`;
		await fs.writeFile(targetPath, content, { mode: 0o755 });
	}

	private async copyIncludedPath(
		targetRoot: string,
		includePath: string,
		excludePaths: Set<string>,
		allowedRoot?: string,
	): Promise<void> {
		const sourcePath = path.join(this.projectRoot, includePath);
		const targetPath = path.join(targetRoot, includePath);
		try {
			await this.copyResolvedEntry(
				sourcePath,
				targetPath,
				includePath,
				excludePaths,
				allowedRoot ?? includePath,
			);
		} catch {
			// Optional include path missing in source tree; ignore.
		}
	}

	private isExcluded(
		relativePath: string,
		excludePaths: Set<string>,
		allowedRoot?: string,
	): boolean {
		if (
			allowedRoot &&
			(relativePath === allowedRoot ||
				relativePath.startsWith(`${allowedRoot}/`))
		) {
			return false;
		}
		return Array.from(excludePaths).some(
			(excludedPath) =>
				relativePath === excludedPath ||
				relativePath.startsWith(`${excludedPath}/`),
		);
	}
}
