import {
	type Component,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import { stripAnsiForHitTest } from "./sgr-mouse.js";
import {
	compressThoughtPhrase,
	THOUGHT_PHRASE_SEPARATOR,
} from "./thought-aperture.js";
import type { OperationDockItem } from "./tool-execution.js";

/** Expanded thought body stays a peek, never a monologue dump. */
const MAX_BODY_ROWS = 12;
/** A heading phrase "says" a line when it covers this much of it. */
const HEADING_COVERAGE = 0.7;
const COORDINATED_OPERATION_FORMS: Readonly<Record<string, string>> = {
	check: "checking",
	inspect: "inspecting",
	preserve: "preserving",
	read: "reading",
	review: "reviewing",
	trace: "tracing",
	verify: "verifying",
	write: "writing",
};

let thoughtRowCounter = 0;

/**
 * A thought row: what the companion was thinking, as narration, the specific
 * form of "Thinking…" in its italic. Its text sits in the text column of the
 * rows around it (● prompts, ▸ tool rows).
 *
 * It opens only when there is reasoning behind the heading. Then ▸ leads it
 * (▾ open), as on a tool row, and a quiet rail shows the companion's own
 * sentences. A heading alone, which is all some models send (Codex sends a
 * bold heading per step), is one line with no mark: never a click target, so
 * nothing promises what isn't there.
 */
export class ThoughtRowComponent implements Component {
	private readonly id: string;
	private readonly paddingX: number;
	private formattedHeader = "";
	private rawBody = "";
	private expanded = false;
	/** The heading as painted, plain: a quiet row's identity for the hit test. */
	private heading = "";
	/** The heading's phrases, normalized: its title first, then its branches. */
	private phraseKeys: string[] = [];
	/** Plain title: the painted-frame identity of an expandable row. */
	private title = "";
	/** The reasoning lines the heading doesn't already say. */
	private bodySource: string[] = [];

	constructor(paddingX = 0) {
		this.id = `thought-${++thoughtRowCounter}`;
		this.paddingX = Math.max(0, paddingX);
	}

	/**
	 * @param formattedHeader the thought's narration line ("" hides the row)
	 * @param rawBody the full thinking text, shown when expanded
	 */
	setContent(formattedHeader: string, rawBody: string): void {
		this.formattedHeader = formattedHeader;
		this.rawBody = rawBody.trim();
		const lead = formattedHeader.split("\n")[0] ?? "";
		this.heading = stripAnsiForHitTest(lead).trim();
		const phrases = this.heading
			.split(THOUGHT_PHRASE_SEPARATOR)
			.map((phrase) => phrase.trim())
			.filter(Boolean);
		this.title = phrases[0] ?? "";
		this.phraseKeys = phrases.map((phrase) => this.normalizeForCompare(phrase));
		this.bodySource = this.computeBodySource();
		if (!this.isExpandable()) {
			this.expanded = false;
		}
	}

	hasContent(): boolean {
		return this.formattedHeader.length > 0;
	}

	/** True when there is reasoning behind the heading: only then does it open. */
	isExpandable(): boolean {
		return this.hasContent() && this.bodySource.length > 0;
	}

	/**
	 * True when `plain` is this row's painted heading (or its truncation), for
	 * a row with nothing to open: such a line is narration, not a target.
	 */
	isQuietHeading(plain: string): boolean {
		if (this.isExpandable() || !this.heading || !plain) {
			return false;
		}
		if (plain === this.heading) {
			return true;
		}
		const cut = plain.replace(/(?:…|\.\.\.)$/, "").trimEnd();
		return cut !== plain && cut.length >= 8 && this.heading.startsWith(cut);
	}

	setExpanded(expanded: boolean): void {
		this.expanded = expanded && this.isExpandable();
	}

	isExpanded(): boolean {
		return this.expanded;
	}

	toggleExpanded(): void {
		this.setExpanded(!this.expanded);
	}

	/** Painted-frame identity: matchToolFromHeaderLine scores summary inclusion. */
	getOperationDockItem(): OperationDockItem | undefined {
		if (!this.title || !this.isExpandable()) {
			return undefined;
		}
		return {
			id: this.id,
			toolName: "thought",
			section: "inspect",
			status: "done",
			summary: this.title,
		};
	}

	invalidate(): void {
		// Derived state is rebuilt in setContent; nothing cached per render.
	}

	render(width: number): string[] {
		if (!this.formattedHeader) {
			return [];
		}
		const pad = " ".repeat(this.paddingX);
		// The lead column carries a mark only when the row opens: ▸ closed,
		// ▾ open, dim as on tool rows. A quiet row keeps the column blank, so
		// its text still starts where the tool rows' text does.
		const lead = this.isExpandable()
			? theme.fg("dim", this.expanded ? "▾" : "▸")
			: " ";
		const lines = this.formattedHeader
			.split("\n")
			.map((line, index) =>
				index === 0 ? `${pad}${lead} ${line}` : `${pad}  ${line}`,
			);

		if (this.expanded) {
			// Rail under the text column. The literal leading spaces keep the
			// peek-body grammar (the hit test strips ANSI, then requires
			// leading whitespace). A quiet rail groups the reasoning; a fill
			// would turn optional reasoning into a card that competes with the
			// answer itself.
			const rail = `${pad}  ${theme.fg("railLine", "│")}  `;
			const bodyWidth = Math.max(12, width - this.paddingX - 5);
			for (const bodyLine of this.wrapBody(bodyWidth)) {
				lines.push(
					`${rail}${theme.italic(theme.fg("thinkingText", bodyLine))}`,
				);
			}
		}

		// Never emit a line wider than the terminal: the heading is built
		// width-blind, and the same guard owns the expanded detail.
		return lines.map((line) => truncateToWidth(line, width));
	}

	/** Strip the model's list syntax so the peek reads as reasoning, not markdown. */
	private stripListMarker(line: string): string {
		return line.replace(/^\s*(?:[-*›•]|\d+[.)])\s+/, "").trim();
	}

	/** Compare-normal form: markerless, unemphasized, lowercase, no trailing punctuation. */
	private normalizeForCompare(line: string): string {
		return this.stripListMarker(line)
			.replace(/\*\*(.+?)\*\*/g, "$1")
			.replace(/`([^`]+)`/g, "$1")
			.toLowerCase()
			.replace(/[.…:]+$/g, "")
			.replace(/\s+/g, " ")
			.trim();
	}

	/**
	 * The heading already says a line when one of its phrases is the line put
	 * in the heading's grammar ("Map the paths" → "Mapping the paths") and
	 * covers most of it. A genuinely fuller line (a branch cut at its first
	 * clause, a title truncated with …) has low coverage and is kept.
	 */
	private isSaidByHeading(line: string): boolean {
		const own = this.normalizeForCompare(line);
		if (!own) {
			return true;
		}
		const asHeading = this.normalizeForCompare(
			compressThoughtPhrase(line, Number.MAX_SAFE_INTEGER),
		);
		return this.phraseKeys.some((phrase) => {
			if (!phrase || phrase.length / own.length < HEADING_COVERAGE) {
				return false;
			}
			// A short phrase must match whole; a longer one may sit inside.
			if (phrase.length < 6) {
				return own === phrase || asHeading === phrase;
			}
			return own.includes(phrase) || asHeading.includes(phrase);
		});
	}

	/** The reasoning lines after the ones the heading already says. */
	private computeBodySource(): string[] {
		const cleaned = this.rawBody
			.split("\n")
			.map((line) => this.stripListMarker(line))
			.filter(Boolean);
		let start = 0;
		while (
			start < cleaned.length &&
			this.isSaidByHeading(cleaned[start] ?? "")
		) {
			start += 1;
		}
		return cleaned.slice(start);
	}

	/**
	 * Clean one reasoning line for the peek: strip list emphasis markers,
	 * first-person auxiliaries and gerund-shift coordinated verbs, then
	 * sentence-case. No synthetic label prefixes — the companion's own
	 * sentence carries the structure.
	 */
	private describeSourceLine(line: string): string {
		const normalized = line
			.replace(/\*\*(.+?)\*\*/g, "$1")
			.replace(/`([^`]+)`/g, "$1")
			.replace(
				/^(?:I|we)\s+(?:need|want|should|must|will|can)\s+(?:to\s+)?/i,
				"",
			)
			.replace(/^(?:need|should|must|will)\s+(?:to\s+)?/i, "")
			.replace(
				/\band\s+(check|inspect|preserve|read|review|trace|verify|write)\b/gi,
				(_match, verb: string) =>
					`and ${COORDINATED_OPERATION_FORMS[verb.toLowerCase()] ?? verb}`,
			)
			.trim();
		return normalized
			? `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`
			: normalized;
	}

	private wrapBody(maxWidth: number): string[] {
		const wrapped: string[] = [];
		for (const source of this.bodySource) {
			let remaining = this.describeSourceLine(source);
			while (remaining.length > 0) {
				if (wrapped.length >= MAX_BODY_ROWS) {
					wrapped.push("…");
					return wrapped;
				}
				if (visibleWidth(remaining) <= maxWidth) {
					wrapped.push(remaining);
					break;
				}
				const slice = truncateToWidth(remaining, maxWidth);
				const breakIndex = slice.lastIndexOf(" ");
				const cut =
					breakIndex >= Math.floor(maxWidth * 0.5) ? breakIndex : slice.length;
				wrapped.push(remaining.slice(0, cut).trimEnd());
				remaining = remaining.slice(cut).trimStart();
			}
		}
		return wrapped;
	}
}
