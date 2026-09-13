import {
	type Component,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import { stripAnsiForHitTest } from "./sgr-mouse.js";
import type { OperationDockItem } from "./tool-execution.js";

/** Expanded thought body stays a peek, never a monologue dump. */
const MAX_BODY_ROWS = 12;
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
 * Clickable ⬡ thought row — the aperture / phase-mark line as a real component
 * implementing the ExpandableToolRow contract, so the section card previews its
 * full thinking text on click (same interaction grammar as ❯ tool rows).
 *
 * Takes the already-formatted descriptive aperture header (ANSI included).
 * Expanded: rail-prefixed, labeled reasoning peek without a panel fill.
 */
export class ThoughtRowComponent implements Component {
	private readonly id: string;
	private readonly paddingX: number;
	private formattedHeader = "";
	private rawBody = "";
	private expanded = false;
	/** Plain header title (⬡ stripped) — painted-frame identity for hit-testing. */
	private title = "";

	constructor(paddingX = 0) {
		this.id = `thought-${++thoughtRowCounter}`;
		this.paddingX = Math.max(0, paddingX);
	}

	/**
	 * @param formattedHeader thought-aperture/phase-mark output ("" hides the row)
	 * @param rawBody full thinking text shown when expanded
	 */
	setContent(formattedHeader: string, rawBody: string): void {
		this.formattedHeader = formattedHeader;
		this.rawBody = rawBody.trim();
		const lead = formattedHeader.split("\n")[0] ?? "";
		this.title = stripAnsiForHitTest(lead).trim().replace(/^⬡\s*/, "").trim();
	}

	hasContent(): boolean {
		return this.formattedHeader.length > 0;
	}

	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
	}

	isExpanded(): boolean {
		return this.expanded;
	}

	toggleExpanded(): void {
		this.expanded = !this.expanded;
	}

	/** Painted-frame identity: matchToolFromHeaderLine scores summary inclusion. */
	getOperationDockItem(): OperationDockItem | undefined {
		if (!this.title) {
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
		// Stateless against formattedHeader/rawBody — nothing cached.
	}

	render(width: number): string[] {
		if (!this.formattedHeader) {
			return [];
		}
		const pad = " ".repeat(this.paddingX);
		// Disclosure lead: ❯ collapsed → solid ▾ expanded, before the ⬡ so every
		// clickable row shares one lead column. Only the header (first) line
		// carries it; the chip line keeps its own indent.
		const chevron = theme.bold(
			theme.fg("iconAccent", this.expanded ? "▾" : "❯"),
		);
		const lines = this.formattedHeader
			.split("\n")
			.map((line, index) =>
				index === 0 ? `${pad}${chevron}  ${line}` : `${pad}${line}`,
			);

		if (this.expanded && this.rawBody) {
			// Rail body: literal leading space keeps peek-body indent grammar
			// (hit-test strips ANSI, then requires leading whitespace).
			const rail = `${pad} ${theme.fg("railLine", "│  ")}`;
			const bodyWidth = Math.max(12, width - this.paddingX - 4);
			const bodyLines = this.wrapBody(bodyWidth);
			// Expansion reveals what the header omitted. When the thought is
			// nothing more than its title, the body dedups to empty — show only
			// the header (selection fill is the click feedback), never an echo.
			if (bodyLines.length > 0) {
				lines.push(`${pad} ${theme.fg("railLine", "│")}`);
				for (const bodyLine of bodyLines) {
					lines.push(`${rail}${theme.fg("thinkingText", bodyLine)}`);
				}
			}
		}

		// Never emit a line wider than the terminal: formatThoughtAperture
		// builds the chip line width-blind (it has no width param), so a
		// multi-branch chip can overrun. The same guard owns expanded detail.
		// A quiet rail supplies grouping; a full-width fill would turn optional
		// reasoning into a dominant card and compete with the answer itself.
		return lines.map((line) => truncateToWidth(line, width));
	}

	/** Strip the model's list syntax so the peek reads as reasoning, not markdown. */
	private stripListMarker(line: string): string {
		return line.replace(/^\s*(?:[-*›•]|\d+[.)])\s+/, "").trim();
	}

	/** Compare-normal form: markerless, lowercase, no trailing punctuation. */
	private normalizeForCompare(line: string): string {
		return this.stripListMarker(line)
			.toLowerCase()
			.replace(/[.…]+$/g, "")
			.replace(/\s+/g, " ")
			.trim();
	}

	/**
	 * A body line is redundant with the header title when it is the same words
	 * (exact) or the title dominates it (≥70% coverage — e.g. a bullet or a
	 * hedge wraps the title). A genuinely fuller line (title truncated with …)
	 * has low coverage and is kept.
	 */
	private isRedundantWithTitle(lineNorm: string): boolean {
		const titleNorm = this.normalizeForCompare(this.title);
		if (!titleNorm || titleNorm.length < 6) {
			return lineNorm === titleNorm;
		}
		if (lineNorm === titleNorm) {
			return true;
		}
		return (
			lineNorm.includes(titleNorm) && titleNorm.length / lineNorm.length >= 0.7
		);
	}

	private describeSourceLine(line: string, index: number): string {
		const normalized = line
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
		const sentenceStart = (value: string): string =>
			value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;
		const objective = normalized.match(/^(?:objective|goal)\s*[:—-]?\s*(.+)/i);
		if (objective?.[1]) return `Objective   ${sentenceStart(objective[1])}`;
		const inspecting = normalized.match(
			/^(?:inspect(?:ing)?|read(?:ing)?|review(?:ing)?|check(?:ing)?|trace(?:ing)?|search(?:ing)?|compar(?:e|ing))\s+(.+)/i,
		);
		if (inspecting?.[1]) return `Inspecting  ${inspecting[1]}`;
		const next = normalized.match(
			/^(?:next|then|plan(?:ning)?|implement(?:ing)?|writ(?:e|ing)|run(?:ning)?|test(?:ing)?|verif(?:y|ying)|fix(?:ing)?|add(?:ing)?|updat(?:e|ing))\s+(.+)/i,
		);
		if (next?.[1]) return `Next        ${sentenceStart(next[1])}`;
		if (/^(?:because|to ensure|so that|constraint|risk)\b/i.test(normalized)) {
			return `Why         ${sentenceStart(normalized)}`;
		}
		return `${index === 0 ? "Context" : "Detail"}      ${normalized}`;
	}

	private wrapBody(maxWidth: number): string[] {
		const cleaned = this.rawBody
			.split("\n")
			.map((line) => this.stripListMarker(line))
			.filter(Boolean);
		// Drop leading lines the header already speaks — the expansion begins
		// at the first line that adds something new.
		let start = 0;
		while (
			start < cleaned.length &&
			this.isRedundantWithTitle(this.normalizeForCompare(cleaned[start] ?? ""))
		) {
			start += 1;
		}
		const sourceLines = cleaned.slice(start);
		const wrapped: string[] = [];
		for (const [index, source] of sourceLines.entries()) {
			let remaining = this.describeSourceLine(source, index);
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
