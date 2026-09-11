import { describe, expect, it } from "vitest";
import {
	createVoicePlaybackController,
	toInferenceId,
	toSessionId,
} from "../src/index.js";
import type {
	VoicePlaybackEngine,
	VoicePlaybackEngineRequest,
	VoicePlaybackSnapshot,
} from "../src/voice-playback.js";
import type { VoiceInterrupt } from "../src/voice-runtime.js";

const sessionId = toSessionId("voice-playback-session");
const otherSessionId = toSessionId("other-voice-playback-session");
const inferenceId = toInferenceId("voice-playback-inference");

const createClock = (): (() => string) => {
	let tick = 0;
	return () => `2026-08-31T14:00:00.${String(tick++).padStart(3, "0")}Z`;
};

const requireEngineRequest = (
	request: VoicePlaybackEngineRequest | undefined,
): VoicePlaybackEngineRequest => {
	if (request === undefined) {
		throw new Error("Expected the playback engine to receive a request.");
	}
	return request;
};

const createPlaybackRequest = (playbackId = "playback-1") => ({
	playbackId,
	sessionId,
	inferenceId,
	text: "The host speaks, while the kernel keeps the truth.",
	language: "en-US",
	rate: 0.92,
	pitch: 0.96,
	volume: 1,
});

const createInterrupt = (interruptSessionId = sessionId): VoiceInterrupt => ({
	sessionId: interruptSessionId,
	interruptId: "playback-interrupt-1",
	targetInferenceId: inferenceId,
	occurredAt: "2026-08-31T14:00:01.000Z",
	reason: "stop-button",
});

describe("voice playback controller", () => {
	it("tracks local speech lifecycle while preserving session and inference witnesses", () => {
		let engineRequest: VoicePlaybackEngineRequest | undefined;
		let cancelCount = 0;
		const engine: VoicePlaybackEngine = {
			id: "test-browser-speech",
			available: true,
			speak(request) {
				engineRequest = request;
			},
			cancel() {
				cancelCount += 1;
			},
		};
		const controller = createVoicePlaybackController(engine, {
			now: createClock(),
		});
		const observed: VoicePlaybackSnapshot[] = [];
		controller.subscribe((snapshot) => observed.push(snapshot));

		expect(controller.play(createPlaybackRequest())).toBeUndefined();
		expect(cancelCount).toBe(1);
		expect(controller.snapshot()).toMatchObject({
			engineId: "test-browser-speech",
			available: true,
			phase: "starting",
			presenceSource: "deterministic-fallback",
			playbackId: "playback-1",
			sessionId,
			inferenceId,
		});

		const request = requireEngineRequest(engineRequest);
		expect(request).toMatchObject({
			text: "The host speaks, while the kernel keeps the truth.",
			language: "en-US",
			rate: 0.92,
			pitch: 0.96,
			volume: 1,
		});
		request.onStart();
		expect(controller.snapshot().phase).toBe("speaking");
		request.onEnd();
		expect(controller.snapshot().phase).toBe("idle");
		expect(observed.map((snapshot) => snapshot.phase)).toEqual([
			"idle",
			"starting",
			"speaking",
			"idle",
		]);
	});

	it("cancels playback on interruption and ignores stale completion callbacks", () => {
		let engineRequest: VoicePlaybackEngineRequest | undefined;
		let cancelCount = 0;
		const engine: VoicePlaybackEngine = {
			id: "test-browser-speech",
			available: true,
			speak(request) {
				engineRequest = request;
			},
			cancel() {
				cancelCount += 1;
			},
		};
		const controller = createVoicePlaybackController(engine, {
			now: createClock(),
		});

		controller.play(createPlaybackRequest());
		const request = requireEngineRequest(engineRequest);
		request.onStart();
		expect(controller.interrupt(createInterrupt())).toBeUndefined();
		expect(cancelCount).toBe(2);
		expect(controller.snapshot()).toMatchObject({
			phase: "interrupted",
			playbackId: "playback-interrupt-1",
			sessionId,
			inferenceId,
		});

		request.onEnd();
		expect(controller.snapshot().phase).toBe("interrupted");
	});

	it("rejects an interruption carrying the wrong active-session witness", () => {
		let cancelCount = 0;
		const engine: VoicePlaybackEngine = {
			id: "test-browser-speech",
			available: true,
			speak() {},
			cancel() {
				cancelCount += 1;
			},
		};
		const controller = createVoicePlaybackController(engine, {
			now: createClock(),
		});

		controller.play(createPlaybackRequest());
		expect(controller.interrupt(createInterrupt(otherSessionId))).toEqual({
			code: "INTERRUPT_FAILED",
			message:
				"Interrupt session other-voice-playback-session does not match active playback session voice-playback-session.",
			sessionId: otherSessionId,
			causeType: "PlaybackSessionMismatch",
			retryable: false,
		});
		expect(cancelCount).toBe(1);
		expect(controller.snapshot().phase).toBe("starting");
	});

	it("returns an explicit runtime error when local speech is unavailable", () => {
		let speakCount = 0;
		const engine: VoicePlaybackEngine = {
			id: "missing-browser-speech",
			available: false,
			speak() {
				speakCount += 1;
			},
			cancel() {},
		};
		const controller = createVoicePlaybackController(engine, {
			now: createClock(),
		});

		expect(controller.play(createPlaybackRequest())).toEqual({
			code: "VOICE_RUNTIME_NOT_READY",
			message: "Voice playback engine missing-browser-speech is unavailable.",
			sessionId,
			inferenceId,
			causeType: "VoicePlaybackUnavailable",
			retryable: false,
		});
		expect(speakCount).toBe(0);
		expect(controller.snapshot().phase).toBe("unavailable");
	});

	it("contains asynchronous engine failures without mutating presence provenance", () => {
		let engineRequest: VoicePlaybackEngineRequest | undefined;
		const engine: VoicePlaybackEngine = {
			id: "failing-browser-speech",
			available: true,
			speak(request) {
				engineRequest = request;
			},
			cancel() {},
		};
		const controller = createVoicePlaybackController(engine, {
			now: createClock(),
		});

		controller.play(createPlaybackRequest());
		requireEngineRequest(engineRequest).onError(
			new Error("speech service unavailable"),
		);

		expect(controller.snapshot()).toMatchObject({
			phase: "failed",
			presenceSource: "deterministic-fallback",
			error: {
				code: "SYNTHESIS_FAILED",
				message: "Local voice playback failed: speech service unavailable",
				sessionId,
				inferenceId,
				causeType: "Error",
				retryable: true,
			},
		});
	});
});
