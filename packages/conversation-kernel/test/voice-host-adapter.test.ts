import { describe, expect, it } from "vitest";
import {
	adapterSupports,
	assistantUtteranceToOutputEnvelope,
	createDeterministicVoiceHostAdapter,
	toInferenceId,
	toSessionId,
} from "../src/index.js";
import type {
	AssistantUtteranceEvent,
	ConversationSession,
} from "../src/types.js";
import type { VoiceInterrupt } from "../src/voice-runtime.js";

const sessionId = toSessionId("voice-host-session");
const inferenceId = toInferenceId("voice-host-inference");

const createSession = (): ConversationSession => ({
	id: sessionId,
	companionId: "atoman",
	surface: "test",
	status: "active",
	createdAt: "2026-08-31T12:00:00.000Z",
	sessionContext: "deterministic voice host adapter test",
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
	sessionId,
	seq: 4,
	timestamp: "2026-08-31T12:00:03.000Z",
	messageType: "application",
	eventType: "assistant.utterance",
	turnIdx: 1,
	inferenceId,
	properties: {
		text: "voice host output",
		length: "voice host output".length,
		generatorId: "deterministic-m3",
	},
});

const createAssistantUtteranceEventWithoutInference =
	(): AssistantUtteranceEvent => ({
		sessionId,
		seq: 4,
		timestamp: "2026-08-31T12:00:03.000Z",
		messageType: "application",
		eventType: "assistant.utterance",
		turnIdx: 1,
		properties: {
			text: "voice host output",
			length: "voice host output".length,
			generatorId: "deterministic-m3",
		},
	});

describe("deterministic voice host adapter", () => {
	it("declares voice-host capabilities without implying provider ownership", () => {
		const adapter = createDeterministicVoiceHostAdapter();

		expect(adapter.hostKind).toBe("test");
		expect(adapterSupports(adapter, "text-output")).toBe(true);
		expect(adapterSupports(adapter, "audio-output")).toBe(true);
		expect(adapterSupports(adapter, "interruptions")).toBe(true);
		expect(adapterSupports(adapter, "session-replay")).toBe(true);
		expect(adapterSupports(adapter, "video-output")).toBe(false);
		expect(adapterSupports(adapter, "visual-observation")).toBe(false);
	});

	it("connects, delivers output, synthesizes fake audio, derives presence frames, and disconnects", async () => {
		const adapter = createDeterministicVoiceHostAdapter();
		const session = createSession();
		const output = assistantUtteranceToOutputEnvelope(
			createAssistantUtteranceEvent(),
			"test",
		);

		await adapter.connect(session);
		expect(adapter.snapshot().connectedSessionIds).toEqual([sessionId]);

		await expect(adapter.deliverOutput(output)).resolves.toBeUndefined();

		const snapshot = adapter.snapshot();
		expect(snapshot.deliveredOutputs).toEqual([output]);
		expect(snapshot.audioOutputFrames).toHaveLength(3);
		expect(snapshot.presenceFrames).toHaveLength(3);
		expect(snapshot.audioOutputFrames.map((frame) => frame.chunkIdx)).toEqual([
			0, 1, 2,
		]);
		expect(snapshot.audioOutputFrames.map((frame) => frame.emittedAt)).toEqual([
			"2026-08-31T12:00:03.000Z",
			"2026-08-31T12:00:03.040Z",
			"2026-08-31T12:00:03.080Z",
		]);
		expect(snapshot.presenceFrames.map((frame) => frame.intensity)).toEqual([
			"low",
			"medium",
			"high",
		]);
		expect(snapshot.presenceFrames.every((frame) => frame.speaking)).toBe(true);
		expect(
			snapshot.presenceFrames.every(
				(frame) => frame.source === "outgoing-audio",
			),
		).toBe(true);
		expect(
			snapshot.presenceFrames.every((frame) => frame.companionId === "atoman"),
		).toBe(true);

		await adapter.disconnect(sessionId);
		expect(adapter.snapshot().connectedSessionIds).toEqual([]);
	});

	it("preserves session, inference, and source-event witnesses in audio and presence output", async () => {
		const adapter = createDeterministicVoiceHostAdapter();
		const output = assistantUtteranceToOutputEnvelope(
			createAssistantUtteranceEvent(),
			"test",
		);

		await adapter.connect(createSession());
		await adapter.deliverOutput(output);

		const snapshot = adapter.snapshot();
		expect(
			snapshot.audioOutputFrames.every(
				(frame) => frame.sessionId === sessionId,
			),
		).toBe(true);
		expect(
			snapshot.audioOutputFrames.every(
				(frame) => frame.inferenceId === inferenceId,
			),
		).toBe(true);
		expect(
			snapshot.audioOutputFrames.every(
				(frame) =>
					frame.sourceEventSeq.length === 1 && frame.sourceEventSeq[0] === 4,
			),
		).toBe(true);
		expect(
			snapshot.presenceFrames.every((frame) => frame.sessionId === sessionId),
		).toBe(true);
		expect(
			snapshot.presenceFrames.every(
				(frame) => frame.inferenceId === inferenceId,
			),
		).toBe(true);
	});

	it("returns a typed adapter error when audio output is unsupported", async () => {
		const adapter = createDeterministicVoiceHostAdapter({
			capabilities: ["text-output", "interruptions"],
		});
		const output = assistantUtteranceToOutputEnvelope(
			createAssistantUtteranceEvent(),
			"test",
		);

		await adapter.connect(createSession());
		await expect(adapter.deliverOutput(output)).resolves.toEqual({
			code: "CAPABILITY_UNSUPPORTED",
			message:
				"Adapter deterministic-voice-host does not support audio-output.",
			hostKind: "test",
			adapterId: "deterministic-voice-host",
			sessionId,
			retryable: false,
		});
		expect(adapter.snapshot().audioOutputFrames).toEqual([]);
	});

	it("rejects voice synthesis when the kernel output lacks an inference witness", async () => {
		const adapter = createDeterministicVoiceHostAdapter();
		const output = assistantUtteranceToOutputEnvelope(
			createAssistantUtteranceEventWithoutInference(),
			"test",
		);

		await adapter.connect(createSession());
		await expect(adapter.deliverOutput(output)).resolves.toEqual({
			code: "HOST_DELIVERY_FAILED",
			message:
				"Adapter deterministic-voice-host cannot synthesize voice output without an inferenceId witness.",
			hostKind: "test",
			adapterId: "deterministic-voice-host",
			sessionId,
			causeType: "MissingInferenceWitness",
			retryable: false,
		});
		expect(adapter.snapshot().deliveredOutputs).toEqual([]);
	});

	it("handles interruption as voice lifecycle state, not kernel mutation", async () => {
		const adapter = createDeterministicVoiceHostAdapter();
		const interrupt: VoiceInterrupt = {
			sessionId,
			interruptId: "voice-interrupt-1",
			targetInferenceId: inferenceId,
			occurredAt: "2026-08-31T12:00:04.000Z",
			reason: "stop-button",
		};

		await adapter.connect(createSession());
		await expect(adapter.interrupt(interrupt)).resolves.toBeUndefined();
		expect(adapter.snapshot().interrupts).toEqual([interrupt]);
		expect(adapter.snapshot().runtimeErrors).toEqual([]);
	});

	it("returns typed retryable runtime errors for interruption before connection", async () => {
		const adapter = createDeterministicVoiceHostAdapter();
		const interrupt: VoiceInterrupt = {
			sessionId,
			interruptId: "voice-interrupt-2",
			targetInferenceId: inferenceId,
			occurredAt: "2026-08-31T12:00:05.000Z",
			reason: "user-barge-in",
		};

		await expect(adapter.interrupt(interrupt)).resolves.toEqual({
			code: "VOICE_RUNTIME_NOT_READY",
			message:
				"Adapter deterministic-voice-host is not connected to session voice-host-session.",
			sessionId,
			retryable: true,
		});
		expect(adapter.snapshot().interrupts).toEqual([]);
		expect(adapter.snapshot().runtimeErrors).toEqual([
			{
				code: "VOICE_RUNTIME_NOT_READY",
				message:
					"Adapter deterministic-voice-host is not connected to session voice-host-session.",
				sessionId,
				retryable: true,
			},
		]);
	});

	it("returns typed adapter errors when delivery occurs before connection", async () => {
		const adapter = createDeterministicVoiceHostAdapter();
		const output = assistantUtteranceToOutputEnvelope(
			createAssistantUtteranceEvent(),
			"test",
		);

		await expect(adapter.deliverOutput(output)).resolves.toEqual({
			code: "ADAPTER_NOT_READY",
			message:
				"Adapter deterministic-voice-host is not connected to session voice-host-session.",
			hostKind: "test",
			adapterId: "deterministic-voice-host",
			sessionId,
			retryable: true,
		});
		expect(adapter.snapshot().audioOutputFrames).toEqual([]);
	});
});
