import { describe, expect, it } from "vitest";
import type {
	ConversationHostAdapter,
	KernelOutputEnvelope,
} from "../src/index.js";
import {
	adapterSupports,
	assistantUtteranceToOutputEnvelope,
	createConversationAdapterError,
	requireAdapterCapability,
	toInferenceId,
	toSessionId,
} from "../src/index.js";
import type {
	AssistantUtteranceEvent,
	ConversationSession,
} from "../src/types.js";

const createSession = (): ConversationSession => ({
	id: toSessionId("adapter-contract-session"),
	companionId: "atoman",
	surface: "test",
	status: "active",
	createdAt: "2026-08-31T10:00:00.000Z",
	sessionContext: "adapter contract test",
	memoryScopes: [],
	sourceScopes: [],
	retrievalPolicy: "balanced",
	policy: {
		aiDisclosure: "always",
		observation: {
			allowAudioProsody: false,
			allowVisualScene: false,
			allowBiometricEmotion: false,
			allowScreenContext: false,
		},
		toolExecution: "allow-safe-only",
	},
	nextSeq: 5,
	nextTurnIdx: 2,
});

const createAssistantUtteranceEvent = (): AssistantUtteranceEvent => ({
	sessionId: toSessionId("adapter-contract-session"),
	seq: 4,
	timestamp: "2026-08-31T10:00:03.000Z",
	messageType: "application",
	eventType: "assistant.utterance",
	turnIdx: 1,
	inferenceId: toInferenceId("adapter-contract-inference"),
	properties: {
		text: "adapter-visible output",
		length: "adapter-visible output".length,
		generatorId: "deterministic-m1",
	},
});

const createDeterministicAdapter = (): ConversationHostAdapter & {
	readonly delivered: readonly KernelOutputEnvelope[];
	readonly connectedSessionIds: readonly string[];
} => {
	const delivered: KernelOutputEnvelope[] = [];
	const connectedSessionIds: string[] = [];
	return {
		id: "deterministic-test-adapter",
		hostKind: "test",
		capabilities: ["text-output", "event-subscription"],
		get delivered() {
			return [...delivered];
		},
		get connectedSessionIds() {
			return [...connectedSessionIds];
		},
		async connect(session) {
			connectedSessionIds.push(session.id);
		},
		async disconnect(sessionId) {
			const index = connectedSessionIds.indexOf(sessionId);
			if (index >= 0) {
				connectedSessionIds.splice(index, 1);
			}
		},
		async deliverOutput(output) {
			const capability = requireAdapterCapability(
				this,
				"text-output",
				output.sessionId,
			);
			if ("error" in capability) {
				return capability.error;
			}
			delivered.push(output);
		},
	};
};

describe("conversation adapter contract", () => {
	it("checks declared adapter capabilities without inferring host behavior", () => {
		const adapter = createDeterministicAdapter();

		expect(adapterSupports(adapter, "text-output")).toBe(true);
		expect(adapterSupports(adapter, "video-output")).toBe(false);
		expect(requireAdapterCapability(adapter, "text-output")).toEqual({
			ok: true,
		});
		expect(requireAdapterCapability(adapter, "video-output")).toEqual({
			ok: false,
			error: {
				code: "CAPABILITY_UNSUPPORTED",
				message:
					"Adapter deterministic-test-adapter does not support video-output.",
				hostKind: "test",
				adapterId: "deterministic-test-adapter",
				retryable: false,
			},
		});
	});

	it("maps assistant utterance events to host output envelopes with witnesses intact", () => {
		const event = createAssistantUtteranceEvent();
		const output = assistantUtteranceToOutputEnvelope(event, "crucible");

		expect(output).toEqual({
			hostKind: "crucible",
			sessionId: event.sessionId,
			seq: 4,
			turnIdx: 1,
			inferenceId: event.inferenceId,
			modality: "text",
			text: "adapter-visible output",
			createdAt: "2026-08-31T10:00:03.000Z",
			sourceEventSeq: [4],
		});
	});

	it("lets a deterministic adapter connect, deliver, and disconnect without network", async () => {
		const adapter = createDeterministicAdapter();
		const session = createSession();
		const output = assistantUtteranceToOutputEnvelope(
			createAssistantUtteranceEvent(),
			"test",
		);

		await adapter.connect(session);
		expect(adapter.connectedSessionIds).toEqual([session.id]);

		await expect(adapter.deliverOutput(output)).resolves.toBeUndefined();
		expect(adapter.delivered).toEqual([output]);

		await adapter.disconnect(session.id);
		expect(adapter.connectedSessionIds).toEqual([]);
	});

	it("represents host delivery failure as an adapter error, not a ghost-state issue", () => {
		const error = createConversationAdapterError({
			code: "HOST_DELIVERY_FAILED",
			message: "Test host rejected output.",
			hostKind: "test",
			adapterId: "rejecting-adapter",
			sessionId: toSessionId("adapter-contract-session"),
			causeType: "RejectedOutput",
			retryable: true,
		});

		expect(error).toEqual({
			code: "HOST_DELIVERY_FAILED",
			message: "Test host rejected output.",
			hostKind: "test",
			adapterId: "rejecting-adapter",
			sessionId: toSessionId("adapter-contract-session"),
			causeType: "RejectedOutput",
			retryable: true,
		});
	});
});
