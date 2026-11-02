/**
 * A shell command that keeps running after the call that started it returns.
 *
 * Output goes straight to a log file (the child holds the descriptor), so it
 * survives our process being busy, and every reader — the companion's `read`,
 * the ledger's tail, Chief's `cat` — sees the same bytes. A run is owned by
 * this process: the registry kills every live run when the process exits.
 */

import { spawn } from "node:child_process";
import {
	closeSync,
	existsSync,
	fstatSync,
	mkdirSync,
	openSync,
	readSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	getShellConfig,
	getShellEnv,
	killProcessTree,
} from "../../utils/shell.js";

export type RunOrigin = "companion" | "chief";
export type RunStatus = "running" | "exited" | "stopped" | "failed";

export interface BackgroundRunOptions {
	readonly id: string;
	readonly command: string;
	readonly cwd: string;
	readonly origin: RunOrigin;
	/** Chief's `!!&`: the result stays out of the companion's context. */
	readonly excludeFromContext?: boolean;
	readonly logDir?: string;
	readonly env?: NodeJS.ProcessEnv;
	readonly now?: () => number;
}

export function defaultRunLogDir(): string {
	return join(tmpdir(), "twin-sparrow-runs", String(process.pid));
}

export class BackgroundRun {
	readonly id: string;
	readonly command: string;
	readonly cwd: string;
	readonly origin: RunOrigin;
	readonly excludeFromContext: boolean;
	readonly logPath: string;
	readonly startedAt: number;
	pid: number | undefined;
	endedAt: number | undefined;
	exitCode: number | null | undefined;
	signal: NodeJS.Signals | null | undefined;
	error: string | undefined;
	private stopRequested = false;
	private readonly exitListeners = new Set<(run: BackgroundRun) => void>();
	private readonly now: () => number;

	constructor(options: BackgroundRunOptions) {
		this.id = options.id;
		this.command = options.command;
		this.cwd = options.cwd;
		this.origin = options.origin;
		this.excludeFromContext = options.excludeFromContext ?? false;
		this.now = options.now ?? Date.now;
		const logDir = options.logDir ?? defaultRunLogDir();
		mkdirSync(logDir, { recursive: true });
		this.logPath = join(logDir, `${options.id}.log`);
		this.startedAt = this.now();
		this.start(options.env);
	}

	get status(): RunStatus {
		if (this.error !== undefined) return "failed";
		if (this.endedAt === undefined) return "running";
		return this.stopRequested ? "stopped" : "exited";
	}

	/** Milliseconds run so far, or in total once ended. */
	elapsed(now = this.now()): number {
		return (this.endedAt ?? now) - this.startedAt;
	}

	onExit(listener: (run: BackgroundRun) => void): () => void {
		if (this.endedAt !== undefined) {
			listener(this);
			return () => {};
		}
		this.exitListeners.add(listener);
		return () => this.exitListeners.delete(listener);
	}

	/** Stop the run and every process it started. Returns false if it already ended. */
	stop(): boolean {
		if (this.endedAt !== undefined || this.pid === undefined) return false;
		this.stopRequested = true;
		killProcessTree(this.pid);
		return true;
	}

	/** Bytes written to the log so far. */
	logSize(): number {
		try {
			const fd = openSync(this.logPath, "r");
			try {
				return fstatSync(fd).size;
			} finally {
				closeSync(fd);
			}
		} catch {
			return 0;
		}
	}

	/** The last `count` lines of output, read from the log's final 64 KB. */
	tail(count: number): string[] {
		if (count <= 0 || !existsSync(this.logPath)) return [];
		let fd: number | undefined;
		try {
			fd = openSync(this.logPath, "r");
			const size = fstatSync(fd).size;
			const length = Math.min(size, 64 * 1024);
			const buffer = Buffer.alloc(length);
			readSync(fd, buffer, 0, length, size - length);
			const lines = buffer.toString("utf8").replace(/\r/g, "").split("\n");
			if (lines.at(-1) === "") lines.pop();
			// A cut at the 64 KB boundary leaves a partial first line: drop it.
			if (size > length) lines.shift();
			return lines.slice(-count);
		} catch {
			return [];
		} finally {
			if (fd !== undefined) closeSync(fd);
		}
	}

	private start(env: NodeJS.ProcessEnv | undefined): void {
		let fd: number | undefined;
		try {
			if (!existsSync(this.cwd)) {
				throw new Error(`Working directory does not exist: ${this.cwd}`);
			}
			fd = openSync(this.logPath, "a");
			const { shell, args } = getShellConfig();
			const child = spawn(shell, [...args, this.command], {
				cwd: this.cwd,
				// Its own process group, so a stop reaches everything it started.
				detached: true,
				env: env ?? getShellEnv(),
				stdio: ["ignore", fd, fd],
			});
			this.pid = child.pid;
			child.once("error", (error) => this.finish(null, null, error.message));
			child.once("exit", (code, signal) => this.finish(code, signal));
			// The run must not keep this process alive on its own.
			child.unref();
		} catch (error) {
			this.finish(
				null,
				null,
				error instanceof Error ? error.message : String(error),
			);
		} finally {
			if (fd !== undefined) closeSync(fd);
		}
	}

	private finish(
		code: number | null,
		signal: NodeJS.Signals | null,
		error?: string,
	): void {
		if (this.endedAt !== undefined) return;
		this.endedAt = this.now();
		this.exitCode = code;
		this.signal = signal;
		if (error !== undefined) this.error = error;
		for (const listener of this.exitListeners) listener(this);
		this.exitListeners.clear();
	}
}
