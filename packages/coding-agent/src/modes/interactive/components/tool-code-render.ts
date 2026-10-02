import stripAnsi from "strip-ansi";
import { highlightCode, theme } from "../theme/theme.js";

/** Offsets refer to sanitized captured text, never highlighted ANSI output. */
export interface ToolCodeRange {
	readonly start: number;
	readonly end: number;
	readonly language?: string;
	readonly kind: "code" | "diff" | "replacements";
}

export function cleanToolReadingText(text: string): string {
	return (
		stripAnsi(text)
			.replace(/\r\n?/g, "\n")
			// biome-ignore lint/suspicious/noControlCharactersInRegex: strip terminal control bytes
			.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, "")
	);
}

interface DiffRow {
	readonly prefix: string;
	readonly text: string;
	readonly change?: "added" | "removed" | "context";
	readonly oldIndex?: number;
	readonly newIndex?: number;
}

/** Change color owns complete +/- rows; context retains multiline lexical state. */
function highlightDiffHunk(
	text: string,
	language: string | undefined,
	numbered: boolean,
): string {
	const oldLines: string[] = [];
	const newLines: string[] = [];
	const rows: DiffRow[] = text.split("\n").map((line) => {
		const match =
			(numbered ? /^([ +-])([ \t]*\d+[ \t])(.*)$/.exec(line) : null) ??
			/^([ +-])([ \t]?)(.*)$/.exec(line);
		if (!match) return { prefix: "", text: line };
		const change =
			match[1] === "+" ? "added" : match[1] === "-" ? "removed" : "context";
		const oldIndex =
			change !== "added" ? oldLines.push(match[3]) - 1 : undefined;
		const newIndex =
			change !== "removed" ? newLines.push(match[3]) - 1 : undefined;
		return {
			prefix: match[1] + match[2],
			text: match[3],
			change,
			oldIndex,
			newIndex,
		};
	});
	const oldPaint = highlightCode(oldLines.join("\n"), language);
	const newPaint = highlightCode(newLines.join("\n"), language);
	return rows
		.map((row) => {
			if (!row.change) return theme.fg("toolDiffContext", row.text);
			const role =
				row.change === "added"
					? "toolDiffAdded"
					: row.change === "removed"
						? "toolDiffRemoved"
						: "toolDiffContext";
			const body =
				row.change === "removed"
					? oldPaint[row.oldIndex ?? 0]
					: newPaint[row.newIndex ?? 0];
			return row.change === "context"
				? theme.fg(role, row.prefix) +
						(body ?? theme.fg("syntaxVariable", row.text))
				: theme.fg(role, row.prefix + row.text);
		})
		.join("\n");
}

/** A hunk gap is unknown source, not a continuation of the preceding grammar. */
function highlightDiff(
	text: string,
	language: string | undefined,
	numbered: boolean,
): string {
	const painted: string[] = [];
	const pending: string[] = [];
	const flush = (): void => {
		if (!pending.length) return;
		painted.push(highlightDiffHunk(pending.join("\n"), language, numbered));
		pending.length = 0;
	};
	for (const line of text.split("\n")) {
		if (
			line.trim() === "..." ||
			/^(?:@@|\+\+\+|---|\\ No newline|\+\d+ lines, -\d+ lines \(diff omitted)/.test(
				line,
			) ||
			line === ""
		) {
			flush();
			painted.push(theme.fg("toolDiffContext", line));
		} else pending.push(line);
	}
	flush();
	return painted.join("\n");
}

/** Highlight only the explicitly identified code region within a bounded UI page. */
export function renderToolCodePage(
	source: string,
	code: ToolCodeRange,
	start: number,
	end: number,
): string {
	const plain = (text: string): string =>
		theme.fg("toolOutput", cleanToolReadingText(text).replace(/\t/g, "    "));
	if (
		!Number.isInteger(code.start) ||
		!Number.isInteger(code.end) ||
		code.start < 0 ||
		code.end < code.start ||
		code.end > source.length
	) {
		return plain(source.slice(start, end));
	}
	const codeStart = Math.max(start, code.start);
	const codeEnd = Math.min(end, code.end);
	if (codeStart >= codeEnd) return plain(source.slice(start, end));
	const text = cleanToolReadingText(source.slice(codeStart, codeEnd)).replace(
		/\t/g,
		"    ",
	);
	const painted =
		code.kind === "code"
			? highlightCode(text, code.language).join("\n")
			: highlightDiff(text, code.language, code.kind === "diff");
	return (
		plain(source.slice(start, codeStart)) +
		painted +
		plain(source.slice(codeEnd, end))
	);
}
