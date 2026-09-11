import { describe, expect, it } from "vitest";
import {
	calculateVoiceEnergy,
	clampVoiceFeature,
	classifyVoiceIntensity,
	createVoicePresenceFrame,
	createVoiceRuntimeError,
	toInferenceId,
	toSessionId,
} from "../src/index.js";
import type {
	AudioInputFrame,
	AudioOutputFrame,
	SpeechSegment,
	VoiceInterrupt,
	VoicePresenceFrame,
} from "../src/voice-runtime.js";

const sessionId = toSessionId("voice-runtime-session");
const inferenceId = toInferenceId("voice-runtime-inference");

const createAudioBytes = (): Uint8Array => Uint8Array.from([0, 17, 34, 51]);

describe("voice runtime contract", () => {
	it("classifies low, medium, and high voice intensity deterministically", () => {
		expect(
			classifyVoiceIntensity({
				rms: 0.1,
				lowBand: 0.2,
				midBand: 0.1,
				highBand: 0.1,
			}),
		).toBe("low");
		expect(
			classifyVoiceIntensity({
				rms: 0.56,
				lowBand: 0.42,
				midBand: 0.55,
				highBand: 0.35,
			}),
		).toBe("medium");
		expect(
			classifyVoiceIntensity({
				rms: 0.92,
				lowBand: 0.78,
				midBand: 0.88,
				highBand: 0.83,
			}),
		).toBe("high");
	});

	it("clamps invalid feature values before energy calculation", () => {
		expect(clampVoiceFeature(Number.NaN)).toBe(0);
		expect(clampVoiceFeature(Number.POSITIVE_INFINITY)).toBe(0);
		expect(clampVoiceFeature(-0.25)).toBe(0);
		expect(clampVoiceFeature(1.25)).toBe(1);
		expect(
			calculateVoiceEnergy({
				rms: 2,
				lowBand: -1,
				midBand: Number.NaN,
				highBand: 0.5,
			}),
		).toBe(0.55);
	});

	it("creates presence frames from audio features while preserving witnesses", () => {
		const frame = createVoicePresenceFrame({
			sessionId,
			frameIdx: 7,
			capturedAt: "2026-08-31T11:00:00.120Z",
			phase: "speaking",
			companionId: "atoman",
			source: "outgoing-audio",
			inferenceId,
			features: {
				rms: 0.75,
				lowBand: 0.7,
				midBand: 0.82,
				highBand: 0.45,
			},
		});

		expect(frame).toEqual({
			sessionId,
			frameIdx: 7,
			capturedAt: "2026-08-31T11:00:00.120Z",
			phase: "speaking",
			companionId: "atoman",
			speaking: true,
			rms: 0.75,
			lowBand: 0.7,
			midBand: 0.82,
			highBand: 0.45,
			intensity: "high",
			source: "outgoing-audio",
			inferenceId,
		});
	});

	it("keeps idle and thinking presence frames distinct from spoken audio", () => {
		const idleFrame: VoicePresenceFrame = createVoicePresenceFrame({
			sessionId,
			frameIdx: 0,
			capturedAt: "2026-08-31T11:00:01.000Z",
			phase: "idle",
			companionId: "solaris",
			source: "idle-synthetic",
			features: {
				rms: 0.05,
				lowBand: 0.04,
				midBand: 0.03,
				highBand: 0.02,
			},
		});
		const thinkingFrame: VoicePresenceFrame = createVoicePresenceFrame({
			sessionId,
			frameIdx: 1,
			capturedAt: "2026-08-31T11:00:02.000Z",
			phase: "thinking",
			companionId: "solaris",
			source: "thinking-state",
			features: {
				rms: 0.2,
				lowBand: 0.2,
				midBand: 0.2,
				highBand: 0.2,
			},
		});

		expect(idleFrame.speaking).toBe(false);
		expect(idleFrame.source).toBe("idle-synthetic");
		expect(thinkingFrame.speaking).toBe(false);
		expect(thinkingFrame.source).toBe("thinking-state");
	});

	it("preserves session and inference witnesses across typed audio frames", () => {
		const inputFrame: AudioInputFrame = {
			sessionId,
			inputId: "voice-input-1",
			chunkIdx: 0,
			capturedAt: "2026-08-31T11:00:03.000Z",
			sampleRate: 48_000,
			channelCount: 1,
			encoding: "pcm16",
			data: createAudioBytes(),
		};
		const outputFrame: AudioOutputFrame = {
			sessionId,
			inferenceId,
			chunkIdx: 1,
			emittedAt: "2026-08-31T11:00:04.000Z",
			sampleRate: 48_000,
			channelCount: 2,
			encoding: "opus",
			data: createAudioBytes(),
			sourceEventSeq: [4, 5],
		};

		expect(inputFrame.sessionId).toBe(sessionId);
		expect(inputFrame.encoding).toBe("pcm16");
		expect(outputFrame.sessionId).toBe(sessionId);
		expect(outputFrame.inferenceId).toBe(inferenceId);
		expect(outputFrame.sourceEventSeq).toEqual([4, 5]);
	});

	it("represents speech and interruption as lifecycle objects, not kernel mutation", () => {
		const segment: SpeechSegment = {
			sessionId,
			turnIdx: 2,
			segmentId: "speech-segment-1",
			source: "stt",
			text: "can you hear me",
			startedAt: "2026-08-31T11:00:05.000Z",
			endedAt: "2026-08-31T11:00:05.900Z",
			confidence: 0.91,
		};
		const interrupt: VoiceInterrupt = {
			sessionId,
			interruptId: "interrupt-1",
			targetInferenceId: inferenceId,
			occurredAt: "2026-08-31T11:00:06.100Z",
			reason: "user-barge-in",
		};

		expect(segment).toEqual({
			sessionId,
			turnIdx: 2,
			segmentId: "speech-segment-1",
			source: "stt",
			text: "can you hear me",
			startedAt: "2026-08-31T11:00:05.000Z",
			endedAt: "2026-08-31T11:00:05.900Z",
			confidence: 0.91,
		});
		expect(interrupt).toEqual({
			sessionId,
			interruptId: "interrupt-1",
			targetInferenceId: inferenceId,
			occurredAt: "2026-08-31T11:00:06.100Z",
			reason: "user-barge-in",
		});
	});

	it("creates typed voice runtime errors with explicit retryability", () => {
		const error = createVoiceRuntimeError({
			code: "SYNTHESIS_FAILED",
			message: "Synthetic TTS failed.",
			sessionId,
			inferenceId,
			causeType: "SyntheticProviderError",
			retryable: true,
		});

		expect(error).toEqual({
			code: "SYNTHESIS_FAILED",
			message: "Synthetic TTS failed.",
			sessionId,
			inferenceId,
			causeType: "SyntheticProviderError",
			retryable: true,
		});
	});
});
