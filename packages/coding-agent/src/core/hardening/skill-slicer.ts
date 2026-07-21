/**
 * SkillSlicer — parses SKILL.md files into sections and returns the minimal
 * relevant section for the current agent step type.
 *
 * Design constraints:
 * - Zero runtime dependencies (pure string processing, no I/O).
 * - SkillSlicer is constructed once per skill file and cached.
 * - getSlice() is called per LLM turn — must be fast (<1ms).
 * - Token budget uses shared runtime counting: tokenizer-exact where supported,
 *   conservative approximation otherwise.
 */

import {
	countTextTokens,
	enforceTokenBudget,
	type TokenCountOptions,
} from "../token-budget.js";
import type { SkillSection, SkillSlice, StepType } from "./types.js";

// ============================================================================
// Constants
// ============================================================================

/** Default token budget for a slice. ~800 tokens ≈ ~600 words ≈ ~3600 chars. */
const DEFAULT_MAX_TOKENS = 800;

/**
 * Approximate characters per token (conservative).
 * GPT-family: ~4 chars/token. Using 3.5 to stay inside budget on dense text.
 */
const CHARS_PER_TOKEN = 3.5;

// ============================================================================
// Section parsing
// ============================================================================

/**
 * Strip YAML frontmatter (---...---) from skill file content.
 */
function stripFrontmatter(content: string): string {
	if (!content.startsWith("---")) return content;
	const end = content.indexOf("\n---", 3);
	if (end === -1) return content;
	return content.slice(end + 4).replace(/^\n/, "");
}

/**
 * Parse a skill file body into a flat list of SkillSections.
 * Only `##` sections are returned as top-level sections.
 * `###` sub-sections are included in the body of their parent `##` section.
 */
export function parseSections(rawContent: string): SkillSection[] {
	const body = stripFrontmatter(rawContent);
	const lines = body.split("\n");
	const sections: SkillSection[] = [];

	let currentHeading: string | null = null;
	let currentLevel: 2 | 3 = 2;
	let currentStart = 0;
	let currentLines: string[] = [];

	const flush = (_endLine: number): void => {
		if (currentHeading === null) return;
		sections.push({
			heading: currentHeading,
			level: currentLevel,
			content: currentLines.join("\n").trimEnd(),
			lineStart: currentStart,
		});
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];

		// Detect ## headings (top-level sections)
		const h2Match = line.match(/^## (.+)$/);
		if (h2Match) {
			flush(i);
			currentHeading = h2Match[1].trim();
			currentLevel = 2;
			currentStart = i;
			currentLines = [line];
			continue;
		}

		// Accumulate content (including ### lines) into current section
		if (currentHeading !== null) {
			currentLines.push(line);
		}
	}

	// Flush final section
	flush(lines.length);

	return sections;
}

// ============================================================================
// Token estimation
// ============================================================================

/**
 * Estimate token count from character count.
 * Returns a conservative upper-bound estimate.
 */
export function estimateTokens(text: string): number {
	return Math.ceil(text.length / CHARS_PER_TOKEN);
}

// ============================================================================
// Step → section name mapping
// ============================================================================

/**
 * Mapping from StepType to the expected ## heading substring for each skill.
 * Lookup is done via `heading.toLowerCase().includes(keyword)`.
 *
 * Skills not listed fall back to the "operating principles" section,
 * or the first available section if that is not found.
 */
const STEP_SECTION_KEYWORDS: Record<StepType, string[]> = {
	debug: ["expert debugger", "debugging", "debug"],
	code_review: ["code reviewer", "code review", "review"],
	refactor: ["refactoring specialist", "refactoring", "refactor"],
	backend_arch: ["senior backend", "backend engineer", "api design", "backend"],
	security: ["security auditor", "security"],
	typescript: ["typescript specialist", "typescript"],
	devops: ["devops engineer", "devops", "ci/cd"],
	research: ["reasoning procedure", "research", "literature"],
	analysis: ["reasoning procedure", "analysis", "task classification"],
	unknown: ["operating principles", "principles"],
};

/**
 * Find the best matching section for a step type.
 * Returns the first section whose heading matches any of the step's keywords.
 * Falls back to the "operating principles" section if no match found.
 * Falls back to the first section if operating principles is also not found.
 */
function findSection(
	sections: SkillSection[],
	stepType: StepType,
): SkillSection | null {
	if (sections.length === 0) return null;

	const keywords = STEP_SECTION_KEYWORDS[stepType];

	for (const keyword of keywords) {
		const match = sections.find(
			(s) => s.level === 2 && s.heading.toLowerCase().includes(keyword),
		);
		if (match) return match;
	}

	// Fallback 1: "operating principles" or similar
	const principles = sections.find(
		(s) =>
			s.level === 2 &&
			(s.heading.toLowerCase().includes("operating principles") ||
				s.heading.toLowerCase().includes("principles") ||
				s.heading.toLowerCase().includes("when to use")),
	);
	if (principles) return principles;

	// Fallback 2: First top-level section
	return sections.find((s) => s.level === 2) ?? null;
}

function findEnforcementGateSection(
	sections: SkillSection[],
): SkillSection | null {
	return (
		sections.find(
			(section) =>
				section.level === 2 &&
				(section.heading.toLowerCase().includes("enforcement gate") ||
					section.heading.toLowerCase().includes("mandatory enforcement gate")),
		) ?? null
	);
}

function buildSliceContent(
	sections: SkillSection[],
	selectedSection: SkillSection,
	maxTokens: number,
	tokenOptions?: TokenCountOptions,
): { text: string; truncated: boolean } {
	const enforcementGate = findEnforcementGateSection(sections);
	const blocks =
		enforcementGate && enforcementGate.heading !== selectedSection.heading
			? [enforcementGate.content, selectedSection.content]
			: [selectedSection.content];
	return truncateToTokenBudget(blocks.join("\n\n"), maxTokens, tokenOptions);
}

// ============================================================================
// Truncation
// ============================================================================

/**
 * Truncate section content to fit within the token budget.
 * Preserves heading, then trims line-by-line from the end.
 * Appends a truncation notice.
 */
function truncateToTokenBudget(
	content: string,
	maxTokens: number,
	tokenOptions?: TokenCountOptions,
): { text: string; truncated: boolean } {
	if (countTextTokens(content, tokenOptions).tokens <= maxTokens) {
		return { text: content, truncated: false };
	}

	const notice = "\n\n[...truncated to fit token budget]";
	const truncated = enforceTokenBudget(content, maxTokens, {
		...tokenOptions,
		truncationNotice: notice,
	});

	return { text: truncated, truncated: true };
}

// ============================================================================
// SkillSlicer class
// ============================================================================

/**
 * Parses a SKILL.md file and provides per-step section slices.
 *
 * Usage:
 * ```ts
 * const slicer = new SkillSlicer("expert-engineer", rawContent);
 * const slice = slicer.getSlice("debug");
 * ```
 */
export class SkillSlicer {
	private readonly _skillName: string;
	private readonly _sections: SkillSection[];

	constructor(skillName: string, rawContent: string) {
		this._skillName = skillName;
		this._sections = parseSections(rawContent);
	}

	/** All parsed top-level sections (## headings). */
	get sections(): readonly SkillSection[] {
		return this._sections;
	}

	/** Number of parsed sections. */
	get sectionCount(): number {
		return this._sections.length;
	}

	/**
	 * Return the minimal relevant section for the current step type.
	 *
	 * @param stepType - Classification of the current agent step.
	 * @param maxTokens - Token budget for the slice. Default: 800.
	 * @returns SkillSlice, or null if the skill has no parseable sections.
	 */
	getSlice(
		stepType: StepType,
		maxTokens = DEFAULT_MAX_TOKENS,
		tokenOptions?: TokenCountOptions,
	): SkillSlice | null {
		const section = findSection(this._sections, stepType);
		if (!section) return null;

		const { text, truncated } = buildSliceContent(
			this._sections,
			section,
			maxTokens,
			tokenOptions,
		);

		return {
			skillName: this._skillName,
			sectionHeading: section.heading,
			content: text,
			tokenEstimate: countTextTokens(text, tokenOptions).tokens,
			isTruncated: truncated,
		};
	}

	/**
	 * Return a section by its exact heading text (case-insensitive).
	 * Useful for direct lookup in tests and for the hierarchy header.
	 */
	getSectionByHeading(heading: string): SkillSection | null {
		const lower = heading.toLowerCase();
		return (
			this._sections.find((s) => s.heading.toLowerCase() === lower) ?? null
		);
	}

	/**
	 * Format a slice for injection into the LLM context.
	 * Wraps the content with a clear structural boundary.
	 */
	static formatSliceForInjection(slice: SkillSlice): string {
		return [
			`━━━ ACTIVE SKILL SECTION: ${slice.skillName} / ${slice.sectionHeading} ━━━`,
			slice.content,
			`━━━ END SKILL SECTION ━━━`,
		].join("\n");
	}
}
