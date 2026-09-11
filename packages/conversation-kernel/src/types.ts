export type Brand<TValue, TBrand extends string> = TValue & {
	readonly __brand: TBrand;
};

export type SessionId = Brand<string, "SessionId">;
export type InferenceId = Brand<string, "InferenceId">;
export type ToolCallId = Brand<string, "ToolCallId">;
export type ObjectiveId = Brand<string, "ObjectiveId">;
export type GuardrailId = Brand<string, "GuardrailId">;
export type MemoryCandidateId = Brand<string, "MemoryCandidateId">;
export type GhostResourceId = Brand<string, "GhostResourceId">;

export const toSessionId = (value: string): SessionId => value as SessionId;
export const toInferenceId = (value: string): InferenceId =>
	value as InferenceId;
export const toToolCallId = (value: string): ToolCallId => value as ToolCallId;
export const toObjectiveId = (value: string): ObjectiveId =>
	value as ObjectiveId;
export const toGuardrailId = (value: string): GuardrailId =>
	value as GuardrailId;
export const toMemoryCandidateId = (value: string): MemoryCandidateId =>
	value as MemoryCandidateId;
export const toGhostResourceId = (value: string): GhostResourceId =>
	value as GhostResourceId;

export type CompanionActivation = "solaris" | "atoman" | "mixed";
export type CompanionId = "solaris" | "atoman" | "twin-sparrow-base";
export type SurfaceKind = "tui" | "web" | "desktop" | "mobile" | "test";
export type SessionStatus =
	| "initializing"
	| "active"
	| "ending"
	| "ended"
	| "failed";
export type MessageType =
	| "system"
	| "interaction"
	| "application"
	| "observation";
export type RetrievalPolicy = "speed" | "balanced" | "quality";

export type MemoryScope =
	| { readonly kind: "user"; readonly id: string }
	| { readonly kind: "project"; readonly path: string }
	| { readonly kind: "companion"; readonly id: CompanionId }
	| { readonly kind: "session"; readonly id: SessionId };

export type SourceScope =
	| { readonly kind: "document-id"; readonly id: string }
	| { readonly kind: "document-tag"; readonly tag: string }
	| { readonly kind: "project"; readonly path: string }
	| { readonly kind: "url"; readonly url: string };

export type ObservationPolicy = {
	readonly allowAudioProsody: false;
	readonly allowVisualScene: false;
	readonly allowBiometricEmotion: false;
	readonly allowScreenContext: false;
};

export type RuntimePolicy = {
	readonly aiDisclosure: "always" | "auto" | "off";
	readonly observation: ObservationPolicy;
	readonly toolExecution:
		| "confirm-dangerous"
		| "allow-safe-only"
		| "manual-only";
};

export type TurnPolicy = {
	readonly turnTakingPatience: "low" | "medium" | "high";
	readonly interruptibility: "low" | "medium" | "high";
	readonly idleEngagement: "off" | "patient" | "eager";
};

export type ToolParameterSchema = {
	readonly type: "object";
	readonly properties: Readonly<Record<string, unknown>>;
	readonly required?: readonly string[];
};

export type ToolDefinition = {
	readonly name: string;
	readonly description: string;
	readonly parameters: ToolParameterSchema;
};

export type ObjectiveDefinition = {
	readonly id: ObjectiveId;
	readonly name: string;
	readonly prompt: string;
	readonly outputVariables: readonly string[];
	readonly allowRepeat: boolean;
};

export type GuardrailDefinition = {
	readonly id: GuardrailId;
	readonly name: string;
	readonly prompt: string;
	readonly modality: "text";
};

export type CompanionProfile = {
	readonly id: CompanionId;
	readonly displayName: string;
	readonly activation: CompanionActivation;
	readonly baseDoctrineRefs: readonly string[];
	readonly defaultTurnPolicy: TurnPolicy;
	readonly defaultMemoryScopes: readonly MemoryScope[];
	readonly defaultSourceScopes: readonly SourceScope[];
	readonly defaultTools: readonly ToolDefinition[];
	readonly defaultObjectives: readonly ObjectiveDefinition[];
	readonly defaultGuardrails: readonly GuardrailDefinition[];
};

export type ConversationSession = {
	readonly id: SessionId;
	readonly companionId: CompanionId;
	readonly surface: SurfaceKind;
	readonly status: SessionStatus;
	readonly createdAt: string;
	readonly endedAt?: string;
	readonly sessionContext: string;
	readonly memoryScopes: readonly MemoryScope[];
	readonly sourceScopes: readonly SourceScope[];
	readonly retrievalPolicy: RetrievalPolicy;
	readonly policy: RuntimePolicy;
	readonly nextSeq: number;
	readonly nextTurnIdx: number;
};

export type ConversationEventType =
	| "session.created"
	| "session.started"
	| "session.ending"
	| "session.ended"
	| "context.appended"
	| "context.overwritten"
	| "user.input.text"
	| "assistant.utterance"
	| "tool.call"
	| "tool.result"
	| "tool.error"
	| "objective.completed"
	| "guardrail.triggered"
	| "memory.candidate"
	| "memory.promoted"
	| "transcript.ready"
	| "summary.ready";

export type ConversationEvent<
	TEventType extends ConversationEventType,
	TProperties,
> = {
	readonly sessionId: SessionId;
	readonly seq: number;
	readonly timestamp: string;
	readonly messageType: MessageType;
	readonly eventType: TEventType;
	readonly turnIdx?: number;
	readonly inferenceId?: InferenceId;
	readonly properties: TProperties;
};

export type SessionCreatedProperties = {
	readonly companionId: CompanionId;
	readonly surface: SurfaceKind;
	readonly status: "initializing";
};

export type SessionStartedProperties = {
	readonly status: "active";
};

export type SessionEndingProperties = {
	readonly status: "ending";
};

export type SessionEndedProperties = {
	readonly status: "ended";
	readonly reason: "requested" | "already-ended" | "failed";
};

export type ContextChangedProperties = {
	readonly previousLength: number;
	readonly nextLength: number;
	readonly change: "append" | "overwrite";
};

export type UserInputTextProperties = {
	readonly text: string;
	readonly length: number;
};

export type AssistantUtteranceProperties = {
	readonly text: string;
	readonly length: number;
	readonly generatorId: string;
};

export type ToolCallProperties = {
	readonly toolCallId: ToolCallId;
	readonly toolName: string;
	readonly arguments: Readonly<Record<string, unknown>>;
};

export type ToolResultProperties = {
	readonly toolCallId: ToolCallId;
	readonly status: "success";
	readonly output: unknown;
};

export type ToolErrorProperties = {
	readonly toolCallId: ToolCallId;
	readonly status: "error";
	readonly message: string;
	readonly causeType?: string;
};

export type ObjectiveCompletedProperties = {
	readonly objectiveId: ObjectiveId;
	readonly objectiveName: string;
	readonly evaluatorId: string;
	readonly outputVariables: Readonly<Record<string, string>>;
	readonly evidenceEventSeq: readonly number[];
};

export type GuardrailTriggeredProperties = {
	readonly guardrailId: GuardrailId;
	readonly guardrailName: string;
	readonly detectorId: string;
	readonly reason: string;
	readonly evidenceEventSeq: readonly number[];
};

export type MemoryCandidateProperties = {
	readonly candidateId: MemoryCandidateId;
	readonly scope: MemoryScope;
	readonly category:
		| "fact"
		| "preference"
		| "correction"
		| "failure"
		| "insight"
		| "procedure"
		| "session";
	readonly text: string;
	readonly evidenceEventSeq: readonly number[];
	readonly promotionStatus: "candidate-only";
};

export type MemoryPromotedProperties = {
	readonly candidateId: MemoryCandidateId;
	readonly promotedBy: string;
};

export type TranscriptTurn = {
	readonly turnIdx: number;
	readonly userText?: string;
	readonly assistantText?: string;
	readonly startedAt: string;
	readonly eventSeq: readonly number[];
};

export type Transcript = {
	readonly sessionId: SessionId;
	readonly turns: readonly TranscriptTurn[];
};

export type SessionSummary = {
	readonly sessionId: SessionId;
	readonly text: string;
	readonly generatedBy: "deterministic-m1" | "model";
	readonly sourceEventSeq: readonly number[];
};

export type TranscriptReadyProperties = {
	readonly transcript: Transcript;
};

export type SummaryReadyProperties = {
	readonly summary: SessionSummary;
};

export type SessionCreatedEvent = ConversationEvent<
	"session.created",
	SessionCreatedProperties
>;
export type SessionStartedEvent = ConversationEvent<
	"session.started",
	SessionStartedProperties
>;
export type SessionEndingEvent = ConversationEvent<
	"session.ending",
	SessionEndingProperties
>;
export type SessionEndedEvent = ConversationEvent<
	"session.ended",
	SessionEndedProperties
>;
export type ContextAppendedEvent = ConversationEvent<
	"context.appended",
	ContextChangedProperties
>;
export type ContextOverwrittenEvent = ConversationEvent<
	"context.overwritten",
	ContextChangedProperties
>;
export type UserInputTextEvent = ConversationEvent<
	"user.input.text",
	UserInputTextProperties
>;
export type AssistantUtteranceEvent = ConversationEvent<
	"assistant.utterance",
	AssistantUtteranceProperties
>;
export type ToolCallEvent = ConversationEvent<"tool.call", ToolCallProperties>;
export type ToolResultEvent = ConversationEvent<
	"tool.result",
	ToolResultProperties
>;
export type ToolErrorEvent = ConversationEvent<
	"tool.error",
	ToolErrorProperties
>;
export type ObjectiveCompletedEvent = ConversationEvent<
	"objective.completed",
	ObjectiveCompletedProperties
>;
export type GuardrailTriggeredEvent = ConversationEvent<
	"guardrail.triggered",
	GuardrailTriggeredProperties
>;
export type MemoryCandidateEvent = ConversationEvent<
	"memory.candidate",
	MemoryCandidateProperties
>;
export type MemoryPromotedEvent = ConversationEvent<
	"memory.promoted",
	MemoryPromotedProperties
>;
export type TranscriptReadyEvent = ConversationEvent<
	"transcript.ready",
	TranscriptReadyProperties
>;
export type SummaryReadyEvent = ConversationEvent<
	"summary.ready",
	SummaryReadyProperties
>;

export type AnyConversationEvent =
	| SessionCreatedEvent
	| SessionStartedEvent
	| SessionEndingEvent
	| SessionEndedEvent
	| ContextAppendedEvent
	| ContextOverwrittenEvent
	| UserInputTextEvent
	| AssistantUtteranceEvent
	| ToolCallEvent
	| ToolResultEvent
	| ToolErrorEvent
	| ObjectiveCompletedEvent
	| GuardrailTriggeredEvent
	| MemoryCandidateEvent
	| MemoryPromotedEvent
	| TranscriptReadyEvent
	| SummaryReadyEvent;

export type AppendConversationEventInput<TEvent extends AnyConversationEvent> =
	Omit<TEvent, "seq" | "timestamp"> & {
		readonly timestamp?: string;
	};
