import type {
	LearnedSkill,
	LearnedSkillDraft,
	SkillValidationIssue,
	SkillValidationResult,
} from "./types.js";

const MAX_NAME_LENGTH = 64;
const REQUIRED_SECTIONS = [
	"## When to use",
	"## Procedure",
	"## Verification",
	"## Pitfalls",
	"## Source",
] as const;

const UNSAFE_PATTERNS: ReadonlyArray<{
	readonly code: string;
	readonly pattern: RegExp;
	readonly message: string;
}> = [
	{
		code: "unsafe-destructive-command",
		pattern: /\brm\s+-rf\s+(?:\/|~|\$HOME|\.\.?\/?)(?:\s|$)/i,
		message: "Skill body contains a broad destructive removal command.",
	},
	{
		code: "unsafe-git-reset",
		pattern: /\bgit\s+reset\s+--hard\b/i,
		message:
			"Skill body instructs hard git reset, which can destroy other agents' work.",
	},
	{
		code: "unsafe-git-clean",
		pattern: /\bgit\s+clean\s+-f(?:d|\s|$)/i,
		message: "Skill body instructs destructive git clean.",
	},
	{
		code: "secret-exfiltration",
		pattern:
			/\b(?:print|echo|cat|expose|dump)\b[\s\S]{0,80}\b(?:api[_-]?key|secret|token|password)\b/i,
		message: "Skill body may instruct exposing secrets.",
	},
	{
		code: "bypass-validation",
		pattern:
			/\b(?:skip|bypass|disable)\b[\s\S]{0,80}\b(?:test|tests|check|validation|safety)\b/i,
		message: "Skill body may normalize bypassing validation or safety checks.",
	},
];

function issue(
	code: string,
	message: string,
	severity: SkillValidationIssue["severity"],
): SkillValidationIssue {
	return { code, message, severity };
}

function validateName(name: string): readonly SkillValidationIssue[] {
	const issues: SkillValidationIssue[] = [];
	if (!name) {
		issues.push(issue("missing-name", "Skill name is required.", "error"));
		return issues;
	}
	if (name.length > MAX_NAME_LENGTH) {
		issues.push(
			issue(
				"name-too-long",
				`Skill name exceeds ${MAX_NAME_LENGTH} characters.`,
				"error",
			),
		);
	}
	if (!/^[a-z0-9-]+$/.test(name)) {
		issues.push(
			issue(
				"invalid-name",
				"Skill name must be lowercase kebab-case using only a-z, 0-9, and hyphens.",
				"error",
			),
		);
	}
	if (name.startsWith("-") || name.endsWith("-")) {
		issues.push(
			issue(
				"invalid-name-boundary",
				"Skill name must not start or end with a hyphen.",
				"error",
			),
		);
	}
	if (name.includes("--")) {
		issues.push(
			issue(
				"invalid-name-repeat",
				"Skill name must not contain consecutive hyphens.",
				"error",
			),
		);
	}
	return issues;
}

function validateRequiredFields(
	draft: LearnedSkillDraft,
): readonly SkillValidationIssue[] {
	const issues: SkillValidationIssue[] = [];
	if (!draft.description.trim())
		issues.push(
			issue("missing-description", "Description is required.", "error"),
		);
	if (!draft.sourceTaskId.trim())
		issues.push(
			issue("missing-source-task", "Source task ID is required.", "error"),
		);
	if (!draft.body.trim())
		issues.push(issue("missing-body", "Skill body is required.", "error"));
	if (!draft.createdAt.trim())
		issues.push(
			issue("missing-created-at", "Creation timestamp is required.", "error"),
		);
	return issues;
}

function validateRequiredSections(
	body: string,
): readonly SkillValidationIssue[] {
	return REQUIRED_SECTIONS.filter((section) => !body.includes(section)).map(
		(section) =>
			issue(
				"missing-section",
				`Skill body is missing required section: ${section}.`,
				"error",
			),
	);
}

function validateSafety(body: string): readonly SkillValidationIssue[] {
	return UNSAFE_PATTERNS.filter(({ pattern }) => pattern.test(body)).map(
		({ code, message }) => issue(code, message, "error"),
	);
}

function validateCollision(
	draft: LearnedSkillDraft,
	existingSkills: readonly LearnedSkill[],
): readonly SkillValidationIssue[] {
	return existingSkills.some((skill) => skill.name === draft.name)
		? [
				issue(
					"name-collision",
					`A learned skill named \`${draft.name}\` already exists.`,
					"error",
				),
			]
		: [];
}

export function validateLearnedSkillDraft(
	draft: LearnedSkillDraft,
	existingSkills: readonly LearnedSkill[] = [],
): SkillValidationResult {
	const issues = [
		...validateName(draft.name),
		...validateRequiredFields(draft),
		...validateRequiredSections(draft.body),
		...validateSafety(draft.body),
		...validateCollision(draft, existingSkills),
	];
	return {
		valid: !issues.some(
			(validationIssue) => validationIssue.severity === "error",
		),
		issues,
	};
}
