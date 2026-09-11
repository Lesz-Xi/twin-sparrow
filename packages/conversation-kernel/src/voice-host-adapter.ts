import type {
	ConversationAdapterCapability,
	ConversationAdapterError,
	ConversationHostAdapter,
	ConversationHostKind,
	KernelOutputEnvelope,
} from "./adapter-contract.js";
import {
	createConversationAdapterError,
	requireAdapterCapability,
} from "./adapter-contract.js";
import type { ConversationSession, InferenceId, SessionId } from "./types.js";
import type {
	AudioOutputFrame,
	VoiceAudioEncoding,
	VoiceAudioFeatures,
	VoiceInterrupt,
	VoicePresenceFrame,
	VoiceRuntimeError,
} from "./voice-runtime.js";
import {
	createVoicePresenceFrame,
	createVoiceRuntimeError,
} from "./voice-runtime.js";

export type DeterministicVoiceHostAdapterOptions = {
	readonly id?: string;
	readonly hostKind?: ConversationHostKind;
	readonly capabilities?: readonly ConversationAdapterCapability[];
	readonly sampleRate?: number;
	readonly channelCount?: number;
	readonly encoding?: VoiceAudioEncoding;
	readonly featureSequence?: readonly VoiceAudioFeatures[];
	readonly frameIntervalMs?: number;
};

export type VoiceSynthesisOutputEnvelope = KernelOutputEnvelope & {
	readonly inferenceId: InferenceId;
};

export type DeterministicVoiceHostSnapshot = {
	readonly connectedSessionIds: readonly SessionId[];
	readonly deliveredOutputs: readonly KernelOutputEnvelope[];
	readonly audioOutputFrames: readonly AudioOutputFrame[];
	readonly presenceFrames: readonly VoicePresenceFrame[];
	readonly interrupts: readonly VoiceInterrupt[];
	readonly runtimeErrors: readonly VoiceRuntimeError[];
};

export type DeterministicVoiceHostAdapter = ConversationHostAdapter & {
	readonly synthesizeAudioOutput: (
		output: VoiceSynthesisOutputEnvelope,
	) => readonly AudioOutputFrame[];
	readonly derivePresenceFrames: (
		output: VoiceSynthesisOutputEnvelope,
		frames: readonly AudioOutputFrame[],
	) => readonly VoicePresenceFrame[];
	readonly interrupt: (
		interrupt: VoiceInterrupt,
	) => Promise<undefined | VoiceRuntimeError>;
	readonly snapshot: () => DeterministicVoiceHostSnapshot;
};

const lowVoiceAudioFeatures: VoiceAudioFeatures = {
	rms: 0.12,
	lowBand: 0.18,
	midBand: 0.12,
	highBand: 0.08,
};

const defaultCapabilities: readonly ConversationAdapterCapability[] = [
	"text-output",
	"audio-output",
	"interruptions",
	"event-subscription",
	"session-replay",
];

const defaultFeatureSequence: readonly VoiceAudioFeatures[] = [
	lowVoiceAudioFeatures,
	{ rms: 0.55, lowBand: 0.42, midBand: 0.58, highBand: 0.35 },
	{ rms: 0.9, lowBand: 0.78, midBand: 0.86, highBand: 0.8 },
];

const addMilliseconds = (timestamp: string, offsetMs: number): string => {
	const epochMs = Date.parse(timestamp);
	if (!Number.isFinite(epochMs)) {
		return timestamp;
	}
	return new Date(epochMs + offsetMs).toISOString();
};

const createDeterministicAudioData = (
	output: KernelOutputEnvelope,
	chunkIdx: number,
): Uint8Array => {
	const textByte =
		output.text.length === 0
			? 0
			: output.text.charCodeAt(chunkIdx % output.text.length);
	return Uint8Array.from([
		output.seq % 256,
		chunkIdx % 256,
		textByte % 256,
		output.sourceEventSeq.length % 256,
	]);
};

const cloneOutputEnvelope = (
	output: KernelOutputEnvelope,
): KernelOutputEnvelope => ({
	...output,
	sourceEventSeq: [...output.sourceEventSeq],
});

const cloneAudioOutputFrame = (frame: AudioOutputFrame): AudioOutputFrame => ({
	...frame,
	data: new Uint8Array(frame.data),
	sourceEventSeq: [...frame.sourceEventSeq],
});

const clonePresenceFrame = (frame: VoicePresenceFrame): VoicePresenceFrame => ({
	...frame,
});

const cloneInterrupt = (interrupt: VoiceInterrupt): VoiceInterrupt => ({
	...interrupt,
});

const hasInferenceWitness = (
	output: KernelOutputEnvelope,
): output is VoiceSynthesisOutputEnvelope => output.inferenceId !== undefined;

const requireVoiceHostCapability = (
	adapter: Pick<ConversationHostAdapter, "id" | "hostKind" | "capabilities">,
	capability: ConversationAdapterCapability,
	sessionId?: SessionId,
): undefined | ConversationAdapterError => {
	const check = requireAdapterCapability(adapter, capability, sessionId);
	return "error" in check ? check.error : undefined;
};

export const createDeterministicVoiceHostAdapter = (
	options: DeterministicVoiceHostAdapterOptions = {},
): DeterministicVoiceHostAdapter => {
	const connectedSessions = new Map<SessionId, ConversationSession>();
	const deliveredOutputs: KernelOutputEnvelope[] = [];
	const audioOutputFrames: AudioOutputFrame[] = [];
	const presenceFrames: VoicePresenceFrame[] = [];
	const interrupts: VoiceInterrupt[] = [];
	const runtimeErrors: VoiceRuntimeError[] = [];
	const id = options.id ?? "deterministic-voice-host";
	const hostKind = options.hostKind ?? "test";
	const capabilities = [...(options.capabilities ?? defaultCapabilities)];
	const sampleRate = options.sampleRate ?? 48_000;
	const channelCount = options.channelCount ?? 1;
	const encoding = options.encoding ?? "pcm16";
	const featureSequence = [
		...(options.featureSequence ?? defaultFeatureSequence),
	];
	const frameIntervalMs = options.frameIntervalMs ?? 40;

	const adapter: DeterministicVoiceHostAdapter = {
		id,
		hostKind,
		capabilities,
		async connect(session) {
			connectedSessions.set(session.id, { ...session });
		},
		async disconnect(sessionId) {
			connectedSessions.delete(sessionId);
		},
		async deliverOutput(output) {
			const textError = requireVoiceHostCapability(
				adapter,
				"text-output",
				output.sessionId,
			);
			if (textError !== undefined) {
				return textError;
			}
			const audioError = requireVoiceHostCapability(
				adapter,
				"audio-output",
				output.sessionId,
			);
			if (audioError !== undefined) {
				return audioError;
			}
			if (!connectedSessions.has(output.sessionId)) {
				return createConversationAdapterError({
					code: "ADAPTER_NOT_READY",
					message: `Adapter ${id} is not connected to session ${output.sessionId}.`,
					hostKind,
					adapterId: id,
					sessionId: output.sessionId,
					retryable: true,
				});
			}
			if (!hasInferenceWitness(output)) {
				return createConversationAdapterError({
					code: "HOST_DELIVERY_FAILED",
					message: `Adapter ${id} cannot synthesize voice output without an inferenceId witness.`,
					hostKind,
					adapterId: id,
					sessionId: output.sessionId,
					causeType: "MissingInferenceWitness",
					retryable: false,
				});
			}

			deliveredOutputs.push(cloneOutputEnvelope(output));
			const frames = adapter.synthesizeAudioOutput(output);
			const derivedPresenceFrames = adapter.derivePresenceFrames(
				output,
				frames,
			);
			audioOutputFrames.push(...frames.map(cloneAudioOutputFrame));
			presenceFrames.push(...derivedPresenceFrames.map(clonePresenceFrame));
		},
		synthesizeAudioOutput(output) {
			return featureSequence.map(
				(_, chunkIdx): AudioOutputFrame => ({
					sessionId: output.sessionId,
					inferenceId: output.inferenceId,
					chunkIdx,
					emittedAt: addMilliseconds(
						output.createdAt,
						chunkIdx * frameIntervalMs,
					),
					sampleRate,
					channelCount,
					encoding,
					data: createDeterministicAudioData(output, chunkIdx),
					sourceEventSeq: [...output.sourceEventSeq],
				}),
			);
		},
		derivePresenceFrames(output, frames) {
			const session = connectedSessions.get(output.sessionId);
			return frames.map((frame, frameIdx) =>
				createVoicePresenceFrame({
					sessionId: frame.sessionId,
					frameIdx,
					capturedAt: frame.emittedAt,
					phase: "speaking",
					companionId: session?.companionId ?? "twin-sparrow-base",
					source: "outgoing-audio",
					inferenceId: frame.inferenceId,
					features:
						featureSequence[frameIdx] ??
						featureSequence.at(-1) ??
						lowVoiceAudioFeatures,
				}),
			);
		},
		async interrupt(interrupt) {
			const interruptError = requireVoiceHostCapability(
				adapter,
				"interruptions",
				interrupt.sessionId,
			);
			if (interruptError !== undefined) {
				const runtimeError = createVoiceRuntimeError({
					code: "INTERRUPT_FAILED",
					message: interruptError.message,
					sessionId: interrupt.sessionId,
					retryable: false,
				});
				runtimeErrors.push(runtimeError);
				return runtimeError;
			}
			if (!connectedSessions.has(interrupt.sessionId)) {
				const runtimeError = createVoiceRuntimeError({
					code: "VOICE_RUNTIME_NOT_READY",
					message: `Adapter ${id} is not connected to session ${interrupt.sessionId}.`,
					sessionId: interrupt.sessionId,
					retryable: true,
				});
				runtimeErrors.push(runtimeError);
				return runtimeError;
			}
			interrupts.push(cloneInterrupt(interrupt));
		},
		snapshot() {
			return {
				connectedSessionIds: [...connectedSessions.keys()],
				deliveredOutputs: deliveredOutputs.map(cloneOutputEnvelope),
				audioOutputFrames: audioOutputFrames.map(cloneAudioOutputFrame),
				presenceFrames: presenceFrames.map(clonePresenceFrame),
				interrupts: interrupts.map(cloneInterrupt),
				runtimeErrors: runtimeErrors.map((error) => ({ ...error })),
			};
		},
	};

	return adapter;
};
