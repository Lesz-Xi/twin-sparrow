/**
 * A shell command that keeps running after the call that started it returns.
 *
 * Output goes straight to a log file (the child holds the descriptor), so it
 * survives our process being busy, and every reader — the companion's `read`,
 * the ledger's tail, Chief's `cat` — sees the same bytes.
 *
 * A run is its process group, not its shell. The shell may exit while
 * something it started (`server &`) keeps running in the group; the run ends
 * when the group is empty, and a stop reaches every member. A process that
 * leaves the group on purpose (`setsid`, a daemon's double fork) leaves the
 * run: nothing then ties it to us, and claiming otherwise would be false.
 *
 * A stop is graceful: SIGTERM to the group, SIGKILL after a grace period if
 * anything is still alive. The registry stops every run when this process
 * exits, and its watchdog does so even when this process is killed outright.
 */

import { spawn } from "node:child_process";
import {
	appendFileSync,
	closeSync,
	existsSync,
	fstatSync,
	mkdirSync,
	openSync,
	readSync,
	truncateSync,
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
/**
 * What a finished run proves. `failed` covers a non-zero exit, a death by a
 * signal we did not send, and a run that never started; `stopped` (by us)
 * proves nothing either way.
 */
export type RunOutcome = "running" | "succeeded" | "failed" | "stopped";

/** Time a stopped group gets to exit on SIGTERM before SIGKILL. */
export const STOP_GRACE_MS = 3000;
const GROUP_POLL_MS = 500;
const POSIX = process.platform !== "win32";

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
	readonly stopGraceMs?: number;
	readonly groupPollMs?: number;
}

/** Every process's run logs live under one root, one folder per process. */
export function runLogRoot(): string {
	return join(tmpdir(), "twin-sparrow-runs");
}

export function defaultRunLogDir(): string {
	return join(runLogRoot(), String(process.pid));
}

/** True while any process is in group `pgid` (EPERM still means present). */
export function processGroupAlive(pgid: number): boolean {
	try {
		process.kill(-pgid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
}

function signalGroup(pgid: number, signal: NodeJS.Signals): void {
	try {
		process.kill(-pgid, signal);
	} catch {
		// The group is already empty.
	}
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
	/** The shell's own exit, which may come before the group's. */
	shellExit: { code: number | null; signal: NodeJS.Signals | null } | undefined;
	/** Processes it started kept the run alive after its shell exited. */
	ranPastShell = false;
	private stopRequested = false;
	private resets = 0;
	private groupPoll: ReturnType<typeof setInterval> | undefined;
	private escalation: ReturnType<typeof setTimeout> | undefined;
	private readonly exitListeners = new Set<(run: BackgroundRun) => void>();
	private readonly now: () => number;
	private readonly stopGraceMs: number;
	private readonly groupPollMs: number;

	constructor(options: BackgroundRunOptions) {
		this.id = options.id;
		this.command = options.command;
		this.cwd = options.cwd;
		this.origin = options.origin;
		this.excludeFromContext = options.excludeFromContext ?? false;
		this.now = options.now ?? Date.now;
		this.stopGraceMs = options.stopGraceMs ?? STOP_GRACE_MS;
		this.groupPollMs = options.groupPollMs ?? GROUP_POLL_MS;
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

	get outcome(): RunOutcome {
		switch (this.status) {
			case "running":
				return "running";
			case "stopped":
				return "stopped";
			case "failed":
				return "failed";
			default:
				return this.signal || this.exitCode !== 0 ? "failed" : "succeeded";
		}
	}

	/** A stop was asked for and the group has not emptied yet. */
	get stopping(): boolean {
		return this.stopRequested && this.endedAt === undefined;
	}

	/** The shell exited but processes it started still run in its group. */
	get outlivedShell(): boolean {
		return this.shellExit !== undefined && this.endedAt === undefined;
	}

	/** How many times the log was emptied for exceeding its cap. */
	get logResets(): number {
		return this.resets;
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

	/**
	 * Stop the run and every process in its group: SIGTERM now, SIGKILL after
	 * the grace period if the group is still alive. Returns false if the run
	 * already ended. The ending still arrives through onExit.
	 */
	stop(): boolean {
		if (this.endedAt !== undefined || this.pid === undefined) return false;
		const pgid = this.pid;
		this.stopRequested = true;
		if (!POSIX) {
			killProcessTree(pgid);
			return true;
		}
		signalGroup(pgid, "SIGTERM");
		this.escalation ??= setTimeout(() => {
			if (this.endedAt === undefined && processGroupAlive(pgid))
				signalGroup(pgid, "SIGKILL");
		}, this.stopGraceMs);
		this.escalation.unref?.();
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

	/**
	 * Keep the log within `maxBytes`: past it, empty the file and say so in
	 * its first line. The run appends (O_APPEND), so its next writes follow
	 * the marker. Returns true when the log was emptied.
	 */
	enforceLogCap(maxBytes: number): boolean {
		const size = this.logSize();
		if (size <= maxBytes) return false;
		try {
			truncateSync(this.logPath, 0);
			this.resets += 1;
			appendFileSync(
				this.logPath,
				`[twin-sparrow: the log passed ${Math.round(maxBytes / 1024 / 1024)} MB and was emptied (${this.resets}×); earlier output is gone]\n`,
			);
			return true;
		} catch {
			return false;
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
				// Its own process group (pgid = pid), so a stop reaches everything it started.
				detached: true,
				env: env ?? getShellEnv(),
				stdio: ["ignore", fd, fd],
			});
			this.pid = child.pid;
			child.once("error", (error) => this.finish(null, null, error.message));
			child.once("exit", (code, signal) => this.shellExited(code, signal));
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

	private shellExited(
		code: number | null,
		signal: NodeJS.Signals | null,
	): void {
		this.shellExit = { code, signal };
		const pgid = this.pid;
		if (!POSIX || pgid === undefined || !processGroupAlive(pgid)) {
			this.finish(code, signal);
			return;
		}
		// Something it started still runs: the run lasts until the group empties.
		this.ranPastShell = true;
		this.groupPoll = setInterval(() => {
			if (!processGroupAlive(pgid)) this.finish(code, signal);
		}, this.groupPollMs);
		this.groupPoll.unref?.();
	}

	private finish(
		code: number | null,
		signal: NodeJS.Signals | null,
		error?: string,
	): void {
		if (this.endedAt !== undefined) return;
		if (this.groupPoll) clearInterval(this.groupPoll);
		if (this.escalation) clearTimeout(this.escalation);
		this.groupPoll = undefined;
		this.escalation = undefined;
		this.endedAt = this.now();
		this.exitCode = code;
		this.signal = signal;
		if (error !== undefined) this.error = error;
		for (const listener of this.exitListeners) listener(this);
		this.exitListeners.clear();
	}
}
