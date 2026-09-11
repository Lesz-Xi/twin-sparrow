import type {
	ConversationAdapterCapability,
	ConversationHostKind,
} from "./adapter-contract.js";
import type { CompanionId, InferenceId, SessionId } from "./types.js";
import { toSessionId } from "./types.js";
import type {
	VoiceAudioEncoding,
	VoiceInterruptReason,
} from "./voice-runtime.js";

export const TWIN_VOICE_HOST_PROTOCOL = "twin-voice-host" as const;
export const TWIN_VOICE_HOST_PROTOCOL_VERSION = 1 as const;

export type VoiceHostProtocolSender = "host" | "kernel";

export type VoiceHostJsonPrimitive = null | boolean | number | string;
export type VoiceHostJsonValue =
	| VoiceHostJsonPrimitive
	| readonly VoiceHostJsonValue[]
	| VoiceHostJsonObject;
export type VoiceHostJsonObject = {
	readonly [key: string]: VoiceHostJsonValue;
};

export type VoiceHostConnectCommand = {
	readonly kind: "command.host.connect";
	readonly hostKind: ConversationHostKind;
	readonly capabilities: readonly ConversationAdapterCapability[];
	readonly resumeAfterEventSeq?: number;
};

export type VoiceHostDisconnectCommand = {
	readonly kind: "command.host.disconnect";
	readonly reason:
		| "requested"
		| "app-backgrounded"
		| "transport-closing"
		| "host-terminating";
};

export type VoiceHostLocalSynthesisDelivery = {
	readonly mode: "local-synthesis";
};

export type VoiceHostStreamDelivery = {
	readonly mode: "stream";
	readonly streamId: string;
	readonly encoding: VoiceAudioEncoding;
	readonly sampleRate: number;
	readonly channelCount: number;
};

export type VoiceHostOutputDelivery =
	| VoiceHostLocalSynthesisDelivery
	| VoiceHostStreamDelivery;

export type VoiceHostPlaybackStartCommand = {
	readonly kind: "command.voice.playback.start";
	readonly outputId: string;
	readonly turnIdx: number;
	readonly inferenceId: InferenceId;
	readonly text: string;
	readonly sourceEventSeq: readonly number[];
	readonly delivery: VoiceHostOutputDelivery;
};

export type VoiceHostInterruptCommand = {
	readonly kind: "command.voice.interrupt";
	readonly interruptId: string;
	readonly targetInferenceId?: InferenceId;
	readonly reason: VoiceInterruptReason;
};

export type VoiceHostPlaybackStopCommand = {
	readonly kind: "command.voice.playback.stop";
	readonly interruptId: string;
	readonly targetInferenceId: InferenceId;
	readonly reason: VoiceInterruptReason;
};

export type VoiceHostReplayRequestCommand = {
	readonly kind: "command.session.replay";
	readonly afterEventSeq: number;
	readonly maxEvents: number;
};

export type VoiceHostConnectedEvent = {
	readonly kind: "event.host.connected";
	readonly companionId: CompanionId;
	readonly acceptedCapabilities: readonly ConversationAdapterCapability[];
	readonly currentEventSeq: number;
	readonly resumed: boolean;
};

export type VoiceHostLifecycleState =
	| "foreground"
	| "background"
	| "suspended"
	| "terminating";

export type VoiceHostAudioRouteState = "ready" | "changing" | "unavailable";

export type VoiceHostLifecycleChangedEvent = {
	readonly kind: "event.host.lifecycle.changed";
	readonly lifecycleState: VoiceHostLifecycleState;
	readonly audioRouteState: VoiceHostAudioRouteState;
	readonly reason?: string;
};

export type VoiceHostPlaybackStartedEvent = {
	readonly kind: "event.voice.playback.started";
	readonly outputId: string;
	readonly inferenceId: InferenceId;
	readonly startedAt: string;
};

export type VoiceHostPlaybackCompletedEvent = {
	readonly kind: "event.voice.playback.completed";
	readonly outputId: string;
	readonly inferenceId: InferenceId;
	readonly completedAt: string;
};

export type VoiceHostPlaybackInterruptedEvent = {
	readonly kind: "event.voice.playback.interrupted";
	readonly interruptId: string;
	readonly outputId?: string;
	readonly inferenceId?: InferenceId;
	readonly reason: VoiceInterruptReason;
	readonly occurredAt: string;
};

export type VoiceHostPlaybackFailure = {
	readonly code: string;
	readonly message: string;
	readonly causeType?: string;
	readonly retryable: boolean;
};

export type VoiceHostPlaybackFailedEvent = {
	readonly kind: "event.voice.playback.failed";
	readonly outputId: string;
	readonly inferenceId: InferenceId;
	readonly failedAt: string;
	readonly error: VoiceHostPlaybackFailure;
};

export type VoiceHostInterruptAcknowledgedEvent = {
	readonly kind: "event.voice.interrupt.acknowledged";
	readonly interruptId: string;
	readonly accepted: boolean;
	readonly error?: VoiceHostPlaybackFailure;
};

export type VoiceHostReplayEvent = {
	readonly seq: number;
	readonly timestamp: string;
	readonly eventType: string;
	readonly turnIdx?: number;
	readonly inferenceId?: InferenceId;
	readonly data: VoiceHostJsonObject;
};

export type VoiceHostReplayChunkEvent = {
	readonly kind: "event.session.replay.chunk";
	readonly requestMessageId: string;
	readonly afterEventSeq: number;
	readonly throughEventSeq: number;
	readonly complete: boolean;
	readonly events: readonly VoiceHostReplayEvent[];
};

export type VoiceHostProtocolErrorCode =
	| "UNSUPPORTED_VERSION"
	| "MALFORMED_MESSAGE"
	| "INVALID_DIRECTION"
	| "SEQUENCE_GAP"
	| "SESSION_MISMATCH"
	| "WITNESS_MISSING"
	| "CAPABILITY_UNSUPPORTED"
	| "REPLAY_UNAVAILABLE"
	| "TRANSPORT_BACKPRESSURE"
	| "INTERNAL_ERROR";

export type VoiceHostProtocolErrorEvent = {
	readonly kind: "event.protocol.error";
	readonly code: VoiceHostProtocolErrorCode;
	readonly message: string;
	readonly retryable: boolean;
	readonly relatedMessageId?: string;
};

export type VoiceHostProtocolBody =
	| VoiceHostConnectCommand
	| VoiceHostDisconnectCommand
	| VoiceHostPlaybackStartCommand
	| VoiceHostInterruptCommand
	| VoiceHostPlaybackStopCommand
	| VoiceHostReplayRequestCommand
	| VoiceHostConnectedEvent
	| VoiceHostLifecycleChangedEvent
	| VoiceHostPlaybackStartedEvent
	| VoiceHostPlaybackCompletedEvent
	| VoiceHostPlaybackInterruptedEvent
	| VoiceHostPlaybackFailedEvent
	| VoiceHostInterruptAcknowledgedEvent
	| VoiceHostReplayChunkEvent
	| VoiceHostProtocolErrorEvent;

export type VoiceHostProtocolMessage = {
	readonly protocol: typeof TWIN_VOICE_HOST_PROTOCOL;
	readonly version: typeof TWIN_VOICE_HOST_PROTOCOL_VERSION;
	readonly messageId: string;
	readonly sender: VoiceHostProtocolSender;
	readonly hostId: string;
	readonly connectionId: string;
	readonly sessionId: SessionId;
	readonly senderSeq: number;
	readonly sentAt: string;
	readonly body: VoiceHostProtocolBody;
};

export type VoiceHostTransportErrorCode =
	| "CONNECTION_FAILED"
	| "CONNECTION_CLOSED"
	| "DECODE_FAILED"
	| "ENCODE_FAILED"
	| "SEND_FAILED"
	| "BACKPRESSURE";

export type VoiceHostTransportError = {
	readonly code: VoiceHostTransportErrorCode;
	readonly message: string;
	readonly retryable: boolean;
	readonly causeType?: string;
	readonly resumeAfterEventSeq?: number;
};

export type VoiceHostProtocolValidationIssueCode =
	| "MALFORMED_JSON"
	| "MALFORMED_ENVELOPE"
	| "UNSUPPORTED_PROTOCOL"
	| "INVALID_DIRECTION"
	| "INVALID_BODY";

export type VoiceHostProtocolValidationIssue = {
	readonly code: VoiceHostProtocolValidationIssueCode;
	readonly path: string;
	readonly message: string;
};

export type VoiceHostProtocolValidationResult =
	| { readonly ok: true; readonly message: VoiceHostProtocolMessage }
	| {
			readonly ok: false;
			readonly issues: readonly VoiceHostProtocolValidationIssue[];
	  };

export type VoiceHostProtocolSequenceDecision =
	| { readonly status: "accept"; readonly nextSenderSeq: number }
	| { readonly status: "duplicate"; readonly nextSenderSeq: number }
	| {
			readonly status: "gap";
			readonly expectedSenderSeq: number;
			readonly receivedSenderSeq: number;
	  }
	| {
			readonly status: "stale";
			readonly lastAcceptedSenderSeq: number;
			readonly receivedSenderSeq: number;
	  };

const hostKinds: readonly ConversationHostKind[] = [
	"tui",
	"web",
	"desktop",
	"mobile",
	"crucible",
	"tavus",
	"livekit",
	"pipecat",
	"openai-realtime",
	"test",
];

const adapterCapabilities: readonly ConversationAdapterCapability[] = [
	"text-input",
	"text-output",
	"tool-delivery",
	"event-subscription",
	"session-replay",
	"audio-input",
	"audio-output",
	"video-output",
	"visual-observation",
	"interruptions",
	"canvas-ui",
];

const audioEncodings: readonly VoiceAudioEncoding[] = [
	"pcm16",
	"float32",
	"opus",
	"aac",
];

const interruptReasons: readonly VoiceInterruptReason[] = [
	"user-barge-in",
	"stop-button",
	"route-change",
	"provider-failure",
];

const protocolErrorCodes: readonly VoiceHostProtocolErrorCode[] = [
	"UNSUPPORTED_VERSION",
	"MALFORMED_MESSAGE",
	"INVALID_DIRECTION",
	"SEQUENCE_GAP",
	"SESSION_MISMATCH",
	"WITNESS_MISSING",
	"CAPABILITY_UNSUPPORTED",
	"REPLAY_UNAVAILABLE",
	"TRANSPORT_BACKPRESSURE",
	"INTERNAL_ERROR",
];

const hostBodyKinds = new Set<VoiceHostProtocolBody["kind"]>([
	"command.host.connect",
	"command.host.disconnect",
	"command.voice.interrupt",
	"command.session.replay",
	"event.host.lifecycle.changed",
	"event.voice.playback.started",
	"event.voice.playback.completed",
	"event.voice.playback.interrupted",
	"event.voice.playback.failed",
]);

const kernelBodyKinds = new Set<VoiceHostProtocolBody["kind"]>([
	"command.voice.playback.start",
	"command.voice.playback.stop",
	"event.host.connected",
	"event.voice.interrupt.acknowledged",
	"event.session.replay.chunk",
	"event.protocol.error",
]);

const isRecord = (
	value: unknown,
): value is Readonly<Record<string, unknown>> => {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return false;
	}
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
};

const isNonEmptyString = (value: unknown): value is string =>
	typeof value === "string" && value.trim().length > 0;

const isBoolean = (value: unknown): value is boolean =>
	typeof value === "boolean";

const isNonNegativeInteger = (value: unknown): value is number =>
	typeof value === "number" && Number.isInteger(value) && value >= 0;

const isPositiveInteger = (value: unknown): value is number =>
	typeof value === "number" && Number.isInteger(value) && value > 0;

const isTimestamp = (value: unknown): value is string =>
	isNonEmptyString(value) && Number.isFinite(Date.parse(value));

const isOneOf = <TValue extends string>(
	value: unknown,
	allowed: readonly TValue[],
): value is TValue =>
	typeof value === "string" && allowed.some((entry) => entry === value);

const isOptionalString = (value: unknown): value is string | undefined =>
	value === undefined || isNonEmptyString(value);

const isOptionalNonNegativeInteger = (
	value: unknown,
): value is number | undefined =>
	value === undefined || isNonNegativeInteger(value);

const isOrderedUniquePositiveIntegers = (value: unknown): value is number[] => {
	if (!Array.isArray(value) || value.length === 0) {
		return false;
	}
	let previous = 0;
	for (const entry of value) {
		if (!isPositiveInteger(entry) || entry <= previous) {
			return false;
		}
		previous = entry;
	}
	return true;
};

const isCapabilities = (
	value: unknown,
): value is ConversationAdapterCapability[] =>
	Array.isArray(value) &&
	value.every((entry) => isOneOf(entry, adapterCapabilities)) &&
	new Set(value).size === value.length;

const isVoiceHostJsonValue = (
	value: unknown,
	depth = 0,
	ancestors: ReadonlySet<object> = new Set<object>(),
): value is VoiceHostJsonValue => {
	if (depth > 64) {
		return false;
	}
	if (
		value === null ||
		typeof value === "string" ||
		typeof value === "boolean"
	) {
		return true;
	}
	if (typeof value === "number") {
		return Number.isFinite(value);
	}
	if (typeof value !== "object") {
		return false;
	}
	if (ancestors.has(value)) {
		return false;
	}
	const nextAncestors = new Set(ancestors);
	nextAncestors.add(value);
	if (Array.isArray(value)) {
		return value.every((entry) =>
			isVoiceHostJsonValue(entry, depth + 1, nextAncestors),
		);
	}
	if (!isRecord(value)) {
		return false;
	}
	return Object.values(value).every((entry) =>
		isVoiceHostJsonValue(entry, depth + 1, nextAncestors),
	);
};

const isVoiceHostJsonObject = (value: unknown): value is VoiceHostJsonObject =>
	isRecord(value) && isVoiceHostJsonValue(value);

const isPlaybackFailure = (value: unknown): value is VoiceHostPlaybackFailure =>
	isRecord(value) &&
	isNonEmptyString(value.code) &&
	isNonEmptyString(value.message) &&
	isOptionalString(value.causeType) &&
	isBoolean(value.retryable);

const isOutputDelivery = (value: unknown): value is VoiceHostOutputDelivery => {
	if (!isRecord(value)) {
		return false;
	}
	if (value.mode === "local-synthesis") {
		return true;
	}
	return (
		value.mode === "stream" &&
		isNonEmptyString(value.streamId) &&
		isOneOf(value.encoding, audioEncodings) &&
		isPositiveInteger(value.sampleRate) &&
		isPositiveInteger(value.channelCount)
	);
};

const isReplayEvent = (value: unknown): value is VoiceHostReplayEvent =>
	isRecord(value) &&
	isPositiveInteger(value.seq) &&
	isTimestamp(value.timestamp) &&
	isNonEmptyString(value.eventType) &&
	isOptionalNonNegativeInteger(value.turnIdx) &&
	isOptionalString(value.inferenceId) &&
	isVoiceHostJsonObject(value.data);

const isReplayEvents = (value: unknown): value is VoiceHostReplayEvent[] => {
	if (!Array.isArray(value) || value.length > 500) {
		return false;
	}
	let previous = 0;
	for (const event of value) {
		if (!isReplayEvent(event) || event.seq <= previous) {
			return false;
		}
		previous = event.seq;
	}
	return true;
};

const isProtocolBody = (value: unknown): value is VoiceHostProtocolBody => {
	if (!isRecord(value) || !isNonEmptyString(value.kind)) {
		return false;
	}
	switch (value.kind) {
		case "command.host.connect":
			return (
				isOneOf(value.hostKind, hostKinds) &&
				isCapabilities(value.capabilities) &&
				isOptionalNonNegativeInteger(value.resumeAfterEventSeq)
			);
		case "command.host.disconnect":
			return isOneOf(value.reason, [
				"requested",
				"app-backgrounded",
				"transport-closing",
				"host-terminating",
			] as const);
		case "command.voice.playback.start":
			return (
				isNonEmptyString(value.outputId) &&
				isNonNegativeInteger(value.turnIdx) &&
				isNonEmptyString(value.inferenceId) &&
				isNonEmptyString(value.text) &&
				isOrderedUniquePositiveIntegers(value.sourceEventSeq) &&
				isOutputDelivery(value.delivery)
			);
		case "command.voice.interrupt":
			return (
				isNonEmptyString(value.interruptId) &&
				isOptionalString(value.targetInferenceId) &&
				isOneOf(value.reason, interruptReasons)
			);
		case "command.voice.playback.stop":
			return (
				isNonEmptyString(value.interruptId) &&
				isNonEmptyString(value.targetInferenceId) &&
				isOneOf(value.reason, interruptReasons)
			);
		case "command.session.replay":
			return (
				isNonNegativeInteger(value.afterEventSeq) &&
				isPositiveInteger(value.maxEvents) &&
				value.maxEvents <= 500
			);
		case "event.host.connected":
			return (
				isOneOf(value.companionId, [
					"solaris",
					"atoman",
					"twin-sparrow-base",
				] as const) &&
				isCapabilities(value.acceptedCapabilities) &&
				isNonNegativeInteger(value.currentEventSeq) &&
				isBoolean(value.resumed)
			);
		case "event.host.lifecycle.changed":
			return (
				isOneOf(value.lifecycleState, [
					"foreground",
					"background",
					"suspended",
					"terminating",
				] as const) &&
				isOneOf(value.audioRouteState, [
					"ready",
					"changing",
					"unavailable",
				] as const) &&
				isOptionalString(value.reason)
			);
		case "event.voice.playback.started":
			return (
				isNonEmptyString(value.outputId) &&
				isNonEmptyString(value.inferenceId) &&
				isTimestamp(value.startedAt)
			);
		case "event.voice.playback.completed":
			return (
				isNonEmptyString(value.outputId) &&
				isNonEmptyString(value.inferenceId) &&
				isTimestamp(value.completedAt)
			);
		case "event.voice.playback.interrupted":
			return (
				isNonEmptyString(value.interruptId) &&
				isOptionalString(value.outputId) &&
				isOptionalString(value.inferenceId) &&
				isOneOf(value.reason, interruptReasons) &&
				isTimestamp(value.occurredAt)
			);
		case "event.voice.playback.failed":
			return (
				isNonEmptyString(value.outputId) &&
				isNonEmptyString(value.inferenceId) &&
				isTimestamp(value.failedAt) &&
				isPlaybackFailure(value.error)
			);
		case "event.voice.interrupt.acknowledged":
			return (
				isNonEmptyString(value.interruptId) &&
				isBoolean(value.accepted) &&
				(value.accepted
					? value.error === undefined
					: isPlaybackFailure(value.error))
			);
		case "event.session.replay.chunk": {
			if (
				!isNonEmptyString(value.requestMessageId) ||
				!isNonNegativeInteger(value.afterEventSeq) ||
				!isNonNegativeInteger(value.throughEventSeq) ||
				value.throughEventSeq < value.afterEventSeq ||
				!isBoolean(value.complete) ||
				!isReplayEvents(value.events)
			) {
				return false;
			}
			const lastEvent = value.events.at(-1);
			return lastEvent === undefined
				? value.throughEventSeq === value.afterEventSeq
				: lastEvent.seq === value.throughEventSeq &&
						value.events[0] !== undefined &&
						value.events[0].seq > value.afterEventSeq;
		}
		case "event.protocol.error":
			return (
				isOneOf(value.code, protocolErrorCodes) &&
				isNonEmptyString(value.message) &&
				isBoolean(value.retryable) &&
				isOptionalString(value.relatedMessageId)
			);
		default:
			return false;
	}
};

export const expectedVoiceHostProtocolSender = (
	body: VoiceHostProtocolBody,
): VoiceHostProtocolSender => {
	if (hostBodyKinds.has(body.kind)) {
		return "host";
	}
	if (kernelBodyKinds.has(body.kind)) {
		return "kernel";
	}
	throw new Error(`Unknown Twin Voice Host Protocol body: ${body.kind}`);
};

export const isVoiceHostProtocolCommand = (
	body: VoiceHostProtocolBody,
): boolean => body.kind.startsWith("command.");

export const isVoiceHostProtocolEvent = (
	body: VoiceHostProtocolBody,
): boolean => body.kind.startsWith("event.");

const issue = (
	code: VoiceHostProtocolValidationIssueCode,
	path: string,
	message: string,
): VoiceHostProtocolValidationResult => ({
	ok: false,
	issues: [{ code, path, message }],
});

export const validateVoiceHostProtocolMessage = (
	value: unknown,
): VoiceHostProtocolValidationResult => {
	if (!isRecord(value)) {
		return issue(
			"MALFORMED_ENVELOPE",
			"$",
			"Protocol message must be a JSON object.",
		);
	}
	if (
		value.protocol !== TWIN_VOICE_HOST_PROTOCOL ||
		value.version !== TWIN_VOICE_HOST_PROTOCOL_VERSION
	) {
		return issue(
			"UNSUPPORTED_PROTOCOL",
			"$.version",
			`Expected ${TWIN_VOICE_HOST_PROTOCOL} version ${TWIN_VOICE_HOST_PROTOCOL_VERSION}.`,
		);
	}
	if (
		!isNonEmptyString(value.messageId) ||
		(value.sender !== "host" && value.sender !== "kernel") ||
		!isNonEmptyString(value.hostId) ||
		!isNonEmptyString(value.connectionId) ||
		!isNonEmptyString(value.sessionId) ||
		!isPositiveInteger(value.senderSeq) ||
		!isTimestamp(value.sentAt)
	) {
		return issue(
			"MALFORMED_ENVELOPE",
			"$",
			"Message identity, sender, witnesses, senderSeq, or sentAt is invalid.",
		);
	}
	if (!isProtocolBody(value.body)) {
		return issue(
			"INVALID_BODY",
			"$.body",
			"Protocol body is unknown or violates its witness contract.",
		);
	}
	const expectedSender = expectedVoiceHostProtocolSender(value.body);
	if (value.sender !== expectedSender) {
		return issue(
			"INVALID_DIRECTION",
			"$.sender",
			`${value.body.kind} must be sent by ${expectedSender}.`,
		);
	}
	return {
		ok: true,
		message: {
			protocol: TWIN_VOICE_HOST_PROTOCOL,
			version: TWIN_VOICE_HOST_PROTOCOL_VERSION,
			messageId: value.messageId,
			sender: value.sender,
			hostId: value.hostId,
			connectionId: value.connectionId,
			sessionId: toSessionId(value.sessionId),
			senderSeq: value.senderSeq,
			sentAt: value.sentAt,
			body: value.body,
		},
	};
};

export const parseVoiceHostProtocolMessage = (
	serialized: string,
): VoiceHostProtocolValidationResult => {
	try {
		return validateVoiceHostProtocolMessage(JSON.parse(serialized));
	} catch (cause) {
		return issue(
			"MALFORMED_JSON",
			"$",
			cause instanceof Error ? cause.message : "Could not decode JSON.",
		);
	}
};

export const serializeVoiceHostProtocolMessage = (
	message: VoiceHostProtocolMessage,
): string => {
	const validation = validateVoiceHostProtocolMessage(message);
	if ("issues" in validation) {
		throw new TypeError(
			validation.issues[0]?.message ?? "Invalid protocol message.",
		);
	}
	return JSON.stringify(message);
};

export const evaluateVoiceHostProtocolSequence = (input: {
	readonly lastAcceptedSenderSeq: number;
	readonly incomingSenderSeq: number;
	readonly messageIdSeen: boolean;
}): VoiceHostProtocolSequenceDecision => {
	if (
		!isNonNegativeInteger(input.lastAcceptedSenderSeq) ||
		!isPositiveInteger(input.incomingSenderSeq)
	) {
		throw new RangeError(
			"Voice host protocol sequence requires a non-negative last sequence and a positive incoming sequence.",
		);
	}
	if (input.messageIdSeen) {
		return {
			status: "duplicate",
			nextSenderSeq: input.lastAcceptedSenderSeq,
		};
	}
	const expectedSenderSeq = input.lastAcceptedSenderSeq + 1;
	if (input.incomingSenderSeq === expectedSenderSeq) {
		return { status: "accept", nextSenderSeq: input.incomingSenderSeq };
	}
	if (input.incomingSenderSeq <= input.lastAcceptedSenderSeq) {
		return {
			status: "stale",
			lastAcceptedSenderSeq: input.lastAcceptedSenderSeq,
			receivedSenderSeq: input.incomingSenderSeq,
		};
	}
	return {
		status: "gap",
		expectedSenderSeq,
		receivedSenderSeq: input.incomingSenderSeq,
	};
};

export const createVoiceHostTransportError = (input: {
	readonly code: VoiceHostTransportErrorCode;
	readonly message: string;
	readonly retryable?: boolean;
	readonly causeType?: string;
	readonly resumeAfterEventSeq?: number;
}): VoiceHostTransportError => {
	if (
		input.resumeAfterEventSeq !== undefined &&
		!isNonNegativeInteger(input.resumeAfterEventSeq)
	) {
		throw new RangeError(
			"Voice host transport replay cursor must be a non-negative integer.",
		);
	}
	return {
		code: input.code,
		message: input.message,
		retryable: input.retryable ?? false,
		...(input.causeType === undefined ? {} : { causeType: input.causeType }),
		...(input.resumeAfterEventSeq === undefined
			? {}
			: { resumeAfterEventSeq: input.resumeAfterEventSeq }),
	};
};
