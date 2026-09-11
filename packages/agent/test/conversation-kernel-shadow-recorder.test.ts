import { Type } from "@sinclair/typebox";
import type { Message, Model } from "@twin-sparrow/ai";
import {
	fauxAssistantMessage,
	fauxText,
	fauxToolCall,
	registerFauxProvider,
} from "@twin-sparrow/ai";
import {
	toInferenceId,
	toSessionId,
	validateGhostState,
} from "@twin-sparrow/conversation-kernel";
import { describe, expect, it } from "vitest";
import { Agent } from "../src/agent.js";
import { attachConversationKernelShadowRecorder } from "../src/conversation-kernel-shadow-recorder.js";
import type { AgentMessage, AgentTool } from "../src/types.js";

const toLlm = (messages: AgentMessage[]): Message[] =>
	messages.filter(
		(message) =>
			message.role === "user" ||
			message.role === "assistant" ||
			message.role === "toolResult",
	) as Message[];

const textFromMessage = (
	message: AgentMessage | undefined,
): string | undefined => {
	if (message === undefined || !("content" in message)) {
		return undefined;
	}
	if (typeof message.content === "string") {
		return message.content;
	}
	return message.content
		.filter((part) => part.type === "text")
		.map((part) => part.text)
		.join("\n");
};

const createAgent = (model: Model<string>): Agent =>
	new Agent({
		initialState: {
			model,
			systemPrompt: "shadow recorder test",
			messages: [],
		},
		convertToLlm: toLlm,
		getApiKey: () => "test-key",
	});

describe("conversation-kernel shadow recorder", () => {
	it("records a passive kernel ledger for a real agent prompt", async () => {
		const faux = registerFauxProvider();
		try {
			faux.setResponses([fauxAssistantMessage("shadow response")]);
			const agent = createAgent(faux.getModel());
			const { recorder, unsubscribe } =
				await attachConversationKernelShadowRecorder(agent, {
					companionId: "solaris",
					sessionId: toSessionId("shadow-simple-session"),
					inferenceIdFactory: (turnIdx) =>
						toInferenceId(`shadow-simple-inference-${turnIdx}`),
				});

			await agent.prompt("hello shadow");
			unsubscribe();
			const snapshot = await recorder.snapshot();

			expect(agent.state.messages.map((message) => message.role)).toEqual([
				"user",
				"assistant",
			]);
			expect(textFromMessage(agent.state.messages.at(-1))).toBe(
				"shadow response",
			);
			expect(snapshot.events.map((event) => event.eventType)).toEqual([
				"session.created",
				"session.started",
				"user.input.text",
				"assistant.utterance",
				"session.ending",
				"transcript.ready",
				"summary.ready",
				"session.ended",
			]);
			expect(snapshot.created.profile.id).toBe("solaris");
			expect(snapshot.ghostStateValid).toBe(true);
			expect(snapshot.ghostStateIssues).toEqual([]);
		} finally {
			faux.unregister();
		}
	});

	it("records real tool calls and tool results with shared witnesses", async () => {
		const faux = registerFauxProvider();
		try {
			faux.setResponses([
				fauxAssistantMessage([
					fauxText("calling tool"),
					fauxToolCall("echo", { value: "alpha" }, { id: "tool-shadow-1" }),
				]),
				fauxAssistantMessage("done"),
			]);
			const echoParameters = Type.Object({ value: Type.String() });
			const echoTool: AgentTool<typeof echoParameters, { echoed: string }> = {
				name: "echo",
				label: "Echo",
				description: "Echo test tool",
				parameters: echoParameters,
				execute: async (_toolCallId, params) => ({
					content: [{ type: "text", text: params.value }],
					details: { echoed: params.value },
				}),
			};
			const agent = new Agent({
				initialState: {
					model: faux.getModel(),
					systemPrompt: "shadow recorder tool test",
					messages: [],
					tools: [echoTool],
				},
				convertToLlm: toLlm,
				getApiKey: () => "test-key",
				toolExecution: "sequential",
			});
			const { recorder } = await attachConversationKernelShadowRecorder(agent, {
				companionId: "atoman",
				sessionId: toSessionId("shadow-tool-session"),
				inferenceIdFactory: (turnIdx) =>
					toInferenceId(`shadow-tool-inference-${turnIdx}`),
			});

			await agent.prompt("use echo");
			const snapshot = await recorder.snapshot();
			const toolCall = snapshot.events.find(
				(event) => event.eventType === "tool.call",
			);
			const toolResult = snapshot.events.find(
				(event) => event.eventType === "tool.result",
			);

			expect(agent.state.messages.map((message) => message.role)).toEqual([
				"user",
				"assistant",
				"toolResult",
				"assistant",
			]);
			expect(toolCall).toMatchObject({
				eventType: "tool.call",
				turnIdx: 1,
				inferenceId: "shadow-tool-inference-1",
				properties: {
					toolCallId: "tool-shadow-1",
					toolName: "echo",
					arguments: { value: "alpha" },
				},
			});
			expect(toolResult).toMatchObject({
				eventType: "tool.result",
				turnIdx: 1,
				inferenceId: "shadow-tool-inference-1",
				properties: {
					toolCallId: "tool-shadow-1",
					status: "success",
					output: { echoed: "alpha" },
				},
			});
			expect(validateGhostState(snapshot.events)).toEqual([]);
			expect(snapshot.ghostStateValid).toBe(true);
		} finally {
			faux.unregister();
		}
	});

	it("can unsubscribe without changing later agent behavior", async () => {
		const faux = registerFauxProvider();
		try {
			faux.setResponses([
				fauxAssistantMessage("recorded"),
				fauxAssistantMessage("not recorded"),
			]);
			const agent = createAgent(faux.getModel());
			const { recorder, unsubscribe } =
				await attachConversationKernelShadowRecorder(agent, {
					sessionId: toSessionId("shadow-unsubscribe-session"),
				});

			await agent.prompt("first");
			unsubscribe();
			await agent.prompt("second");

			const snapshot = await recorder.snapshot();
			expect(agent.state.messages.map((message) => message.role)).toEqual([
				"user",
				"assistant",
				"user",
				"assistant",
			]);
			expect(snapshot.events.map((event) => event.eventType)).toEqual([
				"session.created",
				"session.started",
				"user.input.text",
				"assistant.utterance",
				"session.ending",
				"transcript.ready",
				"summary.ready",
				"session.ended",
			]);
		} finally {
			faux.unregister();
		}
	});
});
