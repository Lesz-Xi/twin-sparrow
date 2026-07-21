import { randomUUID } from "node:crypto";
import {
	DEFAULT_GOAL_MAX_CONSECUTIVE_PARSE_FAILURES,
	DEFAULT_GOAL_MAX_TURNS,
	type GoalAutonomyLevel,
	type GoalCompanionPolicy,
	type GoalDecision,
	type GoalJudgeResult,
	type GoalJudgeVerdict,
	type StandingGoalState,
} from "./goal-types.js";

const CONTINUATION_PROMPT_TEMPLATE = [
	"[Continuing toward your standing goal]",
	"Goal: {goal}",
	"",
	"Latest judge state:",
	"{judgeState}",
	"",
	"Recent evidence:",
	"{evidence}",
	"",
	"Continue working toward this goal. Take the next concrete step.",
	"If you believe the goal is complete, state so explicitly and stop.",
	"If you are blocked and need input from Chief, say so clearly and stop.",
].join("\n");

const CONTINUATION_PROMPT_WITH_CRITERIA_TEMPLATE = [
	"[Continuing toward your standing goal]",
	"Goal: {goal}",
	"",
	"Additional criteria:",
	"{criteria}",
	"",
	"Latest judge state:",
	"{judgeState}",
	"",
	"Recent evidence:",
	"{evidence}",
	"",
	"Continue working toward the goal and every additional criterion.",
	"Take the next concrete step. If everything is complete, state so explicitly and stop.",
	"If you are blocked and need input from Chief, say so clearly and stop.",
].join("\n");

const MAX_STORED_GOAL_EVIDENCE_ITEMS = 50;
const MAX_CONTINUATION_EVIDENCE_ITEMS = 5;

export interface GoalManagerOptions {
	sessionId: string;
	defaultMaxTurns?: number;
	maxConsecutiveParseFailures?: number;
	initialState?: StandingGoalState;
	now?: () => number;
	createId?: () => string;
}

export interface SetGoalOptions {
	maxTurns?: number;
	criteria?: readonly string[];
	constraints?: readonly string[];
	companionPolicy?: GoalCompanionPolicy;
	autonomyLevel?: GoalAutonomyLevel;
}

function normalizeLine(value: string | undefined, maxLength = 500): string {
	if (!value) return "";
	const normalized = value.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) return normalized;
	return `${normalized.slice(0, maxLength - 3)}...`;
}

function normalizeList(
	values: readonly string[] | undefined,
): readonly string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const value of values ?? []) {
		const normalized = normalizeLine(value);
		if (!normalized || seen.has(normalized)) {
			continue;
		}
		seen.add(normalized);
		result.push(normalized);
	}
	return result;
}

function normalizeMaxTurns(
	value: number | undefined,
	fallback: number,
): number {
	const candidate = Math.floor(value ?? fallback);
	return candidate > 0 ? candidate : fallback;
}

function normalizeReason(value: string | undefined): string {
	return normalizeLine(value, 300) || "no reason provided";
}

function renderCriteria(criteria: readonly string[]): string {
	return criteria
		.map((criterion, index) => `- ${index + 1}. ${criterion}`)
		.join("\n");
}

function renderEvidence(state: StandingGoalState): string {
	const recentEvidence = state.evidence.slice(-MAX_CONTINUATION_EVIDENCE_ITEMS);
	if (recentEvidence.length === 0) {
		return "- none yet";
	}
	return recentEvidence
		.map((evidence, index) => {
			const location = evidence.location ? ` (${evidence.location})` : "";
			return `- ${index + 1}. ${evidence.kind}${location}: ${evidence.summary}`;
		})
		.join("\n");
}

function renderJudgeState(state: StandingGoalState): string {
	const lines = [
		`- Last verdict: ${state.lastVerdict ?? "none"}`,
		`- Last reason: ${state.lastReason ?? "none"}`,
	];
	if (state.nextMove) {
		lines.push(`- Next move: ${state.nextMove}`);
	}
	return lines.join("\n");
}

function trimStoredEvidence(
	evidence: readonly StandingGoalState["evidence"][number][],
): StandingGoalState["evidence"] {
	return evidence.slice(-MAX_STORED_GOAL_EVIDENCE_ITEMS);
}

function applyTemplate(
	template: string,
	replacements: Readonly<Record<string, string>>,
): string {
	let result = template;
	for (const [key, value] of Object.entries(replacements)) {
		result = result.replaceAll(`{${key}}`, value);
	}
	return result;
}

export class GoalManager {
	private readonly sessionId: string;
	private readonly defaultMaxTurns: number;
	private readonly maxConsecutiveParseFailures: number;
	private readonly now: () => number;
	private readonly createId: () => string;
	private _state: StandingGoalState | undefined;

	constructor(options: GoalManagerOptions) {
		this.sessionId = options.sessionId;
		this.defaultMaxTurns = normalizeMaxTurns(
			options.defaultMaxTurns,
			DEFAULT_GOAL_MAX_TURNS,
		);
		this.maxConsecutiveParseFailures = normalizeMaxTurns(
			options.maxConsecutiveParseFailures,
			DEFAULT_GOAL_MAX_CONSECUTIVE_PARSE_FAILURES,
		);
		this.now = options.now ?? Date.now;
		this.createId = options.createId ?? randomUUID;
		this._state = options.initialState;
	}

	get state(): StandingGoalState | undefined {
		return this._state;
	}

	isActive(): boolean {
		return this._state?.status === "active";
	}

	hasGoal(): boolean {
		return this._state?.status === "active" || this._state?.status === "paused";
	}

	set(goal: string, options: SetGoalOptions = {}): StandingGoalState {
		const normalizedGoal = normalizeLine(goal, 1000);
		if (!normalizedGoal) {
			throw new Error("goal text is empty");
		}

		const timestamp = this.now();
		const state: StandingGoalState = {
			id: this.createId(),
			sessionId: this.sessionId,
			goal: normalizedGoal,
			status: "active",
			autonomyLevel: options.autonomyLevel ?? "manual",
			companionPolicy: options.companionPolicy ?? "preserve-active",
			criteria: normalizeList(options.criteria),
			constraints: normalizeList(options.constraints),
			evidence: [],
			turnsUsed: 0,
			maxTurns: normalizeMaxTurns(options.maxTurns, this.defaultMaxTurns),
			consecutiveParseFailures: 0,
			createdAt: timestamp,
			updatedAt: timestamp,
		};
		this._state = state;
		return state;
	}

	pause(reason = "user-paused"): StandingGoalState | undefined {
		if (!this._state) return undefined;
		this._state = {
			...this._state,
			status: "paused",
			pausedReason: normalizeReason(reason),
			updatedAt: this.now(),
		};
		return this._state;
	}

	resume(
		options: { resetBudget?: boolean } = {},
	): StandingGoalState | undefined {
		if (
			!this._state ||
			this._state.status === "cleared" ||
			this._state.status === "done"
		) {
			return undefined;
		}
		this._state = {
			...this._state,
			status: "active",
			turnsUsed: options.resetBudget === false ? this._state.turnsUsed : 0,
			pausedReason: undefined,
			updatedAt: this.now(),
		};
		return this._state;
	}

	clear(): StandingGoalState | undefined {
		if (!this._state) return undefined;
		const cleared = {
			...this._state,
			status: "cleared" as const,
			updatedAt: this.now(),
		};
		this._state = undefined;
		return cleared;
	}

	setAutonomyLevel(level: GoalAutonomyLevel): StandingGoalState | undefined {
		if (!this._state) return undefined;
		this._state = {
			...this._state,
			autonomyLevel: level,
			updatedAt: this.now(),
		};
		return this._state;
	}

	addCriterion(text: string): string {
		if (!this.hasGoal() || !this._state) {
			throw new Error("no active goal");
		}
		const normalized = normalizeLine(text);
		if (!normalized) {
			throw new Error("criterion text is empty");
		}
		if (this._state.criteria.includes(normalized)) {
			return normalized;
		}
		this._state = {
			...this._state,
			criteria: [...this._state.criteria, normalized],
			updatedAt: this.now(),
		};
		return normalized;
	}

	removeCriterion(index1Based: number): string {
		if (!this.hasGoal() || !this._state) {
			throw new Error("no active goal");
		}
		const index = Math.floor(index1Based) - 1;
		if (index < 0 || index >= this._state.criteria.length) {
			throw new Error(`index out of range (1..${this._state.criteria.length})`);
		}
		const removed = this._state.criteria[index];
		this._state = {
			...this._state,
			criteria: this._state.criteria.filter(
				(_, candidateIndex) => candidateIndex !== index,
			),
			updatedAt: this.now(),
		};
		return removed;
	}

	clearCriteria(): number {
		if (!this.hasGoal() || !this._state) {
			throw new Error("no active goal");
		}
		const previousCount = this._state.criteria.length;
		this._state = {
			...this._state,
			criteria: [],
			updatedAt: this.now(),
		};
		return previousCount;
	}

	addConstraint(text: string): string {
		if (!this.hasGoal() || !this._state) {
			throw new Error("no active goal");
		}
		const normalized = normalizeLine(text);
		if (!normalized) {
			throw new Error("constraint text is empty");
		}
		if (this._state.constraints.includes(normalized)) {
			return normalized;
		}
		this._state = {
			...this._state,
			constraints: [...this._state.constraints, normalized],
			updatedAt: this.now(),
		};
		return normalized;
	}

	setMaxTurns(maxTurns: number): StandingGoalState | undefined {
		if (!this.hasGoal() || !this._state) {
			return undefined;
		}
		this._state = {
			...this._state,
			maxTurns: normalizeMaxTurns(maxTurns, this._state.maxTurns),
			updatedAt: this.now(),
		};
		return this._state;
	}

	statusLine(): string {
		const state = this._state;
		if (!state || state.status === "cleared") {
			return "No active goal. Set one with /goal <text>.";
		}
		const turns = `${state.turnsUsed}/${state.maxTurns} turns`;
		const criteria =
			state.criteria.length > 0 ? `, ${state.criteria.length} criteria` : "";
		const constraints =
			state.constraints.length > 0
				? `, ${state.constraints.length} constraints`
				: "";
		const paused = state.pausedReason ? ` — ${state.pausedReason}` : "";
		if (state.status === "active") {
			return `⊙ Goal (active, ${turns}${criteria}${constraints}): ${state.goal}`;
		}
		if (state.status === "paused") {
			return `⏸ Goal (paused, ${turns}${criteria}${constraints}${paused}): ${state.goal}`;
		}
		if (state.status === "done") {
			return `✓ Goal done (${turns}${criteria}${constraints}): ${state.goal}`;
		}
		if (state.status === "blocked") {
			return `⊘ Goal blocked (${turns}${criteria}${constraints}): ${state.goal}`;
		}
		return `Goal (${state.status}, ${turns}${criteria}${constraints}): ${state.goal}`;
	}

	evaluateAfterTurn(result: GoalJudgeResult): GoalDecision {
		const state = this._state;
		if (!state || state.status !== "active") {
			return {
				status: state?.status,
				shouldContinue: false,
				continuationPrompt: undefined,
				verdict: "inactive",
				reason: "no active goal",
				message: "",
			};
		}

		const reason = normalizeReason(result.reason);
		const verdict: GoalJudgeVerdict = result.verdict;
		const evidence = trimStoredEvidence([
			...state.evidence,
			...(result.evidence ?? []),
		]);
		const nextMove = normalizeLine(result.nextMove) || state.nextMove;
		if (verdict === "skipped") {
			this._state = {
				...state,
				lastVerdict: verdict,
				lastReason: reason,
				nextMove,
				consecutiveParseFailures: 0,
				evidence,
				updatedAt: this.now(),
			};
			return this.decision(
				"active",
				false,
				undefined,
				verdict,
				reason,
				`⊙ Goal unchanged: ${reason}`,
			);
		}

		const consecutiveParseFailures = result.parseFailed
			? state.consecutiveParseFailures + 1
			: 0;
		const nextBase: StandingGoalState = {
			...state,
			turnsUsed: state.turnsUsed + 1,
			lastVerdict: verdict,
			lastReason: reason,
			nextMove,
			consecutiveParseFailures,
			evidence,
			updatedAt: this.now(),
		};

		if (verdict === "done") {
			this._state = { ...nextBase, status: "done" };
			return this.decision(
				"done",
				false,
				undefined,
				verdict,
				reason,
				`✓ Goal achieved: ${reason}`,
			);
		}

		if (verdict === "blocked") {
			this._state = { ...nextBase, status: "blocked", pausedReason: reason };
			return this.decision(
				"blocked",
				false,
				undefined,
				verdict,
				reason,
				`⊘ Goal blocked: ${reason}`,
			);
		}

		if (consecutiveParseFailures >= this.maxConsecutiveParseFailures) {
			const pausedReason = `judge returned unparseable output ${consecutiveParseFailures} turns in a row`;
			this._state = { ...nextBase, status: "paused", pausedReason };
			return this.decision(
				"paused",
				false,
				undefined,
				verdict,
				reason,
				`⏸ Goal paused — ${pausedReason}.`,
			);
		}

		if (nextBase.turnsUsed >= nextBase.maxTurns) {
			const pausedReason = `turn budget exhausted (${nextBase.turnsUsed}/${nextBase.maxTurns})`;
			this._state = { ...nextBase, status: "paused", pausedReason };
			return this.decision(
				"paused",
				false,
				undefined,
				verdict,
				reason,
				`⏸ Goal paused — ${pausedReason}.`,
			);
		}

		this._state = nextBase;
		return this.decision(
			"active",
			true,
			this.nextContinuationPrompt() ?? undefined,
			verdict,
			reason,
			`↻ Continuing toward goal (${nextBase.turnsUsed}/${nextBase.maxTurns}): ${reason}`,
		);
	}

	nextContinuationPrompt(): string | undefined {
		const state = this._state;
		if (!state || state.status !== "active") {
			return undefined;
		}
		const replacements = {
			goal: state.goal,
			criteria: renderCriteria(state.criteria),
			judgeState: renderJudgeState(state),
			evidence: renderEvidence(state),
		};
		if (state.criteria.length > 0) {
			return applyTemplate(
				CONTINUATION_PROMPT_WITH_CRITERIA_TEMPLATE,
				replacements,
			);
		}
		return applyTemplate(CONTINUATION_PROMPT_TEMPLATE, replacements);
	}

	private decision(
		status: StandingGoalState["status"],
		shouldContinue: boolean,
		continuationPrompt: string | undefined,
		verdict: GoalJudgeVerdict,
		reason: string,
		message: string,
	): GoalDecision {
		return {
			status,
			shouldContinue,
			continuationPrompt,
			verdict,
			reason,
			message,
		};
	}
}
