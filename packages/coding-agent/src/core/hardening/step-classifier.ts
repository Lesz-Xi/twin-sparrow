/**
 * StepClassifier — heuristic classification of the current agent step type.
 *
 * Design constraints:
 * - Pure function, no side effects, no I/O.
 * - Takes plain strings — no dependency on AgentMessage types.
 * - Returns the highest-confidence StepType based on keyword matching.
 * - When uncertain, returns "unknown" (safe default → Operating Principles section).
 *
 * Classification priority order (first match wins):
 *   1. Non-zero tool exit code → "debug"
 *   2. Error/failure keywords in recent messages → "debug"
 *   3. Review/audit keywords → "code_review"
 *   4. Refactor keywords → "refactor"
 *   5. Security keywords → "security"
 *   6. TypeScript/type keywords → "typescript"
 *   7. DevOps/CI/deploy keywords → "devops"
 *   8. Backend/API/DB keywords → "backend_arch"
 *   9. Research/literature keywords → "research"
 *  10. Analysis/architecture keywords → "analysis"
 *  11. Default → "unknown"
 */

import type { ClassifierContext, StepType } from "./types.js";

// ============================================================================
// Keyword tables
// ============================================================================

/**
 * Each entry is [StepType, string[]].
 * Keywords are matched against lowercased combined recent message text.
 * Order matters — higher priority rules come first.
 */
const KEYWORD_RULES: Array<[StepType, string[]]> = [
	[
		"debug",
		[
			"error:",
			"exception",
			"traceback",
			"stack trace",
			"segfault",
			"undefined is not",
			"cannot read propert",
			"typeerror",
			"referenceerror",
			"syntaxerror",
			"exit code",
			"non-zero",
			"failing test",
			"test failed",
			"debug",
			"breakpoint",
			"root cause",
			"reproduce",
			"regression",
		],
	],
	[
		"code_review",
		[
			"code review",
			"review this", // "this" anchors to a specific artifact
			"audit this",
			"look at this code",
			"what do you think of this code",
			"is this code correct",
			"pre-merge",
			"before merging",
		],
	],
	[
		"refactor",
		[
			"refactor",
			"restructure",
			"clean up",
			"clean this up",
			"improve the structure",
			"reduce complexity",
			"extract",
			"rename",
			"technical debt",
			"dead code",
		],
	],
	[
		"security",
		[
			"security",
			"vulnerability",
			"owasp",
			"injection",
			"xss",
			"csrf",
			"authentication",
			"authorization",
			"privilege",
			"threat model",
			"cve",
			"exploit",
			"pentest",
			"secret",
			"credential",
		],
	],
	[
		"typescript",
		[
			"typescript",
			"type error",
			"generic",
			"infer",
			"conditional type",
			"mapped type",
			"discriminated union",
			"type guard",
			"satisfies",
			"as const",
			"readonly",
			"interface vs type",
		],
	],
	[
		"devops",
		[
			"ci/cd",
			"pipeline",
			"dockerfile",
			"docker",
			"kubernetes",
			"k8s",
			"deploy",
			"deployment",
			"container",
			"github actions",
			"gitlab ci",
			"build",
			"infrastructure",
			"terraform",
			"helm",
		],
	],
	[
		"backend_arch",
		[
			"api design",
			"api endpoint",
			"rest api",
			"graphql",
			"database schema",
			"db schema",
			"service",
			"microservice",
			"backend",
			"server",
			"pagination",
			"rate limit",
			"idempotent",
			"migration",
		],
	],
	[
		"research",
		[
			"literature",
			"research",
			"paper",
			"arxiv",
			"study",
			"survey",
			"evidence",
			"peer-reviewed",
			"findings",
			"what does the research say",
			"academic",
		],
	],
	[
		"analysis",
		[
			"analyze",
			"analyse",
			"architecture",
			"design review",
			"tradeoff",
			"trade-off",
			"compare",
			"assessment",
			"evaluate",
			"pros and cons",
			"first principles",
		],
	],
];

// ============================================================================
// Classifier
// ============================================================================

/**
 * Classify the current agent step based on available context.
 *
 * @param ctx - Recent message text and optional tool exit code.
 * @returns The highest-confidence StepType.
 */
export function classifyStep(ctx: ClassifierContext): StepType {
	// Rule 1: Non-zero tool exit code is a hard signal for debugging.
	if (ctx.lastToolExitCode !== undefined && ctx.lastToolExitCode !== 0) {
		return "debug";
	}

	// Combine recent messages into one lowercased string for matching.
	const combined = ctx.recentMessages.join(" ").toLowerCase();

	if (combined.trim().length === 0) {
		return "unknown";
	}

	// Walk the priority-ordered keyword rules.
	for (const [stepType, keywords] of KEYWORD_RULES) {
		for (const kw of keywords) {
			if (combined.includes(kw)) {
				return stepType;
			}
		}
	}

	return "unknown";
}

// ============================================================================
// Skill-aware override
// ============================================================================

/**
 * Mapping from skill name to the set of step types that skill supports.
 * If a classified step type is not in the skill's supported set,
 * fall back to the best-fit step type for that skill.
 *
 * This prevents injecting a "research" slice from a skill that has no
 * research section (e.g., expert-engineer).
 */
const SKILL_SUPPORTED_STEPS: Record<string, StepType[]> = {
	"expert-engineer": [
		"debug",
		"code_review",
		"refactor",
		"backend_arch",
		"security",
		"typescript",
		"devops",
		"unknown",
	],
	"oppus-reasoning-contract": ["research", "analysis", "unknown"],
	"deep-audit": ["debug", "code_review", "security", "analysis", "unknown"],
	"code-quality-skill": ["code_review", "refactor", "unknown"],
	"architect-review": ["backend_arch", "analysis", "unknown"],
	"expert-review": ["code_review", "debug", "backend_arch", "unknown"],
};

/**
 * Apply skill-aware override: if the classified step type is not supported
 * by the active skill, fall back to the best-fit type for that skill.
 *
 * Returns the original stepType if no override applies.
 */
export function applySkillOverride(
	stepType: StepType,
	skillName: string,
): StepType {
	const supported = SKILL_SUPPORTED_STEPS[skillName];
	if (!supported) return stepType; // Unknown skill — trust the classifier
	if (supported.includes(stepType)) return stepType; // Compatible

	// Skill doesn't support this step type — return "unknown"
	// (SkillSlicer will fall back to Operating Principles for that skill)
	return "unknown";
}

/**
 * Full classification pipeline: classify then apply skill override.
 */
export function classifyStepForSkill(ctx: ClassifierContext): StepType {
	const raw = classifyStep(ctx);
	if (!ctx.activeSkillName) return raw;
	return applySkillOverride(raw, ctx.activeSkillName);
}
