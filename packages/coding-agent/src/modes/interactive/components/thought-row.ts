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

let thoughtRowCounter = 0;

/**
 * Clickable ⬡ thought row — the aperture / phase-mark line as a real component
 * implementing the ExpandableToolRow contract, so the section card previews its
 * full thinking text on click (same interaction grammar as ❯ tool rows).
 *
 * Takes the ALREADY-FORMATTED header (thought-aperture output, ANSI included)
 * so the collapsed visual is byte-identical to the old plain-Text rendering.
 * Expanded: rail-prefixed thinking body + monochrome selection fill.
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

		if (!this.expanded) {
			// Never emit a line wider than the terminal: formatThoughtAperture
			// builds the chip line width-blind (it has no width param), so a
			// multi-branch chip can overrun. truncateToWidth is the engine
			// render guard's own prescribed remedy — apply it here, where width
			// is finally known.
			return lines.map((line) => truncateToWidth(line, width));
		}
		// Monochrome selection: whole card reads as one selected plane (tone,
		// not elevation) while open.
		return lines.map((line) => {
			const clipped = truncateToWidth(line, width);
			const padded = `${clipped}${" ".repeat(Math.max(0, width - visibleWidth(clipped)))}`;
			return theme.bg("selectedBg", padded);
		});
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
		for (const source of sourceLines) {
			let remaining = source;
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
