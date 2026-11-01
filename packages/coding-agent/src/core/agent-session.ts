/**
 * AgentSession - Core abstraction for agent lifecycle and session management.
 *
 * This class is shared between all run modes (interactive, print, rpc).
 * It encapsulates:
 * - Agent state access
 * - Event subscription with automatic session persistence
 * - Model and thinking level management
 * - Compaction (manual and auto)
 * - Bash execution
 * - Session switching and branching
 *
 * Modes use this class and add their own I/O layer on top.
 */

import { createHash, randomUUID } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import {
	Agent,
	type AgentEvent,
	type AgentMessage,
	type AgentState,
	type AgentTool,
	attachConversationKernelShadowRecorder,
	type ConversationKernelShadowRecorder,
	type ConversationKernelShadowSnapshot,
	type ThinkingLevel,
} from "@twin-sparrow/agent";
import type {
	Api,
	AssistantCompanion,
	AssistantMessage,
	ImageContent,
	Message,
	Model,
	TextContent,
} from "@twin-sparrow/ai";
import {
	isContextOverflow,
	modelsAreEqual,
	resetApiProviders,
	supportsXhigh,
} from "@twin-sparrow/ai";
import { getDocsPath } from "../config.js";
import { theme } from "../modes/interactive/theme/theme.js";
import { sleep } from "../utils/sleep.js";
import {
	formatAutonomyPosturePromptSection,
	normalizeAutonomyPosture,
} from "./autonomy-posture.js";
import { type BashResult, executeBashWithOperations } from "./bash-executor.js";
import { maybeBuildBrowserAutoCaptureMessage } from "./browser-context-capture.js";
import {
	type CodeStateAtNode,
	resolveCodeStateAtNode,
} from "./code-state-resolver.js";
import {
	COMMAND_FAMILY_METADATA,
	type CommandFamilyName,
	type CommandPromptInputMap,
} from "./commands/command-family-metadata.js";
import type { TwinCommandMode } from "./commands/twin-command.js";
import {
	assertValidCompactionResult,
	type CompactionResult,
	collectEntriesForBranchSummary,
	compact,
	estimateContextTokens,
	generateBranchSummary,
	normalizeCompactionResult,
	prepareCompaction,
	shouldCompact,
} from "./compaction/index.js";
import {
	type CompanionRoutingDecision,
	routeAssistantCompanion,
} from "./companion/companion-routing.js";
import {
	parseTurnRoutingState,
	TURN_ROUTING_ENTRY,
} from "./companion/turn-routing-state.js";
import {
	CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE,
	createPersistedConversationKernelShadowLedger,
	findLatestPersistedConversationKernelShadowSnapshot,
} from "./conversation-kernel-shadow-persistence.js";
import {
	CrucibleOrchestrator,
	type CrucibleResult,
	type CrucibleVerifierFailure,
} from "./crucible/crucible-orchestrator.js";
import { DEFAULT_THINKING_LEVEL } from "./defaults.js";
import {
	exportSessionToHtml,
	type ToolHtmlRenderer,
} from "./export-html/index.js";
import { createToolHtmlRenderer } from "./export-html/tool-renderer.js";
import {
	type ContextUsage,
	type ExtensionCommandContextActions,
	type ExtensionErrorListener,
	ExtensionRunner,
	type ExtensionUIContext,
	type InputSource,
	type MessageEndEvent,
	type MessageStartEvent,
	type MessageUpdateEvent,
	type SessionBeforeCompactResult,
	type SessionBeforeTreeResult,
	type SessionStartEvent,
	type ShutdownHandler,
	type ToolDefinition,
	type ToolExecutionEndEvent,
	type ToolExecutionStartEvent,
	type ToolExecutionUpdateEvent,
	type ToolInfo,
	type TreePreparation,
	type TurnEndEvent,
	type TurnStartEvent,
	wrapRegisteredTools,
} from "./extensions/index.js";
import {
	type FocusMode,
	type FocusSelection,
	isFocusSelection,
} from "./focus-mode-context.js";
import {
	formatFocusModePromptSection,
	loadFocusModeDoctrine,
} from "./focus-mode-doctrine.js";
import { stripNextModeTags } from "./focus-mode-proposal.js";
import type { BashExecutionMessage, CustomMessage } from "./messages.js";
import type { ModelRegistry } from "./model-registry.js";
import {
	expandPromptTemplate,
	type PromptTemplate,
} from "./prompt-templates.js";
import {
	type RuntimeClaimState,
	RuntimeClaimStore,
} from "./proof-obligations/index.js";
import type {
	ResourceExtensionPaths,
	ResourceLoader,
} from "./resource-loader.js";
import {
	type ArtifactActorReference,
	type ArtifactApprovalDecision,
	type ArtifactGateDecision,
	createCodeChangeArtifactVersionInput,
	createCommandVerificationEvaluation,
	createHashChainEvaluation,
	createPlanArtifactVersionInput,
	inspectCodeArtifactWorkspace,
	isDeterministicVerificationCommand,
	REVIEWABLE_ARTIFACT_EVENT_CUSTOM_TYPE,
	type ReviewableArtifactEvent,
	ReviewableArtifactLedger,
	type ReviewableArtifactState,
	type ReviewableArtifactVersion,
	restoreReviewableArtifactEvents,
} from "./reviewable-artifacts/index.js";
import {
	type CreateSandboxSessionOptions,
	SandboxManager,
} from "./sandbox-manager.js";
import {
	type BranchSummaryEntry,
	type CompactionEntry,
	CURRENT_SESSION_VERSION,
	getLatestCompactionEntry,
	type SessionHeader,
	SessionManager,
} from "./session-manager.js";
import { SettingsManager } from "./settings-manager.js";
import { shouldIncludeSidecarContextForPrompt } from "./sidecar-prompt-policy.js";
import { type SidecarContext, sidecarWatcher } from "./sidecar-watcher.js";
import {
	buildExpandedSkillBlock,
	expandAutoSkillPrompt,
	renderAutoSkillPrompt,
} from "./skill-auto-router.js";
import type { SlashCommandInfo } from "./slash-commands.js";
import { createSyntheticSourceInfo, type SourceInfo } from "./source-info.js";
import { buildSystemPrompt } from "./system-prompt.js";
import { resolveThinkingBudgetDecision } from "./thinking-budget-policy.js";
import {
	type BashOperations,
	createLocalBashOperations,
} from "./tools/bash.js";
import {
	createAllToolDefinitions,
	getDefaultActiveToolNames,
} from "./tools/index.js";
import {
	LARGE_TOOL_RESULT_YIELD_BYTES,
	looksLikeResearchSearch,
	yieldToEventLoop,
} from "./tools/research-search.js";
import {
	createToolDefinitionFromAgentTool,
	wrapToolDefinition,
} from "./tools/tool-definition-wrapper.js";
import { unwrapWitnessTags } from "./witness-line.js";
import {
	cloneWorkingState,
	findLastUserGoal,
	formatWorkingStateForSystemPrompt,
	noteAssistantError,
	noteAssistantOutput,
	noteBashActivity,
	noteEditActivity,
	noteMcpActivity,
	noteReadActivity,
	noteSummaryContext,
	noteUserPrompt,
	noteWriteActivity,
	rebuildWorkingStateFromMessages,
	type WorkingState,
} from "./working-state.js";

// ============================================================================
// Skill Block Parsing
// ============================================================================

/** Parsed skill block from a user message */
export interface ParsedSkillBlock {
	name: string;
	location: string;
	content: string;
	userMessage: string | undefined;
}

/**
 * Parse a skill block from message text.
 * Returns null if the text doesn't contain a skill block.
 */
export function parseSkillBlock(text: string): ParsedSkillBlock | null {
	const match = text.match(
		/^<skill name="([^"]+)" location="([^"]+)">\n([\s\S]*?)\n<\/skill>(?:\n\n([\s\S]+))?$/,
	);
	if (!match) return null;
	return {
		name: match[1],
		location: match[2],
		content: match[3],
		userMessage: match[4]?.trim() || undefined,
	};
}

/** Session-specific events that extend the core AgentEvent */
export type AgentSessionEvent =
	| AgentEvent
	| {
			type: "queue_update";
			steering: readonly string[];
			followUp: readonly string[];
	  }
	| { type: "compaction_start"; reason: "manual" | "threshold" | "overflow" }
	| {
			type: "compaction_end";
			reason: "manual" | "threshold" | "overflow";
			result: CompactionResult | undefined;
			aborted: boolean;
			willRetry: boolean;
			errorMessage?: string;
	  }
	| {
			type: "continuation_error";
			source: "compaction";
			reason: "threshold" | "overflow";
			errorMessage: string;
	  }
	| {
			type: "auto_retry_start";
			attempt: number;
			maxAttempts: number;
			delayMs: number;
			errorMessage: string;
	  }
	| {
			type: "auto_retry_end";
			success: boolean;
			attempt: number;
			finalError?: string;
	  };

/** Listener function for agent session events */
export type AgentSessionEventListener = (event: AgentSessionEvent) => void;

// ============================================================================
// Types
// ============================================================================

export interface AgentSessionConfig {
	agent: Agent;
	sessionManager: SessionManager;
	settingsManager: SettingsManager;
	cwd: string;
	/** Models to cycle through with Ctrl+P (from --models flag) */
	scopedModels?: Array<{ model: Model<any>; thinkingLevel?: ThinkingLevel }>;
	/** Resource loader for skills, prompts, themes, context files, system prompt */
	resourceLoader: ResourceLoader;
	/** SDK custom tools registered outside extensions */
	customTools?: ToolDefinition[];
	/** Model registry for API key resolution and model discovery */
	modelRegistry: ModelRegistry;
	/** Initial active built-in tool names. Default: [read, bash, edit, write] */
	initialActiveToolNames?: string[];
	/**
	 * Override base tools (useful for custom runtimes).
	 *
	 * These are synthesized into minimal ToolDefinitions internally so AgentSession can keep
	 * a definition-first registry even when callers provide plain AgentTool instances.
	 */
	baseToolsOverride?: Record<string, AgentTool>;
	/** Mutable ref used by Agent to access the current ExtensionRunner */
	extensionRunnerRef?: { current?: ExtensionRunner };
	/** Session start event metadata emitted when extensions bind to this runtime. */
	sessionStartEvent?: SessionStartEvent;
}

export interface ExtensionBindings {
	uiContext?: ExtensionUIContext;
	commandContextActions?: ExtensionCommandContextActions;
	shutdownHandler?: ShutdownHandler;
	onError?: ExtensionErrorListener;
}

/** Options for AgentSession.prompt() */
export interface PromptOptions {
	/** Whether to expand file-based prompt templates (default: true) */
	expandPromptTemplates?: boolean;
	/** Image attachments */
	images?: ImageContent[];
	/** When streaming, how to queue the message: "steer" (interrupt) or "followUp" (wait). Required if streaming. */
	streamingBehavior?: "steer" | "followUp";
	/** Source of input for extension input event handlers. Defaults to "interactive". */
	source?: InputSource;
	/** Preserve the current Solaris/Atoman continuity instead of re-routing from this prompt text. */
	preserveCompanion?: boolean;
	/** Non-displayed context messages to include in model input alongside this prompt. */
	contextMessages?: readonly AgentMessage[];
}

/** Result from cycleModel() */
export interface ModelCycleResult {
	model: Model<any>;
	thinkingLevel: ThinkingLevel;
	/** Whether cycling through scoped models (--models flag) or all available */
	isScoped: boolean;
}

/** Session statistics for /session command */
export interface SessionStats {
	sessionFile: string | undefined;
	sessionId: string;
	userMessages: number;
	assistantMessages: number;
	toolCalls: number;
	toolResults: number;
	totalMessages: number;
	tokens: {
		input: number;
		output: number;
		cacheRead: number;
		cacheWrite: number;
		total: number;
	};
	cost: number;
	contextUsage?: ContextUsage;
}

interface ToolDefinitionEntry {
	definition: ToolDefinition;
	sourceInfo: SourceInfo;
}

// ============================================================================
// Constants
// ============================================================================

/** Standard thinking levels */
const THINKING_LEVELS: ThinkingLevel[] = [
	"off",
	"minimal",
	"low",
	"medium",
	"high",
];

/** Thinking levels including xhigh (for supported models) */
const THINKING_LEVELS_WITH_XHIGH: ThinkingLevel[] = [
	"off",
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
];

/**
 * Minimum milliseconds between getContextUsage() recomputations. The estimate
 * walks and serializes every message, which is too expensive to run on every
 * TUI frame; a half-second lag in the displayed context percentage is fine.
 */
const CONTEXT_USAGE_CACHE_MS = 500;

/**
 * Trace-aperture continuity. Within an agent run, carry the latest reasoning
 * summary forward onto tool-batch messages that have no thinking of their own,
 * so the UI can rebuild the trace aperture ("⬡ …") even after the
 * thinking-bearing message is compacted away. Pure + exported for test.
 *
 * @param message the assistant message being persisted
 * @param prevRunThinking the run's most recent reasoning text (or undefined)
 * @returns runThinking = the run's reasoning to carry forward; stamp = the value
 *   to persist on this message's `traceAperture` (undefined = nothing to stamp)
 */
export function deriveRunTraceAperture(
	message: AssistantMessage,
	prevRunThinking: string | undefined,
): { runThinking: string | undefined; stamp: string | undefined } {
	const ownThinking = message.content
		.filter((content) => content.type === "thinking")
		.map((content) => (content as { thinking: string }).thinking.trim())
		.filter(Boolean)
		.join("\n\n");
	if (ownThinking) {
		// This message carries its own reasoning; it becomes the run's latest and
		// needs no stamp (rebuild derives the aperture from the thinking directly).
		return { runThinking: ownThinking, stamp: undefined };
	}
	const hasToolCalls = message.content.some(
		(content) => content.type === "toolCall",
	);
	return {
		runThinking: prevRunThinking,
		stamp: hasToolCalls ? prevRunThinking : undefined,
	};
}

// ============================================================================
// AgentSession Class
// ============================================================================

interface CompletedToolExecution {
	readonly toolCallId: string;
	readonly toolName: string;
	readonly args: Readonly<Record<string, unknown>>;
	readonly isError: boolean;
}

type ActiveConversationKernelShadowRecorder = {
	readonly recorder: ConversationKernelShadowRecorder;
	readonly unsubscribe: () => void;
};

type ConversationKernelShadowCompanionId = NonNullable<
	Parameters<typeof attachConversationKernelShadowRecorder>[1]
>["companionId"];

export interface RecordPlanArtifactApprovalInput {
	readonly body: string;
	readonly label?: string;
	readonly decision?: Extract<
		ArtifactApprovalDecision,
		"approved" | "approved_with_notes"
	>;
	readonly note?: string;
}

export interface RecordPlanArtifactApprovalResult {
	readonly artifact: ReviewableArtifactVersion;
	readonly gate: ArtifactGateDecision;
}

export class AgentSession {
	readonly agent: Agent;
	readonly sessionManager: SessionManager;
	readonly settingsManager: SettingsManager;

	private _scopedModels: Array<{
		model: Model<any>;
		thinkingLevel?: ThinkingLevel;
	}>;

	// Event subscription state
	private _unsubscribeAgent?: () => void;
	private _eventListeners: AgentSessionEventListener[] = [];
	private _agentEventQueue: Promise<void> = Promise.resolve();

	/** Tracks pending steering messages for UI display. Removed when delivered. */
	private _steeringMessages: string[] = [];
	/** Tracks pending follow-up messages for UI display. Removed when delivered. */
	private _followUpMessages: string[] = [];
	/** Messages queued to be included with the next user prompt as context ("asides"). */
	private _pendingNextTurnMessages: CustomMessage[] = [];

	// Compaction state
	private _compactionAbortController: AbortController | undefined = undefined;
	private _autoCompactionAbortController: AbortController | undefined =
		undefined;
	private _continuationAbortController: AbortController | undefined = undefined;
	private _autoCompactionContinuationPending = false;
	private _skipAutoCompactionTurnGuardOnce = false;
	private _skipPostRunAutoCompactionOnce = false;
	private _previousShouldStopBeforeTurn: Agent["shouldStopBeforeTurn"];
	private _installedAutoCompactionTurnGuard: Agent["shouldStopBeforeTurn"];
	private _overflowRecoveryAttempted = false;
	private _disposed = false;

	// Branch summarization state
	private _branchSummaryAbortController: AbortController | undefined =
		undefined;

	// Retry state
	private _retryAbortController: AbortController | undefined = undefined;
	private _retryAttempt = 0;
	private _retryPromise: Promise<void> | undefined = undefined;
	private _retryResolve: (() => void) | undefined = undefined;

	// Bash execution state
	private _bashAbortController: AbortController | undefined = undefined;
	private _pendingBashMessages: BashExecutionMessage[] = [];
	private _toolExecutionInputs: Map<
		string,
		{ toolName: string; args: Record<string, unknown> }
	> = new Map();
	private _completedTurnToolExecutions: CompletedToolExecution[] = [];

	// Extension system
	private _extensionRunner: ExtensionRunner | undefined = undefined;
	private _turnIndex = 0;

	private _resourceLoader: ResourceLoader;
	private _customTools: ToolDefinition[];
	private _baseToolDefinitions: Map<string, ToolDefinition> = new Map();
	private _cwd: string;
	private _extensionRunnerRef?: { current?: ExtensionRunner };
	private _initialActiveToolNames?: string[];
	private _baseToolsOverride?: Record<string, AgentTool>;
	private _sessionStartEvent: SessionStartEvent;
	private _extensionUIContext?: ExtensionUIContext;
	private _extensionCommandContextActions?: ExtensionCommandContextActions;
	private _extensionShutdownHandler?: ShutdownHandler;
	private _extensionErrorListener?: ExtensionErrorListener;
	private _extensionErrorUnsubscriber?: () => void;

	// Model registry for API key resolution
	private _modelRegistry: ModelRegistry;

	// Tool registry for extension getTools/setTools
	private _toolRegistry: Map<string, AgentTool> = new Map();
	private _toolDefinitions: Map<string, ToolDefinitionEntry> = new Map();
	private _toolPromptSnippets: Map<string, string> = new Map();
	private _toolPromptGuidelines: Map<string, string[]> = new Map();

	// Base system prompt (without extension appends) - used to apply fresh appends each turn
	private _baseSystemPrompt = "";
	private _workingState: WorkingState;
	private _runtimeClaimStore = new RuntimeClaimStore();
	private _reviewableArtifactLedger = new ReviewableArtifactLedger();
	private _activeCompanion: AssistantCompanion | undefined = undefined;
	/** The routing decision behind `_activeCompanion`, made when Chief's prompt arrived. */
	private _activeCompanionDecision: CompanionRoutingDecision | undefined =
		undefined;
	private _responseCompanionOverride: AssistantCompanion | undefined =
		undefined;
	private _latestConversationKernelShadowRecorder:
		| ConversationKernelShadowRecorder
		| undefined = undefined;
	private _conversationKernelShadowError: string | undefined = undefined;
	private readonly _companionPreservingMessages = new WeakSet<Message>();
	private readonly _authoredRoutingInputs = new WeakMap<
		Message,
		{ text: string; images?: ImageContent[] }
	>();
	private readonly _consumedRoutingInputs = new WeakSet<Message>();
	private _selectedFocus: FocusSelection = "ship";
	private _settingsFocusRevision = 0;
	private _focusSelectionChanged = false;
	private _preparingPrompt = false;
	private _explicitArcCompanion: "solaris" | "atoman" | undefined;
	private _pendingRoutingInput:
		| { text: string; images?: ImageContent[] }
		| undefined;
	private _scopedRoutingRestore:
		| {
				decision: CompanionRoutingDecision | undefined;
				companion: AssistantCompanion | undefined;
				explicit: "solaris" | "atoman" | undefined;
		  }
		| undefined;
	private _previousPrepareModelRequest: Agent["prepareModelRequest"];
	private _installedPrepareModelRequest: Agent["prepareModelRequest"];
	public readonly crucible: CrucibleOrchestrator;

	constructor(config: AgentSessionConfig) {
		this.agent = config.agent;
		this.sessionManager = config.sessionManager;
		this.settingsManager = config.settingsManager;
		this._scopedModels = config.scopedModels ?? [];
		this._resourceLoader = config.resourceLoader;
		this._customTools = config.customTools ?? [];
		this._cwd = config.cwd;
		this._modelRegistry = config.modelRegistry;
		this._extensionRunnerRef = config.extensionRunnerRef;
		this._initialActiveToolNames = config.initialActiveToolNames;
		this._baseToolsOverride = config.baseToolsOverride;
		this._sessionStartEvent = config.sessionStartEvent ?? {
			type: "session_start",
			reason: "startup",
		};
		this._workingState = rebuildWorkingStateFromMessages(
			this.agent.state.messages as Array<{
				role: string;
				content?: unknown;
				summary?: string;
			}>,
		);
		this._rebuildRuntimeClaimStoreFromCurrentMessages();
		this._rebuildReviewableArtifactLedgerFromSessionBranch();
		this._restoreRoutingState();
		this.crucible = new CrucibleOrchestrator({ projectRoot: this._cwd });
		this.agent.resolveThinkingBudgets = ({ model, thinkingLevel, messages }) =>
			resolveThinkingBudgetDecision({
				thinkingLevel,
				model,
				messages,
				workingState: this._workingState,
				baseBudgets: this.settingsManager.getThinkingBudgets(),
				policy: this.settingsManager.getThinkingBudgetPolicy(),
				retryAttempt: this._retryAttempt,
			}).budgets;
		this._installAutoCompactionTurnGuard();
		this._previousPrepareModelRequest = this.agent.prepareModelRequest;
		this._installedPrepareModelRequest = async (context, signal) => {
			const prior = await this._previousPrepareModelRequest?.(context, signal);
			const input = this._pendingRoutingInput;
			if (!input)
				return {
					systemPrompt: prior?.systemPrompt ?? this.agent.state.systemPrompt,
					messages: prior?.messages,
				};
			this._pendingRoutingInput = undefined;
			const prepared = await this._prepareRoutingPrompt(
				input.text,
				input.images,
			);
			return {
				systemPrompt: this.agent.state.systemPrompt,
				messages: [...(prior?.messages ?? []), ...prepared],
			};
		};
		this.agent.prepareModelRequest = this._installedPrepareModelRequest;

		// Always subscribe to agent events for internal handling
		// (session persistence, extensions, auto-compaction, retry logic)
		this._unsubscribeAgent = this.agent.subscribe(this._handleAgentEvent);
		this._installAgentToolHooks();

		this._buildRuntime({
			activeToolNames: this._initialActiveToolNames,
			includeAllExtensionTools: true,
		});
	}

	/** Model registry for API key resolution and model discovery */
	get modelRegistry(): ModelRegistry {
		return this._modelRegistry;
	}

	get runtimeClaimStore(): RuntimeClaimStore {
		return this._runtimeClaimStore;
	}

	get reviewableArtifactLedger(): ReviewableArtifactLedger {
		return this._reviewableArtifactLedger;
	}

	getReviewableArtifactStates(): readonly ReviewableArtifactState[] {
		const projected = this._reviewableArtifactLedger.project().artifacts;
		const currentCode = this.getCurrentCodeArtifactState();
		return projected.map((state) =>
			currentCode &&
			state.currentVersion.artifactId === currentCode.currentVersion.artifactId
				? currentCode
				: state,
		);
	}

	getCurrentCodeArtifactState(): ReviewableArtifactState | undefined {
		const taskRef = this._currentArtifactTaskRef();
		const current = this._reviewableArtifactLedger.findCurrentArtifact(
			(version) =>
				version.kind === "code_change" && version.taskRef === taskRef,
		);
		const state = current
			? this._reviewableArtifactLedger.getState(current.artifactId)
			: undefined;
		if (!state) return undefined;
		const workspace = inspectCodeArtifactWorkspace(
			state.currentVersion,
			this._cwd,
		);
		if (workspace.matches) return state;
		return {
			...state,
			gate: {
				...state.gate,
				state: "blocked",
				reasons: [
					...state.gate.reasons,
					`Workspace content no longer matches the artifact digest: ${workspace.mismatchedPaths.join(", ")}.`,
				],
				unresolvedCriteria: [
					...state.gate.unresolvedCriteria,
					"code.workspace_matches_artifact",
				],
			},
		};
	}

	get activeCompanion(): AssistantCompanion | undefined {
		return this._activeCompanion;
	}

	/**
	 * This turn's companion: decided once, when Chief's prompt arrives, and read
	 * by everything that needs it (the turn's stamp, hardening, task memory)
	 * rather than routed again. A command's response companion (/twin) takes
	 * precedence while it runs; with no decision yet, continuity carries the
	 * session's companion, and Solaris leads a session that has none.
	 */
	get turnCompanion(): CompanionRoutingDecision {
		return (
			this._activeCompanionDecision ??
			Object.freeze({
				orientation: this._activeCompanion ?? "solaris",
				certainty: "low",
				signal: "weak_continuity",
				preservedContinuity: true,
				rationale:
					"Legacy session continuity; routing provenance was not recorded.",
			})
		);
	}

	get focusSelection(): FocusSelection {
		return this._selectedFocus;
	}
	get effectiveFocusMode(): FocusMode {
		return (
			this.turnCompanion.effectiveMode ??
			(this._selectedFocus === "auto" ? "curious" : this._selectedFocus)
		);
	}
	/** A user control revision; applies to the next consumed intent, never to an in-flight reply. */
	selectFocusMode(mode: FocusSelection): void {
		this.settingsManager.setFocusMode(mode);
		this._selectedFocus = mode;
		this._settingsFocusRevision = this.settingsManager.getFocusModeRevision();
		this._focusSelectionChanged = true;
		this.sessionManager.appendCustomEntry("focus-selection-v2", {
			selection: mode,
		});
	}

	private _restoreRoutingState(): void {
		this._selectedFocus = this.settingsManager.getFocusMode();
		this._settingsFocusRevision = this.settingsManager.getFocusModeRevision();
		this._activeCompanionDecision = undefined;
		this._explicitArcCompanion = undefined;
		this._pendingRoutingInput = undefined;
		this._focusSelectionChanged = false;
		for (const entry of this.sessionManager.getBranch()) {
			if (entry.type !== "custom") continue;
			if (entry.customType === TURN_ROUTING_ENTRY) {
				const state = parseTurnRoutingState(entry.data);
				if (!state) continue;
				this._selectedFocus = state.selection;
				this._activeCompanionDecision = state.decision;
				this._explicitArcCompanion = state.explicitCompanion;
				this._focusSelectionChanged = false;
			} else if (
				entry.customType === "focus-selection-v2" &&
				entry.data &&
				typeof entry.data === "object" &&
				"selection" in entry.data &&
				isFocusSelection(entry.data.selection)
			) {
				this._selectedFocus = entry.data.selection;
				this._focusSelectionChanged = true;
			}
		}
		this._activeCompanion =
			this._activeCompanionDecision?.orientation ??
			this._resolveInitialCompanion();
	}

	get conversationKernelShadowError(): string | undefined {
		return this._conversationKernelShadowError;
	}

	async getConversationKernelShadowSnapshot(): Promise<
		ConversationKernelShadowSnapshot | undefined
	> {
		const recorder = this._latestConversationKernelShadowRecorder;
		if (recorder === undefined) {
			return this._getPersistedConversationKernelShadowSnapshot();
		}
		try {
			const snapshot = await recorder.snapshot();
			this._conversationKernelShadowError = undefined;
			return snapshot;
		} catch (error) {
			this._conversationKernelShadowError = this._errorMessage(error);
			return this._getPersistedConversationKernelShadowSnapshot();
		}
	}

	private _getPersistedConversationKernelShadowSnapshot():
		| ConversationKernelShadowSnapshot
		| undefined {
		return findLatestPersistedConversationKernelShadowSnapshot(
			this.sessionManager.getBranch(),
		);
	}

	private _persistConversationKernelShadowSnapshot(
		snapshot: ConversationKernelShadowSnapshot,
	): void {
		try {
			this.sessionManager.appendCustomEntry(
				CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE,
				createPersistedConversationKernelShadowLedger(snapshot),
			);
			this._conversationKernelShadowError = undefined;
		} catch (error) {
			this._conversationKernelShadowError = this._errorMessage(error);
		}
	}

	private _conversationKernelShadowCompanionId(): ConversationKernelShadowCompanionId {
		switch (this._activeCompanion) {
			case "solaris":
				return "solaris";
			case "atoman":
				return "atoman";
			case "blended":
			case undefined:
				return "twin-sparrow-base";
			default: {
				const exhaustiveCheck: never = this._activeCompanion;
				return exhaustiveCheck;
			}
		}
	}

	private _errorMessage(error: unknown): string {
		return error instanceof Error ? error.message : String(error);
	}

	private async _startConversationKernelShadowRecorder(): Promise<
		ActiveConversationKernelShadowRecorder | undefined
	> {
		try {
			const handle = await attachConversationKernelShadowRecorder(this.agent, {
				companionId: this._conversationKernelShadowCompanionId(),
				sessionContext: `coding-agent:${this.sessionManager.getSessionId()}`,
				surface: "tui",
			});
			this._latestConversationKernelShadowRecorder = handle.recorder;
			this._conversationKernelShadowError = undefined;
			return handle;
		} catch (error) {
			this._conversationKernelShadowError = this._errorMessage(error);
			return undefined;
		}
	}

	private async _settleConversationKernelShadowRecorder(
		handle: ActiveConversationKernelShadowRecorder | undefined,
	): Promise<void> {
		if (handle === undefined) {
			return;
		}
		try {
			const snapshot = await handle.recorder.snapshot();
			this._persistConversationKernelShadowSnapshot(snapshot);
		} catch (error) {
			this._conversationKernelShadowError = this._errorMessage(error);
		} finally {
			handle.unsubscribe();
		}
	}

	private async _getRequiredRequestAuth(model: Model<any>): Promise<{
		apiKey: string;
		headers?: Record<string, string>;
	}> {
		const result = await this._modelRegistry.getApiKeyAndHeaders(model);
		// `"error" in` discriminant: narrows the failure branch even under the
		// repo's strict:false (where `!result.ok` does not narrow the union).
		if ("error" in result) {
			throw new Error(result.error);
		}
		if (result.apiKey) {
			return { apiKey: result.apiKey, headers: result.headers };
		}

		const isOAuth = this._modelRegistry.isUsingOAuth(model);
		if (isOAuth) {
			throw new Error(
				`Authentication failed for "${model.provider}". ` +
					`Credentials may have expired or network is unavailable. ` +
					`Run '/login ${model.provider}' to re-authenticate.`,
			);
		}
		throw new Error(
			`No API key found for ${model.provider}.\n\n` +
				`Use /login or set an API key environment variable. See ${join(getDocsPath(), "providers.md")}`,
		);
	}

	/**
	 * Install tool hooks once on the Agent instance.
	 *
	 * The callbacks read `this._extensionRunner` at execution time, so extension reload swaps in the
	 * new runner without reinstalling hooks. Extension-specific tool wrappers are still used to adapt
	 * registered tool execution to the extension context. Tool call and tool result interception now
	 * happens here instead of in wrappers.
	 */
	private _installAgentToolHooks(): void {
		this.agent.beforeToolCall = async ({ toolCall, args }) => {
			const runner = this._extensionRunner;
			if (!runner?.hasHandlers("tool_call")) {
				return undefined;
			}

			await this._agentEventQueue;

			try {
				return await runner.emitToolCall({
					type: "tool_call",
					toolName: toolCall.name,
					toolCallId: toolCall.id,
					input: args as Record<string, unknown>,
				});
			} catch (err) {
				if (err instanceof Error) {
					throw err;
				}
				throw new Error(`Extension failed, blocking execution: ${String(err)}`);
			}
		};

		this.agent.afterToolCall = async ({ toolCall, args, result, isError }) => {
			const runner = this._extensionRunner;
			if (!runner?.hasHandlers("tool_result")) {
				return undefined;
			}

			const hookResult = await runner.emitToolResult({
				type: "tool_result",
				toolName: toolCall.name,
				toolCallId: toolCall.id,
				input: args as Record<string, unknown>,
				content: result.content,
				details: isError ? undefined : result.details,
				isError,
			});

			if (!hookResult || isError) {
				return undefined;
			}

			return {
				content: hookResult.content,
				details: hookResult.details,
			};
		};
	}

	// =========================================================================
	// Event Subscription
	// =========================================================================

	/** Emit an event to all listeners */
	private _emit(event: AgentSessionEvent): void {
		for (const l of this._eventListeners) {
			l(event);
		}
	}

	private _emitQueueUpdate(): void {
		this._emit({
			type: "queue_update",
			steering: [...this._steeringMessages],
			followUp: [...this._followUpMessages],
		});
	}

	/**
	 * How many turns in a row `lead` has led, this one included: the replies
	 * that ended earlier turns (stopReason "stop"), counted back from the
	 * latest until one was led by someone else.
	 */
	private _leadStreak(lead: AssistantCompanion): number {
		if (lead === "blended") return 0;
		let streak = 1;
		for (let i = this.agent.state.messages.length - 1; i >= 0; i--) {
			const message = this.agent.state.messages[i];
			if (message.role !== "assistant") continue;
			const reply = message as AssistantMessage;
			if (reply.stopReason !== "stop") continue;
			if (reply.companion !== lead) break;
			streak++;
		}
		return streak;
	}

	private _appendRuntimeContextToSystemPrompt(prompt: string): string {
		const cleanPrompt = prompt.replace(
			/\n\n<!-- twin-runtime-context -->[\s\S]*?<!-- \/twin-runtime-context -->/g,
			"",
		);
		const sections = [
			`# Turn routing\nPolicy: ${this.turnCompanion.policyVersion ?? "legacy"}; decision: ${this.turnCompanion.decisionId ?? "unrecorded"}; selected focus: ${this.focusSelection}; effective work: ${this.effectiveFocusMode}.\n${this.turnCompanion.rationale}\nFocus selection never authorizes actions or changes autonomy.`,
			formatFocusModePromptSection(
				loadFocusModeDoctrine(this.effectiveFocusMode, {
					knownSkills: new Set(
						this._resourceLoader.getSkills().skills.map((skill) => skill.name),
					),
				}),
				this.turnCompanion.orientation,
				{ streak: this._leadStreak(this.turnCompanion.orientation) },
			),
		];
		const autonomySection = formatAutonomyPosturePromptSection(
			normalizeAutonomyPosture(this.settingsManager.getAutonomyPosture()),
		);
		if (autonomySection) {
			sections.push(autonomySection);
		}
		const workingStateSection = formatWorkingStateForSystemPrompt(
			this._workingState,
			undefined,
			this._runtimeClaimStore.values(),
		);
		if (workingStateSection) {
			sections.push(workingStateSection);
		}
		return `${cleanPrompt}\n\n<!-- twin-runtime-context -->\n${sections.join("\n\n")}\n<!-- /twin-runtime-context -->`;
	}

	private _resolveCurrentThinkingBudgets(messages: AgentMessage[]): void {
		if (!this.model) {
			this.agent.thinkingBudgets = this.settingsManager.getThinkingBudgets();
			return;
		}
		this.agent.thinkingBudgets = resolveThinkingBudgetDecision({
			thinkingLevel: this.thinkingLevel,
			model: this.model,
			messages,
			workingState: this._workingState,
			baseBudgets: this.settingsManager.getThinkingBudgets(),
			policy: this.settingsManager.getThinkingBudgetPolicy(),
			retryAttempt: this._retryAttempt,
		}).budgets;
	}

	private _resetWorkingStateFromCurrentMessages(): void {
		this._workingState = rebuildWorkingStateFromMessages(
			this.agent.state.messages as Array<{
				role: string;
				content?: unknown;
				summary?: string;
			}>,
		);
	}

	private _rebuildRuntimeClaimStoreFromCurrentMessages(): void {
		this._runtimeClaimStore.rebuildFromMessages(
			this.agent.state.messages.filter(
				(message): message is CustomMessage => message.role === "custom",
			),
		);
	}

	private _rebuildReviewableArtifactLedgerFromSessionBranch(): void {
		this._reviewableArtifactLedger.rebuild(
			restoreReviewableArtifactEvents(this.sessionManager.getBranch()),
		);
	}

	private _appendReviewableArtifactEvent(
		event: ReviewableArtifactEvent | undefined,
	): void {
		if (!event) return;
		this.sessionManager.appendCustomEntry(
			REVIEWABLE_ARTIFACT_EVENT_CUSTOM_TYPE,
			event,
		);
	}

	private _currentArtifactProducer(): ArtifactActorReference {
		const companion = this._activeCompanion ?? "atoman";
		return {
			id: companion,
			kind: "companion",
			role: "artifact producer",
			runId: `${this.sessionManager.getSessionId()}:turn:${this._turnIndex}`,
		};
	}

	private _currentArtifactTaskRef(): string {
		return (
			this._workingState.goal.trim() ||
			this._workingState.nextStep.trim() ||
			"Current implementation task"
		);
	}

	private _filterCodeStateForCurrentArtifact(
		codeState: CodeStateAtNode,
		current: ReviewableArtifactVersion | undefined,
		touchedPaths: ReadonlySet<string>,
	): CodeStateAtNode {
		const includedPaths = new Set(touchedPaths);
		if (current?.payloadRef.kind === "code_manifest") {
			for (const file of current.payloadRef.files) {
				includedPaths.add(file.path);
			}
		}
		const files = codeState.files.filter((file) => {
			const workspaceRelative = relative(this._cwd, file.path);
			return (
				includedPaths.has(file.path) || includedPaths.has(workspaceRelative)
			);
		});
		return {
			files,
			allChainsIntact: files.every((file) => file.hashChainIntact),
		};
	}

	private _captureReviewableArtifactsForTurn(): void {
		const completed = this._completedTurnToolExecutions;
		this._completedTurnToolExecutions = [];
		const taskType = this._workingState.taskType;
		if (
			taskType !== "implementation" &&
			taskType !== "debug" &&
			taskType !== "review"
		) {
			return;
		}

		const successfulMutations = completed.filter(
			(execution) =>
				!execution.isError &&
				(execution.toolName === "edit" || execution.toolName === "write"),
		);
		const taskRef = this._currentArtifactTaskRef();
		let current = this._reviewableArtifactLedger.findCurrentArtifact(
			(version) =>
				version.kind === "code_change" && version.taskRef === taskRef,
		);

		if (successfulMutations.length > 0) {
			const targetNodeId = this.sessionManager.getLeafId();
			if (targetNodeId) {
				const touchedPaths = new Set<string>();
				for (const mutation of successfulMutations) {
					const pathValue = mutation.args.path;
					if (typeof pathValue === "string") {
						touchedPaths.add(pathValue);
						touchedPaths.add(resolve(this._cwd, pathValue));
					}
				}
				const resolvedState = resolveCodeStateAtNode(
					this.sessionManager,
					targetNodeId,
				);
				const codeState = this._filterCodeStateForCurrentArtifact(
					resolvedState,
					current,
					touchedPaths,
				);
				if (codeState.files.length > 0) {
					const artifactId =
						current?.artifactId ??
						`code-change:${this.sessionManager.getSessionId()}:${targetNodeId}`;
					const produced = this._reviewableArtifactLedger.produceVersion(
						createCodeChangeArtifactVersionInput({
							artifactId,
							taskRef,
							targetNodeId,
							workspaceRoot: this._cwd,
							codeState,
							producer: this._currentArtifactProducer(),
						}),
					);
					this._appendReviewableArtifactEvent(produced.event);
					current = produced.value;
					if (produced.created) {
						const hashEvaluation =
							this._reviewableArtifactLedger.recordEvaluation(
								createHashChainEvaluation(current, codeState),
							);
						this._appendReviewableArtifactEvent(hashEvaluation.event);
					}
				}
			}
		}

		if (!current) return;
		for (const execution of completed) {
			if (execution.toolName !== "bash") continue;
			const command = execution.args.command;
			if (
				typeof command !== "string" ||
				!isDeterministicVerificationCommand(command)
			) {
				continue;
			}
			const evaluation = this._reviewableArtifactLedger.recordEvaluation(
				createCommandVerificationEvaluation({
					artifact: current,
					toolCallId: execution.toolCallId,
					command,
					passed: !execution.isError,
				}),
			);
			this._appendReviewableArtifactEvent(evaluation.event);
		}
	}

	recordPlanArtifactApproval(
		input: RecordPlanArtifactApprovalInput,
	): RecordPlanArtifactApprovalResult {
		const taskRef = this._currentArtifactTaskRef();
		const current = this._reviewableArtifactLedger.findCurrentArtifact(
			(version) => version.kind === "plan" && version.taskRef === taskRef,
		);
		const sourceEntryId = this.sessionManager.getLeafId() ?? undefined;
		const artifactId =
			current?.artifactId ??
			`plan:${this.sessionManager.getSessionId()}:${sourceEntryId ?? Date.now()}`;
		const produced = this._reviewableArtifactLedger.produceVersion(
			createPlanArtifactVersionInput({
				artifactId,
				taskRef,
				label: input.label?.trim() || `Plan · ${taskRef}`,
				body: input.body,
				producer: this._currentArtifactProducer(),
				sourceEntryId,
			}),
		);
		this._appendReviewableArtifactEvent(produced.event);
		const approval = this._reviewableArtifactLedger.recordApproval({
			artifactId: produced.value.artifactId,
			artifactDigest: produced.value.digest,
			actor: { id: "chief", kind: "human", role: "operator" },
			decision: input.decision ?? "approved",
			...(input.note ? { note: input.note } : {}),
		});
		this._appendReviewableArtifactEvent(approval.event);
		const state = this._reviewableArtifactLedger.getState(
			produced.value.artifactId,
		);
		if (!state) {
			throw new Error("Plan artifact state was not available after approval.");
		}
		return { artifact: produced.value, gate: state.gate };
	}

	private _extractToolResultText(
		result: { content?: Array<{ type: string; text?: string }> } | undefined,
	): string {
		if (!result?.content) {
			return "";
		}
		return result.content
			.filter(
				(content): content is { type: string; text: string } =>
					content.type === "text" && typeof content.text === "string",
			)
			.map((content) => content.text)
			.join("\n");
	}

	private _resolveInitialCompanion(): AssistantCompanion | undefined {
		for (let i = this.agent.state.messages.length - 1; i >= 0; i--) {
			const message = this.agent.state.messages[i];
			if (message.role !== "assistant") {
				continue;
			}
			const assistant = message as AssistantMessage;
			if (assistant.companion) {
				return assistant.companion;
			}
		}

		const goal = findLastUserGoal(this.agent.state.messages);
		if (!goal) {
			return undefined;
		}

		return routeAssistantCompanion(goal, undefined, {
			focusMode: this._selectedFocus,
		}).orientation;
	}

	private _refreshActiveCompanionFromUserMessage(message: Message): void {
		if (message.role !== "user" || this._consumedRoutingInputs.has(message))
			return;
		const authored = this._authoredRoutingInputs.get(message);
		// Unregistered source/context messages are not operator routing instructions.
		if (!authored) return;
		this._consumedRoutingInputs.add(message);
		if (
			this._settingsFocusRevision !==
			this.settingsManager.getFocusModeRevision()
		) {
			this._selectedFocus = this.settingsManager.getFocusMode();
			this._settingsFocusRevision = this.settingsManager.getFocusModeRevision();
			this._focusSelectionChanged = true;
		}
		const preserved = this._companionPreservingMessages.has(message);
		if (!preserved && this._scopedRoutingRestore) {
			this._activeCompanionDecision = this._scopedRoutingRestore.decision;
			this._activeCompanion = this._scopedRoutingRestore.companion;
			this._explicitArcCompanion = this._scopedRoutingRestore.explicit;
			this._scopedRoutingRestore = undefined;
		}
		const approvedPlan = this._reviewableArtifactLedger.findCurrentArtifact(
			(version) =>
				version.kind === "plan" &&
				version.taskRef === this._currentArtifactTaskRef(),
		);
		const planApproval = approvedPlan
			? this._reviewableArtifactLedger
					.getState(approvedPlan.artifactId)
					?.approvals.filter(
						(approval) =>
							approval.actor.kind === "human" &&
							approval.artifactDigest === approvedPlan.digest,
					)
					.at(-1)
			: undefined;
		const implementationApproved =
			planApproval?.decision === "approved" ||
			planApproval?.decision === "approved_with_notes";
		const previous = this.turnCompanion;
		if (preserved)
			this._scopedRoutingRestore = {
				decision: this._activeCompanionDecision,
				companion: this._activeCompanion,
				explicit: this._explicitArcCompanion,
			};
		const decision = preserved
			? previous
			: routeAssistantCompanion(authored.text, this._activeCompanion, {
					focusMode: this._selectedFocus,
					previousMode: this.effectiveFocusMode,
					focusChanged: this._focusSelectionChanged,
					implementationApproved,
					explicitCompanion: this._explicitArcCompanion,
				});
		const orientation = this._responseCompanionOverride ?? decision.orientation;
		const arcId =
			!this._focusSelectionChanged &&
			decision.preservedContinuity &&
			previous.arcId
				? previous.arcId
				: randomUUID();
		this._activeCompanionDecision = Object.freeze({
			...decision,
			orientation,
			effectiveMode: decision.effectiveMode ?? this.effectiveFocusMode,
			decisionId: randomUUID(),
			arcId,
			selection: this._selectedFocus,
			policyVersion: 2,
			source: this._responseCompanionOverride
				? "explicit"
				: (decision.source ?? "continuity"),
			scope: this._responseCompanionOverride
				? "turn"
				: (decision.scope ?? "none"),
		});
		if (
			decision.scope === "arc" &&
			(orientation === "solaris" || orientation === "atoman")
		)
			this._explicitArcCompanion = orientation;
		else this._explicitArcCompanion = undefined;
		this._activeCompanion = orientation;
		this._responseCompanionOverride = undefined;
		this._focusSelectionChanged = false;
		this._pendingRoutingInput = authored;
		if (!preserved)
			this.sessionManager.appendCustomEntry(TURN_ROUTING_ENTRY, {
				decision: this._activeCompanionDecision,
				selection: this._selectedFocus,
				explicitCompanion: this._explicitArcCompanion,
				baseSystemPromptSha256: createHash("sha256")
					.update(this._baseSystemPrompt)
					.digest("hex"),
				loadedContextFiles: this._resourceLoader
					.getAgentsFiles()
					.agentsFiles.map((file) => ({
						path: file.path,
						sha256: createHash("sha256").update(file.content).digest("hex"),
					})),
			});
	}

	private async _prepareRoutingPrompt(
		text: string,
		images?: ImageContent[],
	): Promise<AgentMessage[]> {
		const base = this._appendRuntimeContextToSystemPrompt(
			this._baseSystemPrompt,
		);
		const result = await this._extensionRunner?.emitBeforeAgentStart(
			text,
			images,
			base,
		);
		this.agent.state.systemPrompt = result?.systemPrompt
			? this._appendRuntimeContextToSystemPrompt(result.systemPrompt)
			: base;
		return (result?.messages ?? []).map((msg) => ({
			role: "custom" as const,
			customType: msg.customType,
			content: msg.content,
			display: msg.display,
			details: msg.details,
			timestamp: Date.now(),
		}));
	}

	private _applyActiveCompanion(message: Message): void {
		if (message.role !== "assistant") {
			return;
		}

		// Always stamp the turn's companion so the TUI never re-scores streaming
		// prose for chrome: the same decision hardening and task memory read.
		message.companion = this.turnCompanion.orientation;
		message.companionDecisionId = this.turnCompanion.decisionId;
	}

	private _updateWorkingStateFromToolExecution(event: AgentEvent): void {
		if (event.type === "tool_execution_start") {
			this._toolExecutionInputs.set(event.toolCallId, {
				toolName: event.toolName,
				args: event.args as Record<string, unknown>,
			});
			return;
		}

		if (event.type !== "tool_execution_end") {
			return;
		}

		const input = this._toolExecutionInputs.get(event.toolCallId);
		this._toolExecutionInputs.delete(event.toolCallId);
		if (!input) {
			return;
		}
		this._completedTurnToolExecutions.push({
			toolCallId: event.toolCallId,
			toolName: input.toolName,
			args: input.args,
			isError: event.isError,
		});
		if (event.isError) {
			return;
		}

		if (input.toolName === "read") {
			this._workingState = noteReadActivity(
				this._workingState,
				input.args as { path?: string; offset?: number; limit?: number },
			);
			return;
		}
		if (input.toolName === "edit") {
			this._workingState = noteEditActivity(
				this._workingState,
				input.args as {
					path?: string;
					edits?: Array<{ oldText: string; newText: string }>;
				},
			);
			return;
		}
		if (input.toolName === "write") {
			this._workingState = noteWriteActivity(
				this._workingState,
				input.args as { path?: string },
			);
			return;
		}
		if (input.toolName === "bash") {
			const text = this._extractToolResultText(
				event.result as { content?: Array<{ type: string; text?: string }> },
			);
			const details = event.result?.details as
				| { fullOutputPath?: string }
				| undefined;
			this._workingState = noteBashActivity(
				this._workingState,
				input.args as { command?: string },
				{
					text,
					fullOutputPath: details?.fullOutputPath,
					isError: false,
				},
			);
			return;
		}
		if (looksLikeResearchSearch(input.toolName)) {
			const text = this._extractToolResultText(
				event.result as { content?: Array<{ type: string; text?: string }> },
			);
			const query =
				typeof input.args.query === "string" ? input.args.query : undefined;
			this._workingState = noteMcpActivity(
				this._workingState,
				{ toolName: input.toolName, query },
				{
					text,
					isError: false,
				},
			);
		}
	}

	// Track last assistant message for auto-compaction check
	private _lastAssistantMessage: AssistantMessage | undefined = undefined;
	/** Run-scoped latest reasoning, propagated onto tool-batch messages so the
	 *  trace aperture survives compaction. Reset at each user turn. */
	private _runTraceThinking: string | undefined = undefined;

	/** Internal handler for agent events - shared by subscribe and reconnect */
	private _handleAgentEvent = (event: AgentEvent): void => {
		// Create retry promise synchronously before queueing async processing.
		// Agent.emit() calls this handler synchronously, and prompt() calls waitForRetry()
		// as soon as agent.prompt() resolves. If _retryPromise is created only inside
		// _processAgentEvent, slow earlier queued events can delay agent_end processing
		// and waitForRetry() can miss the in-flight retry.
		this._createRetryPromiseForAgentEnd(event);

		this._agentEventQueue = this._agentEventQueue.then(
			() => this._processAgentEvent(event),
			() => this._processAgentEvent(event),
		);

		// Keep queue alive if an event handler fails
		this._agentEventQueue.catch(() => {});
	};

	private _createRetryPromiseForAgentEnd(event: AgentEvent): void {
		if (event.type !== "agent_end" || this._retryPromise) {
			return;
		}

		const settings = this.settingsManager.getRetrySettings();
		if (!settings.enabled) {
			return;
		}

		const lastAssistant = this._findLastAssistantInMessages(event.messages);
		if (!lastAssistant || !this._isRetryableError(lastAssistant)) {
			return;
		}

		this._retryPromise = new Promise((resolve) => {
			this._retryResolve = resolve;
		});
	}

	private _findLastAssistantInMessages(
		messages: AgentMessage[],
	): AssistantMessage | undefined {
		for (let i = messages.length - 1; i >= 0; i--) {
			const message = messages[i];
			if (message.role === "assistant") {
				return message as AssistantMessage;
			}
		}
		return undefined;
	}

	private async _processAgentEvent(event: AgentEvent): Promise<void> {
		this._updateWorkingStateFromToolExecution(event);

		if (event.type === "tool_execution_end") {
			const text = this._extractToolResultText(
				event.result as { content?: Array<{ type: string; text?: string }> },
			);
			if (
				text &&
				Buffer.byteLength(text, "utf-8") >= LARGE_TOOL_RESULT_YIELD_BYTES
			) {
				await yieldToEventLoop();
			}
		}

		// New or finalized messages change the context estimate; drop the cached
		// value so the next getContextUsage() recomputes immediately.
		if (
			event.type === "message_start" ||
			event.type === "message_end" ||
			event.type === "agent_end"
		) {
			this._invalidateContextUsageCache();
		}

		if (
			event.type === "message_start" ||
			event.type === "message_update" ||
			event.type === "message_end"
		) {
			// Route companion only from user turns. Assistant stream updates must not
			// re-score (and must not clear) the turn pole mid-reply.
			if (event.message.role === "user") {
				this._refreshActiveCompanionFromUserMessage(event.message as Message);
			}
			this._applyActiveCompanion(event.message as Message);
		}

		// When a user message starts, check if it's from either queue and remove it BEFORE emitting
		// This ensures the UI sees the updated queue state
		if (event.type === "message_start" && event.message.role === "user") {
			this._overflowRecoveryAttempted = false;
			// New user turn — reset run-scoped reasoning so a later tool batch does
			// not inherit the previous turn's aperture.
			this._runTraceThinking = undefined;
			const messageText = this._getUserMessageText(event.message);
			if (messageText) {
				this._workingState = noteUserPrompt(this._workingState, messageText);
				// Check steering queue first
				const steeringIndex = this._steeringMessages.indexOf(messageText);
				if (steeringIndex !== -1) {
					this._steeringMessages.splice(steeringIndex, 1);
					this._emitQueueUpdate();
				} else {
					// Check follow-up queue
					const followUpIndex = this._followUpMessages.indexOf(messageText);
					if (followUpIndex !== -1) {
						this._followUpMessages.splice(followUpIndex, 1);
						this._emitQueueUpdate();
					}
				}
			}
		}

		// Emit to extensions first
		await this._emitExtensionEvent(event);

		// Notify all listeners
		this._emit(event);

		// Handle session persistence
		if (event.type === "message_end") {
			// Check if this is a custom message from extensions
			if (event.message.role === "custom") {
				this._runtimeClaimStore.consumeMessage(event.message);
				// Persist as CustomMessageEntry
				this.sessionManager.appendCustomMessageEntry(
					event.message.customType,
					event.message.content,
					event.message.display,
					event.message.details,
				);
			} else if (
				event.message.role === "user" ||
				event.message.role === "assistant" ||
				event.message.role === "toolResult"
			) {
				// Stamp the run's reasoning onto a thinking-less tool batch BEFORE
				// persisting, so the trace aperture can be rebuilt after compaction
				// summarizes the thinking-bearing message away.
				if (event.message.role === "assistant") {
					const assistantMessage = event.message as AssistantMessage;
					const { runThinking, stamp } = deriveRunTraceAperture(
						assistantMessage,
						this._runTraceThinking,
					);
					this._runTraceThinking = runThinking;
					if (stamp && !assistantMessage.traceAperture) {
						assistantMessage.traceAperture = stamp;
					}
				}
				// Regular LLM message - persist as SessionMessageEntry
				this.sessionManager.appendMessage(event.message);
			}
			// Other message types (bashExecution, compactionSummary, branchSummary) are persisted elsewhere

			// Track assistant message for auto-compaction (checked on agent_end)
			if (event.message.role === "assistant") {
				this._lastAssistantMessage = event.message;

				const assistantMsg = event.message as AssistantMessage;
				if (assistantMsg.stopReason === "error" && assistantMsg.errorMessage) {
					this._workingState = noteAssistantError(
						this._workingState,
						assistantMsg.errorMessage,
					);
				}
				const assistantText = assistantMsg.content
					.filter((content): content is TextContent => content.type === "text")
					.map((content) => content.text)
					.join("\n");
				if (assistantText) {
					this._workingState = noteAssistantOutput(
						this._workingState,
						assistantText,
					);
				}
				if (assistantMsg.stopReason !== "error") {
					this._overflowRecoveryAttempted = false;
				}

				// Reset retry counter immediately on successful assistant response
				// This prevents accumulation across multiple LLM calls within a turn
				if (assistantMsg.stopReason !== "error" && this._retryAttempt > 0) {
					this._emit({
						type: "auto_retry_end",
						success: true,
						attempt: this._retryAttempt,
					});
					this._retryAttempt = 0;
				}
			}
		}

		if (event.type === "turn_end") {
			this._captureReviewableArtifactsForTurn();
		}

		// Check auto-retry and auto-compaction after agent completes.
		// A red-pressure circuit break uses willRetry=true so the interrupted
		// multi-tool run resumes from the compacted context.
		if (event.type === "agent_end") {
			const continuationPending =
				event.stopReason === "context-pressure" ||
				this._autoCompactionContinuationPending;
			this._autoCompactionContinuationPending = false;
			const msg = this._lastAssistantMessage;
			this._lastAssistantMessage = undefined;

			if (msg) {
				// Check for retryable errors first (overloaded, rate limit, server errors)
				if (this._isRetryableError(msg)) {
					const didRetry = await this._handleRetryableError(msg);
					if (didRetry) return; // Retry was initiated, don't proceed to compaction
				}
			}

			this._resolveRetry();
			if (continuationPending) {
				await this._runAutoCompaction("threshold", true);
			} else if (
				this._skipPostRunAutoCompactionOnce &&
				msg &&
				!isContextOverflow(msg, this.model?.contextWindow ?? 0)
			) {
				this._skipPostRunAutoCompactionOnce = false;
			} else {
				this._skipPostRunAutoCompactionOnce = false;
				if (msg) await this._checkCompaction(msg);
			}
		}
	}

	/** Resolve the pending retry promise */
	private _resolveRetry(): void {
		if (this._retryResolve) {
			this._retryResolve();
			this._retryResolve = undefined;
			this._retryPromise = undefined;
		}
	}

	/** Extract text content from a message */
	private _getUserMessageText(message: Message): string {
		if (message.role !== "user") return "";
		const content = message.content;
		if (typeof content === "string") return content;
		const textBlocks = content.filter((c) => c.type === "text");
		return textBlocks.map((c) => (c as TextContent).text).join("");
	}

	/** Find the last assistant message in agent state (including aborted ones) */
	private _findLastAssistantMessage(): AssistantMessage | undefined {
		const messages = this.agent.state.messages;
		for (let i = messages.length - 1; i >= 0; i--) {
			const msg = messages[i];
			if (msg.role === "assistant") {
				return msg as AssistantMessage;
			}
		}
		return undefined;
	}

	/** Emit extension events based on agent events */
	private async _emitExtensionEvent(event: AgentEvent): Promise<void> {
		if (!this._extensionRunner) return;

		if (event.type === "agent_start") {
			this._turnIndex = 0;
			await this._extensionRunner.emit({ type: "agent_start" });
		} else if (event.type === "agent_end") {
			await this._extensionRunner.emit({
				type: "agent_end",
				messages: event.messages,
			});
		} else if (event.type === "turn_start") {
			const extensionEvent: TurnStartEvent = {
				type: "turn_start",
				turnIndex: this._turnIndex,
				timestamp: Date.now(),
			};
			await this._extensionRunner.emit(extensionEvent);
		} else if (event.type === "turn_end") {
			const extensionEvent: TurnEndEvent = {
				type: "turn_end",
				turnIndex: this._turnIndex,
				message: event.message,
				toolResults: event.toolResults,
			};
			await this._extensionRunner.emit(extensionEvent);
			this._turnIndex++;
		} else if (event.type === "message_start") {
			const extensionEvent: MessageStartEvent = {
				type: "message_start",
				message: event.message,
			};
			await this._extensionRunner.emit(extensionEvent);
		} else if (event.type === "message_update") {
			const extensionEvent: MessageUpdateEvent = {
				type: "message_update",
				message: event.message,
				assistantMessageEvent: event.assistantMessageEvent,
			};
			await this._extensionRunner.emit(extensionEvent);
		} else if (event.type === "message_end") {
			const extensionEvent: MessageEndEvent = {
				type: "message_end",
				message: event.message,
			};
			await this._extensionRunner.emit(extensionEvent);
		} else if (event.type === "tool_execution_start") {
			const extensionEvent: ToolExecutionStartEvent = {
				type: "tool_execution_start",
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				args: event.args,
			};
			await this._extensionRunner.emit(extensionEvent);
		} else if (event.type === "tool_execution_update") {
			const extensionEvent: ToolExecutionUpdateEvent = {
				type: "tool_execution_update",
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				args: event.args,
				partialResult: event.partialResult,
			};
			await this._extensionRunner.emit(extensionEvent);
		} else if (event.type === "tool_execution_end") {
			const extensionEvent: ToolExecutionEndEvent = {
				type: "tool_execution_end",
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				result: event.result,
				isError: event.isError,
			};
			await this._extensionRunner.emit(extensionEvent);
		}
	}

	/**
	 * Subscribe to agent events.
	 * Session persistence is handled internally (saves messages on message_end).
	 * Multiple listeners can be added. Returns unsubscribe function for this listener.
	 */
	subscribe(listener: AgentSessionEventListener): () => void {
		this._eventListeners.push(listener);

		// Return unsubscribe function for this specific listener
		return () => {
			const index = this._eventListeners.indexOf(listener);
			if (index !== -1) {
				this._eventListeners.splice(index, 1);
			}
		};
	}

	/**
	 * Temporarily disconnect from agent events.
	 * User listeners are preserved and will receive events again after resubscribe().
	 * Used internally during operations that need to pause event processing.
	 */
	private _disconnectFromAgent(): void {
		if (this._unsubscribeAgent) {
			this._unsubscribeAgent();
			this._unsubscribeAgent = undefined;
		}
	}

	/**
	 * Reconnect to agent events after _disconnectFromAgent().
	 * Preserves all existing listeners.
	 */
	private _reconnectToAgent(): void {
		if (this._unsubscribeAgent) return; // Already connected
		this._unsubscribeAgent = this.agent.subscribe(this._handleAgentEvent);
	}

	/**
	 * Remove all listeners and disconnect from agent.
	 * Call this when completely done with the session.
	 */
	dispose(): void {
		this._disposed = true;
		this._continuationAbortController?.abort();
		this._continuationAbortController = undefined;
		this._disconnectFromAgent();
		if (
			this.agent.shouldStopBeforeTurn === this._installedAutoCompactionTurnGuard
		) {
			this.agent.shouldStopBeforeTurn = this._previousShouldStopBeforeTurn;
		}
		this._installedAutoCompactionTurnGuard = undefined;
		if (this.agent.prepareModelRequest === this._installedPrepareModelRequest)
			this.agent.prepareModelRequest = this._previousPrepareModelRequest;
		this._eventListeners = [];
	}

	// =========================================================================
	// Read-only State Access
	// =========================================================================

	/** Full agent state */
	get state(): AgentState {
		return this.agent.state;
	}

	/** Current model (may be undefined if not yet selected) */
	get model(): Model<any> | undefined {
		return this.agent.state.model;
	}

	/** Current thinking level */
	get thinkingLevel(): ThinkingLevel {
		return this.agent.state.thinkingLevel;
	}

	/** Whether the agent is running or owns the next run through a continuation reservation. */
	get isStreaming(): boolean {
		return this.agent.state.isStreaming || this.agent.hasPendingContinuation;
	}

	/** Current effective system prompt (includes any per-turn extension modifications) */
	get systemPrompt(): string {
		return this.agent.state.systemPrompt;
	}

	getWorkingState(): WorkingState {
		return cloneWorkingState(this._workingState);
	}

	getRuntimeClaims(): RuntimeClaimState[] {
		return this._runtimeClaimStore.values().map((claim) => ({
			...claim,
			obligations: [...claim.obligations],
			obligationResults: claim.obligationResults.map((result) => ({
				...result,
			})),
			blockedBy: [...claim.blockedBy],
			unresolvedBy: [...claim.unresolvedBy],
		}));
	}

	getWorkingStatePromptSection(): string {
		return formatWorkingStateForSystemPrompt(
			this._workingState,
			undefined,
			this._runtimeClaimStore.values(),
		);
	}

	async runCruciblePass(task: string): Promise<CrucibleResult> {
		const normalizedTask = task.trim();
		if (!normalizedTask) {
			return {
				success: false,
				error: "Crucible task is required",
				cycles: 0,
			};
		}

		const workingState = cloneWorkingState(this._workingState);
		if (!workingState.goal) {
			workingState.goal = normalizedTask;
		}
		if (!workingState.nextStep) {
			workingState.nextStep = normalizedTask;
		}
		this._workingState = workingState;

		return await this.crucible.runRefinement(
			workingState,
			async ({
				session,
				cycle,
				maxCycles,
				verifierFailure,
				priorChangedFiles,
			}) => {
				const changedFiles = await this._executeCrucibleChangesInSandbox({
					sandboxRoot: session.root,
					task: normalizedTask,
					workingState,
					cycle,
					maxCycles,
					verifierFailure,
					priorChangedFiles,
				});
				return { changedFiles };
			},
			[{ command: "npm", args: ["run", "check"] }],
		);
	}

	private async _executeCrucibleChangesInSandbox(input: {
		sandboxRoot: string;
		task: string;
		workingState: WorkingState;
		cycle: number;
		maxCycles: number;
		verifierFailure?: CrucibleVerifierFailure;
		priorChangedFiles: string[];
	}): Promise<string[]> {
		if (!this.model) {
			throw new Error("Crucible sandbox execution requires an active model.");
		}

		const childSettings = SettingsManager.inMemory({
			retry: { enabled: false },
			compaction: { enabled: false },
		});
		const childResourceLoader = this._createCrucibleResourceLoader();
		const childSessionManager = SessionManager.inMemory();
		const childAgent = new Agent({
			getApiKey: async () => {
				const auth = await this._getRequiredRequestAuth(this.model!);
				return auth.apiKey;
			},
			initialState: {
				model: this.model,
				thinkingLevel: this.thinkingLevel,
				systemPrompt: this.systemPrompt,
				tools: [],
			},
		});
		const childSandboxManager = new SandboxManager(this._cwd);
		const childSession = new AgentSession({
			agent: childAgent,
			sessionManager: childSessionManager,
			settingsManager: childSettings,
			cwd: input.sandboxRoot,
			modelRegistry: this._modelRegistry,
			resourceLoader: childResourceLoader,
		});

		try {
			this.crucible.emitRuntimeEvent({
				type: "note",
				level: "info",
				message: `Cycle ${input.cycle}: applying sandbox-local implementation changes.`,
			});
			const beforeSnapshot = this._snapshotCrucibleSandbox(input.sandboxRoot);
			const implementationPrompt = this._buildCrucibleSandboxPrompt(input);
			await childSession.prompt(implementationPrompt, {
				expandPromptTemplates: false,
				source: "extension",
			});

			const afterSnapshot = this._snapshotCrucibleSandbox(input.sandboxRoot);
			const changedFiles = this._diffCrucibleSandboxSnapshots(
				beforeSnapshot,
				afterSnapshot,
			);
			if (changedFiles.length === 0) {
				this.crucible.emitRuntimeEvent({
					type: "note",
					level: "error",
					message:
						"No sandbox file changes were detected after the implementation pass. The model likely analyzed, answered, or targeted the wrong path instead of patching files.",
				});
				throw new Error(this._buildCrucibleNoChangesError(input));
			}
			this.crucible.emitRuntimeEvent({
				type: "note",
				level: "info",
				message: `Sandbox changes captured in ${changedFiles.length} file${changedFiles.length === 1 ? "" : "s"}.`,
			});

			const nestedSandboxOptions =
				this._buildNestedCrucibleSandboxOptions(changedFiles);
			const nestedSession =
				await childSandboxManager.createSession(nestedSandboxOptions);
			this.crucible.emitRuntimeEvent({
				type: "note",
				level: "info",
				message: `Created nested verification sandbox ${nestedSession.id}.`,
			});
			try {
				this.crucible.emitRuntimeEvent({
					type: "command_started",
					phase: "VERIFY",
					command: "npm",
					args: ["run", "check"],
					cwd: nestedSession.root,
				});
				const verificationReport = await childSandboxManager.runInSandbox(
					nestedSession,
					"npm",
					["run", "check"],
					{
						onStdout: (chunk) => {
							this.crucible.emitRuntimeEvent({
								type: "output",
								stream: "stdout",
								text: chunk,
							});
						},
						onStderr: (chunk) => {
							this.crucible.emitRuntimeEvent({
								type: "output",
								stream: "stderr",
								text: chunk,
							});
						},
					},
				);
				if (!verificationReport.success) {
					throw new Error(
						`Crucible sandbox-local verification failed before promotion.\n${(verificationReport.stderr || verificationReport.stdout).trim()}`,
					);
				}
				this.crucible.emitRuntimeEvent({
					type: "note",
					level: "info",
					message: "Nested sandbox verification passed.",
				});
			} finally {
				await childSandboxManager.cleanupSession(nestedSession);
			}

			return changedFiles;
		} finally {
			childSession.dispose();
		}
	}

	private _buildCrucibleNoChangesError(input: {
		task: string;
		cycle: number;
		maxCycles: number;
		workingState: WorkingState;
	}): string {
		const activeFiles = input.workingState.activeFiles
			.map((file) => file.path)
			.filter((path) => path.trim().length > 0)
			.slice(0, 5);
		const activeFileText =
			activeFiles.length > 0
				? activeFiles.join(", ")
				: "none captured in working state";
		return [
			"Crucible sandbox execution produced no file changes.",
			`Cycle: ${input.cycle}/${input.maxCycles}`,
			`Task: ${input.task}`,
			`Active files: ${activeFileText}`,
			"Likely causes: the model analyzed instead of editing, the task did not require a patch, or the edit targeted the wrong path.",
			"Next move: re-run /crucible with an implementation-specific task or inspect the sandbox pass output to see why no files were touched.",
		].join("\n");
	}

	private _buildNestedCrucibleSandboxOptions(
		changedFiles: string[],
	): CreateSandboxSessionOptions {
		const includePaths = new Set<string>([
			"package.json",
			"package-lock.json",
			"tsconfig.json",
			"tsconfig.base.json",
			"biome.json",
			"node_modules",
			"packages",
			"scripts",
		]);

		for (const filePath of changedFiles) {
			includePaths.add(filePath);
			const segments = filePath.split("/");
			for (let i = 1; i < segments.length; i++) {
				includePaths.add(segments.slice(0, i).join("/"));
			}
		}

		return {
			files: changedFiles,
			includePaths: Array.from(includePaths),
			excludePaths: [".git", "dist", "coverage", ".twin-sparrow/sandbox"],
		};
	}

	private _createCrucibleResourceLoader(): ResourceLoader {
		return {
			getExtensions: () => ({
				extensions: [],
				errors: [],
				runtime: {
					flagValues: new Map(),
					pendingProviderRegistrations: [],
					registerProvider: () => {},
					unregisterProvider: () => {},
					sendMessage: () => {},
					sendUserMessage: () => {},
					appendEntry: () => {},
					setSessionName: () => {},
					getSessionName: () => undefined,
					setLabel: () => {},
					getActiveTools: () => [],
					getAllTools: () => [],
					setActiveTools: () => {},
					refreshTools: () => {},
					getCommands: () => [],
					setModel: async () => false,
					getThinkingLevel: () => "off",
					setThinkingLevel: () => {},
				},
			}),
			getSkills: () => ({ skills: [], diagnostics: [] }),
			getPrompts: () => ({ prompts: [], diagnostics: [] }),
			getThemes: () => ({ themes: [], diagnostics: [] }),
			getAgentsFiles: () => ({ agentsFiles: [] }),
			getSystemPrompt: () => undefined,
			getAppendSystemPrompt: () => [],
			extendResources: () => {},
			reload: async () => {},
		};
	}

	private _buildCrucibleSandboxPrompt(input: {
		sandboxRoot: string;
		task: string;
		workingState: WorkingState;
		cycle: number;
		maxCycles: number;
		verifierFailure?: CrucibleVerifierFailure;
		priorChangedFiles: string[];
	}): string {
		const activeFiles = input.workingState.activeFiles
			.map((file) => file.path)
			.filter(Boolean);
		const fileSection =
			activeFiles.length > 0
				? activeFiles.map((file) => `- ${file}`).join("\n")
				: "- (no active files were provided)";
		const factSection =
			input.workingState.establishedFacts.length > 0
				? input.workingState.establishedFacts
						.map((fact) => `- ${fact}`)
						.join("\n")
				: "- (none)";
		const pendingSection =
			input.workingState.pendingActions.length > 0
				? input.workingState.pendingActions
						.map((action) => `- ${action}`)
						.join("\n")
				: "- (none)";
		const verifierFailureSection = this._formatCrucibleVerifierFailure(
			input.verifierFailure,
		);
		const changedFileSummarySection = this._formatCrucibleChangedFileSummary(
			input.sandboxRoot,
			input.priorChangedFiles,
		);

		return [
			`You are executing a Crucible implementation pass inside an isolated sandbox at ${input.sandboxRoot}.`,
			`Cycle ${input.cycle} of ${input.maxCycles}.`,
			"",
			"Non-negotiable constraints:",
			"- Make changes only inside the current sandbox cwd.",
			"- Do not use /auto-skill or any slash commands.",
			"- Use the available tools directly.",
			"- Prefer targeted edits over rewrites when practical.",
			"- End only after you have attempted the implementation.",
			"",
			`Task: ${input.task}`,
			"",
			"Active files:",
			fileSection,
			"",
			"Established facts:",
			factSection,
			"",
			"Pending actions:",
			pendingSection,
			"",
			"Verifier feedback:",
			verifierFailureSection,
			"",
			"Prior changed-file summary:",
			changedFileSummarySection,
		].join("\n");
	}

	private _formatCrucibleChangedFileSummary(
		sandboxRoot: string,
		changedFiles: string[],
	): string {
		if (changedFiles.length === 0) {
			return "- No prior changed files were captured for this refinement loop.";
		}

		const sections: string[] = [];
		for (const filePath of changedFiles.slice(0, 5)) {
			const sandboxPath = join(sandboxRoot, filePath);
			const projectPath = join(this._cwd, filePath);
			const sandboxExists =
				existsSync(sandboxPath) && statSync(sandboxPath).isFile();
			const projectExists =
				existsSync(projectPath) && statSync(projectPath).isFile();
			const sandboxContent = sandboxExists
				? readFileSync(sandboxPath, "utf8")
				: "";
			const projectContent = projectExists
				? readFileSync(projectPath, "utf8")
				: "";
			const summary = this._summarizeCrucibleFileDelta(
				filePath,
				projectContent,
				sandboxContent,
				{
					projectExists,
					sandboxExists,
				},
			);
			sections.push(summary);
		}

		if (changedFiles.length > 5) {
			sections.push(`- ... and ${changedFiles.length - 5} more changed files.`);
		}

		return sections.join("\n");
	}

	private _summarizeCrucibleFileDelta(
		filePath: string,
		beforeContent: string,
		afterContent: string,
		options: { projectExists: boolean; sandboxExists: boolean },
	): string {
		const beforeLines = beforeContent.split("\n");
		const afterLines = afterContent.split("\n");
		const status =
			!options.projectExists && options.sandboxExists
				? "new file"
				: options.projectExists && !options.sandboxExists
					? "deleted file"
					: "modified file";
		const addedLines = this._collectCrucibleLineDelta(
			afterLines,
			beforeLines,
		).slice(0, 8);
		const removedLines = this._collectCrucibleLineDelta(
			beforeLines,
			afterLines,
		).slice(0, 8);
		const touchedSymbols = this._detectCrucibleTouchedSymbols([
			...addedLines,
			...removedLines,
		]).slice(0, 6);

		const sections = [`- ${filePath} (${status})`];
		sections.push(
			`  - added lines: ${addedLines.length > 0 ? addedLines.map((line) => `\`${line}\``).join(", ") : "(none captured)"}`,
		);
		sections.push(
			`  - removed lines: ${removedLines.length > 0 ? removedLines.map((line) => `\`${line}\``).join(", ") : "(none captured)"}`,
		);
		sections.push(
			`  - touched symbols/headings: ${touchedSymbols.length > 0 ? touchedSymbols.map((symbol) => `\`${symbol}\``).join(", ") : "(none detected)"}`,
		);
		sections.push(
			`  - diff summary: ${this._describeCrucibleDiffSummary(status, addedLines.length, removedLines.length, touchedSymbols)}`,
		);
		sections.push(
			`  - likely impact: ${this._describeCrucibleFileImpact(status, touchedSymbols)}`,
		);
		return sections.join("\n");
	}

	private _collectCrucibleLineDelta(
		sourceLines: string[],
		otherLines: string[],
	): string[] {
		const counts = new Map<string, number>();
		for (const line of otherLines) {
			counts.set(line, (counts.get(line) ?? 0) + 1);
		}

		const delta: string[] = [];
		for (const rawLine of sourceLines) {
			const line = rawLine.trim();
			if (!line) {
				continue;
			}
			const currentCount = counts.get(rawLine) ?? 0;
			if (currentCount > 0) {
				counts.set(rawLine, currentCount - 1);
				continue;
			}
			delta.push(line.length > 120 ? `${line.slice(0, 117)}...` : line);
		}
		return delta;
	}

	private _detectCrucibleTouchedSymbols(lines: string[]): string[] {
		const symbols = new Set<string>();
		for (const line of lines) {
			const exportMatch = line.match(
				/export\s+(?:async\s+)?(?:function|class|const|let|var|type|interface)\s+([A-Za-z0-9_]+)/,
			);
			const declMatch = line.match(
				/(?:async\s+)?(?:function|class|interface|type)\s+([A-Za-z0-9_]+)/,
			);
			const headingMatch = line.match(/^(#+)\s+(.+)/);
			if (exportMatch) {
				symbols.add(exportMatch[1]);
				continue;
			}
			if (declMatch) {
				symbols.add(declMatch[1]);
				continue;
			}
			if (headingMatch) {
				symbols.add(headingMatch[2].trim());
			}
		}
		return Array.from(symbols);
	}

	private _formatCrucibleVerifierFailure(
		verifierFailure: CrucibleVerifierFailure | undefined,
	): string {
		if (!verifierFailure) {
			return "- No prior verifier failure for this refinement loop.";
		}

		const command = [
			verifierFailure.probe.command,
			...verifierFailure.probe.args,
		]
			.join(" ")
			.trim();
		const errorTrace = (
			verifierFailure.report.stderr || verifierFailure.report.stdout
		).trim();
		const traceLines = errorTrace
			? errorTrace.split("\n").slice(0, 20)
			: ["(no verifier output captured)"];
		const truncatedTrace = traceLines.join("\n");
		const wasTruncated = errorTrace.split("\n").length > traceLines.length;
		const likelyFocus = this._describeCrucibleFailureFocus(
			verifierFailure.classification,
		);

		return [
			`- Previous cycle: ${verifierFailure.cycle} of ${verifierFailure.maxCycles}`,
			`- Failing verifier command: ${command}`,
			`- Failure classification: ${verifierFailure.classification}`,
			`- Likely next focus: ${likelyFocus}`,
			`- Exit code: ${verifierFailure.report.code}`,
			"- Failure trace:",
			"```",
			`${truncatedTrace}${wasTruncated ? "\n..." : ""}`,
			"```",
			"- Use this verifier feedback to revise the next implementation pass.",
		].join("\n");
	}

	private _describeCrucibleFailureFocus(
		classification: CrucibleVerifierFailure["classification"],
	): string {
		switch (classification) {
			case "typecheck":
				return "inspect type mismatches, missing imports, and any changed signatures";
			case "lint":
				return "check style violations, unsafe patterns, and formatting drift in changed files";
			case "test":
				return "reproduce the failing test path and align the edited code with the expected behavior";
			case "build":
				return "trace the build pipeline for broken entry points, syntax errors, or unresolved outputs";
			case "missing-dependency":
				return "confirm the sandbox has the expected scripts, packages, and generated artifacts";
			case "module-resolution":
				return "verify relative paths, package exports, and any renamed or moved modules";
			default:
				return "re-read the failing output, compare it with the changed files, and adjust the smallest likely cause";
		}
	}

	private _describeCrucibleDiffSummary(
		status: "new file" | "deleted file" | "modified file",
		addedCount: number,
		removedCount: number,
		touchedSymbols: string[],
	): string {
		const symbolSummary =
			touchedSymbols.length > 0
				? touchedSymbols.slice(0, 3).join(", ")
				: "no obvious symbol delta";
		if (status === "new file") {
			return `+${addedCount} / -${removedCount} lines across ${symbolSummary}`;
		}
		if (status === "deleted file") {
			return `removed ${removedCount} lines from ${symbolSummary}`;
		}
		return `+${addedCount} / -${removedCount} lines around ${symbolSummary}`;
	}

	private _describeCrucibleFileImpact(
		status: "new file" | "deleted file" | "modified file",
		touchedSymbols: string[],
	): string {
		const symbolSummary =
			touchedSymbols.length > 0
				? touchedSymbols.slice(0, 3).join(", ")
				: "no obvious symbol delta";
		switch (status) {
			case "new file":
				return `new surface area around ${symbolSummary}`;
			case "deleted file":
				return `removed surface area around ${symbolSummary}`;
			case "modified file":
				return `changed logic around ${symbolSummary}`;
		}
	}

	private _snapshotCrucibleSandbox(root: string): Map<string, string> {
		const snapshot = new Map<string, string>();
		const visit = (dir: string): void => {
			for (const entry of readdirSync(dir, { withFileTypes: true })) {
				const fullPath = join(dir, entry.name);
				if (entry.isDirectory()) {
					visit(fullPath);
					continue;
				}
				if (!entry.isFile()) {
					continue;
				}
				const relativePath = relative(root, fullPath);
				snapshot.set(relativePath, readFileSync(fullPath, "utf8"));
			}
		};

		if (existsSync(root) && statSync(root).isDirectory()) {
			visit(root);
		}
		return snapshot;
	}

	private _diffCrucibleSandboxSnapshots(
		before: Map<string, string>,
		after: Map<string, string>,
	): string[] {
		const changed = new Set<string>();
		for (const [filePath, content] of after.entries()) {
			if (!before.has(filePath) || before.get(filePath) !== content) {
				changed.add(filePath);
			}
		}
		for (const filePath of before.keys()) {
			if (!after.has(filePath)) {
				changed.add(filePath);
			}
		}
		return Array.from(changed).sort();
	}

	/** Current retry attempt (0 if not retrying) */
	get retryAttempt(): number {
		return this._retryAttempt;
	}

	/**
	 * Get the names of currently active tools.
	 * Returns the names of tools currently set on the agent.
	 */
	getActiveToolNames(): string[] {
		return this.agent.state.tools.map((t) => t.name);
	}

	/**
	 * Get all configured tools with name, description, parameter schema, and source metadata.
	 */
	getAllTools(): ToolInfo[] {
		return Array.from(this._toolDefinitions.values()).map(
			({ definition, sourceInfo }) => ({
				name: definition.name,
				description: definition.description,
				parameters: definition.parameters,
				sourceInfo,
			}),
		);
	}

	getToolDefinition(name: string): ToolDefinition | undefined {
		return this._toolDefinitions.get(name)?.definition;
	}

	/**
	 * Set active tools by name.
	 * Only tools in the registry can be enabled. Unknown tool names are ignored.
	 * Also rebuilds the system prompt to reflect the new tool set.
	 * Changes take effect on the next agent turn.
	 */
	setActiveToolsByName(toolNames: string[]): void {
		const tools: AgentTool[] = [];
		const validToolNames: string[] = [];
		for (const name of toolNames) {
			const tool = this._toolRegistry.get(name);
			if (tool) {
				tools.push(tool);
				validToolNames.push(name);
			}
		}
		this.agent.state.tools = tools;

		// Rebuild base system prompt with new tool set
		this._baseSystemPrompt = this._rebuildSystemPrompt(validToolNames);
		this.agent.state.systemPrompt = this._baseSystemPrompt;
	}

	/** Whether compaction or branch summarization is currently running */
	get isCompacting(): boolean {
		return (
			this._autoCompactionAbortController !== undefined ||
			this._compactionAbortController !== undefined ||
			this._branchSummaryAbortController !== undefined
		);
	}

	/** All messages including custom types like BashExecutionMessage */
	get messages(): AgentMessage[] {
		return this.agent.state.messages;
	}

	/** Current steering mode */
	get steeringMode(): "all" | "one-at-a-time" {
		return this.agent.steeringMode;
	}

	/** Current follow-up mode */
	get followUpMode(): "all" | "one-at-a-time" {
		return this.agent.followUpMode;
	}

	/** Current session file path, or undefined if sessions are disabled */
	get sessionFile(): string | undefined {
		return this.sessionManager.getSessionFile();
	}

	/** Current session ID */
	get sessionId(): string {
		return this.sessionManager.getSessionId();
	}

	/** Current session display name, if set */
	get sessionName(): string | undefined {
		return this.sessionManager.getSessionName();
	}

	/** Scoped models for cycling (from --models flag) */
	get scopedModels(): ReadonlyArray<{
		model: Model<any>;
		thinkingLevel?: ThinkingLevel;
	}> {
		return this._scopedModels.map((scoped) => ({
			...scoped,
			model:
				this._modelRegistry.find(scoped.model.provider, scoped.model.id) ??
				scoped.model,
		}));
	}

	/** Update scoped models for cycling */
	setScopedModels(
		scopedModels: Array<{ model: Model<any>; thinkingLevel?: ThinkingLevel }>,
	): void {
		this._scopedModels = scopedModels;
	}

	/** File-based prompt templates */
	get promptTemplates(): ReadonlyArray<PromptTemplate> {
		return this._resourceLoader.getPrompts().prompts;
	}

	private _normalizePromptSnippet(
		text: string | undefined,
	): string | undefined {
		if (!text) return undefined;
		const oneLine = text
			.replace(/[\r\n]+/g, " ")
			.replace(/\s+/g, " ")
			.trim();
		return oneLine.length > 0 ? oneLine : undefined;
	}

	private _normalizePromptGuidelines(
		guidelines: string[] | undefined,
	): string[] {
		if (!guidelines || guidelines.length === 0) {
			return [];
		}

		const unique = new Set<string>();
		for (const guideline of guidelines) {
			const normalized = guideline.trim();
			if (normalized.length > 0) {
				unique.add(normalized);
			}
		}
		return Array.from(unique);
	}

	private _shouldUseLeanLocalPrompt(
		model: Model<Api> | undefined = this.model,
	): boolean {
		if (!model) return false;
		return (
			model.provider === "lm-studio" &&
			model.id.toLowerCase().includes("ornith")
		);
	}

	private _buildLeanLocalSystemPrompt(input: {
		toolNames: readonly string[];
		toolSnippets: Readonly<Record<string, string>>;
		promptGuidelines: readonly string[];
	}): string {
		const visibleTools = input.toolNames.filter(
			(name) => input.toolSnippets[name],
		);
		const toolsList =
			visibleTools.length > 0
				? visibleTools
						.map((name) => `- ${name}: ${input.toolSnippets[name]}`)
						.join("\n")
				: "- read, bash, edit, write are available when enabled by the runtime.";
		const guidelines = Array.from(
			new Set(
				input.promptGuidelines.map((line) => line.trim()).filter(Boolean),
			),
		);
		const guidelineList =
			guidelines.length > 0
				? guidelines.map((line) => `- ${line}`).join("\n")
				: "- Be concise.";
		const date = new Date().toISOString().slice(0, 10);
		const promptCwd = this._cwd.replace(/\\/g, "/");

		return [
			"You are Twin-Sparrow running through a lean local coding-model profile.",
			"Prioritize fast, grounded execution over expansive doctrine replay. Keep answers compact unless Chief asks for depth.",
			"",
			"Available tools:",
			toolsList,
			"",
			"Operating rules:",
			"- Read files before editing them when contents matter.",
			"- Prefer targeted edits over full rewrites.",
			"- Do not commit unless Chief explicitly asks.",
			"- Preserve existing user work and unrelated changes.",
			"- Use strict TypeScript habits: avoid new any types; prefer unknown plus narrowing.",
			"- Run the smallest relevant verification after code changes; use npm run check only when appropriate.",
			"- Do not include browser/sidecar assumptions unless an explicit sidecar/source-grounding packet is present.",
			"- If evidence is missing, say what is missing instead of guessing.",
			"",
			"Tool guidelines:",
			guidelineList,
			"",
			`Current date: ${date}`,
			`Current working directory: ${promptCwd}`,
		].join("\n");
	}

	private _rebuildSystemPrompt(toolNames: string[]): string {
		const validToolNames = toolNames.filter((name) =>
			this._toolRegistry.has(name),
		);
		const toolSnippets: Record<string, string> = {};
		const promptGuidelines: string[] = [];
		for (const name of validToolNames) {
			const snippet = this._toolPromptSnippets.get(name);
			if (snippet) {
				toolSnippets[name] = snippet;
			}

			const toolGuidelines = this._toolPromptGuidelines.get(name);
			if (toolGuidelines) {
				promptGuidelines.push(...toolGuidelines);
			}
		}

		if (this._shouldUseLeanLocalPrompt()) {
			return this._buildLeanLocalSystemPrompt({
				toolNames: validToolNames,
				toolSnippets,
				promptGuidelines,
			});
		}

		const loaderSystemPrompt = this._resourceLoader.getSystemPrompt();
		const loaderAppendSystemPrompt =
			this._resourceLoader.getAppendSystemPrompt();
		const appendSystemPrompt =
			loaderAppendSystemPrompt.length > 0
				? loaderAppendSystemPrompt.join("\n\n")
				: undefined;
		const loadedSkills = this._resourceLoader.getSkills().skills;
		const loadedContextFiles =
			this._resourceLoader.getAgentsFiles().agentsFiles;

		return buildSystemPrompt({
			cwd: this._cwd,
			skills: loadedSkills,
			contextFiles: loadedContextFiles,
			customPrompt: loaderSystemPrompt,
			appendSystemPrompt,
			selectedTools: validToolNames,
			toolSnippets,
			promptGuidelines,
		});
	}

	// =========================================================================
	// Prompting
	// =========================================================================

	/**
	 * Send a prompt to the agent.
	 * - Handles extension commands (registered via pi.registerCommand) immediately, even during streaming
	 * - Expands file-based prompt templates by default
	 * - During streaming, queues via steer() or followUp() based on streamingBehavior option
	 * - Validates model and API key before sending (when not streaming)
	 * @throws Error if streaming and no streamingBehavior specified
	 * @throws Error if no model selected or no API key available (when not streaming)
	 */
	private async _promptCommandFamily<Name extends CommandFamilyName>(
		name: Name,
		input: CommandPromptInputMap[Name],
	): Promise<void> {
		if (this.isStreaming || this._preparingPrompt)
			throw new Error(
				"Response-scoped commands must wait for the active response to finish.",
			);
		const metadata = COMMAND_FAMILY_METADATA[name];
		this._responseCompanionOverride =
			metadata.responseCompanion === "active-or-default"
				? (this._activeCompanion ?? metadata.defaultCompanion)
				: metadata.responseCompanion;
		try {
			await this.prompt(metadata.buildPrompt(input), {
				expandPromptTemplates: false,
				preserveCompanion: true,
			});
		} finally {
			this._responseCompanionOverride = undefined;
		}
	}

	private _buildSidecarContextMessage(
		context: SidecarContext | null = sidecarWatcher.getCurrentContext(),
	): AgentMessage | null {
		if (!context) return null;
		const content = this._formatSidecarContextForPrompt(context);
		if (!content) return null;
		return {
			role: "custom",
			customType: "sidecar-context",
			content,
			display: false,
			timestamp: Date.now(),
		};
	}

	private _formatSidecarContextForPrompt(context: SidecarContext): string {
		const maxTranscriptChars = 16_000;
		const lines = [
			"━━━ SIDECAR BROWSER CONTEXT ━━━",
			"This context is from the active iTerm browser sidecar. Use it only if the user refers to the current page, video, article, browser, sidecar, or watched/read content. Do not let it distract from unrelated implementation tasks.",
			`Type: ${context.type}`,
			`Title: ${context.title || "(untitled)"}`,
			`URL: ${context.url}`,
		];
		if (context.type === "youtube") {
			lines.push(`YouTube video id: ${context.youtubeVideoId ?? "unknown"}`);
			if (context.transcript) {
				const transcript =
					context.transcript.length > maxTranscriptChars
						? `${context.transcript.slice(0, maxTranscriptChars)}\n[Transcript truncated to ${maxTranscriptChars} chars]`
						: context.transcript;
				lines.push("Transcript:", transcript);
			} else if (context.error) {
				lines.push(`Transcript status: ${context.error}`);
			} else {
				lines.push("Transcript status: loading or unavailable.");
			}
		}
		lines.push("━━━ END SIDECAR BROWSER CONTEXT ━━━");
		return lines.join("\n");
	}

	async promptTwin(input: {
		mode: TwinCommandMode;
		subject: string;
	}): Promise<void> {
		await this._promptCommandFamily("twin", input);
	}

	async promptBrainstorm(input: { subject: string }): Promise<void> {
		await this._promptCommandFamily("brainstorm", input);
	}

	async promptDecide(input: { subject: string }): Promise<void> {
		await this._promptCommandFamily("decide", input);
	}

	async promptSpec(input: { subject: string }): Promise<void> {
		await this._promptCommandFamily("spec", input);
	}

	async promptHandoff(input: { subject: string }): Promise<void> {
		await this._promptCommandFamily("handoff", input);
	}

	async prompt(text: string, options?: PromptOptions): Promise<void> {
		const expandPromptTemplates = options?.expandPromptTemplates ?? true;
		const preserveCompanion =
			options?.preserveCompanion === true || options?.source === "extension";
		const originalCompanion = this._activeCompanion;
		const originalResponseCompanionOverride = this._responseCompanionOverride;
		const originalDecision = this._activeCompanionDecision;
		const originalExplicit = this._explicitArcCompanion;

		// Handle extension commands first (execute immediately, even during streaming)
		// Extension commands manage their own LLM interaction via pi.sendMessage()
		if (expandPromptTemplates && text.startsWith("/")) {
			const handled = await this._tryExecuteExtensionCommand(text);
			if (handled) {
				// Extension command executed, no prompt to send
				return;
			}
		}

		// Emit input event for extension interception (before skill/template expansion)
		let currentText = text;
		let currentImages = options?.images;
		if (this._extensionRunner?.hasHandlers("input")) {
			const inputResult = await this._extensionRunner.emitInput(
				currentText,
				currentImages,
				options?.source ?? "interactive",
			);
			if (inputResult.action === "handled") {
				return;
			}
			if (inputResult.action === "transform") {
				currentText = inputResult.text;
				currentImages = inputResult.images ?? currentImages;
			}
		}

		// Expand skill commands (\skill:name args), runtime auto-skill invocations, and prompt templates (/template args)
		let expandedText = currentText;
		if (expandPromptTemplates) {
			expandedText = this._expandSkillPrompt(expandedText);
			expandedText = expandPromptTemplate(expandedText, [
				...this.promptTemplates,
			]);
		}

		// If streaming, queue via steer() or followUp() based on option
		if (this.isStreaming || this._preparingPrompt) {
			if (!options?.streamingBehavior) {
				throw new Error(
					"Agent is already processing. Specify streamingBehavior ('steer' or 'followUp') to queue the message.",
				);
			}
			try {
				if (options.streamingBehavior === "followUp") {
					await this._queueFollowUp(expandedText, currentImages, {
						preserveCompanion,
						contextMessages: options.contextMessages,
						authoredText: text,
					});
				} else {
					await this._queueSteer(expandedText, currentImages, {
						preserveCompanion,
						contextMessages: options.contextMessages,
						authoredText: text,
					});
				}
			} finally {
				if (preserveCompanion) {
					this._responseCompanionOverride = originalResponseCompanionOverride;
					this._activeCompanion = originalCompanion;
				}
			}
			return;
		}

		// Flush any pending bash messages before the new prompt
		this._flushPendingBashMessages();

		// Validate model
		if (!this.model) {
			throw new Error(
				"No model selected.\n\n" +
					`Use /login or set an API key environment variable. See ${join(getDocsPath(), "providers.md")}\n\n` +
					"Then use /model to select a model.",
			);
		}

		if (!this._modelRegistry.hasConfiguredAuth(this.model)) {
			const isOAuth = this._modelRegistry.isUsingOAuth(this.model);
			if (isOAuth) {
				throw new Error(
					`Authentication failed for "${this.model.provider}". ` +
						`Credentials may have expired or network is unavailable. ` +
						`Run '/login ${this.model.provider}' to re-authenticate.`,
				);
			}
			throw new Error(
				`No API key found for ${this.model.provider}.\n\n` +
					`Use /login or set an API key environment variable. See ${join(getDocsPath(), "providers.md")}`,
			);
		}

		// Check if we need to compact before sending (catches aborted responses)
		const lastAssistant = this._findLastAssistantMessage();
		if (lastAssistant) {
			await this._checkCompaction(lastAssistant, false);
		}

		// Build messages array (custom message if any, then user message)
		const messages: AgentMessage[] = [];
		const sidecarContext = sidecarWatcher.getCurrentContext();
		const autoCaptureMessage = await maybeBuildBrowserAutoCaptureMessage({
			userText: expandedText,
			sidecarContext,
			existingImageCount: currentImages?.length ?? 0,
			cwd: this._cwd,
		});
		if (autoCaptureMessage) {
			messages.push(autoCaptureMessage.message);
		} else if (
			shouldIncludeSidecarContextForPrompt(
				expandedText,
				currentImages?.length ?? 0,
			)
		) {
			const sidecarContextMessage =
				this._buildSidecarContextMessage(sidecarContext);
			if (sidecarContextMessage) {
				messages.push(sidecarContextMessage);
			}
		}
		messages.push(...(options?.contextMessages ?? []));

		// Add user message
		const userContent: (TextContent | ImageContent)[] = [
			{ type: "text", text: expandedText },
		];
		if (currentImages) {
			userContent.push(...currentImages);
		}
		const userMessage = {
			role: "user" as const,
			content: userContent,
			timestamp: Date.now(),
		};
		if (preserveCompanion) {
			this._companionPreservingMessages.add(userMessage);
		}
		if (this._preparingPrompt)
			throw new Error("Agent is already preparing a prompt.");
		this._preparingPrompt = true;
		let scopedDecisionId: string | undefined;
		let shadowRecorder: ActiveConversationKernelShadowRecorder | undefined;
		try {
			this._authoredRoutingInputs.set(userMessage, {
				text,
				images: currentImages,
			});
			this._refreshActiveCompanionFromUserMessage(userMessage);
			scopedDecisionId = this.turnCompanion.decisionId;
			messages.push(userMessage);
			messages.push(...this._pendingNextTurnMessages);
			this._pendingNextTurnMessages = [];
			this._pendingRoutingInput = undefined;
			messages.push(
				...(await this._prepareRoutingPrompt(expandedText, currentImages)),
			);
			shadowRecorder = await this._startConversationKernelShadowRecorder();
			this._resolveCurrentThinkingBudgets([
				...this.agent.state.messages,
				...messages,
			]);
			await this.agent.prompt(messages);
			await this.waitForRetry();
		} finally {
			this._preparingPrompt = false;
			await this._settleConversationKernelShadowRecorder(shadowRecorder);
			if (
				preserveCompanion &&
				this.turnCompanion.decisionId === scopedDecisionId
			) {
				this._scopedRoutingRestore = undefined;
				this._responseCompanionOverride = originalResponseCompanionOverride;
				this._activeCompanion = originalCompanion;
				this._activeCompanionDecision = originalDecision;
				this._explicitArcCompanion = originalExplicit;
			}
		}
	}

	/**
	 * Try to execute an extension command. Returns true if command was found and executed.
	 */
	private async _tryExecuteExtensionCommand(text: string): Promise<boolean> {
		if (!this._extensionRunner) return false;

		// Parse command name and args
		const spaceIndex = text.indexOf(" ");
		const commandName =
			spaceIndex === -1 ? text.slice(1) : text.slice(1, spaceIndex);
		const args = spaceIndex === -1 ? "" : text.slice(spaceIndex + 1);

		const command = this._extensionRunner.getCommand(commandName);
		if (!command) return false;

		// Get command context from extension runner (includes session control methods)
		const ctx = this._extensionRunner.createCommandContext();

		try {
			await command.handler(args, ctx);
			return true;
		} catch (err) {
			// Emit error via extension runner
			this._extensionRunner.emitError({
				extensionPath: `command:${commandName}`,
				event: "command",
				error: err instanceof Error ? err.message : String(err),
			});
			return true;
		}
	}

	/**
	 * Expand skill commands (\skill:name or /skill:name args) to their full content.
	 * Returns the expanded text, or the original text if not a skill command or skill not found.
	 * Emits errors via extension runner if file read fails.
	 */
	private _expandSkillCommand(text: string): string {
		const slashPrefix = text.startsWith("/skill:");
		const backslashPrefix = text.startsWith("\\skill:");
		if (!slashPrefix && !backslashPrefix) return text;

		const prefixLength = slashPrefix ? "/skill:".length : "\\skill:".length;
		const spaceIndex = text.indexOf(" ");
		const skillName =
			spaceIndex === -1
				? text.slice(prefixLength)
				: text.slice(prefixLength, spaceIndex);
		const args = spaceIndex === -1 ? "" : text.slice(spaceIndex + 1).trim();

		const skill = this.resourceLoader
			.getSkills()
			.skills.find((s) => s.name === skillName);
		if (!skill) return text; // Unknown skill, pass through

		try {
			const skillBlock = buildExpandedSkillBlock(skill);
			return args ? `${skillBlock}\n\n${args}` : skillBlock;
		} catch (err) {
			// Emit error like extension commands do
			this._extensionRunner?.emitError({
				extensionPath: skill.filePath,
				event: "skill_expansion",
				error: err instanceof Error ? err.message : String(err),
			});
			return text; // Return original on error
		}
	}

	private _expandSkillPrompt(text: string): string {
		const autoSkillDecision = expandAutoSkillPrompt(
			text,
			this.resourceLoader.getSkills().skills,
			this._workingState.nextStep || this._workingState.goal,
		);
		if (autoSkillDecision) {
			try {
				const rendered = renderAutoSkillPrompt(autoSkillDecision);
				return rendered || text;
			} catch (err) {
				this._extensionRunner?.emitError({
					extensionPath: "<runtime:auto-skill>",
					event: "skill_expansion",
					error: err instanceof Error ? err.message : String(err),
				});
				return autoSkillDecision.taskText || text;
			}
		}
		return this._expandSkillCommand(text);
	}

	/**
	 * Queue a steering message while the agent is running.
	 * Delivered after the current assistant turn finishes executing its tool calls,
	 * before the next LLM call.
	 * Expands skill commands and prompt templates. Errors on extension commands.
	 * @param images Optional image attachments to include with the message
	 * @throws Error if text is an extension command
	 */
	async steer(text: string, images?: ImageContent[]): Promise<void> {
		// Check for extension commands (cannot be queued)
		if (text.startsWith("/")) {
			this._throwIfExtensionCommand(text);
		}

		// Expand skill commands, runtime auto-skill invocations, and prompt templates
		let expandedText = this._expandSkillPrompt(text);
		expandedText = expandPromptTemplate(expandedText, [
			...this.promptTemplates,
		]);

		await this._queueSteer(expandedText, images, { authoredText: text });
	}

	/**
	 * Queue a follow-up message to be processed after the agent finishes.
	 * Delivered only when agent has no more tool calls or steering messages.
	 * Expands skill commands and prompt templates. Errors on extension commands.
	 * @param images Optional image attachments to include with the message
	 * @throws Error if text is an extension command
	 */
	async followUp(text: string, images?: ImageContent[]): Promise<void> {
		// Check for extension commands (cannot be queued)
		if (text.startsWith("/")) {
			this._throwIfExtensionCommand(text);
		}

		// Expand skill commands, runtime auto-skill invocations, and prompt templates
		let expandedText = this._expandSkillPrompt(text);
		expandedText = expandPromptTemplate(expandedText, [
			...this.promptTemplates,
		]);

		await this._queueFollowUp(expandedText, images, { authoredText: text });
	}

	/**
	 * Internal: Queue a steering message (already expanded, no extension command check).
	 */
	private async _queueSteer(
		text: string,
		images?: ImageContent[],
		options: {
			preserveCompanion?: boolean;
			authoredText?: string;
			contextMessages?: readonly AgentMessage[];
		} = {},
	): Promise<void> {
		this._steeringMessages.push(text);
		this._emitQueueUpdate();
		const contextMessages = options.contextMessages ?? [];
		const content: (TextContent | ImageContent)[] = [{ type: "text", text }];
		if (images) {
			content.push(...images);
		}
		const queuedMessage = {
			role: "user" as const,
			content,
			timestamp: Date.now(),
		};
		if (options.preserveCompanion) {
			this._companionPreservingMessages.add(queuedMessage);
		}
		this._authoredRoutingInputs.set(queuedMessage, {
			text: options.authoredText ?? text,
			images,
		});
		this._resolveCurrentThinkingBudgets([
			...this.agent.state.messages,
			...contextMessages,
			queuedMessage,
		]);
		for (const contextMessage of contextMessages) {
			this.agent.steer(contextMessage);
		}
		this.agent.steer(queuedMessage);
	}

	/**
	 * Internal: Queue a follow-up message (already expanded, no extension command check).
	 */
	private async _queueFollowUp(
		text: string,
		images?: ImageContent[],
		options: {
			preserveCompanion?: boolean;
			authoredText?: string;
			contextMessages?: readonly AgentMessage[];
		} = {},
	): Promise<void> {
		this._followUpMessages.push(text);
		this._emitQueueUpdate();
		const contextMessages = options.contextMessages ?? [];
		const content: (TextContent | ImageContent)[] = [{ type: "text", text }];
		if (images) {
			content.push(...images);
		}
		const queuedMessage = {
			role: "user" as const,
			content,
			timestamp: Date.now(),
		};
		if (options.preserveCompanion) {
			this._companionPreservingMessages.add(queuedMessage);
		}
		this._authoredRoutingInputs.set(queuedMessage, {
			text: options.authoredText ?? text,
			images,
		});
		this._resolveCurrentThinkingBudgets([
			...this.agent.state.messages,
			...contextMessages,
			queuedMessage,
		]);
		for (const contextMessage of contextMessages) {
			this.agent.followUp(contextMessage);
		}
		this.agent.followUp(queuedMessage);
	}

	/**
	 * Throw an error if the text is an extension command.
	 */
	private _throwIfExtensionCommand(text: string): void {
		if (!this._extensionRunner) return;

		const spaceIndex = text.indexOf(" ");
		const commandName =
			spaceIndex === -1 ? text.slice(1) : text.slice(1, spaceIndex);
		const command = this._extensionRunner.getCommand(commandName);

		if (command) {
			throw new Error(
				`Extension command "/${commandName}" cannot be queued. Use prompt() or execute the command when not streaming.`,
			);
		}
	}

	/**
	 * Send a custom message to the session. Creates a CustomMessageEntry.
	 *
	 * Handles three cases:
	 * - Streaming: queues message, processed when loop pulls from queue
	 * - Not streaming + triggerTurn: appends to state/session, starts new turn
	 * - Not streaming + no trigger: appends to state/session, no turn
	 *
	 * @param message Custom message with customType, content, display, details
	 * @param options.triggerTurn If true and not streaming, triggers a new LLM turn
	 * @param options.deliverAs Delivery mode: "steer", "followUp", or "nextTurn"
	 */
	async sendCustomMessage<T = unknown>(
		message: Pick<
			CustomMessage<T>,
			"customType" | "content" | "display" | "details"
		>,
		options?: {
			triggerTurn?: boolean;
			deliverAs?: "steer" | "followUp" | "nextTurn";
		},
	): Promise<void> {
		const appMessage = {
			role: "custom" as const,
			customType: message.customType,
			content: message.content,
			display: message.display,
			details: message.details,
			timestamp: Date.now(),
		} satisfies CustomMessage<T>;
		if (options?.deliverAs === "nextTurn") {
			this._pendingNextTurnMessages.push(appMessage);
		} else if (this.isStreaming) {
			if (options?.deliverAs === "followUp") {
				this.agent.followUp(appMessage);
			} else {
				this.agent.steer(appMessage);
			}
		} else if (options?.triggerTurn) {
			this._resolveCurrentThinkingBudgets([
				...this.agent.state.messages,
				appMessage,
			]);
			await this.agent.prompt(appMessage);
		} else {
			this.agent.state.messages.push(appMessage);
			this._invalidateContextUsageCache();
			this._runtimeClaimStore.consumeMessage(appMessage);
			this.sessionManager.appendCustomMessageEntry(
				message.customType,
				message.content,
				message.display,
				message.details,
			);
			this._emit({ type: "message_start", message: appMessage });
			this._emit({ type: "message_end", message: appMessage });
		}
	}

	/**
	 * Send a user message to the agent. Always triggers a turn.
	 * When the agent is streaming, use deliverAs to specify how to queue the message.
	 *
	 * @param content User message content (string or content array)
	 * @param options.deliverAs Delivery mode when streaming: "steer" or "followUp"
	 */
	async sendUserMessage(
		content: string | (TextContent | ImageContent)[],
		options?: { deliverAs?: "steer" | "followUp" },
	): Promise<void> {
		// Normalize content to text string + optional images
		let text: string;
		let images: ImageContent[] | undefined;

		if (typeof content === "string") {
			text = content;
		} else {
			const textParts: string[] = [];
			images = [];
			for (const part of content) {
				if (part.type === "text") {
					textParts.push(part.text);
				} else {
					images.push(part);
				}
			}
			text = textParts.join("\n");
			if (images.length === 0) images = undefined;
		}

		// Use prompt() with expandPromptTemplates: false to skip command handling and template expansion
		await this.prompt(text, {
			expandPromptTemplates: false,
			streamingBehavior: options?.deliverAs,
			images,
			source: "extension",
		});
	}

	/**
	 * Clear all queued messages and return them.
	 * Useful for restoring to editor when user aborts.
	 * @returns Object with steering and followUp arrays
	 */
	clearQueue(): { steering: string[]; followUp: string[] } {
		const steering = [...this._steeringMessages];
		const followUp = [...this._followUpMessages];
		this._steeringMessages = [];
		this._followUpMessages = [];
		this.agent.clearAllQueues();
		this._emitQueueUpdate();
		return { steering, followUp };
	}

	/** Number of pending messages (includes both steering and follow-up) */
	get pendingMessageCount(): number {
		return this._steeringMessages.length + this._followUpMessages.length;
	}

	/** Get pending steering messages (read-only) */
	getSteeringMessages(): readonly string[] {
		return this._steeringMessages;
	}

	/** Get pending follow-up messages (read-only) */
	getFollowUpMessages(): readonly string[] {
		return this._followUpMessages;
	}

	get resourceLoader(): ResourceLoader {
		return this._resourceLoader;
	}

	/**
	 * Abort current operation and wait for agent to become idle.
	 */
	async abort(): Promise<void> {
		this.abortRetry();
		this.agent.abort();
		await this.agent.waitForIdle();
	}

	// =========================================================================
	// Model Management
	// =========================================================================

	private async _emitModelSelect(
		nextModel: Model<any>,
		previousModel: Model<any> | undefined,
		source: "set" | "cycle" | "restore",
	): Promise<void> {
		if (!this._extensionRunner) return;
		if (modelsAreEqual(previousModel, nextModel)) return;
		await this._extensionRunner.emit({
			type: "model_select",
			model: nextModel,
			previousModel,
			source,
		});
	}

	private _applyActiveTokenProfile<TModel extends Model<any>>(
		model: TModel,
	): TModel {
		const profile = this.settingsManager.getActiveTokenProfileForModel(model);
		return this.settingsManager.applyTokenProfileToModel(model, profile);
	}

	/**
	 * Set model directly.
	 * Validates that auth is configured, saves to session and settings.
	 * @throws Error if no auth is configured for the model
	 */
	async setModel(model: Model<any>): Promise<void> {
		if (!this._modelRegistry.hasConfiguredAuth(model)) {
			throw new Error(`No API key for ${model.provider}/${model.id}`);
		}

		const previousModel = this.model;
		const thinkingLevel = this._getThinkingLevelForModelSwitch();
		const effectiveModel = this._applyActiveTokenProfile(model);
		this.agent.state.model = effectiveModel;
		this.sessionManager.appendModelChange(model.provider, model.id);
		this.settingsManager.setDefaultModelAndProvider(model.provider, model.id);

		if (this._shouldUseLeanLocalPrompt(effectiveModel)) {
			this.setActiveToolsByName(["read", "bash", "edit", "write"]);
		} else {
			this._baseSystemPrompt = this._rebuildSystemPrompt(
				this.getActiveToolNames(),
			);
			this.agent.state.systemPrompt = this._baseSystemPrompt;
		}

		// Re-clamp thinking level for new model's capabilities
		this.setThinkingLevel(thinkingLevel);

		await this._emitModelSelect(effectiveModel, previousModel, "set");
	}

	/**
	 * Cycle to next/previous model.
	 * Uses scoped models (from --models flag) if available, otherwise all available models.
	 * @param direction - "forward" (default) or "backward"
	 * @returns The new model info, or undefined if only one model available
	 */
	async cycleModel(
		direction: "forward" | "backward" = "forward",
	): Promise<ModelCycleResult | undefined> {
		if (this._scopedModels.length > 0) {
			return this._cycleScopedModel(direction);
		}
		return this._cycleAvailableModel(direction);
	}

	private async _cycleScopedModel(
		direction: "forward" | "backward",
	): Promise<ModelCycleResult | undefined> {
		const scopedModels = this.scopedModels.filter((scoped) =>
			this._modelRegistry.hasConfiguredAuth(scoped.model),
		);
		if (scopedModels.length <= 1) return undefined;

		const currentModel = this.model;
		let currentIndex = scopedModels.findIndex((sm) =>
			modelsAreEqual(sm.model, currentModel),
		);

		if (currentIndex === -1) currentIndex = 0;
		const len = scopedModels.length;
		const nextIndex =
			direction === "forward"
				? (currentIndex + 1) % len
				: (currentIndex - 1 + len) % len;
		const next = scopedModels[nextIndex];
		const thinkingLevel = this._getThinkingLevelForModelSwitch(
			next.thinkingLevel,
		);

		// Apply model
		const effectiveModel = this._applyActiveTokenProfile(next.model);
		this.agent.state.model = effectiveModel;
		this.sessionManager.appendModelChange(next.model.provider, next.model.id);
		this.settingsManager.setDefaultModelAndProvider(
			next.model.provider,
			next.model.id,
		);

		// Apply thinking level.
		// - Explicit scoped model thinking level overrides current session level
		// - Undefined scoped model thinking level inherits the current session preference
		// setThinkingLevel clamps to model capabilities.
		this.setThinkingLevel(thinkingLevel);

		await this._emitModelSelect(effectiveModel, currentModel, "cycle");

		return {
			model: effectiveModel,
			thinkingLevel: this.thinkingLevel,
			isScoped: true,
		};
	}

	private async _cycleAvailableModel(
		direction: "forward" | "backward",
	): Promise<ModelCycleResult | undefined> {
		const availableModels = await this._modelRegistry.getAvailable();
		if (availableModels.length <= 1) return undefined;

		const currentModel = this.model;
		let currentIndex = availableModels.findIndex((m) =>
			modelsAreEqual(m, currentModel),
		);

		if (currentIndex === -1) currentIndex = 0;
		const len = availableModels.length;
		const nextIndex =
			direction === "forward"
				? (currentIndex + 1) % len
				: (currentIndex - 1 + len) % len;
		const nextModel = availableModels[nextIndex];

		const thinkingLevel = this._getThinkingLevelForModelSwitch();
		const effectiveModel = this._applyActiveTokenProfile(nextModel);
		this.agent.state.model = effectiveModel;
		this.sessionManager.appendModelChange(nextModel.provider, nextModel.id);
		this.settingsManager.setDefaultModelAndProvider(
			nextModel.provider,
			nextModel.id,
		);

		// Re-clamp thinking level for new model's capabilities
		this.setThinkingLevel(thinkingLevel);

		await this._emitModelSelect(effectiveModel, currentModel, "cycle");

		return {
			model: effectiveModel,
			thinkingLevel: this.thinkingLevel,
			isScoped: false,
		};
	}

	// =========================================================================
	// Thinking Level Management
	// =========================================================================

	/**
	 * Set thinking level.
	 * Clamps to model capabilities based on available thinking levels.
	 * Saves to session and settings only if the level actually changes.
	 */
	setThinkingLevel(level: ThinkingLevel): void {
		const availableLevels = this.getAvailableThinkingLevels();
		const effectiveLevel = availableLevels.includes(level)
			? level
			: this._clampThinkingLevel(level, availableLevels);

		// Only persist if actually changing
		const isChanging = effectiveLevel !== this.agent.state.thinkingLevel;

		this.agent.state.thinkingLevel = effectiveLevel;

		if (isChanging) {
			this.sessionManager.appendThinkingLevelChange(effectiveLevel);
			if (this.supportsThinking() || effectiveLevel !== "off") {
				this.settingsManager.setDefaultThinkingLevel(effectiveLevel);
			}
		}
	}

	/**
	 * Cycle to next thinking level.
	 * @returns New level, or undefined if model doesn't support thinking
	 */
	cycleThinkingLevel(): ThinkingLevel | undefined {
		if (!this.supportsThinking()) return undefined;

		const levels = this.getAvailableThinkingLevels();
		const currentIndex = levels.indexOf(this.thinkingLevel);
		const nextIndex = (currentIndex + 1) % levels.length;
		const nextLevel = levels[nextIndex];

		this.setThinkingLevel(nextLevel);
		return nextLevel;
	}

	/**
	 * Get available thinking levels for current model.
	 * The provider will clamp to what the specific model supports internally.
	 */
	getAvailableThinkingLevels(): ThinkingLevel[] {
		if (!this.supportsThinking()) return ["off"];
		return this.supportsXhighThinking()
			? THINKING_LEVELS_WITH_XHIGH
			: THINKING_LEVELS;
	}

	/**
	 * Check if current model supports xhigh thinking level.
	 */
	supportsXhighThinking(): boolean {
		return this.model ? supportsXhigh(this.model) : false;
	}

	/**
	 * Check if current model supports thinking/reasoning.
	 */
	supportsThinking(): boolean {
		return !!this.model?.reasoning;
	}

	private _getThinkingLevelForModelSwitch(
		explicitLevel?: ThinkingLevel,
	): ThinkingLevel {
		if (explicitLevel !== undefined) {
			return explicitLevel;
		}
		if (!this.supportsThinking()) {
			return (
				this.settingsManager.getDefaultThinkingLevel() ?? DEFAULT_THINKING_LEVEL
			);
		}
		return this.thinkingLevel;
	}

	private _clampThinkingLevel(
		level: ThinkingLevel,
		availableLevels: ThinkingLevel[],
	): ThinkingLevel {
		const ordered = THINKING_LEVELS_WITH_XHIGH;
		const available = new Set(availableLevels);
		const requestedIndex = ordered.indexOf(level);
		if (requestedIndex === -1) {
			return availableLevels[0] ?? "off";
		}
		for (let i = requestedIndex; i < ordered.length; i++) {
			const candidate = ordered[i];
			if (available.has(candidate)) return candidate;
		}
		for (let i = requestedIndex - 1; i >= 0; i--) {
			const candidate = ordered[i];
			if (available.has(candidate)) return candidate;
		}
		return availableLevels[0] ?? "off";
	}

	// =========================================================================
	// Queue Mode Management
	// =========================================================================

	/**
	 * Set steering message mode.
	 * Saves to settings.
	 */
	setSteeringMode(mode: "all" | "one-at-a-time"): void {
		this.agent.steeringMode = mode;
		this.settingsManager.setSteeringMode(mode);
	}

	/**
	 * Set follow-up message mode.
	 * Saves to settings.
	 */
	setFollowUpMode(mode: "all" | "one-at-a-time"): void {
		this.agent.followUpMode = mode;
		this.settingsManager.setFollowUpMode(mode);
	}

	// =========================================================================
	// Compaction
	// =========================================================================

	/**
	 * Manually compact the session context.
	 * Aborts current agent operation first.
	 * @param customInstructions Optional instructions for the compaction summary
	 */
	async compact(customInstructions?: string): Promise<CompactionResult> {
		this._disconnectFromAgent();
		await this.abort();
		this._compactionAbortController = new AbortController();
		this._emit({ type: "compaction_start", reason: "manual" });

		try {
			if (!this.model) {
				throw new Error("No model selected");
			}

			const { apiKey, headers } = await this._getRequiredRequestAuth(
				this.model,
			);

			const pathEntries = this.sessionManager.getBranch();
			const settings = this.settingsManager.getCompactionSettings();

			const preparation = prepareCompaction(pathEntries, settings);
			if (!preparation) {
				// Check why we can't compact
				const lastEntry = pathEntries[pathEntries.length - 1];
				if (lastEntry?.type === "compaction") {
					throw new Error("Already compacted");
				}
				throw new Error("Nothing to compact (session too small)");
			}

			let extensionCompaction: CompactionResult | undefined;
			let fromExtension = false;

			if (this._extensionRunner?.hasHandlers("session_before_compact")) {
				const result = (await this._extensionRunner.emit({
					type: "session_before_compact",
					preparation,
					branchEntries: pathEntries,
					customInstructions,
					signal: this._compactionAbortController.signal,
				})) as SessionBeforeCompactResult | undefined;

				if (result?.cancel) {
					throw new Error("Compaction cancelled");
				}

				if (result?.compaction) {
					extensionCompaction = result.compaction;
					fromExtension = true;
				}
			}

			let summary: string;
			let firstKeptEntryId: string;
			let tokensBefore: number;
			let details: unknown;

			if (extensionCompaction) {
				// Extension provided compaction content
				summary = extensionCompaction.summary;
				firstKeptEntryId = extensionCompaction.firstKeptEntryId;
				tokensBefore = extensionCompaction.tokensBefore;
				details = extensionCompaction.details;
			} else {
				// Generate compaction result
				const result = await compact(
					preparation,
					this.model,
					apiKey,
					headers,
					customInstructions,
					this._compactionAbortController.signal,
				);
				summary = result.summary;
				firstKeptEntryId = result.firstKeptEntryId;
				tokensBefore = result.tokensBefore;
				details = result.details;
			}

			if (this._compactionAbortController.signal.aborted) {
				throw new Error("Compaction cancelled");
			}

			const compactionResult = normalizeCompactionResult(
				{
					summary,
					firstKeptEntryId,
					tokensBefore,
					details,
				},
				settings,
			);
			summary = compactionResult.summary;
			assertValidCompactionResult(compactionResult, pathEntries, settings);

			this.sessionManager.appendCompaction(
				summary,
				firstKeptEntryId,
				tokensBefore,
				details,
				fromExtension,
			);
			const newEntries = this.sessionManager.getEntries();
			const sessionContext = this.sessionManager.buildSessionContext();
			this.agent.state.messages = sessionContext.messages;
			this._invalidateContextUsageCache();
			this._rebuildRuntimeClaimStoreFromCurrentMessages();
			this._rebuildReviewableArtifactLedgerFromSessionBranch();

			// Get the saved compaction entry for the extension event
			const savedCompactionEntry = newEntries.find(
				(e) => e.type === "compaction" && e.summary === summary,
			) as CompactionEntry | undefined;

			if (this._extensionRunner && savedCompactionEntry) {
				await this._extensionRunner.emit({
					type: "session_compact",
					compactionEntry: savedCompactionEntry,
					fromExtension,
				});
			}

			this._workingState = noteSummaryContext(
				this._workingState,
				summary,
				"compaction",
			);
			this._emit({
				type: "compaction_end",
				reason: "manual",
				result: compactionResult,
				aborted: false,
				willRetry: false,
			});
			return compactionResult;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			const aborted =
				message === "Compaction cancelled" ||
				(error instanceof Error && error.name === "AbortError");
			this._emit({
				type: "compaction_end",
				reason: "manual",
				result: undefined,
				aborted,
				willRetry: false,
				errorMessage: aborted ? undefined : `Compaction failed: ${message}`,
			});
			throw error;
		} finally {
			this._compactionAbortController = undefined;
			this._reconnectToAgent();
		}
	}

	/**
	 * Cancel in-progress compaction (manual or auto).
	 */
	abortCompaction(): void {
		this._compactionAbortController?.abort();
		this._autoCompactionAbortController?.abort();
	}

	/**
	 * Cancel in-progress branch summarization.
	 */
	abortBranchSummary(): void {
		this._branchSummaryAbortController?.abort();
	}

	/**
	 * Install a safe inter-turn circuit breaker. It never compacts inside the
	 * active loop; it asks the Agent to end before the next model call, then the
	 * normal agent_end path compacts and resumes from the rebuilt context.
	 */
	private _installAutoCompactionTurnGuard(): void {
		const previousGuard = this.agent.shouldStopBeforeTurn;
		this._previousShouldStopBeforeTurn = previousGuard;
		const guard: NonNullable<Agent["shouldStopBeforeTurn"]> = async (
			messages,
			signal,
		) => {
			const previousDecision = await previousGuard?.(messages, signal);
			if (previousDecision) {
				return typeof previousDecision === "boolean"
					? { stop: true, reason: "turn-guard" }
					: previousDecision;
			}

			await this._agentEventQueue;
			if (signal?.aborted || this.isCompacting) return false;
			if (this._skipAutoCompactionTurnGuardOnce) {
				this._skipAutoCompactionTurnGuardOnce = false;
				return false;
			}

			const model = this.model;
			const settings = this.settingsManager.getCompactionSettings();
			if (!model || !settings.enabled || model.contextWindow <= 0) return false;

			const estimate = estimateContextTokens(messages);
			if (
				estimate.lastUsageIndex === null ||
				!shouldCompact(estimate.tokens, model.contextWindow, settings)
			) {
				return false;
			}

			const pathEntries = this.sessionManager.getBranch();
			const latestCompaction = getLatestCompactionEntry(pathEntries);
			const usageMessage = messages[estimate.lastUsageIndex];
			if (
				latestCompaction &&
				usageMessage?.role === "assistant" &&
				usageMessage.timestamp <= new Date(latestCompaction.timestamp).getTime()
			) {
				return false;
			}

			// Do not stop the active run unless the persisted branch can actually
			// produce a compaction preparation and the summarizer has valid auth.
			if (!prepareCompaction(pathEntries, settings)) {
				return false;
			}
			try {
				await this._getRequiredRequestAuth(model);
			} catch {
				return false;
			}

			// Keep the local marker for compatibility with an older Agent runtime that
			// may not yet propagate the reason-bearing agent_end event.
			this._autoCompactionContinuationPending = true;
			return { stop: true, reason: "context-pressure" };
		};
		this._installedAutoCompactionTurnGuard = guard;
		this.agent.shouldStopBeforeTurn = guard;
	}

	/**
	 * Check if compaction is needed and run it.
	 * Called after agent_end and before prompt submission.
	 *
	 * Two cases:
	 * 1. Overflow: LLM returned context overflow error, remove error message from agent state, compact, auto-retry
	 * 2. Threshold: Context over threshold, compact; an inter-turn circuit break resumes automatically
	 *
	 * @param assistantMessage The assistant message to check
	 * @param skipAbortedCheck If false, include aborted messages (for pre-prompt check). Default: true
	 */
	private async _checkCompaction(
		assistantMessage: AssistantMessage,
		skipAbortedCheck = true,
	): Promise<void> {
		const settings = this.settingsManager.getCompactionSettings();
		if (!settings.enabled) return;

		// Skip if message was aborted (user cancelled) - unless skipAbortedCheck is false
		if (skipAbortedCheck && assistantMessage.stopReason === "aborted") return;

		const contextWindow = this.model?.contextWindow ?? 0;

		// Skip overflow check if the message came from a different model.
		// This handles the case where user switched from a smaller-context model (e.g. opus)
		// to a larger-context model (e.g. codex) - the overflow error from the old model
		// shouldn't trigger compaction for the new model.
		const sameModel =
			this.model &&
			assistantMessage.provider === this.model.provider &&
			assistantMessage.model === this.model.id;

		// Skip compaction checks if this assistant message is older than the latest
		// compaction boundary. This prevents a stale pre-compaction usage/error
		// from retriggering compaction on the first prompt after compaction.
		const compactionEntry = getLatestCompactionEntry(
			this.sessionManager.getBranch(),
		);
		const assistantIsFromBeforeCompaction =
			compactionEntry !== null &&
			assistantMessage.timestamp <=
				new Date(compactionEntry.timestamp).getTime();
		if (assistantIsFromBeforeCompaction) {
			return;
		}

		// Case 1: Overflow - LLM returned context overflow error
		if (sameModel && isContextOverflow(assistantMessage, contextWindow)) {
			if (this._overflowRecoveryAttempted) {
				this._emit({
					type: "compaction_end",
					reason: "overflow",
					result: undefined,
					aborted: false,
					willRetry: false,
					errorMessage:
						"Context overflow recovery failed after one compact-and-retry attempt. Try reducing context or switching to a larger-context model.",
				});
				return;
			}

			this._overflowRecoveryAttempted = true;
			// Remove the error message from agent state (it IS saved to session for history,
			// but we don't want it in context for the retry)
			const messages = this.agent.state.messages;
			if (
				messages.length > 0 &&
				messages[messages.length - 1].role === "assistant"
			) {
				this.agent.state.messages = messages.slice(0, -1);
				this._invalidateContextUsageCache();
			}
			await this._runAutoCompaction("overflow", true);
			return;
		}

		// Case 2: Threshold - context is getting large. Always include messages
		// after the last provider usage (especially tool results); those are the
		// bytes that can push a long-running tool loop into the red band.
		const messages = this.agent.state.messages;
		const estimate = estimateContextTokens(messages);
		if (estimate.lastUsageIndex === null) return; // No usage data at all

		// Verify the usage source is post-compaction. Kept pre-compaction messages
		// have stale usage reflecting the old (larger) context and would falsely
		// trigger compaction right after one just finished.
		const usageMsg = messages[estimate.lastUsageIndex];
		if (
			compactionEntry &&
			usageMsg.role === "assistant" &&
			usageMsg.timestamp <= new Date(compactionEntry.timestamp).getTime()
		) {
			return;
		}

		if (shouldCompact(estimate.tokens, contextWindow, settings)) {
			await this._runAutoCompaction("threshold", false);
		}
	}

	private _scheduleContinuation(
		reason: "overflow" | "threshold",
		bypassCompactionGuard: boolean,
	): boolean {
		if (this._disposed || this._continuationAbortController) return false;
		if (bypassCompactionGuard) {
			this._skipAutoCompactionTurnGuardOnce = true;
			this._skipPostRunAutoCompactionOnce = true;
		}

		const controller = new AbortController();
		this._continuationAbortController = controller;
		const continuation = this.agent.continueWhenIdle(controller.signal);
		void continuation
			.then(
				() => {
					if (this._continuationAbortController === controller) {
						this._continuationAbortController = undefined;
					}
				},
				(error: unknown) => {
					if (this._continuationAbortController === controller) {
						this._continuationAbortController = undefined;
					}
					this._skipAutoCompactionTurnGuardOnce = false;
					this._skipPostRunAutoCompactionOnce = false;
					if (controller.signal.aborted || this._disposed) return;
					this._emit({
						type: "continuation_error",
						source: "compaction",
						reason,
						errorMessage: `Compaction continuation failed: ${
							error instanceof Error ? error.message : String(error)
						}`,
					});
				},
			)
			.catch(() => {});
		return true;
	}

	private _finishInterruptedAutoCompaction(
		reason: "overflow" | "threshold",
		options: {
			aborted: boolean;
			errorMessage?: string;
			resumeInterruptedRun: boolean;
		},
	): void {
		const continuationScheduled =
			options.resumeInterruptedRun && this._scheduleContinuation(reason, true);
		this._emit({
			type: "compaction_end",
			reason,
			result: undefined,
			aborted: options.aborted,
			willRetry: continuationScheduled,
			errorMessage: options.errorMessage,
		});
	}

	/** Internal: run auto-compaction and atomically reserve any required continuation. */
	private async _runAutoCompaction(
		reason: "overflow" | "threshold",
		willRetry: boolean,
	): Promise<void> {
		const settings = this.settingsManager.getCompactionSettings();
		const resumeInterruptedRun = willRetry && reason === "threshold";

		this._emit({ type: "compaction_start", reason });
		const compactionController = new AbortController();
		this._autoCompactionAbortController = compactionController;

		try {
			const model = this.model;
			if (!model) {
				this._finishInterruptedAutoCompaction(reason, {
					aborted: false,
					resumeInterruptedRun,
					errorMessage: "Auto-compaction failed: no model is selected.",
				});
				return;
			}

			const { apiKey, headers } = await this._getRequiredRequestAuth(model);
			const pathEntries = this.sessionManager.getBranch();
			const preparation = prepareCompaction(pathEntries, settings);
			if (!preparation) {
				this._finishInterruptedAutoCompaction(reason, {
					aborted: false,
					resumeInterruptedRun,
					errorMessage:
						"Auto-compaction failed: the current session branch cannot be compacted.",
				});
				return;
			}

			let extensionCompaction: CompactionResult | undefined;
			let fromExtension = false;

			if (this._extensionRunner?.hasHandlers("session_before_compact")) {
				const extensionResult = (await this._extensionRunner.emit({
					type: "session_before_compact",
					preparation,
					branchEntries: pathEntries,
					customInstructions: undefined,
					signal: compactionController.signal,
				})) as SessionBeforeCompactResult | undefined;

				if (extensionResult?.cancel) {
					this._finishInterruptedAutoCompaction(reason, {
						aborted: true,
						resumeInterruptedRun,
					});
					return;
				}

				if (extensionResult?.compaction) {
					extensionCompaction = extensionResult.compaction;
					fromExtension = true;
				}
			}

			let summary: string;
			let firstKeptEntryId: string;
			let tokensBefore: number;
			let details: unknown;

			if (extensionCompaction) {
				summary = extensionCompaction.summary;
				firstKeptEntryId = extensionCompaction.firstKeptEntryId;
				tokensBefore = extensionCompaction.tokensBefore;
				details = extensionCompaction.details;
			} else {
				const compactResult = await compact(
					preparation,
					model,
					apiKey,
					headers,
					undefined,
					compactionController.signal,
				);
				summary = compactResult.summary;
				firstKeptEntryId = compactResult.firstKeptEntryId;
				tokensBefore = compactResult.tokensBefore;
				details = compactResult.details;
			}

			if (compactionController.signal.aborted) {
				this._finishInterruptedAutoCompaction(reason, {
					aborted: true,
					resumeInterruptedRun,
				});
				return;
			}

			const result = normalizeCompactionResult(
				{
					summary,
					firstKeptEntryId,
					tokensBefore,
					details,
				},
				settings,
			);
			summary = result.summary;
			assertValidCompactionResult(result, pathEntries, settings);

			this.sessionManager.appendCompaction(
				summary,
				firstKeptEntryId,
				tokensBefore,
				details,
				fromExtension,
			);
			const newEntries = this.sessionManager.getEntries();
			const sessionContext = this.sessionManager.buildSessionContext();
			this.agent.state.messages = sessionContext.messages;
			this._invalidateContextUsageCache();
			this._rebuildRuntimeClaimStoreFromCurrentMessages();
			this._rebuildReviewableArtifactLedgerFromSessionBranch();

			const savedCompactionEntry = newEntries.find(
				(e) => e.type === "compaction" && e.summary === summary,
			) as CompactionEntry | undefined;

			if (this._extensionRunner && savedCompactionEntry) {
				await this._extensionRunner.emit({
					type: "session_compact",
					compactionEntry: savedCompactionEntry,
					fromExtension,
				});
			}

			this._workingState = noteSummaryContext(
				this._workingState,
				summary,
				"compaction",
			);
			if (willRetry) {
				const messages = this.agent.state.messages;
				const lastMsg = messages[messages.length - 1];
				if (
					lastMsg?.role === "assistant" &&
					(lastMsg as AssistantMessage).stopReason === "error"
				) {
					this.agent.state.messages = messages.slice(0, -1);
					this._invalidateContextUsageCache();
				}
			}

			const continuationScheduled =
				(willRetry || this.agent.hasQueuedMessages()) &&
				this._scheduleContinuation(reason, false);
			this._emit({
				type: "compaction_end",
				reason,
				result,
				aborted: false,
				willRetry: continuationScheduled,
			});
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : "compaction failed";
			this._finishInterruptedAutoCompaction(reason, {
				aborted:
					compactionController.signal.aborted ||
					(error instanceof Error && error.name === "AbortError"),
				resumeInterruptedRun,
				errorMessage:
					reason === "overflow"
						? `Context overflow recovery failed: ${errorMessage}`
						: `Auto-compaction failed: ${errorMessage}`,
			});
		} finally {
			if (this._autoCompactionAbortController === compactionController) {
				this._autoCompactionAbortController = undefined;
			}
		}
	}

	/**
	 * Toggle auto-compaction setting.
	 */
	setAutoCompactionEnabled(enabled: boolean): void {
		this.settingsManager.setCompactionEnabled(enabled);
	}

	/** Whether auto-compaction is enabled */
	get autoCompactionEnabled(): boolean {
		return this.settingsManager.getCompactionEnabled();
	}

	async bindExtensions(bindings: ExtensionBindings): Promise<void> {
		if (bindings.uiContext !== undefined) {
			this._extensionUIContext = bindings.uiContext;
		}
		if (bindings.commandContextActions !== undefined) {
			this._extensionCommandContextActions = bindings.commandContextActions;
		}
		if (bindings.shutdownHandler !== undefined) {
			this._extensionShutdownHandler = bindings.shutdownHandler;
		}
		if (bindings.onError !== undefined) {
			this._extensionErrorListener = bindings.onError;
		}

		if (this._extensionRunner) {
			this._applyExtensionBindings(this._extensionRunner);
			await this._extensionRunner.emit(this._sessionStartEvent);
			await this.extendResourcesFromExtensions(
				this._sessionStartEvent.reason === "reload" ? "reload" : "startup",
			);
		}
	}

	private async extendResourcesFromExtensions(
		reason: "startup" | "reload",
	): Promise<void> {
		if (!this._extensionRunner?.hasHandlers("resources_discover")) {
			return;
		}

		const { skillPaths, promptPaths, themePaths } =
			await this._extensionRunner.emitResourcesDiscover(this._cwd, reason);

		if (
			skillPaths.length === 0 &&
			promptPaths.length === 0 &&
			themePaths.length === 0
		) {
			return;
		}

		const extensionPaths: ResourceExtensionPaths = {
			skillPaths: this.buildExtensionResourcePaths(skillPaths),
			promptPaths: this.buildExtensionResourcePaths(promptPaths),
			themePaths: this.buildExtensionResourcePaths(themePaths),
		};

		this._resourceLoader.extendResources(extensionPaths);
		this._baseSystemPrompt = this._rebuildSystemPrompt(
			this.getActiveToolNames(),
		);
		this.agent.state.systemPrompt = this._baseSystemPrompt;
	}

	private buildExtensionResourcePaths(
		entries: Array<{ path: string; extensionPath: string }>,
	): Array<{
		path: string;
		metadata: {
			source: string;
			scope: "temporary";
			origin: "top-level";
			baseDir?: string;
		};
	}> {
		return entries.map((entry) => {
			const source = this.getExtensionSourceLabel(entry.extensionPath);
			const baseDir = entry.extensionPath.startsWith("<")
				? undefined
				: dirname(entry.extensionPath);
			return {
				path: entry.path,
				metadata: {
					source,
					scope: "temporary",
					origin: "top-level",
					baseDir,
				},
			};
		});
	}

	private getExtensionSourceLabel(extensionPath: string): string {
		if (extensionPath.startsWith("<")) {
			return `extension:${extensionPath.replace(/[<>]/g, "")}`;
		}
		const base = basename(extensionPath);
		const name = base.replace(/\.(ts|js)$/, "");
		return `extension:${name}`;
	}

	private _applyExtensionBindings(runner: ExtensionRunner): void {
		runner.setUIContext(this._extensionUIContext);
		runner.bindCommandContext(this._extensionCommandContextActions);

		this._extensionErrorUnsubscriber?.();
		this._extensionErrorUnsubscriber = this._extensionErrorListener
			? runner.onError(this._extensionErrorListener)
			: undefined;
	}

	private _refreshCurrentModelFromRegistry(): void {
		const currentModel = this.model;
		if (!currentModel) {
			return;
		}

		const refreshedModel = this._modelRegistry.find(
			currentModel.provider,
			currentModel.id,
		);
		if (!refreshedModel || refreshedModel === currentModel) {
			return;
		}

		this.agent.state.model = this._applyActiveTokenProfile(refreshedModel);
	}

	private _bindExtensionCore(runner: ExtensionRunner): void {
		const getCommands = (): SlashCommandInfo[] => {
			const extensionCommands: SlashCommandInfo[] = runner
				.getRegisteredCommands()
				.map((command) => ({
					name: command.invocationName,
					description: command.description,
					source: "extension",
					sourceInfo: command.sourceInfo,
				}));

			const templates: SlashCommandInfo[] = this.promptTemplates.map(
				(template) => ({
					name: template.name,
					description: template.description,
					source: "prompt",
					sourceInfo: template.sourceInfo,
				}),
			);

			const skills: SlashCommandInfo[] = this._resourceLoader
				.getSkills()
				.skills.map((skill) => ({
					name: `skill:${skill.name}`,
					description: skill.description,
					source: "skill",
					sourceInfo: skill.sourceInfo,
				}));

			return [...extensionCommands, ...templates, ...skills];
		};

		runner.bindCore(
			{
				sendMessage: (message, options) => {
					this.sendCustomMessage(message, options).catch((err) => {
						runner.emitError({
							extensionPath: "<runtime>",
							event: "send_message",
							error: err instanceof Error ? err.message : String(err),
						});
					});
				},
				sendUserMessage: (content, options) => {
					this.sendUserMessage(content, options).catch((err) => {
						runner.emitError({
							extensionPath: "<runtime>",
							event: "send_user_message",
							error: err instanceof Error ? err.message : String(err),
						});
					});
				},
				appendEntry: (customType, data) => {
					this.sessionManager.appendCustomEntry(customType, data);
				},
				setSessionName: (name) => {
					this.sessionManager.appendSessionInfo(name);
				},
				getSessionName: () => {
					return this.sessionManager.getSessionName();
				},
				setLabel: (entryId, label) => {
					this.sessionManager.appendLabelChange(entryId, label);
				},
				getActiveTools: () => this.getActiveToolNames(),
				getAllTools: () => this.getAllTools(),
				setActiveTools: (toolNames) => this.setActiveToolsByName(toolNames),
				refreshTools: () => this._refreshToolRegistry(),
				getCommands,
				setModel: async (model) => {
					if (!this.modelRegistry.hasConfiguredAuth(model)) return false;
					await this.setModel(model);
					return true;
				},
				getThinkingLevel: () => this.thinkingLevel,
				setThinkingLevel: (level) => this.setThinkingLevel(level),
			},
			{
				getModel: () => this.model,
				isIdle: () => !this.isStreaming,
				getSignal: () => this.agent.signal,
				abort: () => this.abort(),
				hasPendingMessages: () => this.pendingMessageCount > 0,
				shutdown: () => {
					this._extensionShutdownHandler?.();
				},
				getContextUsage: () => this.getContextUsage(),
				compact: (options) => {
					void (async () => {
						try {
							const result = await this.compact(options?.customInstructions);
							options?.onComplete?.(result);
						} catch (error) {
							const err =
								error instanceof Error ? error : new Error(String(error));
							options?.onError?.(err);
						}
					})();
				},
				getSystemPrompt: () => this.systemPrompt,
				getWorkingState: () => this.getWorkingState(),
				getRuntimeClaims: () => this.getRuntimeClaims(),
				getWorkingStatePromptSection: () => this.getWorkingStatePromptSection(),
				getFocusMode: () => this.effectiveFocusMode,
				getTurnCompanion: () => this.turnCompanion,
				runCruciblePass: (task) => this.runCruciblePass(task),
				getCrucible: () => this.crucible,
			},
			{
				registerProvider: (name, config) => {
					this._modelRegistry.registerProvider(name, config);
					this._refreshCurrentModelFromRegistry();
				},
				unregisterProvider: (name) => {
					this._modelRegistry.unregisterProvider(name);
					this._refreshCurrentModelFromRegistry();
				},
			},
		);
	}

	private _refreshToolRegistry(options?: {
		activeToolNames?: string[];
		includeAllExtensionTools?: boolean;
	}): void {
		const previousRegistryNames = new Set(this._toolRegistry.keys());
		const previousActiveToolNames = this.getActiveToolNames();

		const registeredTools =
			this._extensionRunner?.getAllRegisteredTools() ?? [];
		const allCustomTools = [
			...registeredTools,
			...this._customTools.map((definition) => ({
				definition,
				sourceInfo: createSyntheticSourceInfo(`<sdk:${definition.name}>`, {
					source: "sdk",
				}),
			})),
		];
		const definitionRegistry = new Map<string, ToolDefinitionEntry>(
			Array.from(this._baseToolDefinitions.entries()).map(
				([name, definition]) => [
					name,
					{
						definition,
						sourceInfo: createSyntheticSourceInfo(`<builtin:${name}>`, {
							source: "builtin",
						}),
					},
				],
			),
		);
		for (const tool of allCustomTools) {
			definitionRegistry.set(tool.definition.name, {
				definition: tool.definition,
				sourceInfo: tool.sourceInfo,
			});
		}
		this._toolDefinitions = definitionRegistry;
		this._toolPromptSnippets = new Map(
			Array.from(definitionRegistry.values())
				.map(({ definition }) => {
					const snippet = this._normalizePromptSnippet(
						definition.promptSnippet,
					);
					return snippet ? ([definition.name, snippet] as const) : undefined;
				})
				.filter(
					(entry): entry is readonly [string, string] => entry !== undefined,
				),
		);
		this._toolPromptGuidelines = new Map(
			Array.from(definitionRegistry.values())
				.map(({ definition }) => {
					const guidelines = this._normalizePromptGuidelines(
						definition.promptGuidelines,
					);
					return guidelines.length > 0
						? ([definition.name, guidelines] as const)
						: undefined;
				})
				.filter(
					(entry): entry is readonly [string, string[]] => entry !== undefined,
				),
		);
		const wrappedExtensionTools = this._extensionRunner
			? wrapRegisteredTools(allCustomTools, this._extensionRunner)
			: [];

		const toolRegistry = new Map(
			Array.from(this._baseToolDefinitions.values()).map((definition) => [
				definition.name,
				wrapToolDefinition(definition),
			]),
		);
		for (const tool of wrappedExtensionTools as AgentTool[]) {
			toolRegistry.set(tool.name, tool);
		}
		this._toolRegistry = toolRegistry;

		const nextActiveToolNames = options?.activeToolNames
			? [...options.activeToolNames]
			: [...previousActiveToolNames];

		if (options?.includeAllExtensionTools) {
			for (const tool of wrappedExtensionTools) {
				nextActiveToolNames.push(tool.name);
			}
		} else if (!options?.activeToolNames) {
			for (const toolName of this._toolRegistry.keys()) {
				if (!previousRegistryNames.has(toolName)) {
					nextActiveToolNames.push(toolName);
				}
			}
		}

		this.setActiveToolsByName([...new Set(nextActiveToolNames)]);
	}

	private _buildRuntime(options: {
		activeToolNames?: string[];
		flagValues?: Map<string, boolean | string>;
		includeAllExtensionTools?: boolean;
	}): void {
		const autoResizeImages = this.settingsManager.getImageAutoResize();
		const shellCommandPrefix = this.settingsManager.getShellCommandPrefix();
		const baseToolDefinitions = this._baseToolsOverride
			? Object.fromEntries(
					Object.entries(this._baseToolsOverride).map(([name, tool]) => [
						name,
						createToolDefinitionFromAgentTool(tool),
					]),
				)
			: createAllToolDefinitions(this._cwd, {
					read: { autoResizeImages },
					bash: { commandPrefix: shellCommandPrefix },
				});

		this._baseToolDefinitions = new Map(
			Object.entries(baseToolDefinitions).map(([name, tool]) => [
				name,
				tool as ToolDefinition,
			]),
		);

		const extensionsResult = this._resourceLoader.getExtensions();
		if (options.flagValues) {
			for (const [name, value] of options.flagValues) {
				extensionsResult.runtime.flagValues.set(name, value);
			}
		}

		const hasExtensions = extensionsResult.extensions.length > 0;
		const hasCustomTools = this._customTools.length > 0;
		this._extensionRunner =
			hasExtensions || hasCustomTools
				? new ExtensionRunner(
						extensionsResult.extensions,
						extensionsResult.runtime,
						this._cwd,
						this.sessionManager,
						this._modelRegistry,
					)
				: undefined;
		if (this._extensionRunnerRef) {
			this._extensionRunnerRef.current = this._extensionRunner;
		}
		if (this._extensionRunner) {
			this._bindExtensionCore(this._extensionRunner);
			this._applyExtensionBindings(this._extensionRunner);
		}

		const defaultActiveToolNames = this._baseToolsOverride
			? Object.keys(this._baseToolsOverride)
			: getDefaultActiveToolNames();
		const baseActiveToolNames =
			options.activeToolNames ?? defaultActiveToolNames;
		this._refreshToolRegistry({
			activeToolNames: baseActiveToolNames,
			includeAllExtensionTools: options.includeAllExtensionTools,
		});
	}

	async reload(): Promise<void> {
		const previousFlagValues = this._extensionRunner?.getFlagValues();
		await this._extensionRunner?.emit({ type: "session_shutdown" });
		await this.settingsManager.reload();
		resetApiProviders();
		await this._resourceLoader.reload();
		this._buildRuntime({
			activeToolNames: this.getActiveToolNames(),
			flagValues: previousFlagValues,
			includeAllExtensionTools: true,
		});
		this._resetWorkingStateFromCurrentMessages();
		this._restoreRoutingState();

		const hasBindings =
			this._extensionUIContext ||
			this._extensionCommandContextActions ||
			this._extensionShutdownHandler ||
			this._extensionErrorListener;
		if (this._extensionRunner && hasBindings) {
			await this._extensionRunner.emit({
				type: "session_start",
				reason: "reload",
			});
			await this.extendResourcesFromExtensions("reload");
		}
	}

	async reloadConfig(): Promise<void> {
		await this.settingsManager.reload();
	}

	// =========================================================================
	// Auto-Retry
	// =========================================================================

	/**
	 * Check if an error is retryable (overloaded, rate limit, server errors).
	 * Context overflow errors are NOT retryable (handled by compaction instead).
	 */
	private _isRetryableError(message: AssistantMessage): boolean {
		if (message.stopReason !== "error" || !message.errorMessage) return false;

		// Context overflow is handled by compaction, not retry
		const contextWindow = this.model?.contextWindow ?? 0;
		if (isContextOverflow(message, contextWindow)) return false;

		if (this._isAnthropicOAuthSubscriptionRateLimit(message)) return false;

		const err = message.errorMessage;

		// Quota exhaustion looks transient by wording but is not: retrying only
		// burns backoff before failing the same way.
		if (
			/usage limit|usage_limit_reached|usage_not_included|insufficient.?quota/i.test(
				err,
			)
		) {
			return false;
		}

		// Match: overloaded_error, provider returned error, rate limit, 429, 500, 502, 503, 504, service unavailable, network/connection errors, fetch failed, terminated, retry delay exceeded
		// Also matches Alibaba/DashScope burst rate limit: "Request rate increased too quickly"
		// Also matches Codex structured codes: server_is_overloaded, resource_exhausted, capacity_exceeded
		return /overloaded|provider.?returned.?error|rate.?limit|rate.?increased|too many requests|429|500|502|503|504|service.?unavailable|server.?error|internal.?error|network.?error|connection.?error|connection.?refused|other side closed|fetch failed|upstream.?connect|reset before headers|socket hang up|timed? out|timeout|terminated|retry delay|resource.?exhausted|capacity.?exceeded|temporarily.?unavailable/i.test(
			err,
		);
	}

	private _isAnthropicOAuthSubscriptionRateLimit(
		message: AssistantMessage,
	): boolean {
		const model = this.model;
		if (
			!model ||
			message.provider !== "anthropic" ||
			model.provider !== "anthropic"
		) {
			return false;
		}
		if (!this._modelRegistry.isUsingOAuth(model)) {
			return false;
		}
		return /rate_limit_error|account'?s rate limit/i.test(
			message.errorMessage ?? "",
		);
	}

	/**
	 * Handle retryable errors with exponential backoff.
	 * @returns true if retry was initiated, false if max retries exceeded or disabled
	 */
	private async _handleRetryableError(
		message: AssistantMessage,
	): Promise<boolean> {
		const settings = this.settingsManager.getRetrySettings();
		if (!settings.enabled) {
			this._resolveRetry();
			return false;
		}

		// Retry promise is created synchronously in _handleAgentEvent for agent_end.
		// Keep a defensive fallback here in case a future refactor bypasses that path.
		if (!this._retryPromise) {
			this._retryPromise = new Promise((resolve) => {
				this._retryResolve = resolve;
			});
		}

		this._retryAttempt++;

		if (this._retryAttempt > settings.maxRetries) {
			// Max retries exceeded, emit final failure and reset
			this._emit({
				type: "auto_retry_end",
				success: false,
				attempt: this._retryAttempt - 1,
				finalError: message.errorMessage,
			});
			this._retryAttempt = 0;
			this._resolveRetry(); // Resolve so waitForRetry() completes
			return false;
		}

		const delayMs = settings.baseDelayMs * 2 ** (this._retryAttempt - 1);

		this._emit({
			type: "auto_retry_start",
			attempt: this._retryAttempt,
			maxAttempts: settings.maxRetries,
			delayMs,
			errorMessage: message.errorMessage || "Unknown error",
		});

		// Remove error message from agent state (keep in session for history)
		const messages = this.agent.state.messages;
		if (
			messages.length > 0 &&
			messages[messages.length - 1].role === "assistant"
		) {
			this.agent.state.messages = messages.slice(0, -1);
			this._invalidateContextUsageCache();
		}

		// Wait with exponential backoff (abortable)
		this._retryAbortController = new AbortController();
		try {
			await sleep(delayMs, this._retryAbortController.signal);
		} catch {
			// Aborted during sleep - emit end event so UI can clean up
			const attempt = this._retryAttempt;
			this._retryAttempt = 0;
			this._retryAbortController = undefined;
			this._emit({
				type: "auto_retry_end",
				success: false,
				attempt,
				finalError: "Retry cancelled",
			});
			this._resolveRetry();
			return false;
		}
		this._retryAbortController = undefined;

		// Retry via continue() - use setTimeout to break out of event handler chain
		setTimeout(() => {
			this.agent.continue().catch(() => {
				// Retry failed - will be caught by next agent_end
			});
		}, 0);

		return true;
	}

	/**
	 * Cancel in-progress retry.
	 */
	abortRetry(): void {
		this._retryAbortController?.abort();
		// Note: _retryAttempt is reset in the catch block of _autoRetry
		this._resolveRetry();
	}

	/**
	 * Wait for any in-progress retry to complete.
	 * Returns immediately if no retry is in progress.
	 */
	private async waitForRetry(): Promise<void> {
		if (!this._retryPromise) {
			return;
		}

		await this._retryPromise;
		await this.agent.waitForIdle();
	}

	/** Whether auto-retry is currently in progress */
	get isRetrying(): boolean {
		return this._retryPromise !== undefined;
	}

	/** Whether auto-retry is enabled */
	get autoRetryEnabled(): boolean {
		return this.settingsManager.getRetryEnabled();
	}

	/**
	 * Toggle auto-retry setting.
	 */
	setAutoRetryEnabled(enabled: boolean): void {
		this.settingsManager.setRetryEnabled(enabled);
	}

	// =========================================================================
	// Bash Execution
	// =========================================================================

	/**
	 * Execute a bash command.
	 * Adds result to agent context and session.
	 * @param command The bash command to execute
	 * @param onChunk Optional streaming callback for output
	 * @param options.excludeFromContext If true, command output won't be sent to LLM (!! prefix)
	 * @param options.operations Custom BashOperations for remote execution
	 */
	async executeBash(
		command: string,
		onChunk?: (chunk: string) => void,
		options?: { excludeFromContext?: boolean; operations?: BashOperations },
	): Promise<BashResult> {
		this._bashAbortController = new AbortController();

		// Apply command prefix if configured (e.g., "shopt -s expand_aliases" for alias support)
		const prefix = this.settingsManager.getShellCommandPrefix();
		const resolvedCommand = prefix ? `${prefix}\n${command}` : command;

		try {
			const result = await executeBashWithOperations(
				resolvedCommand,
				this.sessionManager.getCwd(),
				options?.operations ?? createLocalBashOperations(),
				{
					onChunk,
					signal: this._bashAbortController.signal,
				},
			);

			this.recordBashResult(command, result, options);
			return result;
		} finally {
			this._bashAbortController = undefined;
		}
	}

	/**
	 * Record a bash execution result in session history.
	 * Used by executeBash and by extensions that handle bash execution themselves.
	 */
	recordBashResult(
		command: string,
		result: BashResult,
		options?: { excludeFromContext?: boolean },
	): void {
		const bashMessage: BashExecutionMessage = {
			role: "bashExecution",
			command,
			output: result.output,
			exitCode: result.exitCode,
			cancelled: result.cancelled,
			truncated: result.truncated,
			fullOutputPath: result.fullOutputPath,
			timestamp: Date.now(),
			excludeFromContext: options?.excludeFromContext,
		};
		this._workingState = noteBashActivity(
			this._workingState,
			{ command },
			{
				text: result.output,
				fullOutputPath: result.fullOutputPath,
				isError: (result.exitCode ?? 0) !== 0 || result.cancelled,
			},
		);

		// If agent is streaming, defer adding to avoid breaking tool_use/tool_result ordering
		if (this.isStreaming) {
			// Queue for later - will be flushed on agent_end
			this._pendingBashMessages.push(bashMessage);
		} else {
			// Add to agent state immediately
			this.agent.state.messages.push(bashMessage);
			this._invalidateContextUsageCache();

			// Save to session
			this.sessionManager.appendMessage(bashMessage);
		}
	}

	/**
	 * Cancel running bash command.
	 */
	abortBash(): void {
		this._bashAbortController?.abort();
	}

	/** Whether a bash command is currently running */
	get isBashRunning(): boolean {
		return this._bashAbortController !== undefined;
	}

	/** Whether there are pending bash messages waiting to be flushed */
	get hasPendingBashMessages(): boolean {
		return this._pendingBashMessages.length > 0;
	}

	/**
	 * Flush pending bash messages to agent state and session.
	 * Called after agent turn completes to maintain proper message ordering.
	 */
	private _flushPendingBashMessages(): void {
		if (this._pendingBashMessages.length === 0) return;

		for (const bashMessage of this._pendingBashMessages) {
			// Add to agent state
			this.agent.state.messages.push(bashMessage);
			this._invalidateContextUsageCache();

			// Save to session
			this.sessionManager.appendMessage(bashMessage);
		}

		this._pendingBashMessages = [];
	}

	// =========================================================================
	// Session Management
	// =========================================================================

	/**
	 * Set a display name for the current session.
	 */
	setSessionName(name: string): void {
		this.sessionManager.appendSessionInfo(name);
	}

	// =========================================================================
	// Tree Navigation
	// =========================================================================

	/**
	 * Navigate to a different node in the session tree.
	 * Unlike fork() which creates a new session file, this stays in the same file.
	 *
	 * @param targetId The entry ID to navigate to
	 * @param options.summarize Whether user wants to summarize abandoned branch
	 * @param options.customInstructions Custom instructions for summarizer
	 * @param options.replaceInstructions If true, customInstructions replaces the default prompt
	 * @param options.label Label to attach to the branch summary entry
	 * @returns Result with editorText (if user message) and cancelled status
	 */
	async navigateTree(
		targetId: string,
		options: {
			summarize?: boolean;
			customInstructions?: string;
			replaceInstructions?: boolean;
			label?: string;
		} = {},
	): Promise<{
		editorText?: string;
		cancelled: boolean;
		aborted?: boolean;
		summaryEntry?: BranchSummaryEntry;
	}> {
		const oldLeafId = this.sessionManager.getLeafId();

		// No-op if already at target
		if (targetId === oldLeafId) {
			return { cancelled: false };
		}

		// Model required for summarization
		if (options.summarize && !this.model) {
			throw new Error("No model available for summarization");
		}

		const targetEntry = this.sessionManager.getEntry(targetId);
		if (!targetEntry) {
			throw new Error(`Entry ${targetId} not found`);
		}

		// Collect entries to summarize (from old leaf to common ancestor)
		const { entries: entriesToSummarize, commonAncestorId } =
			collectEntriesForBranchSummary(this.sessionManager, oldLeafId, targetId);

		// Prepare event data - mutable so extensions can override
		let customInstructions = options.customInstructions;
		let replaceInstructions = options.replaceInstructions;
		let label = options.label;

		const preparation: TreePreparation = {
			targetId,
			oldLeafId,
			commonAncestorId,
			entriesToSummarize,
			userWantsSummary: options.summarize ?? false,
			customInstructions,
			replaceInstructions,
			label,
		};

		// Set up abort controller for summarization
		this._branchSummaryAbortController = new AbortController();
		let extensionSummary: { summary: string; details?: unknown } | undefined;
		let fromExtension = false;

		// Emit session_before_tree event
		if (this._extensionRunner?.hasHandlers("session_before_tree")) {
			const result = (await this._extensionRunner.emit({
				type: "session_before_tree",
				preparation,
				signal: this._branchSummaryAbortController.signal,
			})) as SessionBeforeTreeResult | undefined;

			if (result?.cancel) {
				return { cancelled: true };
			}

			if (result?.summary && options.summarize) {
				extensionSummary = result.summary;
				fromExtension = true;
			}

			// Allow extensions to override instructions and label
			if (result?.customInstructions !== undefined) {
				customInstructions = result.customInstructions;
			}
			if (result?.replaceInstructions !== undefined) {
				replaceInstructions = result.replaceInstructions;
			}
			if (result?.label !== undefined) {
				label = result.label;
			}
		}

		// Run default summarizer if needed
		let summaryText: string | undefined;
		let summaryDetails: unknown;
		if (
			options.summarize &&
			entriesToSummarize.length > 0 &&
			!extensionSummary
		) {
			const model = this.model!;
			const { apiKey, headers } = await this._getRequiredRequestAuth(model);
			const branchSummarySettings =
				this.settingsManager.getBranchSummarySettings();
			const result = await generateBranchSummary(entriesToSummarize, {
				model,
				apiKey,
				headers,
				signal: this._branchSummaryAbortController.signal,
				customInstructions,
				replaceInstructions,
				reserveTokens: branchSummarySettings.reserveTokens,
			});
			this._branchSummaryAbortController = undefined;
			if (result.aborted) {
				return { cancelled: true, aborted: true };
			}
			if (result.error) {
				throw new Error(result.error);
			}
			summaryText = result.summary;
			summaryDetails = {
				readFiles: result.readFiles || [],
				modifiedFiles: result.modifiedFiles || [],
			};
		} else if (extensionSummary) {
			summaryText = extensionSummary.summary;
			summaryDetails = extensionSummary.details;
		}

		// Determine the new leaf position based on target type
		let newLeafId: string | null;
		let editorText: string | undefined;

		if (targetEntry.type === "message" && targetEntry.message.role === "user") {
			// User message: leaf = parent (null if root), text goes to editor
			newLeafId = targetEntry.parentId;
			editorText = this._extractUserMessageText(targetEntry.message.content);
		} else if (targetEntry.type === "custom_message") {
			// Custom message: leaf = parent (null if root), text goes to editor
			newLeafId = targetEntry.parentId;
			editorText =
				typeof targetEntry.content === "string"
					? targetEntry.content
					: targetEntry.content
							.filter(
								(c): c is { type: "text"; text: string } => c.type === "text",
							)
							.map((c) => c.text)
							.join("");
		} else {
			// Non-user message: leaf = selected node
			newLeafId = targetId;
		}

		// Switch leaf (with or without summary)
		// Summary is attached at the navigation target position (newLeafId), not the old branch
		let summaryEntry: BranchSummaryEntry | undefined;
		if (summaryText) {
			// Create summary at target position (can be null for root)
			const summaryId = this.sessionManager.branchWithSummary(
				newLeafId,
				summaryText,
				summaryDetails,
				fromExtension,
			);
			summaryEntry = this.sessionManager.getEntry(
				summaryId,
			) as BranchSummaryEntry;

			// Attach label to the summary entry
			if (label) {
				this.sessionManager.appendLabelChange(summaryId, label);
			}
		} else if (newLeafId === null) {
			// No summary, navigating to root - reset leaf
			this.sessionManager.resetLeaf();
		} else {
			// No summary, navigating to non-root
			this.sessionManager.branch(newLeafId);
		}

		// Attach label to target entry when not summarizing (no summary entry to label)
		if (label && !summaryText) {
			this.sessionManager.appendLabelChange(targetId, label);
		}

		// Update agent state
		const sessionContext = this.sessionManager.buildSessionContext();
		this.agent.state.messages = sessionContext.messages;
		this._invalidateContextUsageCache();
		this._rebuildRuntimeClaimStoreFromCurrentMessages();
		this._rebuildReviewableArtifactLedgerFromSessionBranch();
		this._resetWorkingStateFromCurrentMessages();
		this._restoreRoutingState();
		if (summaryText) {
			this._workingState = noteSummaryContext(
				this._workingState,
				summaryText,
				"branch",
			);
		}

		// Emit session_tree event
		if (this._extensionRunner) {
			await this._extensionRunner.emit({
				type: "session_tree",
				newLeafId: this.sessionManager.getLeafId(),
				oldLeafId,
				summaryEntry,
				fromExtension: summaryText ? fromExtension : undefined,
			});
		}

		// Emit to custom tools

		this._branchSummaryAbortController = undefined;
		return { editorText, cancelled: false, summaryEntry };
	}

	private _extractUserMessageText(
		content: string | Array<{ type: string; text?: string }>,
	): string {
		if (typeof content === "string") return content;
		if (Array.isArray(content)) {
			return content
				.filter((c): c is { type: "text"; text: string } => c.type === "text")
				.map((c) => c.text)
				.join("");
		}
		return "";
	}

	/**
	 * Get session statistics.
	 */
	getSessionStats(): SessionStats {
		const state = this.state;
		const userMessages = state.messages.filter((m) => m.role === "user").length;
		const assistantMessages = state.messages.filter(
			(m) => m.role === "assistant",
		).length;
		const toolResults = state.messages.filter(
			(m) => m.role === "toolResult",
		).length;

		let toolCalls = 0;
		let totalInput = 0;
		let totalOutput = 0;
		let totalCacheRead = 0;
		let totalCacheWrite = 0;
		let totalCost = 0;

		for (const message of state.messages) {
			if (message.role === "assistant") {
				const assistantMsg = message as AssistantMessage;
				toolCalls += assistantMsg.content.filter(
					(c) => c.type === "toolCall",
				).length;
				totalInput += assistantMsg.usage.input;
				totalOutput += assistantMsg.usage.output;
				totalCacheRead += assistantMsg.usage.cacheRead;
				totalCacheWrite += assistantMsg.usage.cacheWrite;
				totalCost += assistantMsg.usage.cost.total;
			}
		}

		return {
			sessionFile: this.sessionFile,
			sessionId: this.sessionId,
			userMessages,
			assistantMessages,
			toolCalls,
			toolResults,
			totalMessages: state.messages.length,
			tokens: {
				input: totalInput,
				output: totalOutput,
				cacheRead: totalCacheRead,
				cacheWrite: totalCacheWrite,
				total: totalInput + totalOutput + totalCacheRead + totalCacheWrite,
			},
			cost: totalCost,
			contextUsage: this.getContextUsage(),
		};
	}

	/** Cached getContextUsage() result; see CONTEXT_USAGE_CACHE_MS. */
	private _contextUsageCache:
		| {
				value: ContextUsage | undefined;
				computedAt: number;
				model: Model<Api> | undefined;
				contextWindow: number | undefined;
		  }
		| undefined;

	/**
	 * Drop the cached context usage so the next getContextUsage() call
	 * recomputes. Called whenever the message list is structurally changed
	 * (message pushed/replaced, compaction, agent_end).
	 */
	private _invalidateContextUsageCache(): void {
		this._contextUsageCache = undefined;
	}

	getContextUsage(): ContextUsage | undefined {
		const now = Date.now();
		const cached = this._contextUsageCache;
		const model = this.model;
		if (
			cached &&
			cached.model === model &&
			cached.contextWindow === model?.contextWindow &&
			now - cached.computedAt < CONTEXT_USAGE_CACHE_MS
		) {
			return cached.value;
		}
		const value = this._computeContextUsage();
		this._contextUsageCache = {
			value,
			computedAt: now,
			model,
			contextWindow: model?.contextWindow,
		};
		return value;
	}

	private _computeContextUsage(): ContextUsage | undefined {
		const model = this.model;
		if (!model) return undefined;

		const contextWindow = model.contextWindow ?? 0;
		if (contextWindow <= 0) return undefined;

		// After compaction, the last assistant usage reflects pre-compaction context size.
		// We can only trust usage from an assistant that responded after the latest compaction.
		// If no such assistant exists, context token count is unknown until the next LLM response.
		const branchEntries = this.sessionManager.getBranch();
		const latestCompaction = getLatestCompactionEntry(branchEntries);

		// Use the same validity/boundary selector as the pressure guards. A later
		// zero-usage completion must not hide a valid post-compaction baseline.
		const estimate = estimateContextTokens(this.messages);
		const usageMessage =
			estimate.lastUsageIndex === null
				? undefined
				: this.messages[estimate.lastUsageIndex];
		if (
			latestCompaction &&
			(!usageMessage ||
				usageMessage.timestamp <=
					new Date(latestCompaction.timestamp).getTime())
		) {
			return { tokens: null, contextWindow, percent: null, source: "unknown" };
		}
		const percent = (estimate.tokens / contextWindow) * 100;

		return {
			tokens: estimate.tokens,
			contextWindow,
			percent,
			source:
				estimate.lastUsageIndex === null ? "estimated" : "usage-plus-estimate",
		};
	}

	/**
	 * Export session to HTML.
	 * @param outputPath Optional output path (defaults to session directory)
	 * @returns Path to exported file
	 */
	async exportToHtml(outputPath?: string): Promise<string> {
		const themeName = this.settingsManager.getTheme();

		// Create tool renderer if we have an extension runner (for custom tool HTML rendering)
		const toolRenderer: ToolHtmlRenderer = createToolHtmlRenderer({
			getToolDefinition: (name) => this.getToolDefinition(name),
			theme,
			cwd: this.sessionManager.getCwd(),
		});

		return await exportSessionToHtml(this.sessionManager, this.state, {
			outputPath,
			themeName,
			toolRenderer,
		});
	}

	/**
	 * Export the current session branch to a JSONL file.
	 * Writes the session header followed by all entries on the current branch path.
	 * @param outputPath Target file path. If omitted, generates a timestamped file in cwd.
	 * @returns The resolved output file path.
	 */
	exportToJsonl(outputPath?: string): string {
		const filePath = resolve(
			outputPath ??
				`session-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`,
		);
		const dir = dirname(filePath);
		if (!existsSync(dir)) {
			mkdirSync(dir, { recursive: true });
		}

		const header: SessionHeader = {
			type: "session",
			version: CURRENT_SESSION_VERSION,
			id: this.sessionManager.getSessionId(),
			timestamp: new Date().toISOString(),
			cwd: this.sessionManager.getCwd(),
		};

		const branchEntries = this.sessionManager.getBranch();
		const lines = [JSON.stringify(header)];

		// Re-chain parentIds to form a linear sequence
		let prevId: string | null = null;
		for (const entry of branchEntries) {
			const linear = { ...entry, parentId: prevId };
			lines.push(JSON.stringify(linear));
			prevId = entry.id;
		}

		writeFileSync(filePath, `${lines.join("\n")}\n`);
		return filePath;
	}

	// =========================================================================
	// Utilities
	// =========================================================================

	/**
	 * Get text content of last assistant message.
	 * Useful for /copy command.
	 * @returns Text content, or undefined if no assistant message exists
	 */
	getLastAssistantText(): string | undefined {
		const lastAssistant = this.messages
			.slice()
			.reverse()
			.find((m) => {
				if (m.role !== "assistant") return false;
				const msg = m as AssistantMessage;
				// Skip aborted messages with no content
				if (msg.stopReason === "aborted" && msg.content.length === 0)
					return false;
				return true;
			});

		if (!lastAssistant) return undefined;

		let text = "";
		for (const content of (lastAssistant as AssistantMessage).content) {
			if (content.type === "text") {
				text += content.text;
			}
		}
		// Voice and copy read plain text: the witness's line is its sentence, not a tag.
		text = stripNextModeTags(unwrapWitnessTags(text));

		return text.trim() || undefined;
	}

	// =========================================================================
	// Extension System
	// =========================================================================

	/**
	 * Check if extensions have handlers for a specific event type.
	 */
	hasExtensionHandlers(eventType: string): boolean {
		return this._extensionRunner?.hasHandlers(eventType) ?? false;
	}

	/**
	 * Get the extension runner (for setting UI context and error handlers).
	 */
	get extensionRunner(): ExtensionRunner | undefined {
		return this._extensionRunner;
	}
}
