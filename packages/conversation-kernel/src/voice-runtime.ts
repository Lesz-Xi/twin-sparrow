import type { CompanionId, InferenceId, SessionId } from "./types.js";

export type VoiceTurnPhase =
	| "idle"
	| "listening"
	| "transcribing"
	| "thinking"
	| "speaking"
	| "interrupted"
	| "failed";

export type VoiceAudioEncoding = "pcm16" | "float32" | "opus" | "aac";

export type VoiceAudioFrameBase = {
	readonly sessionId: SessionId;
	readonly chunkIdx: number;
	readonly sampleRate: number;
	readonly channelCount: number;
	readonly encoding: VoiceAudioEncoding;
	readonly data: Uint8Array;
};

export type AudioInputFrame = VoiceAudioFrameBase & {
	readonly inputId: string;
	readonly capturedAt: string;
};

export type SpeechSegment = {
	readonly sessionId: SessionId;
	readonly turnIdx: number;
	readonly segmentId: string;
	readonly source: "stt" | "typed-fallback";
	readonly text: string;
	readonly startedAt: string;
	readonly endedAt?: string;
	readonly confidence?: number;
};

export type AudioOutputFrame = VoiceAudioFrameBase & {
	readonly inferenceId: InferenceId;
	readonly emittedAt: string;
	readonly sourceEventSeq: readonly number[];
};

export type VoiceInterruptReason =
	| "user-barge-in"
	| "stop-button"
	| "route-change"
	| "provider-failure";

export type VoiceInterrupt = {
	readonly sessionId: SessionId;
	readonly interruptId: string;
	readonly targetInferenceId?: InferenceId;
	readonly occurredAt: string;
	readonly reason: VoiceInterruptReason;
};

export type VoiceRuntimeErrorCode =
	| "AUDIO_INPUT_FAILED"
	| "AUDIO_OUTPUT_FAILED"
	| "TRANSCRIPTION_FAILED"
	| "SYNTHESIS_FAILED"
	| "INTERRUPT_FAILED"
	| "VOICE_RUNTIME_NOT_READY";

export type VoiceRuntimeError = {
	readonly code: VoiceRuntimeErrorCode;
	readonly message: string;
	readonly sessionId?: SessionId;
	readonly inferenceId?: InferenceId;
	readonly causeType?: string;
	readonly retryable: boolean;
};

export type VoiceIntensity = "low" | "medium" | "high";

export type VoicePresenceSource =
	| "outgoing-audio"
	| "idle-synthetic"
	| "thinking-state";

export type VoiceAudioFeatures = {
	readonly rms: number;
	readonly lowBand: number;
	readonly midBand: number;
	readonly highBand: number;
};

export type VoicePresenceFrame = VoiceAudioFeatures & {
	readonly sessionId: SessionId;
	readonly frameIdx: number;
	readonly capturedAt: string;
	readonly phase: VoiceTurnPhase;
	readonly companionId: CompanionId;
	readonly speaking: boolean;
	readonly intensity: VoiceIntensity;
	readonly source: VoicePresenceSource;
	readonly inferenceId?: InferenceId;
};

export type VoiceIntensityThresholds = {
	readonly lowMax: number;
	readonly mediumMax: number;
};

export const defaultVoiceIntensityThresholds: VoiceIntensityThresholds = {
	lowMax: 0.33,
	mediumMax: 0.66,
};

export const clampVoiceFeature = (value: number): number => {
	if (!Number.isFinite(value)) {
		return 0;
	}
	if (value < 0) {
		return 0;
	}
	if (value > 1) {
		return 1;
	}
	return value;
};

export const normalizeVoiceAudioFeatures = (
	features: VoiceAudioFeatures,
): VoiceAudioFeatures => ({
	rms: clampVoiceFeature(features.rms),
	lowBand: clampVoiceFeature(features.lowBand),
	midBand: clampVoiceFeature(features.midBand),
	highBand: clampVoiceFeature(features.highBand),
});

export const calculateVoiceEnergy = (features: VoiceAudioFeatures): number => {
	const normalized = normalizeVoiceAudioFeatures(features);
	return clampVoiceFeature(
		normalized.rms * 0.5 +
			normalized.lowBand * 0.15 +
			normalized.midBand * 0.25 +
			normalized.highBand * 0.1,
	);
};

export const classifyVoiceIntensity = (
	features: VoiceAudioFeatures,
	thresholds: VoiceIntensityThresholds = defaultVoiceIntensityThresholds,
): VoiceIntensity => {
	const energy = calculateVoiceEnergy(features);
	if (energy <= thresholds.lowMax) {
		return "low";
	}
	if (energy <= thresholds.mediumMax) {
		return "medium";
	}
	return "high";
};

export const createVoicePresenceFrame = (input: {
	readonly sessionId: SessionId;
	readonly frameIdx: number;
	readonly capturedAt: string;
	readonly phase: VoiceTurnPhase;
	readonly companionId: CompanionId;
	readonly source: VoicePresenceSource;
	readonly features: VoiceAudioFeatures;
	readonly inferenceId?: InferenceId;
}): VoicePresenceFrame => {
	const normalized = normalizeVoiceAudioFeatures(input.features);
	return {
		sessionId: input.sessionId,
		frameIdx: input.frameIdx,
		capturedAt: input.capturedAt,
		phase: input.phase,
		companionId: input.companionId,
		speaking: input.phase === "speaking",
		...normalized,
		intensity: classifyVoiceIntensity(normalized),
		source: input.source,
		...(input.inferenceId === undefined
			? {}
			: { inferenceId: input.inferenceId }),
	};
};

export const createVoiceRuntimeError = (input: {
	readonly code: VoiceRuntimeErrorCode;
	readonly message: string;
	readonly sessionId?: SessionId;
	readonly inferenceId?: InferenceId;
	readonly causeType?: string;
	readonly retryable?: boolean;
}): VoiceRuntimeError => ({
	code: input.code,
	message: input.message,
	...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
	...(input.inferenceId === undefined
		? {}
		: { inferenceId: input.inferenceId }),
	...(input.causeType === undefined ? {} : { causeType: input.causeType }),
	retryable: input.retryable ?? false,
});
