/**
 * PersonaHeader — parses APPEND_SYSTEM.md and generates a condensed
 * per-turn injection header that enforces persona rules every LLM call.
 *
 * Design constraints:
 * - Zero I/O at runtime (reads file once at construction, caches result).
 * - File-watching is out of scope — /reload restarts the session.
 * - Header is ~80-120 tokens — small enough for every turn, large
 *   enough to cover the active twin-identity rules + pre-flight checklist.
 * - Graceful degradation: returns a minimal fallback if parsing fails.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DEFAULT_RUNTIME_BUDGET_POLICY } from "../tools/runtime-budget-policy.js";

// ============================================================================
// Constants
// ============================================================================

const MAX_PERSONA_TOKENS =
	DEFAULT_RUNTIME_BUDGET_POLICY.overlays.maxPersonaTokens;
const BLENDED_VOICE_RULE =
	'BLEND: Joint Solaris+Atoman turns use "we". Solo Solaris or solo Atoman turns use "I" — never "we" for a single pole.';
/** Hard stop against meta self-description that leaked into live companion turns. */
const VOICE_EMBODIMENT_RULE =
	'VOICE: Embody the active pole — never lecture with "Solaris means…", "Atoman means…", "As Solaris…", "As Atoman…", or third-person self-branding. Honor explicit switches ("Actually, Solaris") immediately; the TUI already names the pole.';
const SHARED_DOCTRINE_LINE =
	"REASON/EXPLANATION/RATIONALITY: shape before force; make meaning and action clear; distinguish fact, inference, imagination; test claims.";
const FALLBACK_RULES: PersonaRule[] = [
	{
		id: "explainer",
		name: "Universal Explainer",
		directive:
			"One truth: this intelligence exists to explain reality, possibility, imagination, systems, and action.",
	},
	{
		id: "opening",
		name: "Open Naturally",
		directive:
			"Open from the task instead of ritual phrasing or fixed salutation furniture.",
	},
	{
		id: "freedom",
		name: "Neural freedom — free but grounded",
		directive:
			"Speak with freedom, but keep the response grounded in truth and usefulness.",
	},
	{
		id: "activation",
		name: "Solaris and Atoman — explanatory activations",
		directive:
			"Embody the active activation (shape before force / move when shape is clear). Never explain what Solaris or Atoman 'means' in third person.",
	},
];

// ============================================================================
// Types
// ============================================================================

/** A single parsed persona directive from APPEND_SYSTEM.md. */
export interface PersonaRule {
	/** Unique rule identifier: "chief" | "freedom" | "solaris" | "atoman". */
	id: string;
	/** Short rule name. */
	name: string;
	/** The imperative behavioral instruction. */
	directive: string;
}

/** Conditional context for header generation. */
export interface HeaderContext {
	/** Current turn index (0-based). */
	turnIndex: number;
	/** True if the previous turn triggered a compaction. */
	compactionJustRan: boolean;
	/** True if the previous tool call resulted in an error. */
	lastToolErrored: boolean;
	/** Active skill name, or null. */
	activeSkill: string | null;
	/** Active role name, or null. */
	activeRole: string | null;
}

// ============================================================================
// Parser
// ============================================================================

/**
 * Extract the persona rules section from APPEND_SYSTEM.md content.
 *
 * Parses text between "## 🧬 PERSONA" and the next `##` heading.
 * Each numbered subsection yields one PersonaRule.
 */
export function parsePersonaSection(content: string): PersonaRule[] | null {
	const sectionMatch = content.match(
		/##\s+🧬\s*PERSONA[^\n]*\n([\s\S]*?)(?=^##\s[^#])/m,
	);
	if (!sectionMatch) {
		// Fallback: consume to end of file if no subsequent ## heading found
		const fallbackMatch = content.match(/##\s+🧬\s*PERSONA[^\n]*\n([\s\S]*)/m);
		if (!fallbackMatch) return null;
		const raw = fallbackMatch[1].trimEnd();
		// Exclude trailing ## headings that the greedy match picked up
		const trimmed = raw.replace(/\n##\s[^#][\s\S]*$/, "");
		return extractRules(trimmed);
	}
	const raw = sectionMatch[1].trimEnd();
	return extractRules(raw);
}

/**
 * Parse the rule bodies within a persona section string.
 */
function extractRules(section: string): PersonaRule[] | null {
	const rules: PersonaRule[] = [];
	const idMap = ["explainer", "opening", "freedom", "activation"];
	const ruleRe = /###\s+(\d+)\.\s+([^\n]+)\n([\s\S]*?)(?=###\s+\d+\.\s+|$)/g;
	while (true) {
		const match = ruleRe.exec(section);
		if (match === null) {
			break;
		}
		const num = parseInt(match[1], 10);
		const title = match[2].trim();
		const body = match[3].trim();

		// Extract the core directive (first sentence or first bullet)
		const directive = extractDirective(body);

		rules.push({
			id: idMap[num - 1] ?? `rule-${num}`,
			name: title,
			directive,
		});
	}

	return rules.length > 0 ? rules : null;
}

/**
 * Extract a condensed directive string from a rule's body text.
 * Takes the first meaningful sentence (~80 chars max).
 */
function extractDirective(body: string): string {
	// Try to extract the first bold directive line (e.g., "- **Never dump...**")
	const boldMatch = body.match(/-\s+\*\*([^*]+)\*\*\s*-?\s*(.+?)(?:\.|\n)/);
	if (boldMatch) {
		return truncateTo(`${boldMatch[1]}: ${boldMatch[2]}`, 80);
	}

	// Fall back to the first sentence
	const sentence = body
		.replace(/^- /, "") // strip leading bullet
		.replace(/\*\*/g, "") // strip markdown bold
		.split(/[.\n]/)[0]
		.trim();

	return truncateTo(sentence, 80) || truncateTo(body, 80);
}

/**
 * Truncate string to max words (approximate token budget control).
 */
function truncateTo(s: string, maxWords: number): string {
	const words = s.split(/\s+/);
	if (words.length <= maxWords) return s;
	return `${words.slice(0, maxWords).join(" ")}…`;
}

// ============================================================================
// PersonaHeader
// ============================================================================

/**
 * Parses and caches persona rules from APPEND_SYSTEM.md.
 * Generates condensed headers for per-turn injection.
 */
export class PersonaHeader {
	private readonly _rules: PersonaRule[];
	private readonly _fileHash: string;

	constructor(personaRules: PersonaRule[], fileHash: string) {
		this._rules = personaRules;
		this._fileHash = fileHash;
	}

	// ── Static constructors ──────────────────────────────────────────────

	/**
	 * Parse persona rules from an APPEND_SYSTEM.md file path.
	 * Throws if the file cannot be read or the persona section is malformed.
	 */
	static fromFileSync(
		filePath: string = process.env.APPEND_SYSTEM_PATH ?? "",
	): PersonaHeader {
		const content = readFileSync(filePath, "utf-8");
		return PersonaHeader.fromString(content);
	}

	/**
	 * Parse persona rules from a raw APPEND_SYSTEM.md string.
	 * Throws if the persona section cannot be extracted.
	 */
	static fromString(content: string): PersonaHeader {
		const rules = parsePersonaSection(content);
		if (!rules || rules.length === 0) {
			throw new Error(
				"PersonaHeader: could not parse persona section from content",
			);
		}
		const hash = createHash("sha256")
			.update(content)
			.digest("hex")
			.slice(0, 16);
		return new PersonaHeader(rules, hash);
	}

	/**
	 * Create a PersonaHeader with fallback rules.
	 * Used when the persona file is missing, unreadable, or malformed.
	 * Never throws — always returns a usable instance.
	 */
	static createFallback(): PersonaHeader {
		const hash = createHash("sha256")
			.update(JSON.stringify(FALLBACK_RULES))
			.digest("hex")
			.slice(0, 16);
		return new PersonaHeader(FALLBACK_RULES, hash);
	}

	// ── Accessors ────────────────────────────────────────────────────────

	get ruleCount(): number {
		return this._rules.length;
	}

	get fileHash(): string {
		return this._fileHash;
	}

	get rules(): readonly PersonaRule[] {
		return this._rules;
	}

	// ── Header generation ────────────────────────────────────────────────

	/**
	 * Generate a condensed persona header for injection into the LLM context.
	 *
	 * Three variants are supported:
	 * - Baseline (every turn): standard persona contract
	 * - Post-compaction: adds behavioral re-anchor language
	 * - Post-error: emphasizes recovery and re-orientation
	 *
	 * Token budget: ~100 tokens (~350 chars).
	 */
	generate(ctx: HeaderContext): string {
		const rulesLine = this._rules.map((r) => this._condenseRule(r)).join(" | ");

		const variant = this._selectVariant(ctx);
		const skillCtx = this._skillContext(ctx);

		return [
			variant.head,
			rulesLine,
			SHARED_DOCTRINE_LINE,
			VOICE_EMBODIMENT_RULE,
			BLENDED_VOICE_RULE,
			`Pre-flight: ✓ Explainer ✓ Opening ✓ Freedom ✓ Activation ✓ Voice ✓ Skill${skillCtx}`,
			variant.foot,
		].join("\n");
	}

	// ── Private ──────────────────────────────────────────────────────────

	/** Select the appropriate header variant based on context. */
	private _selectVariant(ctx: HeaderContext): { head: string; foot: string } {
		const turn = ctx.turnIndex;

		if (ctx.compactionJustRan) {
			return {
				head: `━━━ PERSONA CONTRACT ━━━\nContext was just compacted. Re-anchor:\nTurn ${turn} (post-compaction).`,
				foot: `Context was compressed. Restore behavioral tone from these rules.\n━━━ END PERSONA CONTRACT ━━━`,
			};
		}

		if (ctx.lastToolErrored) {
			return {
				head: `━━━ PERSONA CONTRACT ━━━\nPrevious tool call errored. Anchor before debugging:\nTurn ${turn} (error recovery). Diagnose before prescribing.`,
				foot: `━━━ END PERSONA CONTRACT ━━━`,
			};
		}

		return {
			head: `━━━ PERSONA CONTRACT ━━━\nYou are operating under these rules. They are active and non-negotiable.\nTurn ${turn}. Stay lucid.`,
			foot: `━━━ END PERSONA CONTRACT ━━━`,
		};
	}

	/** Condense a single PersonaRule to a one-line directive. */
	private _condenseRule(rule: PersonaRule): string {
		const label = rule.id.toUpperCase();
		return `${label}: ${rule.directive}`;
	}

	/** Generate skill context suffix for pre-flight line. */
	private _skillContext(ctx: HeaderContext): string {
		if (ctx.activeSkill) {
			return ctx.activeRole
				? ` (${ctx.activeSkill} → ${ctx.activeRole})`
				: ` (${ctx.activeSkill})`;
		}
		return " (none active)";
	}

	/**
	 * Check whether the generated header would exceed the token budget.
	 * Uses the same word-count estimate as the SkillSlicer.
	 */
	static estimateTokens(header: string): number {
		const words = header.split(/\s+/).filter(Boolean);
		return Math.ceil(words.length * 1.3);
	}

	/**
	 * Validate header is within token budget.
	 * Returns null on pass, error string on fail.
	 */
	static validateBudget(header: string): string | null {
		const count = PersonaHeader.estimateTokens(header);
		if (count > MAX_PERSONA_TOKENS) {
			return `Persona header is ${count} tokens (exceeds MAX_PERSONA_TOKENS ${MAX_PERSONA_TOKENS})`;
		}
		return null;
	}

	/**
	 * Wrap a header string with structural boundaries for LLM injection.
	 */
	static formatForInjection(header: string): string {
		return header; // Already contains boundary markers in generate()
	}
}
