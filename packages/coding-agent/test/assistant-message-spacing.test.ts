import { fauxAssistantMessage, fauxText, fauxToolCall } from "@twin-sparrow/ai";
import { Container, type TUI } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { AssistantMessageComponent } from "../src/modes/interactive/components/assistant-message.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

describe("AssistantMessageComponent transcript spacing", () => {
	it("keeps a blank row before visible prose when the message also has tool calls", () => {
		const message = fauxAssistantMessage(
			[
				fauxText("I’ll inspect the rendering path first."),
				fauxToolCall("read", { path: "message.ts" }),
			],
			{ stopReason: "toolUse" },
		);

		const lines = new AssistantMessageComponent(message).render(80);

		// The breath, then who speaks (unstamped here, so the whole companion), then the prose.
		expect(lines[0]).toBe("");
		expect(lines[1]).toContain("Twin-Sparrow");
		const prose = lines.findIndex((line) =>
			line.includes("I’ll inspect the rendering path first."),
		);
		expect(prose).toBeGreaterThan(1);
	});

	it.each([40, 80, 120])(
		"keeps exactly one blank line between prose and Bash at width %s",
		(width) => {
			const message = fauxAssistantMessage(
				[
					fauxText(
						"I’ll archive the results before running the next verification command.",
					),
					fauxToolCall("bash", { command: "npm test" }),
				],
				{ stopReason: "toolUse" },
			);
			const assistant = new AssistantMessageComponent(message);
			const root = new Container();
			root.addChild(assistant);
			const card = new ToolTraceCardComponent();
			root.addChild(card);
			const ui = {
				requestRender() {},
				requestFullRedrawPreservingViewport() {},
			} as unknown as TUI;
			for (const id of ["first", "second"]) {
				const tool = new ToolExecutionComponent(
					"bash",
					id,
					{ command: `echo ${id}` },
					{},
					undefined,
					ui,
					"/tmp",
				);
				tool.updateResult({
					content: [{ type: "text", text: "ok" }],
					isError: false,
				});
				card.addTool(tool);
			}
			for (let repaint = 0; repaint < 2; repaint += 1) {
				assistant.updateContent(message);
				const lines = root.render(width).map(stripAnsiForHitTest);
				const first = lines.findIndex(
					(line) => line.includes("Bash") && line.includes("first"),
				);
				const second = lines.findIndex(
					(line) => line.includes("Bash") && line.includes("second"),
				);
				expect(first).toBeGreaterThan(1);
				expect(lines[first - 1].trim()).toBe("");
				expect(lines[first - 2].trim()).not.toBe("");
				// Existing inter-tool rhythm remains one blank row, not two.
				expect(second - first).toBe(2);
			}
		},
	);

	it.each([40, 80, 120])(
		"keeps one gap between consecutive tool groups at width %s",
		(width) => {
			const root = new Container();
			const ui = {
				requestRender() {},
				requestFullRedrawPreservingViewport() {},
			} as unknown as TUI;
			const cards: ToolTraceCardComponent[] = [];
			for (const [index, toolName] of ["read", "read", "bash"].entries()) {
				const card = new ToolTraceCardComponent();
				const tool = new ToolExecutionComponent(
					toolName,
					`call-${index}`,
					toolName === "bash" ? { command: "echo final" } : { path: "app.ts" },
					{},
					undefined,
					ui,
					"/tmp",
				);
				tool.updateResult({
					content: [{ type: "text", text: "ok" }],
					isError: false,
				});
				card.addTool(tool);
				root.addChild(card);
				cards.push(card);
				// Tool-only assistant chunks between groups must add no competing gap.
				root.addChild(
					new AssistantMessageComponent(
						fauxAssistantMessage(fauxToolCall("read", { path: "app.ts" }), {
							stopReason: "toolUse",
						}),
					),
				);
			}
			for (let pass = 0; pass < 3; pass += 1) {
				const lines = root.render(width).map(stripAnsiForHitTest);
				const headers = lines.flatMap((line, row) =>
					/^\s*▸ (Read|Bash)\b/.test(line) ? [row] : [],
				);
				expect(headers).toHaveLength(3);
				expect(headers[1] - headers[0]).toBe(2);
				expect(headers[2] - headers[1]).toBe(2);
				for (const header of headers.slice(1))
					expect(lines[header - 1].trim()).toBe("");
			}
			// Appending a new operation after an already-painted card preserves its gap.
			const extra = new ToolExecutionComponent(
				"bash",
				"extra",
				{ command: "echo extra" },
				{},
				undefined,
				ui,
				"/tmp",
			);
			cards[1].addTool(extra);
			const lines = root.render(width).map(stripAnsiForHitTest);
			const headers = lines.flatMap((line, row) =>
				/^\s*▸ (Read|Bash)\b/.test(line) ? [row] : [],
			);
			for (let i = 1; i < headers.length; i += 1)
				expect(headers[i] - headers[i - 1]).toBe(2);
		},
	);

	it("does not remove the prose gap when a streaming response gains tool calls", () => {
		const component = new AssistantMessageComponent(
			fauxAssistantMessage(fauxText("Checking next.")),
		);
		expect(component.render(80).at(-1)).toBe("");
		component.updateContent(
			fauxAssistantMessage(
				[
					fauxText("Checking next."),
					fauxToolCall("bash", { command: "npm test" }),
				],
				{ stopReason: "toolUse" },
			),
		);
		expect(component.render(80).at(-1)).toBe("");
	});

	it("does not add a blank row to tool-only messages", () => {
		const message = fauxAssistantMessage(
			fauxToolCall("read", { path: "message.ts" }),
			{ stopReason: "toolUse" },
		);

		expect(new AssistantMessageComponent(message).render(80)).toEqual([]);
	});
});
