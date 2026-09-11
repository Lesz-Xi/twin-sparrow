import type {
	AssistantUtteranceEvent,
	ConversationSession,
	InferenceId,
	SessionId,
} from "./types.js";

export type ConversationHostKind =
	| "tui"
	| "web"
	| "desktop"
	| "mobile"
	| "crucible"
	| "tavus"
	| "livekit"
	| "pipecat"
	| "openai-realtime"
	| "test";

export type ConversationAdapterCapability =
	| "text-input"
	| "text-output"
	| "tool-delivery"
	| "event-subscription"
	| "session-replay"
	| "audio-input"
	| "audio-output"
	| "video-output"
	| "visual-observation"
	| "interruptions"
	| "canvas-ui";

export type HostInputEnvelope = {
	readonly hostKind: ConversationHostKind;
	readonly sessionId: SessionId;
	readonly turnIdx?: number;
	readonly inputId: string;
	readonly modality: "text";
	readonly text: string;
	readonly receivedAt: string;
	readonly metadata?: Readonly<Record<string, unknown>>;
};

export type KernelOutputEnvelope = {
	readonly hostKind: ConversationHostKind;
	readonly sessionId: SessionId;
	readonly seq: number;
	readonly turnIdx?: number;
	readonly inferenceId?: InferenceId;
	readonly modality: "text";
	readonly text: string;
	readonly createdAt: string;
	readonly sourceEventSeq: readonly number[];
};

export type ConversationAdapterErrorCode =
	| "CAPABILITY_UNSUPPORTED"
	| "HOST_DELIVERY_FAILED"
	| "HOST_INPUT_INVALID"
	| "SESSION_NOT_FOUND"
	| "SESSION_NOT_ACTIVE"
	| "KERNEL_REJECTED_EVENT"
	| "ADAPTER_NOT_READY";

export type ConversationAdapterError = {
	readonly code: ConversationAdapterErrorCode;
	readonly message: string;
	readonly hostKind: ConversationHostKind;
	readonly adapterId?: string;
	readonly sessionId?: SessionId;
	readonly causeType?: string;
	readonly retryable: boolean;
};

export type ConversationAdapterCapabilityCheck =
	| { readonly ok: true }
	| { readonly ok: false; readonly error: ConversationAdapterError };

export type ConversationHostAdapter = {
	readonly id: string;
	readonly hostKind: ConversationHostKind;
	readonly capabilities: readonly ConversationAdapterCapability[];
	readonly connect: (session: ConversationSession) => Promise<void>;
	readonly disconnect: (sessionId: SessionId) => Promise<void>;
	readonly deliverOutput: (
		output: KernelOutputEnvelope,
	) => Promise<undefined | ConversationAdapterError>;
	readonly receiveInput?: () => AsyncIterable<HostInputEnvelope>;
};

export const adapterSupports = (
	adapter: Pick<ConversationHostAdapter, "capabilities">,
	capability: ConversationAdapterCapability,
): boolean => adapter.capabilities.includes(capability);

export const createConversationAdapterError = (input: {
	readonly code: ConversationAdapterErrorCode;
	readonly message: string;
	readonly hostKind: ConversationHostKind;
	readonly adapterId?: string;
	readonly sessionId?: SessionId;
	readonly causeType?: string;
	readonly retryable?: boolean;
}): ConversationAdapterError => ({
	code: input.code,
	message: input.message,
	hostKind: input.hostKind,
	...(input.adapterId === undefined ? {} : { adapterId: input.adapterId }),
	...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
	...(input.causeType === undefined ? {} : { causeType: input.causeType }),
	retryable: input.retryable ?? false,
});

export const requireAdapterCapability = (
	adapter: Pick<ConversationHostAdapter, "id" | "hostKind" | "capabilities">,
	capability: ConversationAdapterCapability,
	sessionId?: SessionId,
): ConversationAdapterCapabilityCheck => {
	if (adapterSupports(adapter, capability)) {
		return { ok: true };
	}
	return {
		ok: false,
		error: createConversationAdapterError({
			code: "CAPABILITY_UNSUPPORTED",
			message: `Adapter ${adapter.id} does not support ${capability}.`,
			hostKind: adapter.hostKind,
			adapterId: adapter.id,
			...(sessionId === undefined ? {} : { sessionId }),
			retryable: false,
		}),
	};
};

export const assistantUtteranceToOutputEnvelope = (
	event: AssistantUtteranceEvent,
	hostKind: ConversationHostKind,
): KernelOutputEnvelope => ({
	hostKind,
	sessionId: event.sessionId,
	seq: event.seq,
	...(event.turnIdx === undefined ? {} : { turnIdx: event.turnIdx }),
	...(event.inferenceId === undefined
		? {}
		: { inferenceId: event.inferenceId }),
	modality: "text",
	text: event.properties.text,
	createdAt: event.timestamp,
	sourceEventSeq: [event.seq],
});
