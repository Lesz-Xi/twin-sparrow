import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@twin-sparrow/ai";
import type { TUI } from "@twin-sparrow/tui";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	type Frame,
	frameText,
	stageMessages,
} from "../scripts/frame-proof.js";
import { SessionManager } from "../src/core/session-manager.js";
import { OperationRailComponent } from "../src/modes/interactive/components/operation-rail.js";
import { PlanTodoComponent } from "../src/modes/interactive/components/plan-todo.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";
import { createHarness, type Harness } from "./suite/harness.js";

const harnesses: Harness[] = [];
const roots: string[] = [];

/** Select a real disk manager through the committed harness's factory boundary. */
async function createDiskHarness(manager: SessionManager): Promise<Harness> {
	const factory = vi
		.spyOn(SessionManager, "inMemory")
		.mockReturnValueOnce(manager);
	try {
		return await createHarness();
	} finally {
		factory.mockRestore();
	}
}

afterEach(() => {
	for (const harness of harnesses.splice(0)) harness.cleanup();
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
	vi.unstubAllEnvs();
});

describe("⌃O saved-session frame proof", () => {
	it("reopens the same facts and paints the real dock at 160/100/60 columns", async () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "0");
		vi.stubEnv("AURELIAN_EVENT_BRIDGE", "0");
		vi.stubEnv("AURELIAN_TERMINAL_IMAGES", "0");
		const root = mkdtempSync(join(tmpdir(), "ctrl-o-frame-"));
		roots.push(root);
		const h = await createDiskHarness(
			SessionManager.create(root, join(root, "sessions")),
		);
		harnesses.push(h);
		writeFileSync(join(h.tempDir, "source.ts"), "const value = 1;\n");
		writeFileSync(
			join(h.tempDir, "vitest"),
			"#!/bin/sh\nprintf 'fixture: 1 passed\\n'\n",
			{ mode: 0o755 },
		);
		writeFileSync(
			join(h.tempDir, "tsgo"),
			"#!/bin/sh\nprintf 'fixture: type error\\n'\nexit 1\n",
			{ mode: 0o755 },
		);
		h.setResponses([
			fauxAssistantMessage(
				fauxToolCall("plan_step", {
					action: "declare",
					steps: [
						"Trace the entrypoint",
						"Add the adapter",
						"Report the result",
					],
				}),
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage(
				[
					fauxToolCall("plan_step", { action: "start", step: "1" }),
					fauxToolCall("read", { path: "source.ts" }),
					fauxToolCall("plan_step", { action: "done", step: "1" }),
					fauxToolCall("plan_step", { action: "start", step: "2" }),
					fauxToolCall("edit", {
						path: "source.ts",
						edits: [
							{ oldText: "const value = 1;", newText: "const value = 2;" },
						],
					}),
					fauxToolCall("bash", { command: "./vitest run" }),
					fauxToolCall("bash", { command: "./tsgo --noEmit" }),
				],
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage(
				"The local check fixture passed; the typecheck fixture failed.",
			),
		]);
		await h.session.prompt("Import the small adapter");
		const savedFile = h.sessionManager.getSessionFile();
		if (!savedFile) throw new Error("Fixture did not persist a session");
		const reloaded = await createDiskHarness(SessionManager.open(savedFile));
		harnesses.push(reloaded);
		expect(reloaded.session.getPlanStepSnapshot()).toEqual(
			h.session.getPlanStepSnapshot(),
		);
		expect(reloaded.session.getPlanStepEffects()).toEqual(
			h.session.getPlanStepEffects(),
		);
		const frames: Frame[] = [];
		for (const width of [160, 100, 60]) {
			const dock = new PlanTodoComponent({
				ui: {
					terminal: { rows: 32 },
					requestRender: () => {},
				} as unknown as TUI,
				getSnapshot: () => reloaded.session.getPlanStepSnapshot(),
				getEffects: () => reloaded.session.getPlanStepEffects(),
				isLive: () => true,
			});
			dock.setExpanded(true);
			const stage = await stageMessages(reloaded.session.messages, {
				width,
				dock,
				theme: "graphite",
				hideThinking: true,
			});
			const frame = await stage.paint();
			frames.push(frame);
			expect(frameText(frame)).toContain("check failed");
			expect(frameText(frame)).toContain("↑↓ select · Enter details · Esc");
			expect(frameText(frame)).not.toContain("Changed  1 file  source.ts");
			expect(frameText(frame)).not.toContain("Checked  1 of 2");
			dock.focused = true;
			dock.handleInput("\r");
			const details = await stage.paint();
			frames.push(details);
			expect(frameText(details)).toContain("Changed  1 file  source.ts  +1 −1");
			expect(frameText(details)).toContain("Checked  1 of 2  × typecheck");
			expect(frameText(details)).toContain("✓ test run");
			stage.ui.stop();
			const out = process.env.CTRL_O_FRAME_PROOF_OUT;
			if (out) {
				mkdirSync(out, { recursive: true });
				for (const [name, capture] of [
					["dock", frame],
					["dock-details", details],
				] as const) {
					writeFileSync(join(out, `${name}-w${width}.txt`), frameText(capture));
					writeFileSync(join(out, `${name}-w${width}.ansi`), capture.ansi);
				}
			}
		}
		for (const frame of frames) {
			expect(frame.overflow).toEqual([]);
			expect(frameText(frame)).toContain("own list");
		}
	});

	it("paints a quiet no-list index with captured failures at 160/100/60 columns", async () => {
		initTheme("graphite");
		const ui = {
			terminal: { rows: 32 },
			requestRender: () => {},
		} as unknown as TUI;
		const card = new ToolTraceCardComponent();
		for (const [name, id, args, failed] of [
			["edit", "file", { path: "/private/fixture/source.ts" }, false],
			[
				"bash",
				"unknown",
				{ command: "printf 'PRIVATE_COMMAND_NOT_AN_INDEX_LABEL'" },
				true,
			],
			["bash", "check", { command: "./tsgo --noEmit" }, false],
		] as const) {
			const tool = new ToolExecutionComponent(
				name,
				id,
				args,
				{},
				undefined,
				ui,
				"/tmp",
			);
			tool.updateResult({
				content: [{ type: "text", text: "fixture captured output" }],
				isError: failed,
			});
			card.addTool(tool);
		}
		for (const width of [160, 100, 60]) {
			const dock = new OperationRailComponent({ ui, traceCard: card });
			dock.setExpanded(true);
			const stage = await stageMessages([], { width, dock, theme: "graphite" });
			const frame = await stage.paint();
			stage.ui.stop();
			const text = frameText(frame);
			expect(frame.overflow).toEqual([]);
			expect(text).toContain("source.ts");
			expect(text).toContain("Bash  command");
			expect(text).toContain("1 failed");
			expect(text).toContain("↑↓ select · Enter result · Esc");
			expect(text).not.toMatch(
				/PRIVATE_COMMAND_NOT_AN_INDEX_LABEL|private\/fixture|latest group|pinned group|Target:|Showing|\[x\]/,
			);
			const out = process.env.CTRL_O_FRAME_PROOF_OUT;
			if (out) {
				mkdirSync(out, { recursive: true });
				writeFileSync(join(out, `operations-w${width}.txt`), text);
				writeFileSync(join(out, `operations-w${width}.ansi`), frame.ansi);
			}
		}
	});
});
