import { fauxAssistantMessage, registerFauxProvider } from "@twin-sparrow/ai";
import { describe, expect, it } from "vitest";
import { Agent } from "../src/agent.js";

describe("provider request preparation seam", () => {
	it("prepares each request after consuming follow-ups, before context transformation", async () => {
		const faux = registerFauxProvider();
		const seen: string[] = [];
		const order: string[] = [];
		const agent = new Agent({
			initialState: { model: faux.getModel(), systemPrompt: "initial" },
			getApiKey: () => "faux",
			prepareModelRequest: async (context) => {
				const last = context.messages.filter((m) => m.role === "user").at(-1);
				const text =
					last?.role === "user" && typeof last.content === "string"
						? last.content
						: "unknown";
				order.push(`prepare:${text}`);
				return { systemPrompt: `prepared:${text}` };
			},
			transformContext: async (messages) => {
				order.push("transform");
				return messages;
			},
		});
		try {
			faux.setResponses([
				(context) => {
					seen.push(context.systemPrompt ?? "");
					agent.followUp({ role: "user", content: "second", timestamp: 1 });
					return fauxAssistantMessage("first answer");
				},
				(context) => {
					seen.push(context.systemPrompt ?? "");
					return fauxAssistantMessage("second answer");
				},
			]);
			await agent.prompt({ role: "user", content: "first", timestamp: 0 });
			expect(seen).toEqual(["prepared:first", "prepared:second"]);
			expect(order).toEqual([
				"prepare:first",
				"transform",
				"prepare:second",
				"transform",
			]);
		} finally {
			faux.unregister();
		}
	});
});
