import { describe, expect, it } from "vitest";
import type { TranscriptReadyEvent } from "../src/index.js";
import {
	buildDeterministicSummary,
	buildTranscript,
	ConversationKernel,
	toInferenceId,
	toMemoryCandidateId,
	toSessionId,
	toToolCallId,
} from "../src/index.js";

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

const eventOfType = <TEventType extends string>(
	events: readonly { readonly eventType: string }[],
	eventType: TEventType,
): { readonly eventType: TEventType } => {
	const event = events.find((candidate) => candidate.eventType === eventType);
	if (event === undefined) {
		throw new Error(`Missing event of type ${eventType}`);
	}
	return event as { readonly eventType: TEventType };
};

describe("transcript and summary projections", () => {
	it("builds transcript turns from user, tool, assistant, objective, guardrail, and memory events", async () => {
		const sessionId = toSessionId("session-transcript-rich-turn");
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T04:00:00.000Z",
				"2026-08-31T04:00:01.000Z",
				"2026-08-31T04:00:02.000Z",
				"2026-08-31T04:00:03.000Z",
				"2026-08-31T04:00:04.000Z",
				"2026-08-31T04:00:05.000Z",
				"2026-08-31T04:00:06.000Z",
				"2026-08-31T04:00:07.000Z",
				"2026-08-31T04:00:08.000Z",
				"2026-08-31T04:00:09.000Z",
				"2026-08-31T04:00:10.000Z",
				"2026-08-31T04:00:11.000Z",
			]),
			sessionIdGenerator: () => sessionId,
			inferenceIdGenerator: () => toInferenceId("inference-transcript-rich"),
			toolCallIdGenerator: () => toToolCallId("tool-call-transcript-rich"),
			memoryCandidateIdGenerator: () =>
				toMemoryCandidateId("memory-transcript-rich"),
		});

		await kernel.createSession({ companionId: "atoman", surface: "test" });
		await kernel.processTextTurn({
			sessionId,
			text: "tool:echo alpha goal: build ledger secret remember: keep source evidence",
		});

		const transcript = buildTranscript(
			sessionId,
			await kernel.listEvents(sessionId),
		);
		const firstTurn = transcript.turns[0];
		if (firstTurn === undefined) {
			throw new Error("Missing transcript turn");
		}

		expect(firstTurn).toMatchObject({
			turnIdx: 1,
			userText:
				"tool:echo alpha goal: build ledger secret remember: keep source evidence",
			assistantText:
				"Atoman recorded turn 1: tool:echo alpha goal: build ledger secret remember: keep source evidence",
			startedAt: "2026-08-31T04:00:02.000Z",
			eventSeq: [3, 4, 5, 6, 7, 8, 9],
		});
	});

	it("emits transcript.ready and summary.ready before session.ended", async () => {
		const sessionId = toSessionId("session-transcript-finalized");
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T04:10:00.000Z",
				"2026-08-31T04:10:01.000Z",
				"2026-08-31T04:10:02.000Z",
				"2026-08-31T04:10:03.000Z",
				"2026-08-31T04:10:04.000Z",
				"2026-08-31T04:10:05.000Z",
				"2026-08-31T04:10:06.000Z",
				"2026-08-31T04:10:07.000Z",
			]),
			sessionIdGenerator: () => sessionId,
			inferenceIdGenerator: () => toInferenceId("inference-transcript-final"),
		});

		await kernel.createSession({ companionId: "solaris", surface: "test" });
		await kernel.processTextTurn({ sessionId, text: "First thought" });
		const ended = await kernel.endSession(sessionId);
		const events = await kernel.listEvents(sessionId);

		expect(ended.events.map((event) => event.eventType)).toEqual([
			"session.ending",
			"transcript.ready",
			"summary.ready",
			"session.ended",
		]);
		expect(events.map((event) => event.eventType)).toEqual([
			"session.created",
			"session.started",
			"user.input.text",
			"assistant.utterance",
			"session.ending",
			"transcript.ready",
			"summary.ready",
			"session.ended",
		]);

		const transcriptReady = eventOfType(
			events,
			"transcript.ready",
		) as TranscriptReadyEvent;
		expect(transcriptReady.properties.transcript.turns).toHaveLength(1);
		expect(transcriptReady.properties.transcript.turns[0]?.eventSeq).toEqual([
			3, 4,
		]);

		const summary = buildDeterministicSummary(
			transcriptReady.properties.transcript,
		);
		expect(summary).toMatchObject({
			generatedBy: "deterministic-m1",
			sourceEventSeq: [3, 4],
			text: 'Deterministic M1 summary: 1 text turn(s) recorded. Last user input: "First thought".',
		});
	});
});
