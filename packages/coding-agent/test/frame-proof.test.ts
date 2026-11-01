import type { AgentMessage } from "@twin-sparrow/agent";
import {
	fauxAssistantMessage,
	fauxText,
	fauxThinking,
	fauxToolCall,
} from "@twin-sparrow/ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	diffFrames,
	type Frame,
	frameText,
	type StageOptions,
	stageMessages,
} from "../scripts/frame-proof.js";
import { setTranscriptFocusMode } from "../src/modes/interactive/components/message-rhythm.js";

/**
 * Frame proof, layers 1–3 (plan 12): a synthetic two-turn transcript (no
 * private words) painted through the real TUI into a headless terminal.
 * A Codex turn whose thinking is headings only, with a tool call; a Claude
 * turn with real reasoning and a witness line.
 *
 * A changed golden is a visual change: read its diff, then accept it with
 * `npx vitest run test/frame-proof.test.ts -u`.
 */

const user = (text: string): AgentMessage =>
	({ role: "user", content: text, timestamp: 0 }) as AgentMessage;

const toolResult = (id: string, name: string, text: string): AgentMessage =>
	({
		role: "toolResult",
		toolCallId: id,
		toolName: name,
		content: [{ type: "text", text }],
		isError: false,
		timestamp: 0,
	}) as AgentMessage;

const led = (
	message: ReturnType<typeof fauxAssistantMessage>,
	companion: "solaris" | "atoman",
): AgentMessage => ({ ...message, companion }) as AgentMessage;

const TRANSCRIPT: readonly AgentMessage[] = [
	user("Chief, read web-tool-routing.md and find me this paper"),
	led(
		fauxAssistantMessage(
			[
				fauxThinking("**Reading routing docs**"),
				fauxToolCall(
					"read",
					{ path: "docs/web-tool-routing.md" },
					{ id: "t1" },
				),
			],
			{ stopReason: "toolUse" },
		),
		"solaris",
	),
	toolResult("t1", "read", "# Routing\nTinyFish by default."),
	led(
		fauxAssistantMessage([
			fauxThinking("**Checking paper links**"),
			fauxText(
				"Found it: “Training Foundation Models with a Single Algorithm”.\n\n- arXiv paper page\n- Authors’ project page",
			),
		]),
		"solaris",
	),
	user("Which glyph should mark my prompt?"),
	led(
		fauxAssistantMessage([
			fauxThinking(
				"Weighing which glyph the font really has\n\nThe profile names Monaco, but the large circle is in none of the four fonts; the black circle is in three of them.",
			),
			fauxText(
				"The triangle ⏵: single-width in every terminal.\n<witness>It is borrowed from a fallback font; look at it in Aurelian.</witness>",
			),
		]),
		"atoman",
	),
];

async function frameOf(options: StageOptions): Promise<Frame> {
	return (await stageMessages(TRANSCRIPT, options)).paint();
}

// These goldens describe a standalone terminal, not the host running Vitest.
// Embedded rendering is exercised explicitly below and by composer-width tests.
beforeEach(() => {
	vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "0");
	vi.stubEnv("AURELIAN_EVENT_BRIDGE", "0");
});
afterEach(() => {
	vi.unstubAllEnvs();
	setTranscriptFocusMode("ship");
});

describe("frame proof: golden frames (layer 3)", () => {
	for (const width of [60, 100, 160]) {
		for (const thinking of ["shown", "hidden"] as const) {
			it(`paints the transcript at ${width} columns, thinking ${thinking}`, async () => {
				const frame = await frameOf({
					width,
					hideThinking: thinking === "hidden",
				});
				// Invariants first: they say what is wrong, where a golden only says "changed".
				expect(frame.overflow).toEqual([]);
				const rows = frame.rows;
				const prompts = rows.filter(
					(row) => row.includes("Chief, read") || row.includes("Which glyph"),
				);
				expect(prompts).toHaveLength(2);
				for (const row of prompts) expect(row.trimStart()).toMatch(/^⏵ /);
				expect(rows.join("\n")).not.toContain("❯");
				// One blank row between Chief's prompt and what follows it.
				const first = rows.findIndex((row) => row.includes("Chief, read"));
				expect(rows[first + 1]?.trim()).toBe("");
				expect(rows[first + 2]?.trim()).not.toBe("");
				expect(rows.join("\n").includes("Reading routing docs")).toBe(
					thinking === "shown",
				);
				await expect(frameText(frame)).toMatchFileSnapshot(
					`./__frames__/transcript-w${width}-${thinking}.txt`,
				);
			});
		}
	}
});

describe("frame proof: clicks through the real handler (layer 2)", () => {
	it("a Codex heading alone is narration: clicking it changes nothing", async () => {
		const stage = await stageMessages(TRANSCRIPT, { width: 100 });
		const before = frameText(await stage.paint());
		const after = frameText(await stage.click("Reading routing docs"));
		expect(diffFrames(before, after)).toBe("");
	});

	it("a prompt naming a tool's file is never that tool's click target", async () => {
		const stage = await stageMessages(TRANSCRIPT, { width: 100 });
		const before = frameText(await stage.paint());
		// The first painted "web-tool-routing.md" is Chief's prompt.
		const after = frameText(await stage.click("web-tool-routing.md", 1));
		expect(diffFrames(before, after)).toBe("");
	});

	it("a tool row opens on a click and closes on the next", async () => {
		const stage = await stageMessages(TRANSCRIPT, { width: 100 });
		const closed = frameText(await stage.paint());
		expect(closed).not.toContain("TinyFish by default");
		// The second painted "web-tool-routing.md" is the tool row.
		const open = frameText(await stage.click("web-tool-routing.md", 2));
		expect(open).toContain("TinyFish by default");
		const again = frameText(await stage.click("web-tool-routing.md", 2));
		expect(diffFrames(closed, again)).toBe("");
	});

	it("a thought with reasoning behind it opens on a rail", async () => {
		const stage = await stageMessages(TRANSCRIPT, { width: 100 });
		const before = await stage.paint();
		const row = before.rows.find((r) => r.includes("Weighing which glyph"));
		expect(row?.trimStart()).toMatch(/^▸ /);
		const after = await stage.click("Weighing which glyph");
		const text = after.rows.join("\n");
		expect(text).toMatch(/▾ Weighing which glyph/);
		expect(text).toMatch(/│\s+The profile names Monaco/);
	});
});

describe("frame proof: the footer as painted (layer 1)", () => {
	it.each([false, true])(
		"paints Auto's effective mode in a physical terminal (embedded=%s)",
		async (embedded) => {
			vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", embedded ? "1" : "0");
			vi.stubEnv("AURELIAN_EVENT_BRIDGE", embedded ? "1" : "0");
			const frame = await frameOf({
				width: 120,
				focusMode: "reading",
				continuity: {
					focus: "auto",
					effectiveFocus: "reading",
					pole: "solaris",
				},
			});
			expect(frame.overflow).toEqual([]);
			expect(frameText(frame)).toContain("auto · reading focus");
		},
	);

	const footerRow = (frame: Frame) =>
		[...frame.rows].reverse().find((row) => row.trim() !== "") ?? "";

	it("shows the focus, a change of mode, and a waiting proposal on screen", async () => {
		expect(footerRow(await frameOf({ width: 120 }))).toMatch(/ship focus/);
		expect(
			footerRow(
				await frameOf({
					width: 120,
					focusMode: "review",
					continuity: { focus: "review", focusChanged: true },
				}),
			),
		).toMatch(/→ review focus/);
		// Plan 10's proposal was once drawn by a function nothing called: this
		// asserts the painted frame, not a formatter.
		expect(
			footerRow(
				await frameOf({
					width: 120,
					continuity: { focus: "ship", proposal: "review" },
				}),
			),
		).toMatch(/ship → review\? ⏎/);
	});
});
