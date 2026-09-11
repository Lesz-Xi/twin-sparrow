import type { Message, TextContent } from "@twin-sparrow/ai";
import {
	type AnyConversationEvent,
	type AssistantUtteranceEvent,
	type CompanionId,
	ConversationKernel,
	type ConversationSession,
	type ConversationSessionSnapshot,
	type ConversationSessionStore,
	type CreateSessionResult,
	type EventLedgerStore,
	type InferenceId,
	InMemoryConversationSessionStore,
	InMemoryEventLedgerStore,
	type SessionId,
	type SurfaceKind,
	type ToolCallEvent,
	type ToolCallId,
	type ToolErrorEvent,
	type ToolResultEvent,
	toInferenceId,
	toToolCallId,
	type UserInputTextEvent,
	validateGhostState,
} from "@twin-sparrow/conversation-kernel";
import type { Agent } from "./agent.js";
import type { AgentEvent, AgentMessage } from "./types.js";

export type ConversationKernelShadowRecorderOptions = {
	readonly companionId?: CompanionId;
	readonly sessionId?: SessionId;
	readonly sessionContext?: string;
	readonly surface?: SurfaceKind;
	readonly kernel?: ConversationKernel;
	readonly ledger?: EventLedgerStore;
	readonly sessionStore?: ConversationSessionStore;
	readonly inferenceIdFactory?: (turnIdx: number) => InferenceId;
};

export type ConversationKernelShadowSnapshot = {
	readonly created: CreateSessionResult;
	readonly ended?: {
		readonly session: ConversationSession;
		readonly events: readonly AnyConversationEvent[];
	};
	readonly events: readonly AnyConversationEvent[];
	readonly ghostStateValid: boolean;
	readonly ghostStateIssues: ReturnType<typeof validateGhostState>;
};

type ToolWitness = {
	readonly turnIdx: number;
	readonly inferenceId: InferenceId;
	readonly toolCallId: ToolCallId;
};

const defaultSurface: SurfaceKind = "test";

type AgentTextContent = Message["content"];

const textFromContent = (content: AgentTextContent): string | undefined => {
	if (typeof content === "string") {
		return content;
	}
	const text = content
		.filter((part): part is TextContent => part.type === "text")
		.map((part) => part.text)
		.join("\n")
		.trim();
	return text.length === 0 ? undefined : text;
};

const outputFromToolResult = (result: unknown): unknown => {
	if (typeof result !== "object" || result === null) {
		return result;
	}
	if ("details" in result && result.details !== undefined) {
		return result.details;
	}
	if ("content" in result) {
		return result.content;
	}
	return result;
};

const errorMessageFromToolResult = (result: unknown): string => {
	if (typeof result !== "object" || result === null || !("content" in result)) {
		return "Tool execution failed.";
	}
	const content = result.content;
	if (!Array.isArray(content)) {
		return "Tool execution failed.";
	}
	const message = content
		.filter(
			(part): part is TextContent =>
				typeof part === "object" &&
				part !== null &&
				"type" in part &&
				part.type === "text" &&
				"text" in part &&
				typeof part.text === "string",
		)
		.map((part) => part.text)
		.join("\n")
		.trim();
	return message.length === 0 ? "Tool execution failed." : message;
};

const normalizeRecord = (value: unknown): Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null && !Array.isArray(value)
		? { ...value }
		: { value };

export class ConversationKernelShadowRecorder {
	readonly #kernel: ConversationKernel;
	readonly #ledger: EventLedgerStore;
	readonly #created: CreateSessionResult;
	readonly #inferenceIdFactory: (turnIdx: number) => InferenceId;
	readonly #toolWitnesses = new Map<string, ToolWitness>();
	#nextTurnIdx = 1;
	#activeTurnIdx: number | undefined;
	#activeInferenceId: InferenceId | undefined;
	#ended: ConversationKernelShadowSnapshot["ended"];

	private constructor(
		kernel: ConversationKernel,
		ledger: EventLedgerStore,
		created: CreateSessionResult,
		inferenceIdFactory: (turnIdx: number) => InferenceId,
	) {
		this.#kernel = kernel;
		this.#ledger = ledger;
		this.#created = created;
		this.#inferenceIdFactory = inferenceIdFactory;
	}

	static async create(
		options: ConversationKernelShadowRecorderOptions = {},
	): Promise<ConversationKernelShadowRecorder> {
		const ledger = options.ledger ?? new InMemoryEventLedgerStore();
		const sessionStore =
			options.sessionStore ?? new InMemoryConversationSessionStore();
		const kernel =
			options.kernel ?? new ConversationKernel({ ledger, sessionStore });
		const created = await kernel.createSession({
			...(options.companionId === undefined
				? {}
				: { companionId: options.companionId }),
			...(options.sessionId === undefined
				? {}
				: { sessionId: options.sessionId }),
			...(options.sessionContext === undefined
				? {}
				: { sessionContext: options.sessionContext }),
			surface: options.surface ?? defaultSurface,
		});
		return new ConversationKernelShadowRecorder(
			kernel,
			ledger,
			created,
			options.inferenceIdFactory ??
				((turnIdx) => toInferenceId(`shadow-inference-${turnIdx}`)),
		);
	}

	get sessionId(): SessionId {
		return this.#created.session.id;
	}

	async observe(event: AgentEvent): Promise<void> {
		if (this.#ended !== undefined) {
			return;
		}

		switch (event.type) {
			case "message_end":
				await this.#recordMessageEnd(event.message);
				break;
			case "tool_execution_end":
				await this.#recordToolExecutionEnd(event);
				break;
			case "turn_end":
				this.#completeTurn();
				break;
			case "agent_end":
				await this.#endSession();
				break;
			case "agent_start":
			case "message_start":
			case "message_update":
			case "tool_execution_start":
			case "tool_execution_update":
			case "turn_start":
				break;
			default: {
				const exhaustiveCheck: never = event;
				return exhaustiveCheck;
			}
		}
	}

	async snapshot(): Promise<ConversationKernelShadowSnapshot> {
		const events = await this.#kernel.listEvents(this.sessionId);
		const ghostStateIssues = validateGhostState(events);
		return {
			created: this.#created,
			...(this.#ended === undefined ? {} : { ended: this.#ended }),
			events,
			ghostStateValid: ghostStateIssues.length === 0,
			ghostStateIssues,
		};
	}

	async kernelSessionSnapshot(): Promise<
		ConversationSessionSnapshot | undefined
	> {
		return this.#kernel.getSession(this.sessionId);
	}

	async #recordMessageEnd(message: AgentMessage): Promise<void> {
		switch (message.role) {
			case "user":
				await this.#recordUserMessage(message);
				break;
			case "assistant":
				await this.#recordAssistantMessage(message);
				break;
			case "toolResult":
				break;
			default:
				break;
		}
	}

	async #recordUserMessage(message: AgentMessage): Promise<void> {
		if (message.role !== "user") {
			return;
		}
		const text = textFromContent(message.content) ?? "";
		const turnIdx = this.#ensureTurnIdx();
		await this.#ledger.append<UserInputTextEvent>({
			sessionId: this.sessionId,
			messageType: "interaction",
			eventType: "user.input.text",
			turnIdx,
			properties: {
				text,
				length: text.length,
			},
		});
	}

	async #recordAssistantMessage(message: AgentMessage): Promise<void> {
		if (message.role !== "assistant") {
			return;
		}
		const turnIdx = this.#ensureTurnIdx();
		const inferenceId = this.#ensureInferenceId(turnIdx);
		const text = textFromContent(message.content) ?? "";
		await this.#ledger.append<AssistantUtteranceEvent>({
			sessionId: this.sessionId,
			messageType: "application",
			eventType: "assistant.utterance",
			turnIdx,
			inferenceId,
			properties: {
				text,
				length: text.length,
				generatorId: `${message.provider}:${message.model}`,
			},
		});

		for (const contentPart of message.content) {
			if (contentPart.type !== "toolCall") {
				continue;
			}
			const toolCallId = toToolCallId(contentPart.id);
			this.#toolWitnesses.set(contentPart.id, {
				turnIdx,
				inferenceId,
				toolCallId,
			});
			await this.#ledger.append<ToolCallEvent>({
				sessionId: this.sessionId,
				messageType: "application",
				eventType: "tool.call",
				turnIdx,
				inferenceId,
				properties: {
					toolCallId,
					toolName: contentPart.name,
					arguments: normalizeRecord(contentPart.arguments),
				},
			});
		}
	}

	async #recordToolExecutionEnd(
		event: Extract<AgentEvent, { readonly type: "tool_execution_end" }>,
	): Promise<void> {
		const witness = this.#toolWitnesses.get(event.toolCallId);
		if (witness === undefined) {
			return;
		}

		if (event.isError) {
			await this.#ledger.append<ToolErrorEvent>({
				sessionId: this.sessionId,
				messageType: "application",
				eventType: "tool.error",
				turnIdx: witness.turnIdx,
				inferenceId: witness.inferenceId,
				properties: {
					toolCallId: witness.toolCallId,
					status: "error",
					message: errorMessageFromToolResult(event.result),
					causeType: "agent-tool-error",
				},
			});
			return;
		}

		await this.#ledger.append<ToolResultEvent>({
			sessionId: this.sessionId,
			messageType: "application",
			eventType: "tool.result",
			turnIdx: witness.turnIdx,
			inferenceId: witness.inferenceId,
			properties: {
				toolCallId: witness.toolCallId,
				status: "success",
				output: outputFromToolResult(event.result),
			},
		});
	}

	#ensureTurnIdx(): number {
		if (this.#activeTurnIdx !== undefined) {
			return this.#activeTurnIdx;
		}
		this.#activeTurnIdx = this.#nextTurnIdx;
		return this.#activeTurnIdx;
	}

	#ensureInferenceId(turnIdx: number): InferenceId {
		if (this.#activeInferenceId !== undefined) {
			return this.#activeInferenceId;
		}
		this.#activeInferenceId = this.#inferenceIdFactory(turnIdx);
		return this.#activeInferenceId;
	}

	#completeTurn(): void {
		if (this.#activeTurnIdx === undefined) {
			return;
		}
		this.#nextTurnIdx = this.#activeTurnIdx + 1;
		this.#activeTurnIdx = undefined;
		this.#activeInferenceId = undefined;
	}

	async #endSession(): Promise<void> {
		const ended = await this.#kernel.endSession(this.sessionId);
		this.#ended = {
			session: ended.session,
			events: ended.events,
		};
	}
}

export const attachConversationKernelShadowRecorder = async (
	agent: Agent,
	options: ConversationKernelShadowRecorderOptions = {},
): Promise<{
	readonly recorder: ConversationKernelShadowRecorder;
	readonly unsubscribe: () => void;
}> => {
	const recorder = await ConversationKernelShadowRecorder.create(options);
	const unsubscribe = agent.subscribe((event) => recorder.observe(event));
	return { recorder, unsubscribe };
};
