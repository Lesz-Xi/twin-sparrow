import type { ConversationHostKind } from "./adapter-contract.js";
import { assistantUtteranceToOutputEnvelope } from "./adapter-contract.js";
import type {
	AssistantUtteranceEvent,
	CompanionId,
	ConversationSession,
	InferenceId,
	SessionId,
} from "./types.js";
import { toInferenceId, toSessionId } from "./types.js";
import { createDeterministicVoiceHostAdapter } from "./voice-host-adapter.js";
import type {
	VoiceAudioFeatures,
	VoiceIntensity,
	VoiceInterrupt,
	VoicePresenceFrame,
	VoiceTurnPhase,
} from "./voice-runtime.js";
import { createVoicePresenceFrame } from "./voice-runtime.js";

export type VoicePresencePlaygroundStatus =
	| "idle"
	| "speaking"
	| "interrupted"
	| "failed";

export type VoicePresenceBar = {
	readonly index: number;
	readonly frameIdx: number;
	readonly heightPct: number;
	readonly opacity: number;
	readonly intensity: VoiceIntensity;
	readonly lowBand: number;
	readonly midBand: number;
	readonly highBand: number;
};

export type VoicePresenceLedgerRow = {
	readonly label: string;
	readonly value: string;
};

export type VoicePresencePlaygroundState = {
	readonly status: VoicePresencePlaygroundStatus;
	readonly statusLabel: string;
	readonly session: ConversationSession;
	readonly inferenceId: InferenceId;
	readonly outputText: string;
	readonly audioFrameCount: number;
	readonly presenceFrameCount: number;
	readonly interruptCount: number;
	readonly runtimeErrorCount: number;
	readonly bars: readonly VoicePresenceBar[];
	readonly ledgerRows: readonly VoicePresenceLedgerRow[];
};

export type VoicePresencePlaygroundInput = {
	readonly sessionId?: SessionId;
	readonly inferenceId?: InferenceId;
	readonly companionId?: CompanionId;
	readonly hostKind?: ConversationHostKind;
	readonly text?: string;
	readonly now?: string;
	readonly barCount?: number;
	readonly phase?: Exclude<VoicePresencePlaygroundStatus, "failed">;
	readonly featureSequence?: readonly VoiceAudioFeatures[];
};

const defaultSessionId = toSessionId("voice-playground-session");
const defaultInferenceId = toInferenceId("voice-playground-inference");
const defaultTimestamp = "2026-08-31T13:00:00.000Z";
const defaultText =
	"I am here, Chief. The host is only the body; the ledger still carries the truth.";

const clampUnit = (value: number): number => Math.max(0, Math.min(1, value));

const percent = (value: number): number => Math.round(value * 1000) / 10;

const createPlaygroundSession = (input: {
	readonly sessionId: SessionId;
	readonly companionId: CompanionId;
	readonly now: string;
}): ConversationSession => ({
	id: input.sessionId,
	companionId: input.companionId,
	surface: "test",
	status: "active",
	createdAt: input.now,
	sessionContext: "deterministic Mac/Web voice presence playground",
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

const createPlaygroundUtterance = (input: {
	readonly sessionId: SessionId;
	readonly inferenceId: InferenceId;
	readonly text: string;
	readonly now: string;
}): AssistantUtteranceEvent => ({
	sessionId: input.sessionId,
	seq: 4,
	timestamp: input.now,
	messageType: "application",
	eventType: "assistant.utterance",
	turnIdx: 1,
	inferenceId: input.inferenceId,
	properties: {
		text: input.text,
		length: input.text.length,
		generatorId: "deterministic-m3-playground",
	},
});

const createFallbackPresenceFrame = (input: {
	readonly sessionId: SessionId;
	readonly companionId: CompanionId;
	readonly now: string;
	readonly phase: VoiceTurnPhase;
}): VoicePresenceFrame =>
	createVoicePresenceFrame({
		sessionId: input.sessionId,
		frameIdx: 0,
		capturedAt: input.now,
		phase: input.phase,
		companionId: input.companionId,
		source: input.phase === "thinking" ? "thinking-state" : "idle-synthetic",
		features: {
			rms: 0.06,
			lowBand: 0.04,
			midBand: 0.05,
			highBand: 0.03,
		},
	});

const selectPresenceFrame = (
	frames: readonly VoicePresenceFrame[],
	fallbackFrame: VoicePresenceFrame,
	index: number,
): VoicePresenceFrame => {
	if (frames.length === 0) {
		return fallbackFrame;
	}
	return frames[index % frames.length] ?? fallbackFrame;
};

export const deriveVoicePresenceBars = (input: {
	readonly frames: readonly VoicePresenceFrame[];
	readonly fallbackFrame: VoicePresenceFrame;
	readonly barCount?: number;
}): readonly VoicePresenceBar[] => {
	const barCount = Math.max(8, Math.min(96, Math.floor(input.barCount ?? 40)));
	const center = (barCount - 1) / 2;
	return Array.from({ length: barCount }, (_, index): VoicePresenceBar => {
		const frame = selectPresenceFrame(input.frames, input.fallbackFrame, index);
		const distanceFromCenter =
			center === 0 ? 0 : Math.abs(index - center) / center;
		const centerWeight = 1 - clampUnit(distanceFromCenter);
		const alternatingLift =
			index % 2 === 0 ? frame.highBand * 0.12 : frame.lowBand * 0.1;
		const intensityBase =
			frame.intensity === "high"
				? 0.72
				: frame.intensity === "medium"
					? 0.48
					: 0.24;
		const motionEnergy =
			frame.rms * 0.28 + frame.midBand * 0.22 + alternatingLift;
		const height = clampUnit(
			intensityBase * (0.38 + centerWeight * 0.62) + motionEnergy,
		);
		return {
			index,
			frameIdx: frame.frameIdx,
			heightPct: percent(Math.max(0.08, height)),
			opacity: percent(0.36 + centerWeight * 0.44 + frame.highBand * 0.16),
			intensity: frame.intensity,
			lowBand: frame.lowBand,
			midBand: frame.midBand,
			highBand: frame.highBand,
		};
	});
};

const createBarInput = (input: {
	readonly frames: readonly VoicePresenceFrame[];
	readonly fallbackFrame: VoicePresenceFrame;
	readonly barCount?: number;
}): {
	readonly frames: readonly VoicePresenceFrame[];
	readonly fallbackFrame: VoicePresenceFrame;
	readonly barCount?: number;
} => ({
	frames: input.frames,
	fallbackFrame: input.fallbackFrame,
	...(input.barCount === undefined ? {} : { barCount: input.barCount }),
});

const createLedgerRows = (state: {
	readonly sessionId: SessionId;
	readonly companionId: CompanionId;
	readonly status: VoicePresencePlaygroundStatus;
	readonly audioFrameCount: number;
	readonly presenceFrameCount: number;
	readonly interruptCount: number;
	readonly runtimeErrorCount: number;
	readonly intensities: readonly VoiceIntensity[];
}): readonly VoicePresenceLedgerRow[] => [
	{ label: "session", value: state.sessionId },
	{ label: "companion", value: state.companionId },
	{ label: "host", value: "deterministic Mac/Web voice presence" },
	{ label: "status", value: state.status },
	{ label: "audio frames", value: String(state.audioFrameCount) },
	{ label: "presence frames", value: String(state.presenceFrameCount) },
	{ label: "intensity path", value: state.intensities.join(" → ") },
	{ label: "interrupts", value: String(state.interruptCount) },
	{ label: "runtime errors", value: String(state.runtimeErrorCount) },
	{ label: "provider", value: "none / deterministic" },
	{
		label: "presence source",
		value: "deterministic voice-host frames",
	},
];

const createInterrupt = (input: {
	readonly sessionId: SessionId;
	readonly inferenceId: InferenceId;
	readonly now: string;
}): VoiceInterrupt => ({
	sessionId: input.sessionId,
	interruptId: "voice-playground-interrupt",
	targetInferenceId: input.inferenceId,
	occurredAt: input.now,
	reason: "stop-button",
});

export const buildVoicePresencePlaygroundState = async (
	input: VoicePresencePlaygroundInput = {},
): Promise<VoicePresencePlaygroundState> => {
	const sessionId = input.sessionId ?? defaultSessionId;
	const inferenceId = input.inferenceId ?? defaultInferenceId;
	const companionId = input.companionId ?? "atoman";
	const now = input.now ?? defaultTimestamp;
	const phase = input.phase ?? "speaking";
	const session = createPlaygroundSession({ sessionId, companionId, now });
	const adapter = createDeterministicVoiceHostAdapter({
		hostKind: input.hostKind ?? "test",
		...(input.featureSequence === undefined
			? {}
			: { featureSequence: input.featureSequence }),
	});
	const output = assistantUtteranceToOutputEnvelope(
		createPlaygroundUtterance({
			sessionId,
			inferenceId,
			text: input.text ?? defaultText,
			now,
		}),
		input.hostKind ?? "test",
	);

	await adapter.connect(session);
	const deliveryError = await adapter.deliverOutput(output);
	if (deliveryError !== undefined) {
		return {
			status: "failed",
			statusLabel: deliveryError.message,
			session,
			inferenceId,
			outputText: output.text,
			audioFrameCount: 0,
			presenceFrameCount: 0,
			interruptCount: 0,
			runtimeErrorCount: 0,
			bars: deriveVoicePresenceBars(
				createBarInput({
					frames: [],
					fallbackFrame: createFallbackPresenceFrame({
						sessionId,
						companionId,
						now,
						phase: "failed",
					}),
					...(input.barCount === undefined ? {} : { barCount: input.barCount }),
				}),
			),
			ledgerRows: [{ label: "adapter error", value: deliveryError.message }],
		};
	}

	if (phase === "interrupted") {
		await adapter.interrupt(createInterrupt({ sessionId, inferenceId, now }));
	}

	const snapshot = adapter.snapshot();
	const activeFrames = phase === "speaking" ? snapshot.presenceFrames : [];
	const fallbackFrame = createFallbackPresenceFrame({
		sessionId,
		companionId,
		now,
		phase: phase === "interrupted" ? "interrupted" : phase,
	});
	const bars = deriveVoicePresenceBars(
		createBarInput({
			frames: activeFrames,
			fallbackFrame,
			...(input.barCount === undefined ? {} : { barCount: input.barCount }),
		}),
	);
	const statusLabel =
		phase === "interrupted"
			? "Interrupted — host stopped output without mutating kernel truth."
			: phase === "idle"
				? "Idle — no fake speech motion."
				: "Speaking — bars are driven by deterministic outgoing audio frames.";

	return {
		status: phase,
		statusLabel,
		session,
		inferenceId,
		outputText: output.text,
		audioFrameCount: snapshot.audioOutputFrames.length,
		presenceFrameCount: snapshot.presenceFrames.length,
		interruptCount: snapshot.interrupts.length,
		runtimeErrorCount: snapshot.runtimeErrors.length,
		bars,
		ledgerRows: createLedgerRows({
			sessionId,
			companionId,
			status: phase,
			audioFrameCount: snapshot.audioOutputFrames.length,
			presenceFrameCount: snapshot.presenceFrames.length,
			interruptCount: snapshot.interrupts.length,
			runtimeErrorCount: snapshot.runtimeErrors.length,
			intensities: snapshot.presenceFrames.map((frame) => frame.intensity),
		}),
	};
};
