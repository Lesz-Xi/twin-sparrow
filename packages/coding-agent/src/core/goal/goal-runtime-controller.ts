import type { AgentMessage } from "@twin-sparrow/agent";
import type { AssistantMessage, Model } from "@twin-sparrow/ai";
import {
	parseGoalCommand,
	parseSubgoalCommand,
} from "../commands/goal-command.js";
import {
	collectGoalEvidenceFromMessages,
	summarizeGoalToolOutputs,
} from "./goal-evidence.js";
import { buildGoalJudgePrompt, parseGoalJudgeResponse } from "./goal-judge.js";
import { GoalManager } from "./goal-manager.js";
import type {
	GoalDecision,
	GoalJudgeResult,
	StandingGoalState,
} from "./goal-types.js";

const STANDING_GOAL_CUSTOM_TYPE = "standing_goal";

interface StandingGoalSnapshot {
	version: 1;
	state: StandingGoalState | null;
}

interface StandingGoalRestoreResult {
	found: boolean;
	state?: StandingGoalState;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is readonly string[] {
	return (
		Array.isArray(value) && value.every((item) => typeof item === "string")
	);
}

function isGoalAutonomyLevel(
	value: unknown,
): value is StandingGoalState["autonomyLevel"] {
	return (
		value === "manual" || value === "suggestive" || value === "bounded-auto"
	);
}

function isGoalCompanionPolicy(
	value: unknown,
): value is StandingGoalState["companionPolicy"] {
	return (
		value === "preserve-active" ||
		value === "solaris-biased" ||
		value === "atoman-biased" ||
		value === "balanced"
	);
}

function isStandingGoalStatus(
	value: unknown,
): value is StandingGoalState["status"] {
	return (
		value === "active" ||
		value === "paused" ||
		value === "done" ||
		value === "blocked" ||
		value === "cleared"
	);
}

function isGoalEvidenceArray(
	value: unknown,
): value is StandingGoalState["evidence"] {
	if (!Array.isArray(value)) return false;
	return value.every((item) => {
		if (!isRecord(item)) return false;
		const kind = item.kind;
		return (
			(kind === "assistant-response" ||
				kind === "tool-output" ||
				kind === "manual") &&
			typeof item.summary === "string" &&
			(item.location === undefined || typeof item.location === "string") &&
			typeof item.timestamp === "number"
		);
	});
}

function isStandingGoalState(
	value: unknown,
	sessionId: string,
): value is StandingGoalState {
	if (!isRecord(value)) return false;
	if (value.sessionId !== sessionId) return false;
	return (
		typeof value.id === "string" &&
		typeof value.goal === "string" &&
		isStandingGoalStatus(value.status) &&
		isGoalAutonomyLevel(value.autonomyLevel) &&
		isGoalCompanionPolicy(value.companionPolicy) &&
		isStringArray(value.criteria) &&
		isStringArray(value.constraints) &&
		isGoalEvidenceArray(value.evidence) &&
		typeof value.turnsUsed === "number" &&
		typeof value.maxTurns === "number" &&
		typeof value.consecutiveParseFailures === "number" &&
		typeof value.createdAt === "number" &&
		typeof value.updatedAt === "number" &&
		(value.lastVerdict === undefined ||
			value.lastVerdict === "done" ||
			value.lastVerdict === "continue" ||
			value.lastVerdict === "blocked" ||
			value.lastVerdict === "skipped") &&
		(value.lastReason === undefined || typeof value.lastReason === "string") &&
		(value.pausedReason === undefined ||
			typeof value.pausedReason === "string") &&
		(value.nextMove === undefined || typeof value.nextMove === "string")
	);
}

function parseStandingGoalSnapshot(
	data: unknown,
	sessionId: string,
): StandingGoalRestoreResult {
	if (!isRecord(data) || data.version !== 1 || !("state" in data)) {
		return { found: false };
	}
	if (data.state === null) {
		return { found: true };
	}
	if (!isStandingGoalState(data.state, sessionId)) {
		return { found: false };
	}
	return {
		found: true,
		state: data.state.status === "cleared" ? undefined : data.state,
	};
}

export function createStandingGoalSnapshot(
	state: StandingGoalState | undefined,
): StandingGoalSnapshot {
	return { version: 1, state: state ?? null };
}

function assistantMessageToPlainText(message: AssistantMessage): string {
	return message.content
		.filter(
			(
				content,
			): content is Extract<
				(typeof message.content)[number],
				{ type: "text" }
			> => content.type === "text",
		)
		.map((content) => content.text)
		.join("\n")
		.trim();
}

function findLatestAssistantMessage(
	messages: readonly AgentMessage[],
): AssistantMessage | undefined {
	for (let index = messages.length - 1; index >= 0; index--) {
		const message = messages[index];
		if (message.role === "assistant") {
			return message as AssistantMessage;
		}
	}
	return undefined;
}

export interface GoalArtifactGateConstraint {
	readonly label: string;
	readonly state: "locked" | "ready" | "blocked" | "stale";
	readonly reasons: readonly string[];
}

export function constrainGoalJudgeByArtifactGate(
	result: GoalJudgeResult,
	gate: GoalArtifactGateConstraint | undefined,
): GoalJudgeResult {
	if (!gate || gate.state === "ready" || result.verdict !== "done") {
		return result;
	}
	return {
		...result,
		verdict: gate.state === "blocked" ? "blocked" : "continue",
		reason: `${gate.label} acceptance gate is ${gate.state}: ${gate.reasons.join(" ")}`,
		nextMove:
			gate.state === "blocked"
				? "Resolve the failed artifact evaluation before closing the goal."
				: "Complete the unresolved artifact verification before closing the goal.",
	};
}

export interface GoalRuntimeControllerDeps {
	readonly sessionId: string;
	getBranch(): readonly {
		readonly type: string;
		readonly customType?: string;
		readonly data?: unknown;
	}[];
	appendCustomEntry(customType: string, data?: unknown): string;
	prompt(text: string, options?: Record<string, unknown>): Promise<void>;
	streamFn: (
		model: Model<string>,
		input: Record<string, unknown>,
		options: Record<string, unknown>,
	) => unknown;
	getModel(): Model<string> | undefined;
	isStreaming(): boolean;
	isCompacting(): boolean;
	hasQueuedUserInput(): boolean;
	getArtifactAcceptanceGate?(): GoalArtifactGateConstraint | undefined;
	showStatus(message: string): void;
	showWarning(message: string): void;
}

export class GoalRuntimeController {
	private readonly deps: GoalRuntimeControllerDeps;
	private manager: GoalManager | undefined = undefined;
	private managerSessionId: string | undefined = undefined;
	private continuationTimer: ReturnType<typeof setTimeout> | undefined =
		undefined;

	constructor(deps: GoalRuntimeControllerDeps) {
		this.deps = deps;
	}

	destroy(): void {
		this.clearContinuationTimer();
		this.manager = undefined;
		this.managerSessionId = undefined;
	}

	getManager(): GoalManager {
		const sessionId = this.deps.sessionId;
		if (!this.manager || this.managerSessionId !== sessionId) {
			this.manager = new GoalManager({
				sessionId,
				initialState: this.restoreLatestStandingGoalState(sessionId),
			});
			this.managerSessionId = sessionId;
		}
		return this.manager;
	}

	// ----- persistence -----

	private restoreLatestStandingGoalState(
		sessionId: string,
	): StandingGoalState | undefined {
		const branch = this.deps.getBranch();
		for (let index = branch.length - 1; index >= 0; index--) {
			const entry = branch[index];
			if (
				!entry ||
				entry.type !== "custom" ||
				entry.customType !== STANDING_GOAL_CUSTOM_TYPE
			) {
				continue;
			}
			const restored = parseStandingGoalSnapshot(entry.data, sessionId);
			if (restored.found) {
				return restored.state;
			}
		}
		return undefined;
	}

	private persistState(state: StandingGoalState | undefined): void {
		this.deps.appendCustomEntry(
			STANDING_GOAL_CUSTOM_TYPE,
			createStandingGoalSnapshot(state),
		);
	}

	// ----- command execution -----

	async handleGoalCommand(text: string): Promise<void> {
		if (this.deps.isCompacting()) {
			this.deps.showWarning(
				"Wait for compaction to finish before running /goal.",
			);
			return;
		}

		const parsed = parseGoalCommand(text);
		if (!parsed) return;
		if ("error" in parsed) {
			this.deps.showWarning(parsed.error);
			return;
		}

		const manager = this.getManager();
		if (
			this.deps.isStreaming() &&
			(parsed.action === "set" ||
				parsed.action === "resume" ||
				parsed.action === "continue")
		) {
			this.deps.showWarning(
				"Agent is running — use /goal status, /goal pause, /goal auto, or /goal clear mid-run.",
			);
			return;
		}

		switch (parsed.action) {
			case "status":
				this.deps.showStatus(manager.statusLine());
				return;
			case "pause": {
				const state = manager.pause("user-paused");
				if (state) this.persistState(state);
				this.deps.showStatus(
					state ? `Goal paused: ${state.goal}` : "No goal set.",
				);
				return;
			}
			case "resume": {
				const state = manager.resume();
				if (state) this.persistState(state);
				this.deps.showStatus(
					state ? `Goal resumed: ${state.goal}` : "No goal to resume.",
				);
				return;
			}
			case "clear": {
				this.clearContinuationTimer();
				const cleared = manager.clear();
				if (cleared) this.persistState(cleared);
				this.deps.showStatus(cleared ? "Goal cleared." : "No active goal.");
				return;
			}
			case "continue": {
				const state = manager.state;
				const continuationPrompt = manager.nextContinuationPrompt();
				if (!state || state.status !== "active" || !continuationPrompt) {
					this.deps.showWarning("No active goal to continue.");
					return;
				}
				await this.submitContinuation(state.id, continuationPrompt, "manual");
				return;
			}
			case "autonomy": {
				const state = manager.setAutonomyLevel(parsed.level);
				if (state) this.persistState(state);
				const label =
					parsed.level === "bounded-auto"
						? "auto armed for one bounded continuation"
						: parsed.level === "manual"
							? "manual"
							: "suggestive";
				this.deps.showStatus(
					state ? `Goal autonomy: ${label}.` : "No goal set.",
				);
				return;
			}
			case "add-constraint": {
				try {
					const constraint = manager.addConstraint(parsed.constraint);
					this.persistState(manager.state);
					this.deps.showStatus(
						`Added constraint ${manager.state?.constraints.length ?? 0}: ${constraint}`,
					);
				} catch (error) {
					this.deps.showWarning(
						error instanceof Error ? error.message : String(error),
					);
				}
				return;
			}
			case "constraints":
				this.deps.showStatus(
					`${manager.statusLine()}\n${this.formatConstraints()}`,
				);
				return;
			case "evidence":
				this.deps.showStatus(
					`${manager.statusLine()}\n${this.formatEvidence()}`,
				);
				return;
			case "budget": {
				const state = manager.setMaxTurns(parsed.maxTurns);
				if (state) this.persistState(state);
				this.deps.showStatus(
					state
						? `Goal budget: ${state.turnsUsed}/${state.maxTurns} turns.`
						: "No goal set.",
				);
				return;
			}
			case "set": {
				try {
					const state = manager.set(parsed.goal);
					this.persistState(state);
					this.deps.showStatus(
						`Goal set (${state.maxTurns}-turn budget): ${state.goal}`,
					);
				} catch (error) {
					this.deps.showWarning(
						error instanceof Error ? error.message : String(error),
					);
				}
				return;
			}
		}
	}

	handleSubgoalCommand(text: string): void {
		if (this.deps.isCompacting()) {
			this.deps.showWarning(
				"Wait for compaction to finish before running /subgoal.",
			);
			return;
		}

		const parsed = parseSubgoalCommand(text);
		if (!parsed) return;
		if ("error" in parsed) {
			this.deps.showWarning(parsed.error);
			return;
		}

		const manager = this.getManager();
		try {
			switch (parsed.action) {
				case "list":
					this.deps.showStatus(
						`${manager.statusLine()}\n${this.formatCriteria()}`,
					);
					return;
				case "clear": {
					const count = manager.clearCriteria();
					this.persistState(manager.state);
					this.deps.showStatus(
						count > 0
							? `Cleared ${count} goal criteria.`
							: "No criteria to clear.",
					);
					return;
				}
				case "remove": {
					const removed = manager.removeCriterion(parsed.index);
					this.persistState(manager.state);
					this.deps.showStatus(`Removed criterion ${parsed.index}: ${removed}`);
					return;
				}
				case "add": {
					const criterion = manager.addCriterion(parsed.text);
					this.persistState(manager.state);
					this.deps.showStatus(
						`Added criterion ${manager.state?.criteria.length ?? 0}: ${criterion}`,
					);
					return;
				}
			}
		} catch (error) {
			this.deps.showWarning(
				error instanceof Error ? error.message : String(error),
			);
		}
	}

	// ----- formatting -----

	formatCriteria(): string {
		const criteria = this.getManager().state?.criteria ?? [];
		if (criteria.length === 0) {
			return "No criteria set. Use /subgoal <criterion> to add one.";
		}
		return criteria
			.map((criterion, index) => `${index + 1}. ${criterion}`)
			.join("\n");
	}

	formatConstraints(): string {
		const constraints = this.getManager().state?.constraints ?? [];
		if (constraints.length === 0) {
			return "No constraints set. Use /goal constraint <constraint> to add one.";
		}
		return constraints
			.map((constraint, index) => `${index + 1}. ${constraint}`)
			.join("\n");
	}

	formatEvidence(): string {
		const evidence = this.getManager().state?.evidence ?? [];
		if (evidence.length === 0) {
			return "No goal evidence recorded yet.";
		}
		return evidence
			.slice(-10)
			.map((item, index) => {
				const location = item.location ? ` (${item.location})` : "";
				return `${index + 1}. ${item.kind}${location}: ${item.summary}`;
			})
			.join("\n");
	}

	// ----- observe-only judging -----

	async observeOnly(messages: readonly AgentMessage[]): Promise<void> {
		const manager = this.getManager();
		const state = manager.state;
		if (!state || state.status !== "active") {
			return;
		}

		const assistantMessage = findLatestAssistantMessage(messages);
		if (!assistantMessage) {
			return;
		}

		if (
			assistantMessage.stopReason === "aborted" ||
			assistantMessage.stopReason === "error"
		) {
			const decision = manager.evaluateAfterTurn({
				verdict: "skipped",
				reason: `assistant ${assistantMessage.stopReason}`,
			});
			this.persistState(manager.state);
			if (decision.verdict !== "skipped") {
				this.deps.showStatus(this.formatObservation(decision));
			}
			return;
		}

		try {
			const artifactGate = this.deps.getArtifactAcceptanceGate?.();
			const latestToolSummaries = [
				...summarizeGoalToolOutputs(messages),
				...(artifactGate
					? [
							`Artifact acceptance gate for ${artifactGate.label}: ${artifactGate.state}. ${artifactGate.reasons.join(" ")}`,
						]
					: []),
			];
			const collectedEvidence = collectGoalEvidenceFromMessages(messages);
			const judgeText = await this.invokeJudge(
				state,
				assistantMessage,
				latestToolSummaries,
			);
			const parsedJudgeResult = constrainGoalJudgeByArtifactGate(
				parseGoalJudgeResponse(judgeText),
				artifactGate,
			);
			const judgeResult = {
				...parsedJudgeResult,
				evidence: [...collectedEvidence, ...(parsedJudgeResult.evidence ?? [])],
			};
			const decision = manager.evaluateAfterTurn(judgeResult);
			this.persistState(manager.state);
			if (decision.verdict !== "skipped") {
				this.deps.showStatus(this.formatObservation(decision));
			}
			if (!parsedJudgeResult.parseFailed) {
				this.maybeScheduleAutoContinuation(decision);
			}
		} catch (error) {
			const reason = `judge failed: ${error instanceof Error ? error.message : String(error)}`;
			const decision = manager.evaluateAfterTurn({
				verdict: "continue",
				reason,
				parseFailed: true,
			});
			this.persistState(manager.state);
			this.deps.showWarning(this.formatObservation(decision));
		}
	}

	// ----- continuation eligibility -----

	canSubmitContinuation(
		goalId: string,
	): { ok: true } | { ok: false; reason: string } {
		const state = this.getManager().state;
		if (!state || state.id !== goalId || state.status !== "active") {
			return { ok: false, reason: "No active goal to continue." };
		}
		if (this.deps.isCompacting()) {
			return {
				ok: false,
				reason: "Wait for compaction to finish before continuing the goal.",
			};
		}
		if (this.deps.isStreaming()) {
			return {
				ok: false,
				reason: "Agent is already running; goal continuation held.",
			};
		}
		if (this.deps.hasQueuedUserInput()) {
			return {
				ok: false,
				reason: "Goal continuation held because Chief input is queued.",
			};
		}
		return { ok: true };
	}

	// ----- internal -----

	private formatObservation(decision: GoalDecision): string {
		const suffix = decision.shouldContinue
			? " (observe-only; continuation held)"
			: "";
		return `Goal judge: ${decision.verdict} — ${decision.reason}${suffix}`;
	}

	private async invokeJudge(
		state: StandingGoalState,
		assistantMessage: AssistantMessage,
		latestToolSummaries: readonly string[],
	): Promise<string> {
		const model = this.deps.getModel();
		if (!model) {
			return JSON.stringify({
				verdict: "skipped",
				reason: "no model available for judge",
			});
		}
		const latestAssistantText = assistantMessageToPlainText(assistantMessage);
		const prompt = buildGoalJudgePrompt({
			state,
			latestAssistantText,
			latestToolSummaries,
		});
		const stream = (await this.deps.streamFn(
			model,
			{
				messages: [{ role: "user", content: prompt, timestamp: Date.now() }],
			},
			{
				maxTokens: 700,
				reasoning: "minimal",
				cacheRetention: "none",
				sessionId: this.deps.sessionId,
				signal: AbortSignal.timeout(30_000),
			},
		)) as { result(): Promise<AssistantMessage> };
		const judgeMessage = await stream.result();
		return assistantMessageToPlainText(judgeMessage);
	}

	private clearContinuationTimer(): void {
		if (!this.continuationTimer) return;
		clearTimeout(this.continuationTimer);
		this.continuationTimer = undefined;
	}

	private scheduleContinuation(goalId: string, prompt: string): void {
		if (this.continuationTimer) return;
		this.continuationTimer = setTimeout(() => {
			this.continuationTimer = undefined;
			void this.submitContinuation(goalId, prompt, "auto");
		}, 0);
	}

	private maybeScheduleAutoContinuation(decision: GoalDecision): void {
		const manager = this.getManager();
		const state = manager.state;
		if (
			!state ||
			state.status !== "active" ||
			state.autonomyLevel !== "bounded-auto" ||
			!decision.shouldContinue ||
			!decision.continuationPrompt
		) {
			return;
		}

		const updated = manager.setAutonomyLevel("manual");
		if (!updated) return;
		this.persistState(updated);
		this.deps.showStatus(
			`Goal auto: scheduling one bounded continuation (${updated.turnsUsed}/${updated.maxTurns}).`,
		);
		this.scheduleContinuation(updated.id, decision.continuationPrompt);
	}

	private async submitContinuation(
		goalId: string,
		prompt: string,
		source: "manual" | "auto",
	): Promise<void> {
		const eligibility = this.canSubmitContinuation(goalId);
		// `in` discriminant narrows the reject branch under strict:false.
		if ("reason" in eligibility) {
			if (source === "manual") {
				this.deps.showWarning(eligibility.reason);
			}
			return;
		}

		this.deps.showStatus(
			source === "auto"
				? "Goal auto: submitting one bounded continuation."
				: "Goal continuation: submitting one bounded step.",
		);
		await this.deps.prompt(prompt, {
			expandPromptTemplates: false,
			preserveCompanion: true,
			source: "extension",
		});
	}
}
