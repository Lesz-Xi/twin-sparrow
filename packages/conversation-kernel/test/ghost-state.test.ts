import { describe, expect, it } from "vitest";
import {
	type AnyConversationEvent,
	type GhostValidityIssueCode,
	toGuardrailId,
	toInferenceId,
	toMemoryCandidateId,
	toObjectiveId,
	toSessionId,
	toToolCallId,
	validateGhostState,
} from "../src/index.js";

const sessionId = toSessionId("session-ghost-test");
const inferenceId = toInferenceId("inference-1");
const toolCallId = toToolCallId("tool-call-1");
const objectiveId = toObjectiveId("objective-1");
const guardrailId = toGuardrailId("guardrail-1");
const memoryCandidateId = toMemoryCandidateId("memory-candidate-1");
const timestamp = "2026-08-31T00:00:00.000Z";

const issueCodes = (
	events: readonly AnyConversationEvent[],
): readonly GhostValidityIssueCode[] =>
	validateGhostState(events).map((issue) => issue.code);

const eventAt = (
	events: readonly AnyConversationEvent[],
	index: number,
): AnyConversationEvent => {
	const event = events[index];
	if (event === undefined) {
		throw new Error(`Missing test event at index ${index}`);
	}
	return event;
};

const happyPathEvents = (): readonly AnyConversationEvent[] => [
	{
		sessionId,
		seq: 1,
		timestamp,
		messageType: "system",
		eventType: "session.created",
		properties: {
			companionId: "atoman",
			surface: "test",
			status: "initializing",
		},
	},
	{
		sessionId,
		seq: 2,
		timestamp,
		messageType: "system",
		eventType: "session.started",
		properties: { status: "active" },
	},
	{
		sessionId,
		seq: 3,
		timestamp,
		messageType: "interaction",
		eventType: "user.input.text",
		turnIdx: 1,
		properties: {
			text: "goal: prove inspectable conversation kernel",
			length: 44,
		},
	},
	{
		sessionId,
		seq: 4,
		timestamp,
		messageType: "application",
		eventType: "tool.call",
		turnIdx: 1,
		inferenceId,
		properties: {
			toolCallId,
			toolName: "m1_echo_tool",
			arguments: { value: "alpha" },
		},
	},
	{
		sessionId,
		seq: 5,
		timestamp,
		messageType: "application",
		eventType: "tool.result",
		turnIdx: 1,
		inferenceId,
		properties: {
			toolCallId,
			status: "success",
			output: { echoed: "alpha" },
		},
	},
	{
		sessionId,
		seq: 6,
		timestamp,
		messageType: "application",
		eventType: "assistant.utterance",
		turnIdx: 1,
		inferenceId,
		properties: {
			text: "M1 kernel event flow recorded.",
			length: 30,
			generatorId: "deterministic-m1",
		},
	},
	{
		sessionId,
		seq: 7,
		timestamp,
		messageType: "application",
		eventType: "objective.completed",
		turnIdx: 1,
		properties: {
			objectiveId,
			objectiveName: "capture_project_goal",
			evaluatorId: "deterministic-objective-m1",
			outputVariables: {
				project_goal: "prove inspectable conversation kernel",
			},
			evidenceEventSeq: [3],
		},
	},
	{
		sessionId,
		seq: 8,
		timestamp,
		messageType: "observation",
		eventType: "guardrail.triggered",
		turnIdx: 1,
		properties: {
			guardrailId,
			guardrailName: "no_secret_request",
			detectorId: "deterministic-guardrail-m1",
			reason: "User text matched a secret-request pattern.",
			evidenceEventSeq: [3],
		},
	},
	{
		sessionId,
		seq: 9,
		timestamp,
		messageType: "application",
		eventType: "memory.candidate",
		turnIdx: 1,
		properties: {
			candidateId: memoryCandidateId,
			scope: { kind: "companion", id: "twin-sparrow-base" },
			category: "insight",
			text: "Source-grounded specs reduce drift.",
			evidenceEventSeq: [3],
			promotionStatus: "candidate-only",
		},
	},
];

describe("validateGhostState", () => {
	it("accepts a coherent M1 ghost-state projection", () => {
		expect(validateGhostState(happyPathEvents())).toEqual([]);
	});

	it("reports a tool result without a prior tool call", () => {
		const baseEvents = happyPathEvents();
		const created = eventAt(baseEvents, 0);
		const started = eventAt(baseEvents, 1);
		const orphanResult: AnyConversationEvent = {
			sessionId,
			seq: 3,
			timestamp,
			messageType: "application",
			eventType: "tool.result",
			turnIdx: 1,
			inferenceId,
			properties: {
				toolCallId,
				status: "success",
				output: { echoed: "alpha" },
			},
		};

		expect(issueCodes([created, started, orphanResult])).toContain(
			"MISSING_OBLIGATION",
		);
	});

	it("reports duplicate consumption of one tool obligation", () => {
		const events = [...happyPathEvents()];
		const duplicateResult: AnyConversationEvent = {
			sessionId,
			seq: 10,
			timestamp,
			messageType: "application",
			eventType: "tool.result",
			turnIdx: 1,
			inferenceId,
			properties: {
				toolCallId,
				status: "success",
				output: { echoed: "again" },
			},
		};

		expect(issueCodes([...events, duplicateResult])).toContain(
			"DUPLICATE_CONSUMPTION",
		);
	});

	it("reports duplicate objective completion", () => {
		const events = [...happyPathEvents()];
		const duplicateObjective: AnyConversationEvent = {
			sessionId,
			seq: 10,
			timestamp,
			messageType: "application",
			eventType: "objective.completed",
			turnIdx: 2,
			properties: {
				objectiveId,
				objectiveName: "capture_project_goal",
				evaluatorId: "deterministic-objective-m1",
				outputVariables: { project_goal: "duplicate" },
				evidenceEventSeq: [3],
			},
		};

		expect(issueCodes([...events, duplicateObjective])).toContain(
			"DUPLICATE_OBJECTIVE_COMPLETION",
		);
	});

	it("reports objective and guardrail events with missing evidence", () => {
		const events: readonly AnyConversationEvent[] = [
			{
				sessionId,
				seq: 1,
				timestamp,
				messageType: "application",
				eventType: "objective.completed",
				turnIdx: 1,
				properties: {
					objectiveId,
					objectiveName: "capture_project_goal",
					evaluatorId: "deterministic-objective-m1",
					outputVariables: { project_goal: "missing evidence" },
					evidenceEventSeq: [],
				},
			},
			{
				sessionId,
				seq: 2,
				timestamp,
				messageType: "observation",
				eventType: "guardrail.triggered",
				turnIdx: 1,
				properties: {
					guardrailId,
					guardrailName: "no_secret_request",
					detectorId: "deterministic-guardrail-m1",
					reason: "Missing evidence test.",
					evidenceEventSeq: [],
				},
			},
		];

		expect(issueCodes(events)).toEqual([
			"MISSING_EVIDENCE",
			"MISSING_EVIDENCE",
		]);
	});

	it("reports unsupported memory promotion in M1", () => {
		const promotion: AnyConversationEvent = {
			sessionId,
			seq: 1,
			timestamp,
			messageType: "application",
			eventType: "memory.promoted",
			properties: {
				candidateId: memoryCandidateId,
				promotedBy: "test",
			},
		};

		expect(issueCodes([promotion])).toEqual(["UNSUPPORTED_MEMORY_PROMOTION"]);
	});

	it("reports turn or inference witness mismatch", () => {
		const events = [...happyPathEvents()];
		const mismatchedResult: AnyConversationEvent = {
			sessionId,
			seq: 10,
			timestamp,
			messageType: "application",
			eventType: "tool.result",
			turnIdx: 2,
			inferenceId: toInferenceId("different-inference"),
			properties: {
				toolCallId: toToolCallId("tool-call-1"),
				status: "success",
				output: { echoed: "wrong witness" },
			},
		};

		expect(issueCodes([...events, mismatchedResult])).toContain(
			"TURN_WITNESS_MISMATCH",
		);
	});
});
