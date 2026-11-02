/**
 * The runs' last line of defence: a process outside ours that stops every
 * live run once we are gone, however we went — a crash, an out-of-memory
 * kill, SIGKILL — none of which lets our own exit code run.
 *
 * One small `sh` per process reads a pipe whose write end only we hold.
 * We send `+<pgid>` as a run starts and `-<pgid>` as it ends. When we die the
 * kernel closes the pipe, `read` sees end-of-file, and the watchdog sends
 * SIGTERM to every group still registered, then SIGKILL after the grace
 * period. A closed pipe cannot be mistaken the way a polled, reusable PID
 * can, and an ended run is unregistered before its group id could be reused.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { STOP_GRACE_MS } from "./background-run.js";

/** Group ids are decimal; anything else is never written to the pipe. */
const GROUP = /^[1-9]\d*$/;

export function watchdogScript(graceSeconds: number): string {
	return [
		'groups=" "',
		"while IFS= read -r line; do",
		'  case "$line" in',
		// biome-ignore lint/suspicious/noTemplateCurlyInString: shell parameter expansion
		'    +*) groups="$groups${line#+} " ;;',
		// biome-ignore lint/suspicious/noTemplateCurlyInString: shell parameter expansion
		'    -*) groups=$(printf "%s" "$groups" | sed "s/ ${line#-} / /g") ;;',
		"  esac",
		"done",
		'for g in $groups; do kill -TERM -"$g" 2>/dev/null; done',
		`sleep ${graceSeconds}`,
		'for g in $groups; do kill -KILL -"$g" 2>/dev/null; done',
	].join("\n");
}

export class RunWatchdog {
	private child: ChildProcess | undefined;
	private failed = false;
	/** Every live group, replayed if the watchdog ever has to be started again. */
	private readonly groups = new Set<number>();

	constructor(private readonly graceMs = STOP_GRACE_MS) {}

	/** The watchdog's own pid, while it runs. */
	get pid(): number | undefined {
		return this.child?.pid;
	}

	/** Groups the watchdog will stop if we die. */
	get registered(): ReadonlySet<number> {
		return this.groups;
	}

	register(pgid: number): void {
		if (!GROUP.test(String(pgid))) return;
		this.groups.add(pgid);
		this.send(`+${pgid}`);
	}

	unregister(pgid: number): void {
		if (!this.groups.delete(pgid)) return;
		this.send(`-${pgid}`);
	}

	/** Stop the watchdog without letting it act (tests; never on our exit). */
	dispose(): void {
		this.child?.kill("SIGKILL");
		this.child = undefined;
	}

	private send(line: string): void {
		// Nothing to tell a watchdog that is not running: the set already changed.
		if (!this.child && line.startsWith("-")) return;
		const fresh = !this.child;
		const child = this.ensure();
		if (!child?.stdin?.writable) return;
		// A new watchdog learns every live group, not just this change.
		const lines = fresh ? [...this.groups].map((pgid) => `+${pgid}`) : [line];
		if (lines.length > 0) child.stdin.write(`${lines.join("\n")}\n`);
	}

	private ensure(): ChildProcess | undefined {
		if (this.child || this.failed || process.platform === "win32")
			return this.child;
		try {
			const child = spawn(
				"/bin/sh",
				["-c", watchdogScript(Math.max(1, Math.ceil(this.graceMs / 1000)))],
				{
					// Its own process group: a terminal hangup aimed at ours
					// must not take the watchdog down with us.
					detached: true,
					stdio: ["pipe", "ignore", "ignore"],
				},
			);
			// A dead watchdog must never crash us through its pipe.
			child.stdin?.on("error", () => {});
			child.once("error", () => {
				this.failed = true;
				this.child = undefined;
			});
			child.once("exit", () => {
				if (this.child === child) this.child = undefined;
			});
			// Neither the process nor its pipe may keep us alive.
			child.unref();
			(child.stdin as { unref?: () => void } | null)?.unref?.();
			this.child = child;
			return child;
		} catch {
			this.failed = true;
			return undefined;
		}
	}
}
