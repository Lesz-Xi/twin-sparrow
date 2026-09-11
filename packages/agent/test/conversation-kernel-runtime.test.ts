import {
	ConversationKernel,
	ConversationKernelError,
	toInferenceId,
	toMemoryCandidateId,
	toSessionId,
	toToolCallId,
} from "@twin-sparrow/conversation-kernel";
import { describe, expect, it } from "vitest";
import {
	isConversationKernelRuntimeError,
	runAgentConversationKernelProbe,
} from "../src/conversation-kernel-runtime.js";

const clockFrom = (timestamps: readonly string[]): (() => string) => {
	let index = 0;
	return () => {
		const timestamp = timestamps[index];
		if (timestamp === undefined) {
			throw new Error(`Missing deterministic timestamp at index ${index}`);
		}
		index += 1;
		return timestamp;
	};
};

const timestamps = (): readonly string[] => [
	"2026-08-31T05:00:00.000Z",
	"2026-08-31T05:00:01.000Z",
	"2026-08-31T05:00:02.000Z",
	"2026-08-31T05:00:03.000Z",
	"2026-08-31T05:00:04.000Z",
	"2026-08-31T05:00:05.000Z",
	"2026-08-31T05:00:06.000Z",
	"2026-08-31T05:00:07.000Z",
	"2026-08-31T05:00:08.000Z",
	"2026-08-31T05:00:09.000Z",
	"2026-08-31T05:00:10.000Z",
	"2026-08-31T05:00:11.000Z",
	"2026-08-31T05:00:12.000Z",
];

describe("agent conversation-kernel probe", () => {
	it("runs one controlled kernel turn from the agent package", async () => {
		const sessionId = toSessionId("agent-kernel-probe");
		const kernel = new ConversationKernel({
			clock: clockFrom(timestamps()),
			sessionIdGenerator: () => sessionId,
			inferenceIdGenerator: () => toInferenceId("agent-kernel-inference"),
			toolCallIdGenerator: () => toToolCallId("agent-kernel-tool-call"),
			memoryCandidateIdGenerator: () =>
				toMemoryCandidateId("agent-kernel-memory"),
		});

		const result = await runAgentConversationKernelProbe({
			kernel,
			companionId: "atoman",
			endSession: true,
			text: "tool:echo integration goal: prove agent caller secret remember: kernel bridge",
		});

		expect(result.created.session.companionId).toBe("atoman");
		expect(result.turn.turnIdx).toBe(1);
		expect(result.turn.events.map((event) => event.eventType)).toEqual([
			"user.input.text",
			"tool.call",
			"tool.result",
			"assistant.utterance",
			"objective.completed",
			"guardrail.triggered",
			"memory.candidate",
		]);
		expect(result.ended?.events.map((event) => event.eventType)).toEqual([
			"session.ending",
			"transcript.ready",
			"summary.ready",
			"session.ended",
		]);
		expect(result.ghostStateValid).toBe(true);
		expect(result.ghostStateIssues).toEqual([]);
	});

	it("classifies conversation-kernel runtime errors without accepting arbitrary errors", () => {
		const known = new ConversationKernelError(
			"SESSION_NOT_FOUND",
			"Missing test session.",
		);

		expect(isConversationKernelRuntimeError(known)).toBe(true);
		expect(isConversationKernelRuntimeError(new Error("plain"))).toBe(false);
		expect(
			isConversationKernelRuntimeError({ code: "SESSION_NOT_FOUND" }),
		).toBe(false);
	});
});
