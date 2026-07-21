import type { LearnedSkill, SkillRetrievalCandidate } from "./types.js";

export interface SkillRetrievalOptions {
	readonly maxResults?: number;
	readonly minScore?: number;
}

const DEFAULT_MAX_RESULTS = 5;
const DEFAULT_MIN_SCORE = 1;

function tokenize(value: string): readonly string[] {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9\s-]+/g, " ")
		.split(/[\s-]+/)
		.map((token) => token.trim())
		.filter((token) => token.length >= 3);
}

function countTokenMatches(
	queryTokens: ReadonlySet<string>,
	corpusTokens: readonly string[],
): number {
	let matches = 0;
	for (const token of corpusTokens) {
		if (queryTokens.has(token)) matches += 1;
	}
	return matches;
}

function scoreSkill(
	queryTokens: ReadonlySet<string>,
	skill: LearnedSkill,
): SkillRetrievalCandidate {
	const reasons: string[] = [];
	let score = 0;

	const nameMatches = countTokenMatches(queryTokens, tokenize(skill.name));
	if (nameMatches > 0) {
		score += nameMatches * 5;
		reasons.push(
			`name matched ${nameMatches} token${nameMatches === 1 ? "" : "s"}`,
		);
	}

	const descriptionMatches = countTokenMatches(
		queryTokens,
		tokenize(skill.description),
	);
	if (descriptionMatches > 0) {
		score += descriptionMatches * 3;
		reasons.push(
			`description matched ${descriptionMatches} token${descriptionMatches === 1 ? "" : "s"}`,
		);
	}

	const tagMatches = countTokenMatches(
		queryTokens,
		skill.tags.flatMap((tag) => tokenize(tag)),
	);
	if (tagMatches > 0) {
		score += tagMatches * 4;
		reasons.push(
			`tags matched ${tagMatches} token${tagMatches === 1 ? "" : "s"}`,
		);
	}

	const headingMatches = countTokenMatches(
		queryTokens,
		skill.body
			.split(/\r?\n/)
			.filter((line) => line.startsWith("#"))
			.flatMap((line) => tokenize(line)),
	);
	if (headingMatches > 0) {
		score += headingMatches * 2;
		reasons.push(
			`body headings matched ${headingMatches} token${headingMatches === 1 ? "" : "s"}`,
		);
	}

	return { skill, score, reasons };
}

export function retrieveLearnedSkills(
	query: string,
	skills: readonly LearnedSkill[],
	options: SkillRetrievalOptions = {},
): readonly SkillRetrievalCandidate[] {
	const queryTokens = new Set(tokenize(query));
	if (queryTokens.size === 0) return [];

	const maxResults = options.maxResults ?? DEFAULT_MAX_RESULTS;
	const minScore = options.minScore ?? DEFAULT_MIN_SCORE;

	return skills
		.filter((skill) => skill.status === "active")
		.map((skill) => scoreSkill(queryTokens, skill))
		.filter((candidate) => candidate.score >= minScore)
		.sort(
			(left, right) =>
				right.score - left.score ||
				left.skill.name.localeCompare(right.skill.name),
		)
		.slice(0, maxResults);
}
