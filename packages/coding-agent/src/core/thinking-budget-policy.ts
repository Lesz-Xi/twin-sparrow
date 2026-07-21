import type { AgentMessage, ThinkingLevel } from "@twin-sparrow/agent";
import type { Model, ThinkingBudgets } from "@twin-sparrow/ai";
import type {
	ThinkingBudgetPolicySettings,
	ThinkingBudgetsSettings,
} from "./settings-manager.js";
import {
	extractExpandedSkillNames,
	stripExpandedSkillBlocks,
} from "./skill-auto-router.js";

export type AdaptiveLowThinkingBudget = 3000 | 4000 | 5000 | 8000;

export type LowBudgetReason =
	| "fixed"
	| "simple"
	| "moderate"
	| "planning"
	| "multi_file"
	| "tool_chain"
	| "skill_escalation"
	| "retry_escalation"
	| "auto_skill_escalation";

export interface ThinkingBudgetDecision {
	budgets: ThinkingBudgets;
	low?: {
		budget: number;
		reason: LowBudgetReason;
	};
}

export interface ThinkingBudgetSignalState {
	activeFiles: Array<{ path: string }>;
	pendingActions: string[];
}

export interface ResolveThinkingBudgetDecisionOptions {
	thinkingLevel: ThinkingLevel;
	model: Model<any>;
	messages: AgentMessage[];
	workingState: ThinkingBudgetSignalState;
	baseBudgets?: ThinkingBudgetsSettings;
	policy?: ThinkingBudgetPolicySettings;
	retryAttempt?: number;
}

const DEFAULT_BUDGETS: Required<ThinkingBudgets> = {
	minimal: 1024,
	low: 3000,
	medium: 8192,
	high: 16384,
};

const DEFAULT_ALLOWED_LOW_BUDGETS: AdaptiveLowThinkingBudget[] = [
	3000, 4000, 5000, 8000,
];

const SKILL_LOW_FLOOR: Partial<Record<string, AdaptiveLowThinkingBudget>> = {
	"architect-review": 8000,
	"deep-audit": 8000,
	"rigorous-audit": 8000,
	"expert-review": 5000,
	"design-engineer": 5000,
	"japanese-design": 5000,
	"expert-engineer": 4000,
	"code-quality-skill": 4000,
	"oppus-reasoning-contract": 5000,
	"sequential-thinking": 4000,
};

function getLastUserText(messages: AgentMessage[]): string {
	for (let i = messages.length - 1; i >= 0; i--) {
		const message = messages[i];
		if (message.role !== "user") continue;
		if (typeof message.content === "string") {
			return message.content;
		}
		return message.content
			.filter(
				(part): part is { type: "text"; text: string } => part.type === "text",
			)
			.map((part) => part.text)
			.join("\n")
			.trim();
	}
	return "";
}

function asAdaptiveLowBudget(
	value: number | undefined,
): AdaptiveLowThinkingBudget | undefined {
	if (value === 3000 || value === 4000 || value === 5000 || value === 8000) {
		return value;
	}
	return undefined;
}

function normalizeAllowedBudgets(
	policy?: ThinkingBudgetPolicySettings,
): AdaptiveLowThinkingBudget[] {
	const allowed = (policy?.low?.allowed ?? DEFAULT_ALLOWED_LOW_BUDGETS).filter(
		(value): value is AdaptiveLowThinkingBudget =>
			asAdaptiveLowBudget(value) !== undefined,
	);
	return allowed.length > 0
		? (Array.from(new Set(allowed)).sort(
				(left, right) => left - right,
			) as AdaptiveLowThinkingBudget[])
		: DEFAULT_ALLOWED_LOW_BUDGETS;
}

function getBudgetRank(budget: AdaptiveLowThinkingBudget): number {
	return DEFAULT_ALLOWED_LOW_BUDGETS.indexOf(budget);
}

function maxLowBudget(
	left: AdaptiveLowThinkingBudget,
	right: AdaptiveLowThinkingBudget,
): AdaptiveLowThinkingBudget {
	return getBudgetRank(left) >= getBudgetRank(right) ? left : right;
}

function raiseLowBudget(
	current: AdaptiveLowThinkingBudget,
	target: AdaptiveLowThinkingBudget,
	allowed: AdaptiveLowThinkingBudget[],
): AdaptiveLowThinkingBudget {
	const candidate =
		allowed.find((budget) => budget >= target) ??
		allowed[allowed.length - 1] ??
		target;
	return maxLowBudget(current, candidate);
}

function bumpLowBudget(
	budget: AdaptiveLowThinkingBudget,
	allowed: AdaptiveLowThinkingBudget[],
): AdaptiveLowThinkingBudget {
	const index = allowed.indexOf(budget);
	if (index === -1 || index === allowed.length - 1) {
		return allowed[allowed.length - 1] ?? budget;
	}
	return allowed[index + 1] ?? budget;
}

function textHasAny(text: string, patterns: readonly string[]): boolean {
	return patterns.some((pattern) => text.includes(pattern));
}

function inferSkillFloor(
	skillNames: string[],
): AdaptiveLowThinkingBudget | undefined {
	let floor: AdaptiveLowThinkingBudget | undefined;
	for (const skillName of skillNames) {
		const candidate = SKILL_LOW_FLOOR[skillName];
		if (!candidate) continue;
		floor = floor ? maxLowBudget(floor, candidate) : candidate;
	}
	return floor;
}

export function resolveThinkingBudgetDecision(
	options: ResolveThinkingBudgetDecisionOptions,
): ThinkingBudgetDecision {
	const budgets: ThinkingBudgets = {
		minimal: options.baseBudgets?.minimal ?? DEFAULT_BUDGETS.minimal,
		low: options.baseBudgets?.low ?? DEFAULT_BUDGETS.low,
		medium: options.baseBudgets?.medium ?? DEFAULT_BUDGETS.medium,
		high: options.baseBudgets?.high ?? DEFAULT_BUDGETS.high,
	};

	if (options.thinkingLevel !== "low") {
		return { budgets };
	}

	if (options.policy?.low?.mode === "fixed") {
		const fixedBudget =
			options.policy.low.default ??
			asAdaptiveLowBudget(options.baseBudgets?.low) ??
			(DEFAULT_BUDGETS.low as AdaptiveLowThinkingBudget);
		budgets.low = fixedBudget;
		return { budgets, low: { budget: fixedBudget, reason: "fixed" } };
	}

	if (!options.policy?.low && options.baseBudgets?.low !== undefined) {
		return {
			budgets,
			low: { budget: options.baseBudgets.low, reason: "fixed" },
		};
	}

	const allowed = normalizeAllowedBudgets(options.policy);
	const requestedDefault =
		options.policy?.low?.default ??
		asAdaptiveLowBudget(budgets.low) ??
		allowed[0] ??
		(DEFAULT_BUDGETS.low as AdaptiveLowThinkingBudget);
	let selected = raiseLowBudget(
		allowed[0] ?? requestedDefault,
		requestedDefault,
		allowed,
	);
	let reason: LowBudgetReason = "simple";

	const latestUserText = getLastUserText(options.messages);
	const skillNames = extractExpandedSkillNames(latestUserText);
	const userText = stripExpandedSkillBlocks(latestUserText).toLowerCase();
	const activeFiles = options.workingState.activeFiles.length;
	const pendingActions = options.workingState.pendingActions.length;
	const multiFile =
		activeFiles >= 3 ||
		textHasAny(userText, [
			"across files",
			"multiple files",
			"repo",
			"repository",
		]);
	const allowSkillEscalation = options.policy?.low?.autoEscalateOnSkill ?? true;
	const allowMultiFileEscalation =
		options.policy?.low?.autoEscalateOnMultiFile ?? true;
	const allowToolChainEscalation =
		options.policy?.low?.autoEscalateOnToolChain ?? true;
	const architectureHeavy = textHasAny(userText, [
		"architecture",
		"architect",
		"system design",
		"tradeoff",
		"distributed",
		"protocol",
		"causal",
	]);
	const auditHeavy = textHasAny(userText, [
		"audit",
		"security",
		"verify",
		"validate",
		"formal",
		"compliance",
		"threat",
	]);
	const implementationHeavy = textHasAny(userText, [
		"implement",
		"build",
		"refactor",
		"patch",
		"migrate",
		"wire",
	]);
	const debugHeavy = textHasAny(userText, [
		"debug",
		"investigate",
		"trace",
		"root cause",
		"reproduce",
	]);
	const planningHeavy =
		textHasAny(userText, ["plan", "design", "spec", "strategy"]) ||
		pendingActions > 2;
	const toolChainHeavy =
		implementationHeavy || debugHeavy || activeFiles >= 2 || pendingActions > 0;
	const skillFloor = inferSkillFloor(skillNames);

	if (architectureHeavy || auditHeavy) {
		selected = raiseLowBudget(selected, 8000, allowed);
		reason = "planning";
	}
	if (allowMultiFileEscalation && multiFile) {
		selected = raiseLowBudget(selected, 5000, allowed);
		reason = "multi_file";
	}
	if (planningHeavy) {
		selected = raiseLowBudget(selected, 4000, allowed);
		reason = reason === "simple" ? "planning" : reason;
	}
	if (allowToolChainEscalation && toolChainHeavy) {
		selected = raiseLowBudget(
			selected,
			implementationHeavy || debugHeavy ? 5000 : 4000,
			allowed,
		);
		reason = implementationHeavy || debugHeavy ? "tool_chain" : reason;
	}
	if (allowSkillEscalation && skillFloor) {
		selected = raiseLowBudget(selected, skillFloor, allowed);
		reason = "skill_escalation";
	}
	if (
		options.retryAttempt &&
		options.retryAttempt > 0 &&
		(options.policy?.low?.autoEscalateOnRetry ?? true)
	) {
		selected = bumpLowBudget(selected, allowed);
		reason = "retry_escalation";
	}
	if (selected === 4000 && reason === "simple") {
		reason = "moderate";
	}

	budgets.low = selected;
	return { budgets, low: { budget: selected, reason } };
}
