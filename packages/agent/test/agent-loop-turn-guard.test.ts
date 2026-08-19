import type { Message } from "@twin-sparrow/ai";
import { fauxAssistantMessage, registerFauxProvider } from "@twin-sparrow/ai";
import { describe, expect, it } from "vitest";
import { Agent } from "../src/agent.ts";
import { runAgentLoop, runAgentLoopContinue } from "../src/agent-loop.ts";
import type {
	AgentContext,
	AgentEvent,
	AgentLoopConfig,
	AgentMessage,
} from "../src/types.ts";

function toLlm(messages: AgentMessage[]): Message[] {
	return messages.filter(
		(message) =>
			message.role === "user" ||
			message.role === "assistant" ||
			message.role === "toolResult",
	) as Message[];
}

function userMessage(text: string): AgentMessage {
	return {
		role: "user",
		content: [{ type: "text", text }],
		timestamp: Date.now(),
	};
}

describe("agent-loop shouldStopBeforeTurn", () => {
	it("ends at an inter-turn seam and can continue from the preserved context", async () => {
		const faux = registerFauxProvider();
		try {
			faux.setResponses([
				fauxAssistantMessage("first"),
				fauxAssistantMessage("second"),
			]);

			let steeringPoll = 0;
			const steering = userMessage("continue after guard");
			const config: AgentLoopConfig = {
				model: faux.getModel(),
				apiKey: "test-key",
				convertToLlm: toLlm,
				getSteeringMessages: async () => {
					steeringPoll++;
					return steeringPoll === 2 ? [steering] : [];
				},
				shouldStopBeforeTurn: (messages) =>
					messages.includes(steering)
						? { stop: true, reason: "test-context-boundary" }
						: false,
			};
			const context: AgentContext = {
				systemPrompt: "test",
				messages: [],
				tools: [],
			};
			const firstEvents: AgentEvent[] = [];

			const firstRun = await runAgentLoop(
				[userMessage("start")],
				context,
				config,
				(event) => {
					firstEvents.push(event);
				},
			);

			expect(firstRun.map((message) => message.role)).toEqual([
				"user",
				"assistant",
				"user",
			]);
			expect(firstEvents.at(-1)).toMatchObject({
				type: "agent_end",
				stopReason: "test-context-boundary",
			});
			expect(faux.getPendingResponseCount()).toBe(1);

			const continuation = await runAgentLoopContinue(
				{ ...context, messages: firstRun },
				{
					...config,
					getSteeringMessages: async () => [],
					shouldStopBeforeTurn: undefined,
				},
				() => {},
			);

			expect(continuation.map((message) => message.role)).toEqual([
				"assistant",
			]);
			expect(faux.getPendingResponseCount()).toBe(0);
		} finally {
			faux.unregister();
		}
	});

	it("reserves an idle continuation before a competing prompt can start", async () => {
		const faux = registerFauxProvider();
		try {
			faux.setResponses([fauxAssistantMessage("continued")]);
			const agent = new Agent({
				initialState: {
					model: faux.getModel(),
					systemPrompt: "test",
					messages: [userMessage("resume")],
				},
				convertToLlm: toLlm,
				getApiKey: () => "test-key",
			});

			const continuation = agent.continueWhenIdle();
			expect(agent.hasPendingContinuation).toBe(true);
			await expect(agent.prompt("racing prompt")).rejects.toThrow(
				"already processing a prompt",
			);
			await continuation;

			expect(agent.hasPendingContinuation).toBe(false);
			expect(agent.state.messages.at(-1)).toMatchObject({
				role: "assistant",
				content: [{ type: "text", text: "continued" }],
			});
			expect(faux.getPendingResponseCount()).toBe(0);
		} finally {
			faux.unregister();
		}
	});
});
