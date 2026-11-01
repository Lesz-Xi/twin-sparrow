import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { type FileEntry, SessionManager } from "../src/core/session-manager.js";
import {
	type ArcRecall,
	buildArcRecall,
	readArcRecall,
} from "../src/modes/interactive/components/arc-recall.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import {
	InteractiveMode,
	StartupBannerComponent,
} from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const user = (text: string) =>
	({
		type: "message",
		message: { role: "user", content: [{ type: "text", text }] },
	}) as unknown as FileEntry;
const assistant = (text: string) =>
	({
		type: "message",
		message: { role: "assistant", content: [{ type: "text", text }] },
	}) as unknown as FileEntry;
let callId = 0;
/** An assistant turn with tool calls, each followed by its result. */
const turn = (
	text: string,
	...calls: {
		name: string;
		path: string;
		arg?: "path" | "file_path";
		failed?: boolean;
	}[]
): FileEntry[] => {
	const ids = calls.map(() => `call-${++callId}`);
	return [
		{
			type: "message",
			message: {
				role: "assistant",
				content: [
					{ type: "text", text },
					...calls.map(({ name, path, arg = "path" }, index) => ({
						type: "toolCall",
						id: ids[index],
						name,
						arguments: { [arg]: path },
					})),
				],
			},
		},
		...calls.map(({ failed }, index) => ({
			type: "message",
			message: {
				role: "toolResult",
				toolCallId: ids[index],
				isError: Boolean(failed),
				content: [{ type: "text", text: failed ? "error" : "ok" }],
			},
		})),
	] as unknown as FileEntry[];
};

const dirs: string[] = [];
afterEach(() => {
	for (const dir of dirs.splice(0))
		rmSync(dir, { recursive: true, force: true });
});
beforeAll(() => initTheme("dark", true));

describe("recalling a thread from its own record", () => {
	it("takes the goal from the first prompt, then the latest ask, reply and changed files", () => {
		const recall = buildArcRecall([
			user("Redesign the TUI start screen\nwith Folio's layout"),
			...turn("Reading the banner.", { name: "read", path: "/a/banner.ts" }),
			...turn(
				"Edited.\nMore detail.",
				{ name: "edit", path: "/a/footer.ts" },
				{ name: "write", path: "/a/arc.ts" },
			),
			user("Remove the COMMANDS title"),
			...turn(
				"Done — the head now shows the position only.",
				{ name: "edit", path: "/a/select-list.ts" },
				{ name: "edit", path: "/a/footer.ts" },
				{ name: "edit", path: "/a/editor.ts" },
			),
		]);
		expect(recall).toEqual<ArcRecall>({
			goal: "Redesign the TUI start screen",
			lastAsk: "Remove the COMMANDS title",
			lastReply: "Done — the head now shows the position only.",
			files: ["select-list.ts", "footer.ts", "editor.ts"],
			prompts: 2,
		});
	});

	it("counts only changes that landed, under either argument name", () => {
		const recall = buildArcRecall([
			user("Fix the footer and the banner"),
			...turn(
				"Editing.",
				{ name: "edit", path: "/a/footer.ts", arg: "file_path" },
				{ name: "edit", path: "/a/broken.ts", failed: true },
				{ name: "write", path: "/a/new.ts" },
			),
		]);
		expect(recall.files).toEqual(["footer.ts", "new.ts"]);
	});

	it("lets a short opener give way to the first substantive prompt", () => {
		const recall = buildArcRecall([
			user("Hey"),
			assistant("Hello."),
			user("Check whether Twin-Sparrow can use Opus 5.5 through the API"),
			assistant("It can."),
		]);
		expect(recall.goal).toBe(
			"Check whether Twin-Sparrow can use Opus 5.5 through the API",
		);
		expect(recall).not.toHaveProperty("lastAsk");
		expect(buildArcRecall([user("Hey"), user("hi there")]).goal).toBe("Hey");
	});

	it("prefers a compaction's Goal, and names a command-opened thread by its command", () => {
		const compacted = buildArcRecall([
			user("hey"),
			{
				type: "compaction",
				summary: "## Goal\nShip the calibration sheet.\n\n## Progress\n…",
			} as unknown as FileEntry,
		]);
		expect(compacted.goal).toBe("Ship the calibration sheet.");
		expect(compacted.lastAsk).toBe("hey");
		const wokeUp = buildArcRecall([
			{ type: "custom_message", customType: "wake-up" } as unknown as FileEntry,
			assistant("Reading SOUL.md"),
		]);
		expect(wokeUp.goal).toBe("/wake-up");
		expect(wokeUp.prompts).toBe(0);
		expect(buildArcRecall([])).toEqual({ files: [], prompts: 0 });
	});

	it("reads a real session file", async () => {
		const dir = mkdtempSync(join(tmpdir(), "ts-recall-"));
		dirs.push(dir);
		const session = SessionManager.create("/tmp/project", dir);
		session.appendMessage({
			role: "user",
			content: [{ type: "text", text: "Find the scroll bug" }],
			timestamp: Date.now(),
		});
		session.appendMessage(
			fauxAssistantMessage(fauxText("It is not a scroll bug.")),
		);
		const file = session.getSessionFile();
		if (!file) throw new Error("expected a persisted session file");
		const recall = await readArcRecall(file);
		expect(recall.goal).toBe("Find the scroll bug");
		expect(recall.lastReply).toBe("It is not a scroll bug.");
		await expect(readArcRecall(join(dir, "missing.jsonl"))).rejects.toThrow();
	});
});

const NOW = new Date(2026, 9, 30, 20, 15);
const arcs = Array.from({ length: 7 }, (_, index) => ({
	title: `Thread ${index + 1}`,
	modified: new Date(NOW.getTime() - (index + 1) * 60_000),
	path: `/s/${index + 1}.jsonl`,
}));

function banner(recall: (path: string) => Promise<ArcRecall>) {
	const onChange = vi.fn();
	const component = new StartupBannerComponent({
		cwd: "/tmp",
		version: "4.12",
		now: () => NOW,
		recall,
		onChange,
	});
	component.setRecentArcs(arcs);
	return { component, onChange };
}
const screen = (component: StartupBannerComponent) =>
	component.render(110).map(stripAnsiForHitTest).join("\n");

describe("threads on the start screen", () => {
	it("shows three threads and leaves the screen once the conversation begins", () => {
		const { component } = banner(async () => ({ files: [], prompts: 0 }));
		const text = screen(component);
		expect(text).toContain("Thread 3");
		expect(text).not.toContain("Thread 4");
		expect(text).not.toContain("Thread 5");
		expect(text).not.toContain("Thread 6");
		expect(text).toContain("→  ↵");
		component.dismissThreads();
		expect(screen(component)).not.toContain("Thread 1");
		expect(component.hasResumableArcs()).toBe(false);
		expect(component.openRecall()).toBe(false);
		// The head and the greeting stay; only the threads step aside.
		expect(screen(component)).toContain("Good evening, Chief.");
	});

	it("opens a recall under the selected thread, follows the selection and closes", async () => {
		const recall = vi.fn(async (path: string) => ({
			goal: `Goal of ${path}`,
			lastAsk: "Remove the title",
			lastReply: "Done.",
			files: ["footer.ts"],
			prompts: 3,
		}));
		const { component, onChange } = banner(recall);
		expect(component.openRecall()).toBe(true);
		expect(screen(component)).toContain("reading this thread…");
		await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
		let text = screen(component);
		expect(text).toMatch(/goal {3}Goal of \/s\/1\.jsonl/);
		expect(text).toContain('last   "Remove the title" → Done.');
		expect(text).toContain("files  footer.ts");
		expect(text).toContain("3 prompts · ← close");
		expect(text).toContain("←  ↵");
		component.moveArcSelection(1);
		await vi.waitFor(() => expect(recall).toHaveBeenCalledWith("/s/2.jsonl"));
		await vi.waitFor(() =>
			expect(screen(component)).toContain("Goal of /s/2.jsonl"),
		);
		expect(component.closeRecall()).toBe(true);
		text = screen(component);
		expect(text).not.toContain("goal ");
		expect(component.closeRecall()).toBe(false);
	});

	it("says so when a thread cannot be read", async () => {
		const { component, onChange } = banner(async () => {
			throw new Error("gone");
		});
		component.openRecall();
		await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
		expect(screen(component)).toContain("this thread could not be read");
	});

	it("routes → and ← on an empty prompt to the recall", () => {
		const { component } = banner(async () => ({ files: [], prompts: 1 }));
		const requestRender = vi.fn();
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			startupBannerComponent: component,
			chatContainer: { children: [component] },
			keybindings: new KeybindingsManager(),
			ui: { requestRender },
		}) as { tryStartScreenKey(data: string): boolean };
		expect(mode.tryStartScreenKey("\x1b[D")).toBe(false);
		expect(mode.tryStartScreenKey("\x1b[C")).toBe(true);
		expect(mode.tryStartScreenKey("\x1b[D")).toBe(true);
		component.dismissThreads();
		expect(mode.tryStartScreenKey("\x1b[C")).toBe(false);
	});
});
