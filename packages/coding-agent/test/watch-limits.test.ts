import { spawn } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ExtensionAPI } from "../src/core/extensions/types.js";
import {
	noteShellEvidence,
	readShellEvidence,
} from "../src/core/shell-evidence.js";
import {
	BackgroundRun,
	processGroupAlive,
} from "../src/core/watches/background-run.js";
import { attributeShellPosts } from "../src/core/watches/coms-mailbox.js";
import {
	RunWatchdog,
	watchdogScript,
} from "../src/core/watches/run-watchdog.js";
import {
	bindWatches,
	formatRunArrival,
} from "../src/core/watches/watch-extension.js";
import {
	pruneRunLogs,
	WatchRegistry,
} from "../src/core/watches/watch-registry.js";
import { createWorkingState } from "../src/core/working-state.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => initTheme("dark", true));

const roots: string[] = [];
const runs: BackgroundRun[] = [];
function scratch(): string {
	const root = mkdtempSync(join(tmpdir(), "watch-limits-"));
	roots.push(root);
	return root;
}
function run(command: string, options: { stopGraceMs?: number } = {}) {
	const root = scratch();
	const started = new BackgroundRun({
		id: `r${runs.length + 1}`,
		command,
		cwd: root,
		origin: "companion",
		logDir: join(root, "logs"),
		groupPollMs: 50,
		...options,
	});
	runs.push(started);
	return started;
}
function ended(target: BackgroundRun): Promise<BackgroundRun> {
	return new Promise((resolve) => target.onExit(resolve));
}
function alive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}
afterEach(() => {
	for (const target of runs.splice(0)) {
		if (target.pid !== undefined && target.endedAt === undefined) {
			try {
				process.kill(-target.pid, "SIGKILL");
			} catch {}
		}
	}
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

describe("a stop is graceful, then certain", () => {
	it("sends SIGTERM first, so a server can shut down cleanly", async () => {
		const server = run(
			"trap 'echo closing cleanly; exit 0' TERM; echo serving; while :; do sleep 0.05; done",
		);
		await vi.waitFor(() => expect(server.tail(1)).toEqual(["serving"]));
		const exit = ended(server);
		expect(server.stop()).toBe(true);
		await exit;
		expect(server.tail(1)).toEqual(["closing cleanly"]);
		expect(server.status).toBe("stopped");
		expect(server.outcome).toBe("stopped");
	});

	it("escalates to SIGKILL after the grace period when SIGTERM is ignored", async () => {
		const stubborn = run(
			"trap '' TERM; echo ignoring; while :; do sleep 0.05; done",
			{ stopGraceMs: 300 },
		);
		await vi.waitFor(() => expect(stubborn.tail(1)).toEqual(["ignoring"]));
		const exit = ended(stubborn);
		const askedAt = Date.now();
		stubborn.stop();
		await new Promise((resolve) => setTimeout(resolve, 150));
		expect(stubborn.stopping).toBe(true);
		await exit;
		expect(Date.now() - askedAt).toBeGreaterThanOrEqual(250);
		expect(stubborn.status).toBe("stopped");
	});
});

describe("a run is its process group, not its shell", () => {
	it("stays running while something it started still runs, and keeps its output", async () => {
		const job = run("(sleep 0.6; echo late) & echo early");
		await vi.waitFor(() => expect(job.shellExit).toBeDefined());
		expect(job.status).toBe("running");
		expect(job.outlivedShell).toBe(true);
		await ended(job);
		expect(job.ranPastShell).toBe(true);
		expect(job.tail(5)).toEqual(["early", "late"]);
		// Its shell's clean exit says nothing of what it left running: no
		// status reached us for that, so it proves nothing either way.
		expect(job.outcome).toBe("ended");
		const arrival = formatRunArrival(job);
		expect(arrival.content).toContain("Its shell exited first");
		expect(arrival.details).not.toHaveProperty("shellEvidence");
	});

	it("reaches what the shell left behind when stopped", async () => {
		const job = run("sleep 30 & echo started");
		await vi.waitFor(() => expect(job.outlivedShell).toBe(true));
		const pgid = job.pid ?? 0;
		expect(processGroupAlive(pgid)).toBe(true);
		const exit = ended(job);
		job.stop();
		await exit;
		expect(processGroupAlive(pgid)).toBe(false);
		expect(job.status).toBe("stopped");
	});
});

describe("what a run proves", () => {
	it("a death by a signal we did not send is a failure, never a success", async () => {
		const job = run("sleep 30");
		await vi.waitFor(() => expect(job.pid).toBeDefined());
		const exit = ended(job);
		process.kill(job.pid ?? 0, "SIGKILL");
		await exit;
		expect(job.exitCode).toBeNull();
		expect(job.outcome).toBe("failed");
		const { details } = formatRunArrival(job);
		expect(details).toMatchObject({
			failed: true,
			shellEvidence: { isError: true },
		});
	});

	it("a stopped run carries no evidence either way", async () => {
		const job = run("sleep 30");
		const exit = ended(job);
		job.stop();
		await exit;
		const arrival = formatRunArrival(job);
		expect(arrival.details).not.toHaveProperty("shellEvidence");
		expect(arrival.content).toContain("proves nothing either way");
	});

	it("a finished test run is verification evidence, read as bash results are", async () => {
		const passing = run("echo vitest; echo 'Tests 12 passed (12)'");
		await ended(passing);
		const { details } = formatRunArrival(passing);
		const state = noteShellEvidence(createWorkingState(), details);
		expect(state.verification.completed).toContain(
			`Verification via bash: ${passing.command}`,
		);

		const failing = run("echo 'FAIL test/x.test.ts'; exit 1");
		await ended(failing);
		const failed = noteShellEvidence(
			createWorkingState(),
			formatRunArrival(failing).details,
		);
		expect(failed.openQuestions).toContain(
			`Verification failed for ${failing.command}`,
		);
	});

	it("ignores malformed evidence", () => {
		expect(readShellEvidence(undefined)).toBeUndefined();
		expect(
			readShellEvidence({ shellEvidence: { command: "" } }),
		).toBeUndefined();
		expect(
			readShellEvidence({
				shellEvidence: { command: "x", output: 1, isError: false },
			}),
		).toBeUndefined();
		const state = createWorkingState();
		expect(noteShellEvidence(state, { kind: "coms" })).toBe(state);
	});
});

describe("logs are bounded and pruned", () => {
	it("empties a live log past its cap and says so in its first line", async () => {
		const noisy = run(
			"head -c 20000 /dev/zero | tr '\\0' x; echo; echo after; sleep 30",
		);
		await vi.waitFor(() => expect(noisy.logSize()).toBeGreaterThan(20000));
		expect(noisy.enforceLogCap(4096)).toBe(true);
		const log = readFileSync(noisy.logPath, "utf8");
		expect(log.length).toBeLessThan(4096);
		expect(log.split("\n")[0]).toMatch(/^\[twin-sparrow: the log passed/);
		expect(noisy.logResets).toBe(1);
		expect(noisy.enforceLogCap(4096)).toBe(false);
		const exit = ended(noisy);
		noisy.stop();
		await exit;
		expect(formatRunArrival(noisy).content).toContain("emptied 1×");
	});

	it("prunes only old folders of processes that are gone", () => {
		const root = scratch();
		const now = Date.now();
		const old = (now - 2 * 24 * 60 * 60 * 1000) / 1000;
		const folder = (name: string, aged: boolean) => {
			const dir = join(root, name);
			mkdirSync(dir);
			writeFileSync(join(dir, "r1.log"), "x");
			if (aged) utimesSync(dir, old, old);
			return dir;
		};
		const goneOld = folder("900001", true);
		folder("900002", false);
		folder(String(process.pid), true);
		folder("900003", true);
		folder("notes", true);
		const removed = pruneRunLogs(root, {
			now,
			isAlive: (pid) => pid === 900003,
		});
		expect(removed).toEqual([goneOld]);
	});
});

describe("the watchdog outlives a killed Twin", () => {
	it("is a plain pipe reader that terminates, waits, then kills", () => {
		const script = watchdogScript(3);
		expect(script).toContain("while IFS= read -r line");
		expect(script).toMatch(/kill -TERM[\s\S]*sleep 3[\s\S]*kill -KILL/);
	});

	it("remembers only well-formed live groups", () => {
		const watchdog = new RunWatchdog(1000);
		try {
			watchdog.register(424242);
			watchdog.register(0);
			watchdog.register(-5);
			expect([...watchdog.registered]).toEqual([424242]);
			watchdog.unregister(424242);
			expect(watchdog.registered.size).toBe(0);
		} finally {
			watchdog.dispose();
		}
	});

	it("stops a run when its Twin process is SIGKILLed", async () => {
		const root = scratch();
		const registryUrl = pathToFileURL(
			join(__dirname, "../src/core/watches/watch-registry.ts"),
		).href;
		const script = join(root, "twin.mts");
		writeFileSync(
			script,
			[
				`const { WatchRegistry } = await import(${JSON.stringify(registryUrl)});`,
				"const registry = new WatchRegistry();",
				`const run = registry.startRun({ command: "sleep 300", cwd: ${JSON.stringify(root)}, origin: "companion", logDir: ${JSON.stringify(join(root, "logs"))} });`,
				'console.log("RUN_PID " + run.pid);',
				"setInterval(() => {}, 1000);",
			].join("\n"),
		);
		const twin = spawn(process.execPath, ["--import", "tsx", script], {
			cwd: join(__dirname, ".."),
			stdio: ["ignore", "pipe", "inherit"],
		});
		const runPid = await new Promise<number>((resolve, reject) => {
			let out = "";
			twin.stdout?.on("data", (chunk) => {
				out += chunk;
				const match = out.match(/RUN_PID (\d+)/);
				if (match) resolve(Number(match[1]));
			});
			twin.once("exit", () => reject(new Error(`twin exited early: ${out}`)));
		});
		try {
			expect(alive(runPid)).toBe(true);
			twin.kill("SIGKILL");
			await vi.waitFor(() => expect(alive(runPid)).toBe(false), {
				timeout: 4000,
				interval: 100,
			});
		} finally {
			if (alive(runPid)) process.kill(-runPid, "SIGKILL");
		}
	}, 15_000);
});

describe("a seat learned from a coms written through bash", () => {
	it("claims what the command named, or the one new post on its route", () => {
		const reply = "57--pi-to-claude--holds-resolved.md";
		const theirs = "58--claude-to-pi--meanwhile.md";
		expect(
			attributeShellPosts(`cat > coms/${reply} <<'EOF'\nx\nEOF`, [
				reply,
				theirs,
			]),
		).toEqual([reply]);
		expect(
			attributeShellPosts(
				'N=57; cat > "coms/$N--pi-to-claude--holds-resolved.md"',
				[reply],
			),
		).toEqual([reply]);
	});

	it("never claims another seat's post that merely appeared meanwhile", () => {
		const theirs = "58--claude-to-pi--meanwhile.md";
		expect(attributeShellPosts("npm test", [theirs])).toEqual([]);
		// Route-only matching needs exactly one candidate.
		expect(
			attributeShellPosts('cat > "coms/$N--pi-to-claude--$S.md"', [
				"57--pi-to-claude--a.md",
				"58--pi-to-claude--b.md",
			]),
		).toEqual([]);
	});

	it("teaches the seat through the extension's bash observation", async () => {
		const root = scratch();
		const coms = join(root, "coms");
		mkdirSync(coms);
		writeFileSync(join(coms, "01--claude-to-pi--opening.md"), "o");
		const registry = new WatchRegistry({ watchdog: false });
		const handlers = new Map<
			string,
			(event: unknown, ctx: unknown) => unknown
		>();
		const api = {
			on: (name: string, handler: (event: unknown, ctx: unknown) => unknown) =>
				handlers.set(name, handler),
			registerTool: () => {},
			registerCommand: () => {},
			registerMessageRenderer: () => {},
			sendMessage: () => {},
			sendUserMessage: () => {},
		} as unknown as ExtensionAPI;
		bindWatches(api, registry);
		await handlers.get("session_start")?.(
			{},
			{
				cwd: root,
				hasUI: false,
				isIdle: () => true,
				ui: { setStatus: () => {}, notify: () => {} },
			},
		);
		expect(registry.mailboxes[0]?.seat).toBeUndefined();
		const command = `cat > coms/02--pi-to-claude--reply.md <<'EOF'\nreply\nEOF`;
		await handlers.get("tool_call")?.(
			{
				type: "tool_call",
				toolCallId: "t1",
				toolName: "bash",
				input: { command },
			},
			{},
		);
		writeFileSync(join(coms, "02--pi-to-claude--reply.md"), "reply");
		await handlers.get("tool_result")?.(
			{
				type: "tool_result",
				toolCallId: "t1",
				toolName: "bash",
				isError: false,
				input: { command },
			},
			{},
		);
		expect(registry.mailboxes[0]?.seat).toBe("pi");
		expect(registry.mailboxes[0]?.seatSource?.source).toBe("learned");
		registry.dispose();
	});
});
