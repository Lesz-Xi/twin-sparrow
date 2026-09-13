import { theme } from "../theme/theme.js";

/**
 * Thought aperture lead glyph — static hexagon from the thinking morph family.
 * Prefer widely available geometric codepoints; fallback if a font tofus: ◈ then ·
 */
export const THOUGHT_APERTURE_GLYPH = "⬡";

// Three concise scope cues are enough to describe a live operation without
// turning the aperture back into a diary. ThoughtRowComponent owns the final
// width guard, so narrower terminals still end cleanly.
const MAX_BRANCHES = 3;
const MAX_TITLE_CHARS = 56;
const MAX_BRANCH_CHARS = 38;

function stripThoughtBullet(line: string): string {
	return line
		.replace(/^[-›*]\s+/, "")
		.replace(/^\d+[.)]\s+/, "")
		.trim();
}

function preferActiveOperationPhrase(value: string): string {
	const operations: ReadonlyArray<readonly [RegExp, string]> = [
		[/^Inspect\b/i, "Inspecting"],
		[/^Review\b/i, "Reviewing"],
		[/^Check\b/i, "Checking"],
		[/^Verify\b/i, "Verifying"],
		[/^Test\b/i, "Testing"],
		[/^Trace\b/i, "Tracing"],
		[/^Map\b/i, "Mapping"],
		[/^Plan\b/i, "Planning"],
		[/^Implement\b/i, "Implementing"],
		[/^Improve\b/i, "Improving"],
		[/^Fix\b/i, "Fixing"],
		[/^Read\b/i, "Reading"],
		[/^Write\b/i, "Writing"],
		[/^Use\b/i, "Using"],
	];
	for (const [pattern, replacement] of operations) {
		if (pattern.test(value)) return value.replace(pattern, replacement);
	}
	return value;
}

/**
 * Compress monologue into a short concept phrase for aperture branches.
 * Cuts hedges and first-person theater; keeps operator-useful signal.
 */
export function compressThoughtPhrase(
	raw: string,
	maxChars = MAX_BRANCH_CHARS,
): string {
	let text = stripThoughtBullet(raw)
		.replace(/^\*\*(.+?)\*\*$/g, "$1")
		.replace(/^#+\s+/, "")
		.replace(/\bWe think (?:that )?/gi, "")
		.replace(/\bI think (?:that )?/gi, "")
		.replace(/\bThere's a possibility of\b/gi, "")
		.replace(/\bThere is a possibility of\b/gi, "")
		.replace(/\bShould consider (?:utilizing|using)\b/gi, "")
		.replace(/\bShould consider\b/gi, "")
		.replace(/\bNeed to take a closer look at\b/gi, "Inspect")
		.replace(/\bNeed to actually\b/gi, "")
		.replace(/\bNeed to\b/gi, "")
		.replace(/\bWe're thinking about whether\b/gi, "")
		.replace(/\bWe're wondering if\b/gi, "")
		.replace(/\bWe feel confident that\b/gi, "")
		.replace(/\bHowever,?\s*/gi, "")
		.replace(/\bIt's possible that\b/gi, "")
		.replace(/\bIt is possible that\b/gi, "")
		// Corporate / monologue theater (Image #1 wake-up chips)
		.replace(/\bIt(?:['’]s| is) crucial to\b/gi, "")
		.replace(/\bIt(?:['’]s| is) important to\b/gi, "")
		.replace(/\bIt(?:['’]s| is) essential to\b/gi, "")
		.replace(/\bWill utilize\b/gi, "Use")
		.replace(/\bWe will utilize\b/gi, "Use")
		.replace(/\bWe will use\b/gi, "Use")
		.replace(/\bI will utilize\b/gi, "Use")
		.replace(/\bI will use\b/gi, "Use")
		.replace(/\bcommentary tools\b/gi, "commentary")
		.replace(/\ba systematic approach\b/gi, "")
		.replace(/\bsystematic approach\b/gi, "")
		.replace(/\bfollow a\s+/gi, "")
		.replace(/\btake a closer look at\b/gi, "Inspect")
		.replace(/\bConsidering\b/gi, "")
		.replace(/\bInvestigating\b/gi, "Inspect")
		.replace(/\bImproving\b/gi, "Improve")
		.replace(/\bMapping\b/gi, "Map")
		.replace(/\bInspecting\b/gi, "Inspect")
		.replace(/\s{2,}/g, " ")
		.replace(/[.!?]+$/g, "")
		.trim();

	if (!text) {
		return "";
	}

	// Drop pure-filler remnants after hedge strip
	if (
		/^(to|and|or|the|a|an|now|then|also|just)\b/i.test(text) &&
		text.length < 16
	) {
		return "";
	}
	// "follow" alone or empty theater after strip
	if (
		/^(follow|approach|utilize|crucial|important)\b/i.test(text) &&
		text.split(/\s+/).length <= 2
	) {
		return "";
	}

	// Prefer an observable operation over an imperative fragment: the aperture
	// describes what the system is doing, rather than issuing itself commands.
	text = preferActiveOperationPhrase(text);

	// Prefer first clause when the line is a long compound sentence
	const clause = text.split(/[,;:]/)[0]?.trim() || text;
	text = clause.length >= 12 && clause.length < text.length ? clause : text;

	if (text.length > maxChars) {
		const slice = text.slice(0, maxChars - 1);
		const lastSpace = slice.lastIndexOf(" ");
		text = `${(lastSpace > 20 ? slice.slice(0, lastSpace) : slice).trim()}…`;
	}

	if (!text) {
		return "";
	}

	// Sentence case for short titles/branches
	return text.charAt(0).toUpperCase() + text.slice(1);
}

function focusTitlePhrase(phrase: string): string {
	const firstOperation = phrase.split(/\s+(?:and|while|so)\s+/i)[0]?.trim();
	return firstOperation && firstOperation.length >= 12
		? firstOperation
		: phrase;
}

function dedupePhrases(phrases: string[]): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const phrase of phrases) {
		const key = phrase.toLowerCase();
		if (!key || seen.has(key)) continue;
		// Drop near-duplicates that share a long prefix
		const nearDup = [...seen].some(
			(existing) =>
				existing.startsWith(key.slice(0, 18)) ||
				key.startsWith(existing.slice(0, 18)),
		);
		if (nearDup) continue;
		seen.add(key);
		out.push(phrase);
	}
	return out;
}

/**
 * Mid-stream phase mark — one quiet thinking line (same ⬡ family as aperture).
 * Used after the first aperture of a turn so multi-step audits stay a phase ledger.
 *
 *   ⬡  Inspect files
 */
export function formatPhaseMark(summary: string): string {
	const lines = summary
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
	if (lines.length === 0) {
		return "";
	}
	const firstLine = lines[0] ?? "";
	const firstLineIsBullet =
		/^[-›*]\s+/.test(firstLine) || /^\d+[.)]\s+/.test(firstLine);
	const titleSource = firstLineIsBullet
		? stripThoughtBullet(firstLine)
		: firstLine;
	const title = compressThoughtPhrase(titleSource, 40);
	if (!title || title.toLowerCase() === "reasoning") {
		return "";
	}
	// Same thinking glyph as open aperture — not a list bullet (·).
	return `${theme.fg("iconAccent", THOUGHT_APERTURE_GLYPH)}  ${theme.fg("muted", title)}`;
}

/**
 * Format a thinking / rationale summary as an aperture instrument block:
 *
 *   ⬡  Title of the thought
 *      · first branch · second branch · third branch
 *
 * Shared by assistant-message thinking display and tool-trace stream summary
 * so the stream never diverges on icon or branch grammar.
 *
 * Long monologues compress to a title + chip line (calm density), never a
 * stacked diary of full sentences under generic "Reasoning".
 */
export function formatThoughtAperture(summary: string): string {
	const lines = summary
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
	if (lines.length === 0) {
		return "";
	}

	const firstLine = lines[0] ?? "";
	const firstLineIsBullet =
		/^[-›*]\s+/.test(firstLine) || /^\d+[.)]\s+/.test(firstLine);

	const rawItems = (firstLineIsBullet ? lines : lines.slice(1))
		.map(stripThoughtBullet)
		.filter(Boolean);
	const concepts = dedupePhrases(
		rawItems.map((item) => compressThoughtPhrase(item)).filter(Boolean),
	);

	let title: string | undefined;
	if (!firstLineIsBullet) {
		const compressed = compressThoughtPhrase(firstLine, MAX_TITLE_CHARS);
		const t = focusTitlePhrase(compressed);
		if (t && t.toLowerCase() !== "reasoning") {
			title = t;
		}
	}
	if (!title && concepts.length > 0) {
		title = concepts[0];
		concepts.shift();
	}
	if (!title) {
		// No load-bearing title — absence over theater
		return "";
	}

	const branches = concepts.slice(0, MAX_BRANCHES);
	const lead = `${theme.fg("iconAccent", THOUGHT_APERTURE_GLYPH)}  ${theme.fg("text", title)}`;
	if (branches.length === 0) {
		return lead;
	}

	// Chip line: one breath under the title (calm density for long tasks)
	const chipLine = `${theme.fg("iconAccent", "   ·")} ${theme.fg(
		"muted",
		branches.join(" · "),
	)}`;
	return `${lead}\n${chipLine}`;
}
