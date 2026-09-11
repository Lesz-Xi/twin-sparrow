import type { InferenceId, SessionId } from "./types.js";
import type { VoiceInterrupt, VoiceRuntimeError } from "./voice-runtime.js";
import { createVoiceRuntimeError } from "./voice-runtime.js";

export type VoicePlaybackPhase =
	| "unavailable"
	| "idle"
	| "starting"
	| "speaking"
	| "interrupted"
	| "failed";

export type VoicePlaybackPresenceSource = "deterministic-fallback";

export type VoicePlaybackRequest = {
	readonly playbackId: string;
	readonly sessionId: SessionId;
	readonly inferenceId: InferenceId;
	readonly text: string;
	readonly language?: string;
	readonly rate?: number;
	readonly pitch?: number;
	readonly volume?: number;
};

export type VoicePlaybackEngineRequest = {
	readonly text: string;
	readonly language?: string;
	readonly rate?: number;
	readonly pitch?: number;
	readonly volume?: number;
	readonly onStart: () => void;
	readonly onEnd: () => void;
	readonly onError: (cause: unknown) => void;
};

export type VoicePlaybackEngine = {
	readonly id: string;
	readonly available: boolean;
	readonly speak: (request: VoicePlaybackEngineRequest) => void;
	readonly cancel: () => void;
};

export type VoicePlaybackSnapshot = {
	readonly engineId: string;
	readonly available: boolean;
	readonly phase: VoicePlaybackPhase;
	readonly presenceSource: VoicePlaybackPresenceSource;
	readonly updatedAt: string;
	readonly playbackId?: string;
	readonly sessionId?: SessionId;
	readonly inferenceId?: InferenceId;
	readonly error?: VoiceRuntimeError;
};

export type VoicePlaybackListener = (snapshot: VoicePlaybackSnapshot) => void;

export type VoicePlaybackController = {
	readonly play: (
		request: VoicePlaybackRequest,
	) => undefined | VoiceRuntimeError;
	readonly interrupt: (
		interrupt: VoiceInterrupt,
	) => undefined | VoiceRuntimeError;
	readonly reset: () => undefined | VoiceRuntimeError;
	readonly snapshot: () => VoicePlaybackSnapshot;
	readonly subscribe: (listener: VoicePlaybackListener) => () => void;
};

export type VoicePlaybackControllerOptions = {
	readonly now?: () => string;
};

const clampPlaybackValue = (
	value: number | undefined,
	minimum: number,
	maximum: number,
): number | undefined => {
	if (value === undefined || !Number.isFinite(value)) {
		return undefined;
	}
	return Math.max(minimum, Math.min(maximum, value));
};

const describeCause = (cause: unknown): string => {
	if (cause instanceof Error && cause.message.length > 0) {
		return cause.message;
	}
	if (typeof cause === "string" && cause.length > 0) {
		return cause;
	}
	return "Unknown browser speech synthesis failure.";
};

const causeType = (cause: unknown): string => {
	if (cause instanceof Error) {
		return cause.name;
	}
	return typeof cause;
};

const cloneRuntimeError = (error: VoiceRuntimeError): VoiceRuntimeError => ({
	...error,
});

const cloneSnapshot = (
	snapshot: VoicePlaybackSnapshot,
): VoicePlaybackSnapshot => ({
	...snapshot,
	...(snapshot.error === undefined
		? {}
		: { error: cloneRuntimeError(snapshot.error) }),
});

const createEngineRequest = (input: {
	readonly request: VoicePlaybackRequest;
	readonly onStart: () => void;
	readonly onEnd: () => void;
	readonly onError: (cause: unknown) => void;
}): VoicePlaybackEngineRequest => {
	const rate = clampPlaybackValue(input.request.rate, 0.1, 10);
	const pitch = clampPlaybackValue(input.request.pitch, 0, 2);
	const volume = clampPlaybackValue(input.request.volume, 0, 1);
	return {
		text: input.request.text,
		...(input.request.language === undefined
			? {}
			: { language: input.request.language }),
		...(rate === undefined ? {} : { rate }),
		...(pitch === undefined ? {} : { pitch }),
		...(volume === undefined ? {} : { volume }),
		onStart: input.onStart,
		onEnd: input.onEnd,
		onError: input.onError,
	};
};

export const createVoicePlaybackController = (
	engine: VoicePlaybackEngine,
	options: VoicePlaybackControllerOptions = {},
): VoicePlaybackController => {
	const now = options.now ?? (() => new Date().toISOString());
	const listeners = new Set<VoicePlaybackListener>();
	let generation = 0;
	let state: VoicePlaybackSnapshot = {
		engineId: engine.id,
		available: engine.available,
		phase: engine.available ? "idle" : "unavailable",
		presenceSource: "deterministic-fallback",
		updatedAt: now(),
	};

	const update = (next: VoicePlaybackSnapshot): void => {
		state = next;
		for (const listener of listeners) {
			listener(cloneSnapshot(state));
		}
	};

	const createFailureState = (input: {
		readonly error: VoiceRuntimeError;
		readonly request?: VoicePlaybackRequest;
	}): VoicePlaybackSnapshot => ({
		engineId: engine.id,
		available: engine.available,
		phase: engine.available ? "failed" : "unavailable",
		presenceSource: "deterministic-fallback",
		updatedAt: now(),
		...(input.request === undefined
			? {}
			: {
					playbackId: input.request.playbackId,
					sessionId: input.request.sessionId,
					inferenceId: input.request.inferenceId,
				}),
		error: input.error,
	});

	const cancelEngine = (input: {
		readonly sessionId?: SessionId;
		readonly inferenceId?: InferenceId;
		readonly code: "AUDIO_OUTPUT_FAILED" | "INTERRUPT_FAILED";
		readonly action: string;
	}): undefined | VoiceRuntimeError => {
		try {
			engine.cancel();
			return undefined;
		} catch (cause) {
			return createVoiceRuntimeError({
				code: input.code,
				message: `${input.action}: ${describeCause(cause)}`,
				...(input.sessionId === undefined
					? {}
					: { sessionId: input.sessionId }),
				...(input.inferenceId === undefined
					? {}
					: { inferenceId: input.inferenceId }),
				causeType: causeType(cause),
				retryable: true,
			});
		}
	};

	return {
		play(request) {
			if (!engine.available) {
				const error = createVoiceRuntimeError({
					code: "VOICE_RUNTIME_NOT_READY",
					message: `Voice playback engine ${engine.id} is unavailable.`,
					sessionId: request.sessionId,
					inferenceId: request.inferenceId,
					causeType: "VoicePlaybackUnavailable",
					retryable: false,
				});
				update(createFailureState({ error, request }));
				return error;
			}
			if (request.text.trim().length === 0) {
				const error = createVoiceRuntimeError({
					code: "SYNTHESIS_FAILED",
					message: "Local voice playback requires non-empty text.",
					sessionId: request.sessionId,
					inferenceId: request.inferenceId,
					causeType: "EmptySpeechText",
					retryable: false,
				});
				update(createFailureState({ error, request }));
				return error;
			}

			generation += 1;
			const activeGeneration = generation;
			const cancelError = cancelEngine({
				sessionId: request.sessionId,
				inferenceId: request.inferenceId,
				code: "AUDIO_OUTPUT_FAILED",
				action: "Could not replace existing local voice playback",
			});
			if (cancelError !== undefined) {
				update(createFailureState({ error: cancelError, request }));
				return cancelError;
			}

			const baseState = {
				engineId: engine.id,
				available: true,
				presenceSource: "deterministic-fallback" as const,
				playbackId: request.playbackId,
				sessionId: request.sessionId,
				inferenceId: request.inferenceId,
			};
			update({
				...baseState,
				phase: "starting",
				updatedAt: now(),
			});

			try {
				engine.speak(
					createEngineRequest({
						request,
						onStart: () => {
							if (generation !== activeGeneration) {
								return;
							}
							update({
								...baseState,
								phase: "speaking",
								updatedAt: now(),
							});
						},
						onEnd: () => {
							if (generation !== activeGeneration) {
								return;
							}
							update({
								...baseState,
								phase: "idle",
								updatedAt: now(),
							});
						},
						onError: (cause) => {
							if (generation !== activeGeneration) {
								return;
							}
							const error = createVoiceRuntimeError({
								code: "SYNTHESIS_FAILED",
								message: `Local voice playback failed: ${describeCause(cause)}`,
								sessionId: request.sessionId,
								inferenceId: request.inferenceId,
								causeType: causeType(cause),
								retryable: true,
							});
							update(createFailureState({ error, request }));
						},
					}),
				);
			} catch (cause) {
				const error = createVoiceRuntimeError({
					code: "SYNTHESIS_FAILED",
					message: `Could not start local voice playback: ${describeCause(cause)}`,
					sessionId: request.sessionId,
					inferenceId: request.inferenceId,
					causeType: causeType(cause),
					retryable: true,
				});
				update(createFailureState({ error, request }));
				return error;
			}
			return undefined;
		},
		interrupt(interrupt) {
			if (
				(state.phase === "starting" || state.phase === "speaking") &&
				state.sessionId !== undefined &&
				state.sessionId !== interrupt.sessionId
			) {
				return createVoiceRuntimeError({
					code: "INTERRUPT_FAILED",
					message: `Interrupt session ${interrupt.sessionId} does not match active playback session ${state.sessionId}.`,
					sessionId: interrupt.sessionId,
					causeType: "PlaybackSessionMismatch",
					retryable: false,
				});
			}

			generation += 1;
			const cancelError = cancelEngine({
				sessionId: interrupt.sessionId,
				...(interrupt.targetInferenceId === undefined
					? {}
					: { inferenceId: interrupt.targetInferenceId }),
				code: "INTERRUPT_FAILED",
				action: "Could not interrupt local voice playback",
			});
			if (cancelError !== undefined) {
				update(createFailureState({ error: cancelError }));
				return cancelError;
			}
			update({
				engineId: engine.id,
				available: engine.available,
				phase: "interrupted",
				presenceSource: "deterministic-fallback",
				updatedAt: now(),
				playbackId: interrupt.interruptId,
				sessionId: interrupt.sessionId,
				...(interrupt.targetInferenceId === undefined
					? {}
					: { inferenceId: interrupt.targetInferenceId }),
			});
			return undefined;
		},
		reset() {
			generation += 1;
			const cancelError = cancelEngine({
				code: "INTERRUPT_FAILED",
				action: "Could not reset local voice playback",
			});
			if (cancelError !== undefined) {
				update(createFailureState({ error: cancelError }));
				return cancelError;
			}
			update({
				engineId: engine.id,
				available: engine.available,
				phase: engine.available ? "idle" : "unavailable",
				presenceSource: "deterministic-fallback",
				updatedAt: now(),
			});
			return undefined;
		},
		snapshot() {
			return cloneSnapshot(state);
		},
		subscribe(listener) {
			listeners.add(listener);
			listener(cloneSnapshot(state));
			return () => {
				listeners.delete(listener);
			};
		},
	};
};
