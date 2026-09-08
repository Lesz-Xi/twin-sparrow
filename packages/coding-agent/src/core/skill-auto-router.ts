import { readFileSync } from "node:fs";
import { stripFrontmatter } from "../utils/frontmatter.js";
import {
	type ConstructorContract,
	EMPTY_CONSTRUCTOR_CONTRACT,
	mergeConstructorContracts,
} from "./constructor-contract.js";
import {
	getSkillCommandConstructorContract,
	type PublicSkillAlias,
} from "./skill-command-routes.js";
import type { Skill } from "./skills.js";

const AUTO_SKILL_COMMAND = /^\/(?:auto-skill|auto-skills)(?:\s+([\s\S]+))?$/i;
const AUTO_SKILL_BACKSLASH = /^\\skill:auto-skill(?:\s+([\s\S]+))?$/i;
const EXPANDED_SKILL_BLOCK =
	/<skill name="([^"]+)" location="([^"]+)">[\s\S]*?<\/skill>/g;

const SKILL_KEYWORDS: Record<string, readonly string[]> = {
	"architect-review": [
		"architecture",
		"architect",
		"system design",
		"tradeoff",
		"distributed",
		"api",
		"backend",
	],
	"code-quality-skill": [
		"quality",
		"maintainability",
		"cleanup",
		"refactor",
		"testability",
		"harden",
	],
	"deep-audit": [
		"audit",
		"security",
		"critical",
		"production",
		"formal",
		"threat",
	],
	"design-engineer": [
		"ui",
		"ux",
		"frontend",
		"component",
		"design system",
		"restyle",
		"react",
		"css",
	],
	"expert-engineer": [
		"implement",
		"build",
		"fix",
		"debug",
		"refactor",
		"typescript",
		"backend",
	],
	"expert-review": [
		"review",
		"audit",
		"refactor",
		"quality",
		"architecture",
		"code review",
	],
	"record-browser-gif": [
		"gif",
		"browser gif",
		"record gif",
		"record browser gif",
		"demo gif",
		"ui demo",
		"web ui demo",
		"local gif",
		"downloaded gif",
		"attach gif",
		"publish gif",
	],
	"update-journal": [
		"update journal",
		"update-journal",
		"journal update",
		"daily journal",
		"creative journal",
		"creative loop notebook",
		"twin notebook",
		"memory notebook",
		"continuity catch-up",
		"other agents",
		"companion journal",
	],
	"oppus-reasoning-contract": [
		"analyze",
		"reasoning",
		"strict",
		"tradeoff",
		"causal",
		"first principles",
	],
	"rigorous-audit": [
		"audit",
		"contract",
		"verify",
		"overclaim",
		"compliance",
		"review",
	],
	"sequential-thinking": [
		"step by step",
		"break this down",
		"deep analysis",
		"multi-step",
		"reason",
	],
	"tui-expert": [
		"tui",
		"terminal",
		"ui",
		"interface",
		"cli",
		"command line",
		"theme",
	],
	"literature-search-openalex": [
		"openalex",
		"citation",
		"bibliometrics",
		"doi",
		"scholarly",
		"h-index",
		"academic papers",
	],
	"string-database": [
		"string",
		"ppi",
		"protein interaction",
		"protein-protein",
		"homology",
		"enrichment",
	],
	"quickgo-database": [
		"quickgo",
		"go term",
		"gene ontology",
		"eco",
		"molecular function",
		"biological process",
		"cellular component",
	],
	"openfda-database": [
		"openfda",
		"fda",
		"adverse event",
		"drug recall",
		"meddra",
		"510k",
		"ndc",
	],
	uv: [
		"uv",
		"python package manager",
		"astral uv",
		"uv run",
	],
};

const DOMAIN_PATTERNS: Array<{ pattern: RegExp; skills: readonly string[] }> = [
	{
		pattern:
			/\b(frontend|ui|ux|component|design system|react|css|tailwind|layout)\b/,
		skills: ["design-engineer"],
	},
	{
		pattern:
			/\b(backend|api|service|server|database|db|query|migration|typescript)\b/,
		skills: ["expert-engineer", "architect-review"],
	},
	{
		pattern:
			/\b(architecture|system design|tradeoff|distributed|topology|boundary)\b/,
		skills: ["architect-review", "oppus-reasoning-contract"],
	},
	{
		pattern:
			/\b(audit|security|threat|compliance|validate|verify|vulnerability)\b/,
		skills: ["deep-audit", "rigorous-audit"],
	},
	{
		pattern: /\b(review|pr|code review)\b/,
		skills: ["expert-review", "code-quality-skill"],
	},
];

const PREFERRED_SECONDARY_SKILL: Partial<Record<string, string>> = {
	"architect-review": "oppus-reasoning-contract",
	"deep-audit": "rigorous-audit",
	"design-engineer": "oppus-reasoning-contract",
	"code-quality-skill": "expert-engineer",
};

const AUTO_SKILL_COMMAND_ALIASES_BY_SKILL_NAME: Partial<
	Record<string, PublicSkillAlias>
> = {
	"architect-review": "plan",
	"code-quality-skill": "ship-safe",
	"deep-audit": "audit",
	"design-engineer": "design-engineer",
	"expert-engineer": "expert-engineer",
	"expert-review": "review",
	"first-principles-thinking": "fpt",
	"oppus-reasoning-contract": "proof-first",
	"pearl-representation": "represent",
	"rigorous-audit": "audit",
	"skill-creator": "skill-creator",
	"youtube-transcript": "yt-transcript",
	"record-browser-gif": "record-browser-gif",
	"update-journal": "update-journal",
	"literature-search-openalex": "literature-search-openalex",
	"string-database": "string-database",
	"quickgo-database": "quickgo-database",
	"openfda-database": "openfda-database",
	uv: "uv",
};

const AUTO_SKILL_CONSTRUCTOR_CONTRACTS: Readonly<
	Record<string, ConstructorContract>
> = {
	"design-engineer": {
		possibleTransformations: [
			"turn interface requirements into production-quality UI implementation",
		],
		refusedTransformations: [
			"treat visual polish as correct without usability or implementation evidence",
		],
		scaleAnchors: ["file", "runtime-output", "invariant", "risk"],
		verificationSignals: [
			"component behavior is named",
			"design-system constraints remain explicit",
		],
	},
	"sequential-thinking": {
		possibleTransformations: [
			"decompose a complex task into revisable reasoning steps",
		],
		refusedTransformations: [
			"mistake a reasoning trace for verified outcome evidence",
		],
		scaleAnchors: ["source", "uncertainty", "invariant"],
		verificationSignals: [
			"hypotheses and revisions remain visible",
			"final move follows from checked steps",
		],
	},
};

function getMatchedDomainSkills(normalizedTask: string): Set<string> {
	const matched = new Set<string>();
	for (const { pattern, skills } of DOMAIN_PATTERNS) {
		if (pattern.test(normalizedTask)) {
			for (const skill of skills) {
				matched.add(skill);
			}
		}
	}
	return matched;
}

function addDomainContextBonuses(normalizedTask: string, skill: Skill): number {
	return getMatchedDomainSkills(normalizedTask).has(skill.name) ? 4 : 0;
}

export interface AutoSkillDecision {
	taskText: string;
	selectedSkills: Skill[];
	invoked: boolean;
}

function getAutoSkillCandidateCount(skills: readonly Skill[]): number {
	return skills.filter(
		(skill) => skill.name !== "auto-skill" && !skill.disableModelInvocation,
	).length;
}

function getAutoSkillContract(skill: Skill): ConstructorContract {
	const directContract = AUTO_SKILL_CONSTRUCTOR_CONTRACTS[skill.name];
	if (directContract) {
		return directContract;
	}
	const alias = AUTO_SKILL_COMMAND_ALIASES_BY_SKILL_NAME[skill.name];
	return alias
		? getSkillCommandConstructorContract(alias)
		: EMPTY_CONSTRUCTOR_CONTRACT;
}

export function getAutoSkillDecisionConstructorContract(
	decision: AutoSkillDecision,
): ConstructorContract {
	return mergeConstructorContracts(
		decision.selectedSkills.map(getAutoSkillContract),
	);
}

function formatMarkdownListItems(items: readonly string[]): string[] {
	return items.length > 0 ? items.map((item) => `- ${item}`) : ["- none"];
}

function formatConstructorContractMarkdown(
	contract: ConstructorContract,
): string[] {
	return [
		"### Constructor contract",
		"",
		"#### Expected transformations",
		...formatMarkdownListItems(contract.possibleTransformations),
		"",
		"#### Scale anchors",
		...formatMarkdownListItems(
			contract.scaleAnchors.map((anchor) => `\`${anchor}\``),
		),
		"",
		"#### Verification signals",
		...formatMarkdownListItems(contract.verificationSignals),
		"",
		"#### Refusal boundary",
		...formatMarkdownListItems(contract.refusedTransformations),
	];
}

export function describeAutoSkillDecision(
	decision: AutoSkillDecision,
	skills: readonly Skill[],
): string {
	const candidateCount = getAutoSkillCandidateCount(skills);
	if (!decision.taskText) {
		return `Auto-skill route: no task text provided (${candidateCount} available skills).`;
	}
	if (decision.selectedSkills.length === 0) {
		return `Auto-skill route: no strong skill match across ${candidateCount} available skills.`;
	}
	const selected = decision.selectedSkills
		.map((skill) => skill.name)
		.join(" + ");
	return `Auto-skill route: ${selected} (selected from ${candidateCount} available skills).`;
}

export function buildAutoSkillRouteMarkdown(
	decision: AutoSkillDecision,
	skills: readonly Skill[],
): string {
	const candidateCount = getAutoSkillCandidateCount(skills);
	const lines = ["## Auto-skill route", ""];

	if (!decision.taskText) {
		lines.push("- Status: no task text provided");
		lines.push(`- Available skills: ${candidateCount}`);
		return lines.join("\n");
	}

	if (decision.selectedSkills.length === 0) {
		lines.push("- Status: no strong skill match");
		lines.push(`- Available skills: ${candidateCount}`);
		return lines.join("\n");
	}

	lines.push("- Status: resolved locally");
	lines.push(
		`- Selected: ${decision.selectedSkills.map((skill) => `\`${skill.name}\``).join(" + ")}`,
	);
	lines.push(`- Available skills: ${candidateCount}`);
	lines.push(
		"",
		...formatConstructorContractMarkdown(
			getAutoSkillDecisionConstructorContract(decision),
		),
	);
	return lines.join("\n");
}

function buildAutoSkillExecutionNote(decision: AutoSkillDecision): string {
	if (decision.selectedSkills.length === 0) {
		return "";
	}
	const selected = decision.selectedSkills
		.map((skill) => skill.name)
		.join(", ");
	return [
		"[Auto-skill route resolved locally]",
		`Selected skills: ${selected}`,
		"Do not spend visible reasoning re-evaluating the skill routing unless Chief explicitly asks.",
		"Proceed through the selected skill route and work the task directly.",
	].join("\n");
}

function normalizeText(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9\s-]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

function tokenize(value: string): string[] {
	return normalizeText(value)
		.split(" ")
		.filter((token) => token.length >= 3);
}

function isDesignLanguageSkill(skillName: string): boolean {
	return skillName === "design-engineer";
}

function isMinorPolishTask(normalizedTask: string): boolean {
	return (
		/\b(minor|small|tiny|simple|surgical)\b.*\b(polish|tweak|change|patch|fix|adjustment)\b/.test(
			normalizedTask,
		) ||
		/\b(main view foreground|foreground token|color token|theme token|css variable|label color|terminal foreground)\b/.test(
			normalizedTask,
		)
	);
}

function asksForDesignLanguage(normalizedTask: string): boolean {
	return /\b(design language|design reference|style reference|visual direction|redesign|restyle|design system|match .*design|japanese design|visual doctrine|aura|cursor|elevenlabs|mistral|vercel|warp)\b/.test(
		normalizedTask,
	);
}

function scoreSkill(taskText: string, skill: Skill): number {
	const normalizedTask = normalizeText(taskText);
	if (
		isDesignLanguageSkill(skill.name) &&
		isMinorPolishTask(normalizedTask) &&
		!asksForDesignLanguage(normalizedTask)
	) {
		return 0;
	}
	const taskTokens = new Set(tokenize(taskText));
	const corpus = `${skill.name} ${skill.description}`;
	const corpusTokens = new Set(tokenize(corpus));
	let score = 0;

	for (const token of taskTokens) {
		if (corpusTokens.has(token)) {
			score += token.length >= 8 ? 3 : 2;
		}
	}

	for (const keyword of SKILL_KEYWORDS[skill.name] ?? []) {
		if (normalizedTask.includes(keyword)) {
			score += keyword.includes(" ") ? 4 : 3;
		}
	}

	if (
		skill.name.includes("audit") &&
		/audit|security|verify|validate|compliance|threat/.test(normalizedTask)
	) {
		score += 4;
	}
	if (
		skill.name.includes("review") &&
		/review|architecture|design|tradeoff/.test(normalizedTask)
	) {
		score += 3;
	}
	if (
		skill.name === "expert-engineer" &&
		/implement|build|debug|fix|patch|refactor/.test(normalizedTask)
	) {
		score += 4;
	}
	if (
		skill.name === "oppus-reasoning-contract" &&
		/analy|reason|tradeoff|first principles|causal/.test(normalizedTask)
	) {
		score += 3;
	}

	score += addDomainContextBonuses(normalizedTask, skill);
	return score;
}

export function parseAutoSkillInvocation(text: string): string | null {
	const match =
		text.match(AUTO_SKILL_COMMAND) ?? text.match(AUTO_SKILL_BACKSLASH);
	if (!match) {
		return null;
	}
	return match[1]?.trim() ?? "";
}

export function routeAutoSkills(taskText: string, skills: Skill[]): Skill[] {
	const normalizedTask = normalizeText(taskText);
	const matchedDomainSkills = getMatchedDomainSkills(normalizedTask);
	const candidates = skills.filter(
		(skill) => skill.name !== "auto-skill" && !skill.disableModelInvocation,
	);
	const ranked = candidates
		.map((skill) => ({ skill, score: scoreSkill(taskText, skill) }))
		.filter((entry) => entry.score > 0)
		.sort(
			(left, right) =>
				right.score - left.score ||
				left.skill.name.localeCompare(right.skill.name),
		);

	const primary = ranked[0];
	if (!primary) {
		return [];
	}

	const selected = [primary.skill];
	const preferredSecondarySkill = PREFERRED_SECONDARY_SKILL[primary.skill.name];
	const secondary =
		ranked
			.slice(1)
			.find((entry) => entry.skill.name === preferredSecondarySkill) ??
		ranked
			.slice(1)
			.find(
				(entry) =>
					matchedDomainSkills.has(primary.skill.name) &&
					matchedDomainSkills.has(entry.skill.name),
			) ??
		ranked
			.slice(1)
			.find((entry) => entry.score >= Math.max(4, primary.score - 2));
	if (!secondary) {
		return selected;
	}

	const isClearWinner =
		primary.score >= secondary.score * 2 && primary.score >= 8;
	const isStrongContender = secondary.score >= Math.max(4, primary.score - 2);
	const isDomainMatchedPair =
		matchedDomainSkills.has(primary.skill.name) &&
		matchedDomainSkills.has(secondary.skill.name);
	if (primary.skill.name === "expert-engineer" && isClearWinner) {
		return selected;
	}
	const shouldSkipSecondaryInEngineeringContext =
		secondary.skill.name === "design-engineer" ||
		secondary.skill.name === "tui-expert";
	const isEngineeringContext = ranked.some(
		(entry) =>
			["expert-engineer", "code-quality-skill", "architect-review"].includes(
				entry.skill.name,
			) && entry.score >= 5,
	);

	if (
		(isDomainMatchedPair || !isClearWinner) &&
		(isStrongContender || isDomainMatchedPair)
	) {
		if (!(isEngineeringContext && shouldSkipSecondaryInEngineeringContext)) {
			selected.push(secondary.skill);
		}
	}

	return selected;
}

export function buildExpandedSkillBlock(skill: Skill): string {
	const content = readFileSync(skill.filePath, "utf-8");
	const body = stripFrontmatter(content).trim();
	return `<skill name="${skill.name}" location="${skill.filePath}">\nReferences are relative to ${skill.baseDir}.\n\n${body}\n</skill>`;
}

export function expandAutoSkillPrompt(
	text: string,
	skills: Skill[],
	fallbackTaskText?: string,
): AutoSkillDecision | null {
	const parsedTask = parseAutoSkillInvocation(text);
	if (parsedTask === null) {
		return null;
	}

	const taskText = parsedTask || fallbackTaskText?.trim() || "";
	const selectedSkills = taskText ? routeAutoSkills(taskText, skills) : [];
	return {
		taskText,
		selectedSkills,
		invoked: true,
	};
}

export function renderAutoSkillPrompt(decision: AutoSkillDecision): string {
	const skillBlocks = decision.selectedSkills.map((skill) =>
		buildExpandedSkillBlock(skill),
	);
	if (skillBlocks.length === 0) {
		return decision.taskText;
	}
	const executionNote = buildAutoSkillExecutionNote(decision);
	const suffixParts = [executionNote, decision.taskText].filter(
		(part) => part.trim().length > 0,
	);
	return suffixParts.length > 0
		? `${skillBlocks.join("\n\n")}\n\n${suffixParts.join("\n\n")}`
		: skillBlocks.join("\n\n");
}

export function extractExpandedSkillNames(text: string): string[] {
	const names = new Set<string>();
	for (const match of text.matchAll(EXPANDED_SKILL_BLOCK)) {
		const name = match[1]?.trim();
		if (name) {
			names.add(name);
		}
	}
	return Array.from(names);
}

export function stripExpandedSkillBlocks(text: string): string {
	return text
		.replace(EXPANDED_SKILL_BLOCK, "")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}
