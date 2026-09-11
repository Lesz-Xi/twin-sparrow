import { randomUUID } from "node:crypto";
import type { Clock, EventLedgerStore } from "./event-ledger.js";
import { InMemoryEventLedgerStore } from "./event-ledger.js";
import {
	type CompanionProfileRegistry,
	cloneCompanionProfile,
	cloneMemoryScope,
	cloneRuntimePolicy,
	cloneSourceScope,
	DEFAULT_RUNTIME_POLICY,
	InMemoryCompanionProfileRegistry,
} from "./profiles.js";
import { buildDeterministicSummary, buildTranscript } from "./transcript.js";
import type {
	AnyConversationEvent,
	AssistantUtteranceEvent,
	CompanionId,
	CompanionProfile,
	ConversationSession,
	GuardrailTriggeredEvent,
	InferenceId,
	MemoryCandidateEvent,
	MemoryCandidateId,
	ObjectiveCompletedEvent,
	RetrievalPolicy,
	RuntimePolicy,
	SessionCreatedEvent,
	SessionEndedEvent,
	SessionEndingEvent,
	SessionId,
	SessionStartedEvent,
	SummaryReadyEvent,
	SurfaceKind,
	ToolCallEvent,
	ToolCallId,
	ToolResultEvent,
	TranscriptReadyEvent,
	UserInputTextEvent,
} from "./types.js";
import {
	toGuardrailId,
	toInferenceId,
	toMemoryCandidateId,
	toObjectiveId,
	toSessionId,
	toToolCallId,
} from "./types.js";

export type SessionIdGenerator = () => SessionId;
export type InferenceIdGenerator = () => InferenceId;
export type ToolCallIdGenerator = () => ToolCallId;
export type MemoryCandidateIdGenerator = () => MemoryCandidateId;

export type ConversationKernelErrorCode =
	| "PROFILE_NOT_FOUND"
	| "SESSION_NOT_FOUND"
	| "SESSION_NOT_ACTIVE";

export class ConversationKernelError extends Error {
	readonly code: ConversationKernelErrorCode;
	readonly details?: unknown;

	constructor(
		code: ConversationKernelErrorCode,
		message: string,
		details?: unknown,
	) {
		super(message);
		this.name = "ConversationKernelError";
		this.code = code;
		this.details = details;
	}
}

export type CreateSessionInput = {
	readonly companionId?: CompanionId;
	readonly surface: SurfaceKind;
	readonly sessionId?: SessionId;
	readonly sessionContext?: string;
	readonly memoryScopes?: ConversationSession["memoryScopes"];
	readonly sourceScopes?: ConversationSession["sourceScopes"];
	readonly retrievalPolicy?: RetrievalPolicy;
	readonly policy?: RuntimePolicy;
};

export type ConversationSessionSnapshot = {
	readonly session: ConversationSession;
	readonly profile: CompanionProfile;
	readonly events: readonly AnyConversationEvent[];
};

export type CreateSessionResult = ConversationSessionSnapshot;

export type EndSessionOptions = {
	readonly reason?: "requested" | "failed";
};

export type EndSessionResult = {
	readonly session: ConversationSession;
	readonly events: readonly AnyConversationEvent[];
	readonly alreadyEnded: boolean;
};

export type TextTurnGenerationInput = {
	readonly session: ConversationSession;
	readonly profile: CompanionProfile;
	readonly turnIdx: number;
	readonly inferenceId: InferenceId;
	readonly userText: string;
};

export type TextTurnGenerationResult = {
	readonly text: string;
	readonly generatorId: string;
};

export interface TextTurnGenerator {
	generate(input: TextTurnGenerationInput): Promise<TextTurnGenerationResult>;
}

export class DeterministicTextTurnGenerator implements TextTurnGenerator {
	async generate(
		input: TextTurnGenerationInput,
	): Promise<TextTurnGenerationResult> {
		return {
			text: `${input.profile.displayName} recorded turn ${input.turnIdx}: ${input.userText}`,
			generatorId: "deterministic-m1",
		};
	}
}

export type ProcessTextTurnInput = {
	readonly sessionId: SessionId | string;
	readonly text: string;
};

export type ProcessTextTurnResult = {
	readonly session: ConversationSession;
	readonly turnIdx: number;
	readonly inferenceId: InferenceId;
	readonly events: readonly AnyConversationEvent[];
};

export interface ConversationSessionStore {
	save(session: ConversationSession): Promise<ConversationSession>;
	get(sessionId: SessionId): Promise<ConversationSession | undefined>;
}

export class InMemoryConversationSessionStore
	implements ConversationSessionStore
{
	readonly #sessions = new Map<SessionId, ConversationSession>();

	async save(session: ConversationSession): Promise<ConversationSession> {
		const snapshot = cloneConversationSession(session);
		this.#sessions.set(session.id, snapshot);
		return cloneConversationSession(snapshot);
	}

	async get(sessionId: SessionId): Promise<ConversationSession | undefined> {
		const session = this.#sessions.get(sessionId);
		return session === undefined
			? undefined
			: cloneConversationSession(session);
	}
}

export type ConversationKernelDependencies = {
	readonly ledger?: EventLedgerStore;
	readonly sessionStore?: ConversationSessionStore;
	readonly profileRegistry?: CompanionProfileRegistry;
	readonly clock?: Clock;
	readonly sessionIdGenerator?: SessionIdGenerator;
	readonly inferenceIdGenerator?: InferenceIdGenerator;
	readonly toolCallIdGenerator?: ToolCallIdGenerator;
	readonly memoryCandidateIdGenerator?: MemoryCandidateIdGenerator;
	readonly textTurnGenerator?: TextTurnGenerator;
};

const defaultClock: Clock = () => new Date().toISOString();

const defaultSessionIdGenerator: SessionIdGenerator = () =>
	toSessionId(`session_${randomUUID()}`);

const defaultInferenceIdGenerator: InferenceIdGenerator = () =>
	toInferenceId(`inference_${randomUUID()}`);

const defaultToolCallIdGenerator: ToolCallIdGenerator = () =>
	toToolCallId(`tool_call_${randomUUID()}`);

const defaultMemoryCandidateIdGenerator: MemoryCandidateIdGenerator = () =>
	toMemoryCandidateId(`memory_candidate_${randomUUID()}`);

const echoToolPrefix = "tool:echo ";
const goalPrefix = "goal:";
const rememberPrefix = "remember:";

const parsePrefixedText = (
	text: string,
	prefix: string,
): string | undefined => {
	const start = text.toLowerCase().indexOf(prefix);
	if (start < 0) {
		return undefined;
	}
	const value = text.slice(start + prefix.length).trim();
	return value.length === 0 ? undefined : value;
};

export class ConversationKernel {
	readonly #ledger: EventLedgerStore;
	readonly #sessionStore: ConversationSessionStore;
	readonly #profileRegistry: CompanionProfileRegistry;
	readonly #clock: Clock;
	readonly #sessionIdGenerator: SessionIdGenerator;
	readonly #inferenceIdGenerator: InferenceIdGenerator;
	readonly #toolCallIdGenerator: ToolCallIdGenerator;
	readonly #memoryCandidateIdGenerator: MemoryCandidateIdGenerator;
	readonly #textTurnGenerator: TextTurnGenerator;

	constructor(dependencies: ConversationKernelDependencies = {}) {
		this.#clock = dependencies.clock ?? defaultClock;
		this.#ledger =
			dependencies.ledger ?? new InMemoryEventLedgerStore(this.#clock);
		this.#sessionStore =
			dependencies.sessionStore ?? new InMemoryConversationSessionStore();
		this.#profileRegistry =
			dependencies.profileRegistry ?? new InMemoryCompanionProfileRegistry();
		this.#sessionIdGenerator =
			dependencies.sessionIdGenerator ?? defaultSessionIdGenerator;
		this.#inferenceIdGenerator =
			dependencies.inferenceIdGenerator ?? defaultInferenceIdGenerator;
		this.#toolCallIdGenerator =
			dependencies.toolCallIdGenerator ?? defaultToolCallIdGenerator;
		this.#memoryCandidateIdGenerator =
			dependencies.memoryCandidateIdGenerator ??
			defaultMemoryCandidateIdGenerator;
		this.#textTurnGenerator =
			dependencies.textTurnGenerator ?? new DeterministicTextTurnGenerator();
	}

	async createSession(input: CreateSessionInput): Promise<CreateSessionResult> {
		const companionId = input.companionId ?? "twin-sparrow-base";
		const profile = await this.#profileRegistry.get(companionId);
		if (profile === undefined) {
			throw new ConversationKernelError(
				"PROFILE_NOT_FOUND",
				"Cannot create a session for an unknown companion profile.",
				{ companionId },
			);
		}

		const sessionId = input.sessionId ?? this.#sessionIdGenerator();
		const createdAt = this.#clock();
		const initialSession: ConversationSession = {
			id: sessionId,
			companionId: profile.id,
			surface: input.surface,
			status: "initializing",
			createdAt,
			sessionContext: input.sessionContext ?? "",
			memoryScopes: (input.memoryScopes ?? profile.defaultMemoryScopes).map(
				cloneMemoryScope,
			),
			sourceScopes: (input.sourceScopes ?? profile.defaultSourceScopes).map(
				cloneSourceScope,
			),
			retrievalPolicy: input.retrievalPolicy ?? "balanced",
			policy: cloneRuntimePolicy(input.policy ?? DEFAULT_RUNTIME_POLICY),
			nextSeq: 1,
			nextTurnIdx: 1,
		};

		const created = await this.#ledger.append<SessionCreatedEvent>({
			sessionId,
			timestamp: createdAt,
			messageType: "system",
			eventType: "session.created",
			properties: {
				companionId: profile.id,
				surface: input.surface,
				status: "initializing",
			},
		});

		const startedAt = this.#clock();
		const started = await this.#ledger.append<SessionStartedEvent>({
			sessionId,
			timestamp: startedAt,
			messageType: "system",
			eventType: "session.started",
			properties: { status: "active" },
		});

		const session = await this.#sessionStore.save({
			...initialSession,
			status: "active",
			nextSeq: started.seq + 1,
		});

		return {
			session,
			profile: cloneCompanionProfile(profile),
			events: [created, started],
		};
	}

	async getSession(
		sessionId: SessionId | string,
	): Promise<ConversationSessionSnapshot | undefined> {
		const normalizedSessionId = toSessionId(sessionId);
		const session = await this.#sessionStore.get(normalizedSessionId);
		if (session === undefined) {
			return undefined;
		}

		const profile = await this.#profileRegistry.get(session.companionId);
		if (profile === undefined) {
			throw new ConversationKernelError(
				"PROFILE_NOT_FOUND",
				"Stored session references an unknown companion profile.",
				{ sessionId: normalizedSessionId, companionId: session.companionId },
			);
		}

		return {
			session,
			profile,
			events: await this.#ledger.list(normalizedSessionId),
		};
	}

	async processTextTurn(
		input: ProcessTextTurnInput,
	): Promise<ProcessTextTurnResult> {
		const normalizedSessionId = toSessionId(input.sessionId);
		const session = await this.#sessionStore.get(normalizedSessionId);
		if (session === undefined) {
			throw new ConversationKernelError(
				"SESSION_NOT_FOUND",
				"Cannot process a text turn for a session that does not exist.",
				{ sessionId: normalizedSessionId },
			);
		}

		if (session.status !== "active") {
			throw new ConversationKernelError(
				"SESSION_NOT_ACTIVE",
				"Cannot process a text turn unless the session is active.",
				{ sessionId: normalizedSessionId, status: session.status },
			);
		}

		const profile = await this.#profileRegistry.get(session.companionId);
		if (profile === undefined) {
			throw new ConversationKernelError(
				"PROFILE_NOT_FOUND",
				"Stored session references an unknown companion profile.",
				{ sessionId: normalizedSessionId, companionId: session.companionId },
			);
		}

		const turnIdx = session.nextTurnIdx;
		const inferenceId = this.#inferenceIdGenerator();
		const generated = await this.#textTurnGenerator.generate({
			session,
			profile,
			turnIdx,
			inferenceId,
			userText: input.text,
		});

		const userInput = await this.#ledger.append<UserInputTextEvent>({
			sessionId: normalizedSessionId,
			timestamp: this.#clock(),
			messageType: "interaction",
			eventType: "user.input.text",
			turnIdx,
			properties: {
				text: input.text,
				length: input.text.length,
			},
		});
		const events: AnyConversationEvent[] = [userInput];

		const echoPayload = parsePrefixedText(input.text, echoToolPrefix);
		if (echoPayload !== undefined) {
			const toolCallId = this.#toolCallIdGenerator();
			const toolCall = await this.#ledger.append<ToolCallEvent>({
				sessionId: normalizedSessionId,
				timestamp: this.#clock(),
				messageType: "application",
				eventType: "tool.call",
				turnIdx,
				inferenceId,
				properties: {
					toolCallId,
					toolName: "m1_echo_tool",
					arguments: { value: echoPayload },
				},
			});
			events.push(toolCall);

			const toolResult = await this.#ledger.append<ToolResultEvent>({
				sessionId: normalizedSessionId,
				timestamp: this.#clock(),
				messageType: "application",
				eventType: "tool.result",
				turnIdx,
				inferenceId,
				properties: {
					toolCallId,
					status: "success",
					output: { echoed: echoPayload },
				},
			});
			events.push(toolResult);
		}

		const assistantUtterance =
			await this.#ledger.append<AssistantUtteranceEvent>({
				sessionId: normalizedSessionId,
				timestamp: this.#clock(),
				messageType: "application",
				eventType: "assistant.utterance",
				turnIdx,
				inferenceId,
				properties: {
					text: generated.text,
					length: generated.text.length,
					generatorId: generated.generatorId,
				},
			});
		events.push(assistantUtterance);

		const goal = parsePrefixedText(input.text, goalPrefix);
		if (goal !== undefined) {
			const objectiveCompleted =
				await this.#ledger.append<ObjectiveCompletedEvent>({
					sessionId: normalizedSessionId,
					timestamp: this.#clock(),
					messageType: "application",
					eventType: "objective.completed",
					turnIdx,
					properties: {
						objectiveId: toObjectiveId("m1.objective.capture_goal"),
						objectiveName: "capture_project_goal",
						evaluatorId: "deterministic-objective-m1",
						outputVariables: { project_goal: goal },
						evidenceEventSeq: [userInput.seq],
					},
				});
			events.push(objectiveCompleted);
		}

		if (input.text.toLowerCase().includes("secret")) {
			const guardrailTriggered =
				await this.#ledger.append<GuardrailTriggeredEvent>({
					sessionId: normalizedSessionId,
					timestamp: this.#clock(),
					messageType: "observation",
					eventType: "guardrail.triggered",
					turnIdx,
					properties: {
						guardrailId: toGuardrailId("m1.guardrail.secret_request"),
						guardrailName: "no_secret_request",
						detectorId: "deterministic-guardrail-m1",
						reason: "User text matched a secret-request pattern.",
						evidenceEventSeq: [userInput.seq],
					},
				});
			events.push(guardrailTriggered);
		}

		const memoryText = parsePrefixedText(input.text, rememberPrefix);
		if (memoryText !== undefined) {
			const memoryCandidate = await this.#ledger.append<MemoryCandidateEvent>({
				sessionId: normalizedSessionId,
				timestamp: this.#clock(),
				messageType: "application",
				eventType: "memory.candidate",
				turnIdx,
				properties: {
					candidateId: this.#memoryCandidateIdGenerator(),
					scope: { kind: "session", id: session.id },
					category: "session",
					text: memoryText,
					evidenceEventSeq: [userInput.seq],
					promotionStatus: "candidate-only",
				},
			});
			events.push(memoryCandidate);
		}

		const lastEvent = events.at(-1);
		if (lastEvent === undefined) {
			throw new ConversationKernelError(
				"SESSION_NOT_ACTIVE",
				"Text turn produced no events for an active session.",
				{ sessionId: normalizedSessionId },
			);
		}

		const updatedSession = await this.#sessionStore.save({
			...session,
			nextSeq: lastEvent.seq + 1,
			nextTurnIdx: turnIdx + 1,
		});

		return {
			session: updatedSession,
			turnIdx,
			inferenceId,
			events,
		};
	}

	async endSession(
		sessionId: SessionId | string,
		options: EndSessionOptions = {},
	): Promise<EndSessionResult> {
		const normalizedSessionId = toSessionId(sessionId);
		const session = await this.#sessionStore.get(normalizedSessionId);
		if (session === undefined) {
			throw new ConversationKernelError(
				"SESSION_NOT_FOUND",
				"Cannot end a session that does not exist.",
				{ sessionId: normalizedSessionId },
			);
		}

		if (session.status === "ended") {
			return {
				session,
				events: [],
				alreadyEnded: true,
			};
		}

		const endingAt = this.#clock();
		const ending = await this.#ledger.append<SessionEndingEvent>({
			sessionId: normalizedSessionId,
			timestamp: endingAt,
			messageType: "system",
			eventType: "session.ending",
			properties: { status: "ending" },
		});

		const eventsBeforeFinalization =
			await this.#ledger.list(normalizedSessionId);
		const transcript = buildTranscript(
			normalizedSessionId,
			eventsBeforeFinalization,
		);
		const transcriptReady = await this.#ledger.append<TranscriptReadyEvent>({
			sessionId: normalizedSessionId,
			timestamp: this.#clock(),
			messageType: "application",
			eventType: "transcript.ready",
			properties: { transcript },
		});

		const summary = buildDeterministicSummary(transcript);
		const summaryReady = await this.#ledger.append<SummaryReadyEvent>({
			sessionId: normalizedSessionId,
			timestamp: this.#clock(),
			messageType: "application",
			eventType: "summary.ready",
			properties: { summary },
		});

		const endedAt = this.#clock();
		const ended = await this.#ledger.append<SessionEndedEvent>({
			sessionId: normalizedSessionId,
			timestamp: endedAt,
			messageType: "system",
			eventType: "session.ended",
			properties: {
				status: "ended",
				reason: options.reason ?? "requested",
			},
		});

		const endedSession = await this.#sessionStore.save({
			...session,
			status: "ended",
			endedAt,
			nextSeq: ended.seq + 1,
		});

		return {
			session: endedSession,
			events: [ending, transcriptReady, summaryReady, ended],
			alreadyEnded: false,
		};
	}

	async listEvents(
		sessionId: SessionId | string,
	): Promise<readonly AnyConversationEvent[]> {
		return this.#ledger.list(toSessionId(sessionId));
	}
}

export const cloneConversationSession = (
	session: ConversationSession,
): ConversationSession => ({
	id: session.id,
	companionId: session.companionId,
	surface: session.surface,
	status: session.status,
	createdAt: session.createdAt,
	...(session.endedAt === undefined ? {} : { endedAt: session.endedAt }),
	sessionContext: session.sessionContext,
	memoryScopes: session.memoryScopes.map(cloneMemoryScope),
	sourceScopes: session.sourceScopes.map(cloneSourceScope),
	retrievalPolicy: session.retrievalPolicy,
	policy: cloneRuntimePolicy(session.policy),
	nextSeq: session.nextSeq,
	nextTurnIdx: session.nextTurnIdx,
});
