import { describe, expect, it } from "vitest";
import {
	createVoiceHostTransportError,
	evaluateVoiceHostProtocolSequence,
	parseVoiceHostProtocolMessage,
	serializeVoiceHostProtocolMessage,
	TWIN_VOICE_HOST_PROTOCOL,
	TWIN_VOICE_HOST_PROTOCOL_VERSION,
	toInferenceId,
	toSessionId,
	validateVoiceHostProtocolMessage,
} from "../src/index.js";
import type {
	VoiceHostProtocolBody,
	VoiceHostProtocolMessage,
	VoiceHostProtocolSender,
} from "../src/voice-host-protocol.js";

const sessionId = toSessionId("voice-protocol-session");
const inferenceId = toInferenceId("voice-protocol-inference");

const createMessage = (input: {
	readonly sender: VoiceHostProtocolSender;
	readonly body: VoiceHostProtocolBody;
	readonly messageId?: string;
	readonly senderSeq?: number;
}): VoiceHostProtocolMessage => ({
	protocol: TWIN_VOICE_HOST_PROTOCOL,
	version: TWIN_VOICE_HOST_PROTOCOL_VERSION,
	messageId: input.messageId ?? "voice-message-1",
	sender: input.sender,
	hostId: "chief-apple-voice-host",
	connectionId: "voice-connection-1",
	sessionId,
	senderSeq: input.senderSeq ?? 1,
	sentAt: "2026-08-31T15:00:00.000Z",
	body: input.body,
});

describe("Twin Voice Host Protocol v1", () => {
	it("round-trips a versioned host connection command", () => {
		const message = createMessage({
			sender: "host",
			body: {
				kind: "command.host.connect",
				hostKind: "desktop",
				capabilities: [
					"text-output",
					"audio-output",
					"interruptions",
					"event-subscription",
					"session-replay",
				],
				resumeAfterEventSeq: 38,
			},
		});

		expect(validateVoiceHostProtocolMessage(message)).toEqual({
			ok: true,
			message,
		});
		expect(
			parseVoiceHostProtocolMessage(serializeVoiceHostProtocolMessage(message)),
		).toEqual({
			ok: true,
			message,
		});
	});

	it("preserves playback witnesses while keeping local and streaming delivery explicit", () => {
		const localMessage = createMessage({
			sender: "kernel",
			body: {
				kind: "command.voice.playback.start",
				outputId: "voice-output-1",
				turnIdx: 4,
				inferenceId,
				text: "The native host speaks; the kernel remains authoritative.",
				sourceEventSeq: [31, 33, 38],
				delivery: { mode: "local-synthesis" },
			},
		});
		const streamMessage = createMessage({
			sender: "kernel",
			messageId: "voice-message-2",
			senderSeq: 2,
			body: {
				kind: "command.voice.playback.start",
				outputId: "voice-output-2",
				turnIdx: 5,
				inferenceId,
				text: "A later provider may stream audio over a separate channel.",
				sourceEventSeq: [39],
				delivery: {
					mode: "stream",
					streamId: "audio-stream-1",
					encoding: "pcm16",
					sampleRate: 48_000,
					channelCount: 1,
				},
			},
		});

		expect(validateVoiceHostProtocolMessage(localMessage).ok).toBe(true);
		expect(validateVoiceHostProtocolMessage(streamMessage).ok).toBe(true);
		expect(localMessage).toMatchObject({
			sessionId,
			body: {
				turnIdx: 4,
				inferenceId,
				sourceEventSeq: [31, 33, 38],
			},
		});
	});

	it("lets the kernel stop one witnessed native playback without granting host authority", () => {
		const stopMessage = createMessage({
			sender: "kernel",
			body: {
				kind: "command.voice.playback.stop",
				interruptId: "kernel-stop-1",
				targetInferenceId: inferenceId,
				reason: "provider-failure",
			},
		});

		expect(validateVoiceHostProtocolMessage(stopMessage)).toEqual({
			ok: true,
			message: stopMessage,
		});
		expect(
			validateVoiceHostProtocolMessage({
				...stopMessage,
				sender: "host",
			}),
		).toMatchObject({
			ok: false,
			issues: [{ code: "INVALID_DIRECTION", path: "$.sender" }],
		});
	});

	it("rejects messages sent by the wrong authority", () => {
		const message = createMessage({
			sender: "host",
			body: {
				kind: "command.voice.playback.start",
				outputId: "forged-output",
				turnIdx: 1,
				inferenceId,
				text: "The host must not invent kernel output.",
				sourceEventSeq: [4],
				delivery: { mode: "local-synthesis" },
			},
		});

		expect(validateVoiceHostProtocolMessage(message)).toEqual({
			ok: false,
			issues: [
				{
					code: "INVALID_DIRECTION",
					path: "$.sender",
					message: "command.voice.playback.start must be sent by kernel.",
				},
			],
		});
	});

	it("rejects playback without an inference witness or ordered source evidence", () => {
		const missingInference = {
			...createMessage({
				sender: "kernel",
				body: {
					kind: "command.voice.playback.start",
					outputId: "voice-output-invalid",
					turnIdx: 2,
					inferenceId,
					text: "invalid fixture",
					sourceEventSeq: [8],
					delivery: { mode: "local-synthesis" },
				},
			}),
			body: {
				kind: "command.voice.playback.start",
				outputId: "voice-output-invalid",
				turnIdx: 2,
				text: "missing witness",
				sourceEventSeq: [8, 7],
				delivery: { mode: "local-synthesis" },
			},
		};

		expect(validateVoiceHostProtocolMessage(missingInference)).toEqual({
			ok: false,
			issues: [
				{
					code: "INVALID_BODY",
					path: "$.body",
					message: "Protocol body is unknown or violates its witness contract.",
				},
			],
		});
	});

	it("rejects unsupported protocol versions before body interpretation", () => {
		const message = {
			...createMessage({
				sender: "host",
				body: {
					kind: "command.session.replay",
					afterEventSeq: 0,
					maxEvents: 100,
				},
			}),
			version: 2,
		};

		expect(validateVoiceHostProtocolMessage(message)).toEqual({
			ok: false,
			issues: [
				{
					code: "UNSUPPORTED_PROTOCOL",
					path: "$.version",
					message: "Expected twin-voice-host version 1.",
				},
			],
		});
		expect(parseVoiceHostProtocolMessage("{not-json")).toMatchObject({
			ok: false,
			issues: [{ code: "MALFORMED_JSON", path: "$" }],
		});
	});

	it("validates bounded, ordered replay chunks without treating replay as live mutation", () => {
		const message = createMessage({
			sender: "kernel",
			body: {
				kind: "event.session.replay.chunk",
				requestMessageId: "replay-request-1",
				afterEventSeq: 38,
				throughEventSeq: 40,
				complete: true,
				events: [
					{
						seq: 39,
						timestamp: "2026-08-31T15:00:01.000Z",
						eventType: "assistant.utterance",
						turnIdx: 5,
						inferenceId,
						data: { text: "replayed evidence", sourceEventSeq: [39] },
					},
					{
						seq: 40,
						timestamp: "2026-08-31T15:00:02.000Z",
						eventType: "session.ended",
						data: { reason: "requested" },
					},
				],
			},
		});

		expect(validateVoiceHostProtocolMessage(message).ok).toBe(true);

		const invalidChunk = {
			...message,
			body: {
				...message.body,
				throughEventSeq: 41,
			},
		};
		expect(validateVoiceHostProtocolMessage(invalidChunk)).toMatchObject({
			ok: false,
			issues: [{ code: "INVALID_BODY", path: "$.body" }],
		});

		const nonJsonReplay = {
			...message,
			body: {
				kind: "event.session.replay.chunk",
				requestMessageId: "replay-request-2",
				afterEventSeq: 40,
				throughEventSeq: 41,
				complete: true,
				events: [
					{
						seq: 41,
						timestamp: "2026-08-31T15:00:03.000Z",
						eventType: "host.invalid-json-fixture",
						data: { createdAt: new Date() },
					},
				],
			},
		};
		expect(validateVoiceHostProtocolMessage(nonJsonReplay)).toMatchObject({
			ok: false,
			issues: [{ code: "INVALID_BODY", path: "$.body" }],
		});
	});

	it("classifies accepted, duplicate, stale, and gapped transport sequence", () => {
		expect(
			evaluateVoiceHostProtocolSequence({
				lastAcceptedSenderSeq: 0,
				incomingSenderSeq: 1,
				messageIdSeen: false,
			}),
		).toEqual({ status: "accept", nextSenderSeq: 1 });
		expect(
			evaluateVoiceHostProtocolSequence({
				lastAcceptedSenderSeq: 1,
				incomingSenderSeq: 1,
				messageIdSeen: true,
			}),
		).toEqual({ status: "duplicate", nextSenderSeq: 1 });
		expect(
			evaluateVoiceHostProtocolSequence({
				lastAcceptedSenderSeq: 3,
				incomingSenderSeq: 2,
				messageIdSeen: false,
			}),
		).toEqual({
			status: "stale",
			lastAcceptedSenderSeq: 3,
			receivedSenderSeq: 2,
		});
		expect(
			evaluateVoiceHostProtocolSequence({
				lastAcceptedSenderSeq: 3,
				incomingSenderSeq: 5,
				messageIdSeen: false,
			}),
		).toEqual({
			status: "gap",
			expectedSenderSeq: 4,
			receivedSenderSeq: 5,
		});
		expect(() =>
			evaluateVoiceHostProtocolSequence({
				lastAcceptedSenderSeq: -1,
				incomingSenderSeq: 0,
				messageIdSeen: false,
			}),
		).toThrow(
			"Voice host protocol sequence requires a non-negative last sequence and a positive incoming sequence.",
		);
	});

	it("keeps transport failure separate from protocol and kernel errors", () => {
		expect(
			createVoiceHostTransportError({
				code: "CONNECTION_CLOSED",
				message: "Native host transport closed during playback.",
				causeType: "NetworkConnectionLost",
				resumeAfterEventSeq: 40,
				retryable: true,
			}),
		).toEqual({
			code: "CONNECTION_CLOSED",
			message: "Native host transport closed during playback.",
			causeType: "NetworkConnectionLost",
			resumeAfterEventSeq: 40,
			retryable: true,
		});
		expect(() =>
			createVoiceHostTransportError({
				code: "CONNECTION_CLOSED",
				message: "invalid cursor",
				resumeAfterEventSeq: -1,
			}),
		).toThrow(
			"Voice host transport replay cursor must be a non-negative integer.",
		);
	});
});
