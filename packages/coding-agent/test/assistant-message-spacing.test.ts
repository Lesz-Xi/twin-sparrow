import { fauxAssistantMessage, fauxText, fauxToolCall } from "@twin-sparrow/ai";
import { beforeAll, describe, expect, it } from "vitest";
import { AssistantMessageComponent } from "../src/modes/interactive/components/assistant-message.js";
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

		expect(lines[0]).toBe("");
		expect(lines[1]).toContain("I’ll inspect the rendering path first.");
	});

	it("does not add a blank row to tool-only messages", () => {
		const message = fauxAssistantMessage(
			fauxToolCall("read", { path: "message.ts" }),
			{ stopReason: "toolUse" },
		);

		expect(new AssistantMessageComponent(message).render(80)).toEqual([]);
	});
});
