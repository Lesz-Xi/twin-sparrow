import {
	type Component,
	Markdown,
	Text,
	truncateToWidth,
	wrapTextWithAnsi,
} from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { getCurrentTheme, getMarkdownTheme, theme } from "../theme/theme.js";
import { renderToolCodePage, type ToolCodeRange } from "./tool-code-render.js";

export { cleanToolReadingText } from "./tool-code-render.js";

export type ToolReadingAction =
	| "more"
	| "full"
	| "next"
	| "previous"
	| "excerpt"
	| "close";
export interface ToolReadingData {
	readonly header: string;
	readonly path?: string;
	readonly expanded: boolean;
	readonly source: string;
	readonly markdown?: boolean;
	readonly diff?: boolean;
	/** Presentation-only range in source; full capture paging deliberately stays raw. */
	readonly code?: ToolCodeRange;
	readonly notice?: string;
	/** Collapse the preview; rendered as the `[-] Close` control when present. */
	readonly onClose?: () => void;
}

/** Bound parsing/wrapping per interaction, including giant single-line results. */
function sliceReadingPage(
	source: string,
	start: number,
	lineLimit: number,
	charLimit: number,
): { text: string; end: number } {
	let end = Math.min(source.length, start + charLimit);
	let cursor = start;
	for (let line = 0; line < lineLimit; line += 1) {
		const next = source.indexOf("\n", cursor);
		if (next < 0 || next >= end) break;
		cursor = next + 1;
		if (line === lineLimit - 1) end = cursor;
	}
	// Never split a surrogate pair at a byte-budget boundary.
	if (end < source.length && /[\uD800-\uDBFF]/.test(source[end - 1] ?? ""))
		end -= 1;
	return { text: source.slice(start, end), end };
}

/** Reading view for captured tool data. Full access is paged, not an unbounded render. */
export class ToolReadingView implements Component {
	private data: ToolReadingData;
	private excerptLines = 24;
	private pageStarts: number[] = [];
	private nextOffset = 0;
	private actions = new Map<
		number,
		{ action: ToolReadingAction; label: string }
	>();
	private cache?: { width: number; lines: string[]; theme: typeof theme };

	constructor(data: ToolReadingData) {
		this.data = data;
	}

	setData(data: ToolReadingData): void {
		if (!data.expanded) {
			this.excerptLines = 24;
			this.pageStarts = [];
		}
		// Streaming tail buffers can replace, rather than append to, captured text.
		if (
			data.source !== this.data.source &&
			!data.source.startsWith(this.data.source)
		) {
			this.pageStarts = [];
			this.excerptLines = 24;
		}
		this.data = data;
		this.invalidate();
	}

	invalidate(): void {
		this.cache = undefined;
		this.actions.clear();
	}

	activate(localRow: number, paintedLine: string): boolean {
		const control = this.actions.get(localRow);
		if (
			!this.data.expanded ||
			!control ||
			stripAnsi(paintedLine).trim() !== control.label
		)
			return false;
		switch (control.action) {
			case "more":
				this.excerptLines += 24;
				break;
			case "full":
				this.pageStarts = [0];
				break;
			case "next":
				this.pageStarts.push(this.nextOffset);
				break;
			case "previous":
				this.pageStarts.pop();
				break;
			case "excerpt":
				this.pageStarts = [];
				this.excerptLines = 24;
				break;
			case "close":
				this.data.onClose?.();
				break;
		}
		this.invalidate();
		return true;
	}

	render(width: number): string[] {
		if (this.cache?.width === width && this.cache.theme === getCurrentTheme())
			return this.cache.lines;
		this.actions.clear();
		const available = Math.max(1, width - 2);
		const glyph = theme.fg("dim", this.data.expanded ? "▾" : "▸");
		const styledHeader = this.data.header
			.replace(/^(\S+)/, (name) => theme.bold(name))
			.replace(/ · (Failed|Running|Queued)\b/, (state) =>
				theme.fg(state.includes("Failed") ? "error" : "muted", state),
			);
		const header = truncateToWidth(
			`${glyph} ${theme.fg("text", styledHeader)}`,
			available,
		);
		const lines = [` ${header}`];
		if (!this.data.expanded) {
			lines.push("");
			this.cache = { width, lines, theme: getCurrentTheme() };
			return lines;
		}
		if (this.data.path) {
			for (const line of wrapTextWithAnsi(
				theme.fg("muted", this.data.path),
				Math.max(1, width - 3),
			))
				lines.push(`   ${line}`);
		}
		const rail = theme.fg("railLine", "│");
		const bodyWidth = Math.max(1, width - 6);
		lines.push(`   ${rail}`);
		if (this.data.notice) {
			for (const line of wrapTextWithAnsi(
				theme.fg("warning", this.data.notice),
				bodyWidth,
			))
				lines.push(`   ${rail}  ${line}`);
			lines.push(`   ${rail}`);
		}
		const full = this.pageStarts.length > 0;
		const start = this.pageStarts.at(-1) ?? 0;
		const page = sliceReadingPage(
			this.data.source,
			start,
			full ? 64 : this.excerptLines,
			full ? 16_000 : this.excerptLines * 320,
		);
		this.nextOffset = page.end;
		if (full) {
			for (const line of wrapTextWithAnsi(
				theme.fg(
					"muted",
					`Full captured output · page ${this.pageStarts.length} · raw text`,
				),
				bodyWidth,
			))
				lines.push(`   ${rail}  ${line}`);
		}
		const source = page.text || "(no captured output yet)";
		let body: string[];
		if (this.data.markdown && !full) {
			body = new Markdown(
				source,
				0,
				0,
				{ ...getMarkdownTheme(), headingStyle: "plain" },
				{
					color: (s) => theme.fg("toolOutput", s),
				},
			).render(bodyWidth);
		} else if (this.data.code && !full) {
			body = new Text(
				renderToolCodePage(this.data.source, this.data.code, start, page.end),
				0,
				0,
			).render(bodyWidth);
		} else {
			const styled = source
				.replace(/\t/g, "    ")
				.split("\n")
				.map((line) => {
					const color =
						this.data.diff && line.startsWith("+")
							? "toolDiffAdded"
							: this.data.diff && line.startsWith("-")
								? "toolDiffRemoved"
								: "toolOutput";
					return theme.fg(color, line);
				})
				.join("\n");
			body = new Text(styled, 0, 0).render(bodyWidth);
		}
		for (const line of body) lines.push(`   ${rail}  ${line}`);
		if (page.end < this.data.source.length) {
			for (const line of wrapTextWithAnsi(
				theme.fg("muted", "More captured output available below."),
				bodyWidth,
			))
				lines.push(`   ${rail}  ${line}`);
		}
		const addControl = (
			action: ToolReadingAction,
			icon: string,
			label: string,
		): void => {
			// A bracketed icon prefix means output that names a control is not a control.
			const control = `[${icon}] ${label}`;
			const wrapped = wrapTextWithAnsi(
				theme.fg("accent", control),
				Math.max(1, width - 3),
			);
			for (const row of wrapped) {
				this.actions.set(lines.length, {
					action,
					label: stripAnsi(row).trim(),
				});
				lines.push(`   ${row}`);
			}
		};
		if (full) {
			if (this.pageStarts.length > 1)
				addControl("previous", "<", "Previous page");
			if (page.end < this.data.source.length)
				addControl("next", ">", "Next page");
			addControl("excerpt", "←", "Back to excerpt");
		} else if (
			page.end < this.data.source.length ||
			(this.data.markdown && this.data.source.length > 0)
		) {
			if (page.end < this.data.source.length && this.excerptLines < 120)
				addControl("more", "+", "Show more");
			addControl("full", "≡", "Full captured output (paged)");
		}
		if (this.data.onClose) {
			addControl("close", "-", "Close");
		}
		lines.push("");
		this.cache = { width, lines, theme: getCurrentTheme() };
		return lines;
	}
}
