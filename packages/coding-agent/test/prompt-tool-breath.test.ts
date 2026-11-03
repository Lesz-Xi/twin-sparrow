import { fauxAssistantMessage, fauxText, fauxToolCall } from "@twin-sparrow/ai";
import { type Component, Container, Text } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { parseSkillBlock } from "../src/core/agent-session.js";
import { AssistantMessageComponent } from "../src/modes/interactive/components/assistant-message.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { SkillInvocationMessageComponent } from "../src/modes/interactive/components/skill-invocation-message.js";
import { UserMessageComponent } from "../src/modes/interactive/components/user-message.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

type TraceCard = Component & { addTool(component: Component): void };

/** InteractiveMode's tool-trace wiring, with only what it touches. */
function transcript(
	chief: Component,
	reply: "tool-only" | "prose" = "tool-only",
) {
	const chatContainer = new Container();
	chatContainer.addChild(chief);
	const message =
		reply === "prose"
			? fauxAssistantMessage(
					[fauxText("Looking."), fauxToolCall("read", { path: "a.md" })],
					{ stopReason: "toolUse" },
				)
			: fauxAssistantMessage(fauxToolCall("read", { path: "a.md" }), {
					stopReason: "toolUse",
				});
	chatContainer.addChild(new AssistantMessageComponent(message));
	const mode = Object.assign(Object.create(InteractiveMode.prototype), {
		chatContainer,
		streamingMessage: undefined,
		lastAssistantMessageHadVisibleContent: reply === "prose",
		turnHadToolTraceCard: false,
		turnThinkingSurfaceUsed: false,
		activeToolTraceCard: undefined,
		activeToolTraceTail: undefined,
		previousTurnToolTraceCard: undefined,
		previousTurnToolTraceTail: undefined,
	}) as unknown as {
		activeToolTraceCard: TraceCard | undefined;
		ensureToolTraceCardForCurrentTrace(): TraceCard;
	};
	const addRow = (row: string) =>
		mode.ensureToolTraceCardForCurrentTrace().addTool(new Text(row, 0, 0));
	const lines = () =>
		chatContainer.render(80).map((line) => stripAnsiForHitTest(line).trimEnd());
	return { mode, addRow, lines };
}

describe("one breath between Chief's prompt and the first tool row", () => {
	it("puts one blank row under the prompt, and leaves the cards' own rhythm", () => {
		const { mode, addRow, lines } = transcript(
			new UserMessageComponent("find me this paper"),
		);
		addRow("▸ Read web-tool-routing.md");
		addRow("▸ Read SKILL.md");
		// A later step's card follows the first card, not the prompt.
		mode.activeToolTraceCard = undefined;
		addRow("▸ Read image-1.png");
		expect(lines()).toEqual([
			" ⏵ find me this paper",
			"",
			"▸ Read web-tool-routing.md",
			"▸ Read SKILL.md",
			"",
			"▸ Read image-1.png",
			"",
		]);
	});

	it("adds none after a skill invoked with no words: it ends in its own", () => {
		const skill = parseSkillBlock(
			'<skill name="think-different" location="/skills/think-different/SKILL.md">\nbody\n</skill>',
		);
		if (!skill) throw new Error("expected a skill block");
		const { addRow, lines } = transcript(
			new SkillInvocationMessageComponent(skill),
		);
		addRow("▸ Read SKILL.md");
		const rendered = lines();
		const row = rendered.indexOf("▸ Read SKILL.md");
		expect(rendered[row - 1]).toBe("");
		expect(rendered[row - 2]).toContain("think-different");
	});

	it("adds none when prose came first: the prose brings its own", () => {
		const { addRow, lines } = transcript(
			new UserMessageComponent("find me this paper"),
			"prose",
		);
		addRow("▸ Read a.md");
		expect(lines()).toEqual([
			" ⏵ find me this paper",
			"",
			"◌◭ Twin-Sparrow",
			" Looking.",
			"",
			"▸ Read a.md",
			"",
		]);
	});
});
