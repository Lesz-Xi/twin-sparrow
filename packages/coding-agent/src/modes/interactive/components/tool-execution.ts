import * as os from "node:os";
import {
	Box,
	type Component,
	Container,
	getCapabilities,
	Image,
	Spacer,
	Text,
	type TUI,
} from "@twin-sparrow/tui";
import type {
	ToolDefinition,
	ToolRenderContext,
} from "../../../core/extensions/types.js";
import { allToolDefinitions } from "../../../core/tools/index.js";
import { getTextOutput as getRenderedTextOutput } from "../../../core/tools/render-utils.js";
import { looksLikeResearchSearch } from "../../../core/tools/research-search.js";
import { convertToPng } from "../../../utils/image-convert.js";
import { getLanguageFromPath, theme } from "../theme/theme.js";
import { MESSAGE_RHYTHM } from "./message-rhythm.js";
import type { ToolCodeRange } from "./tool-code-render.js";
import { cleanToolReadingText, ToolReadingView } from "./tool-reading-view.js";

export interface ToolExecutionOptions {
	showImages?: boolean;
}

type ToolTracePosition = "single" | "middle" | "last";
export type ToolTraceSection = "inspect" | "modify" | "verify" | "execute";
export type OperationDockStatus = "queued" | "running" | "done" | "error";
export type OperationDockLensPayloadKind =
	| "readExcerpt"
	| "writePreview"
	| "editDiff"
	| "commandOutput"
	| "researchSearch";

export interface OperationDockLensPayload {
	readonly kind: OperationDockLensPayloadKind;
	readonly lines: readonly string[];
	readonly truncated: boolean;
}

export interface OperationDockItem {
	readonly id: string;
	readonly toolName: string;
	readonly section: ToolTraceSection;
	readonly status: OperationDockStatus;
	readonly summary: string;
	/** Unabridged file path or command for the operations index; display only. */
	readonly target?: string;
	/** Exact action-first header, used for painted-frame identity matching. */
	readonly headerLabel?: string;
	readonly lensPayload?: OperationDockLensPayload;
}

const INLINE_SCREENSHOT_PLACEHOLDER_RE =
	/(?:^|[/\\])image-\d+\.(?:png|jpe?g|gif|webp)$/i;
const PLAIN_BG = (text: string): string => text;

function shouldRenderInlineToolImages(): boolean {
	return process.env.AURELIAN_EMBEDDED_TERMINAL !== "1";
}

function getToolPathArg(args: unknown): string | undefined {
	if (!args || typeof args !== "object") return undefined;
	const record = args as { path?: unknown; file_path?: unknown };
	const value = record.path ?? record.file_path;
	return typeof value === "string" ? value : undefined;
}

function getBashCommandArg(args: unknown): string | undefined {
	if (!args || typeof args !== "object") return undefined;
	const record = args as { command?: unknown };
	return typeof record.command === "string" ? record.command : undefined;
}

function getRecord(
	value: unknown,
): Readonly<Record<string, unknown>> | undefined {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return undefined;
	}
	return value as Readonly<Record<string, unknown>>;
}

function getStringArg(args: unknown, key: string): string | undefined {
	const value = getRecord(args)?.[key];
	return typeof value === "string" ? value : undefined;
}

function getStringArrayArg(args: unknown, key: string): readonly string[] {
	const value = getRecord(args)?.[key];
	if (!Array.isArray(value)) {
		return [];
	}
	return value.filter((item): item is string => typeof item === "string");
}

function getEditPairs(
	args: unknown,
): readonly { readonly oldText: string; readonly newText: string }[] {
	const edits = getRecord(args)?.edits;
	if (!Array.isArray(edits)) {
		return [];
	}
	return edits.flatMap((edit) => {
		const record = getRecord(edit);
		const oldText = record?.oldText;
		const newText = record?.newText;
		return typeof oldText === "string" && typeof newText === "string"
			? [{ oldText, newText }]
			: [];
	});
}

function formatToolPath(path: string): string {
	const home = os.homedir();
	return path.startsWith(home) ? `~${path.slice(home.length)}` : path;
}

function basename(path: string): string {
	return path.split("/").filter(Boolean).at(-1) ?? path;
}

function truncateLabel(label: string, maxLength = 76): string {
	return label.length <= maxLength
		? label
		: `${label.slice(0, maxLength - 1)}…`;
}

/** Compact operation-dock summaries. Expanded reading views use captured text instead. */
const PEEK_READ_LINES = 6;
const PEEK_WRITE_LINES = 8;
const PEEK_EDIT_LINES = 12;
const PEEK_COMMAND_LINES = 10;
const RESEARCH_LENS_SOURCE_LIMIT = 5;
/** Never JSON.parse / wrap more than this for a TUI peek. */
const PREVIEW_MAX_PARSE_CHARS = 16_000;
/** Hard cap on a single peek line so wrapTextWithAnsi cannot see a multi-MB token. */
const PREVIEW_MAX_LINE_CHARS = 240;
/** How far into the file to look for a leading # heading before giving up. */
const READ_HEADING_SCAN_LINES = 12;

type ResearchSearchSource = {
	readonly title?: string;
	readonly url?: string;
	readonly domain?: string;
	readonly snippet?: string;
};

/** Lens proof is plain instrument text — not a markdown renderer dump. */
function stripMarkdownLight(line: string): string {
	return line
		.replace(/`([^`]+)`/g, "$1")
		.replace(/\*\*([^*]+)\*\*/g, "$1")
		.replace(/__([^_]+)__/g, "$1")
		.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "$1")
		.replace(/(?<!_)_([^_]+)_(?!_)/g, "$1")
		.trimEnd();
}

function capPreviewLine(line: string): string {
	if (line.length <= PREVIEW_MAX_LINE_CHARS) {
		return line;
	}
	return `${line.slice(0, PREVIEW_MAX_LINE_CHARS - 1)}…`;
}

function boundPreviewText(text: string): { text: string; clipped: boolean } {
	if (text.length <= PREVIEW_MAX_PARSE_CHARS) {
		return { text, clipped: false };
	}
	return { text: text.slice(0, PREVIEW_MAX_PARSE_CHARS), clipped: true };
}

function previewTextLines(
	text: string,
	options: { readonly maxLines?: number; readonly from?: "head" | "tail" } = {},
): { readonly lines: readonly string[]; readonly truncated: boolean } {
	const maxLines = options.maxLines ?? PEEK_READ_LINES;
	const bounded = boundPreviewText(text);
	const normalized = bounded.text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
	const rawLines = normalized.split("\n").map(stripMarkdownLight);
	const meaningfulLines =
		rawLines.length === 1 && rawLines[0] === "" ? [] : rawLines;
	const truncated = bounded.clipped || meaningfulLines.length > maxLines;
	const selected =
		options.from === "tail"
			? meaningfulLines.slice(-maxLines)
			: meaningfulLines.slice(0, maxLines);
	return {
		lines: selected.map(capPreviewLine),
		truncated,
	};
}

/**
 * Collapse consecutive blank lines to at most one empty line.
 * Keeps structure without doctrine-file breathing room in the stream.
 */
function collapseBlankRuns(lines: readonly string[]): string[] {
	const out: string[] = [];
	let lastBlank = false;
	for (const line of lines) {
		const blank = line.trim() === "";
		if (blank) {
			if (lastBlank) continue;
			out.push("");
			lastBlank = true;
			continue;
		}
		out.push(line);
		lastBlank = false;
	}
	// Trim leading/trailing blanks for a tight peek
	while (out.length > 0 && out[0] === "") out.shift();
	while (out.length > 0 && out[out.length - 1] === "") out.pop();
	return out;
}

/**
 * Read evidence peek: always from document head, prefer first # heading as lead,
 * hard-cap lines so ctrl+o never becomes a monologue dump.
 */
function buildReadEvidencePeek(
	text: string,
	maxLines = PEEK_READ_LINES,
): { readonly lines: readonly string[]; readonly truncated: boolean } {
	const bounded = boundPreviewText(text);
	const normalized = bounded.text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
	const rawLines = normalized.split("\n").map(stripMarkdownLight);
	const allEmpty = rawLines.length === 1 && rawLines[0] === "";
	if (allEmpty) {
		return { lines: [], truncated: false };
	}

	// Prefer first markdown heading within the scan window as the lead line.
	const scanEnd = Math.min(READ_HEADING_SCAN_LINES, rawLines.length);
	let headingIndex = -1;
	for (let i = 0; i < scanEnd; i++) {
		if (/^#{1,6}\s+\S/.test(rawLines[i] ?? "")) {
			headingIndex = i;
			break;
		}
	}

	const startIndex = headingIndex >= 0 ? headingIndex : 0;
	const fromHead = rawLines.slice(startIndex);
	const collapsed = collapseBlankRuns(fromHead);
	const selected = collapsed.slice(0, maxLines);
	// Truncated if we drop prefix (pre-heading fluff) or tail past the peek.
	const truncated =
		bounded.clipped || startIndex > 0 || collapsed.length > maxLines;

	return {
		lines: selected.map(capPreviewLine),
		truncated,
	};
}

function previewEditDiffLines(
	args: unknown,
):
	| { readonly lines: readonly string[]; readonly truncated: boolean }
	| undefined {
	const pairs = getEditPairs(args);
	if (pairs.length === 0) {
		return undefined;
	}
	const lines: string[] = [];
	for (const pair of pairs.slice(0, 4)) {
		const oldPreview = previewTextLines(pair.oldText, { maxLines: 3 });
		const newPreview = previewTextLines(pair.newText, { maxLines: 4 });
		for (const line of oldPreview.lines) {
			lines.push(`- ${line}`);
		}
		for (const line of newPreview.lines) {
			lines.push(`+ ${line}`);
		}
		if (oldPreview.truncated || newPreview.truncated) {
			lines.push("… hunk clipped");
		}
	}
	return {
		lines: lines.slice(0, PEEK_EDIT_LINES),
		truncated: pairs.length > 4 || lines.length > PEEK_EDIT_LINES,
	};
}

function formatVitestContext(command: string): string | undefined {
	if (!/\bvitest\b/.test(command)) {
		return undefined;
	}
	const runIndex = command.indexOf(" --run ");
	if (runIndex === -1) {
		return "test run";
	}
	const targetText = command.slice(runIndex + " --run ".length).trim();
	const targets = targetText
		.split(/\s+/)
		.filter((part) => part.endsWith(".test.ts") || part.endsWith(".test.tsx"))
		.map(basename);
	if (targets.length === 0) {
		return "test run";
	}
	const visibleTargets = targets.slice(0, 2).join(", ");
	const suffix = targets.length > 2 ? ` +${targets.length - 2}` : "";
	return `focused tests: ${visibleTargets}${suffix}`;
}

function isResearchSearchTool(toolName: string): boolean {
	return looksLikeResearchSearch(toolName);
}

function getResearchSearchQuery(args: unknown): string | undefined {
	return (
		getStringArg(args, "query") ??
		getStringArg(args, "q") ??
		getStringArg(args, "searchQuery")
	);
}

function getUrlDomain(url: string | undefined): string | undefined {
	if (!url) {
		return undefined;
	}
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return undefined;
	}
}

function firstString(value: unknown): string | undefined {
	if (typeof value === "string") {
		return value;
	}
	if (!Array.isArray(value)) {
		return undefined;
	}
	return value.find((item): item is string => typeof item === "string");
}

function collectResearchSources(
	value: unknown,
	sources: ResearchSearchSource[],
): void {
	if (sources.length >= RESEARCH_LENS_SOURCE_LIMIT) {
		return;
	}
	if (Array.isArray(value)) {
		for (const item of value) {
			collectResearchSources(item, sources);
			if (sources.length >= RESEARCH_LENS_SOURCE_LIMIT) {
				return;
			}
		}
		return;
	}
	const record = getRecord(value);
	if (!record) {
		return;
	}

	const url = firstString(record.url) ?? firstString(record.link);
	const title = firstString(record.title) ?? firstString(record.name);
	if (url || title) {
		const snippet =
			firstString(record.summary) ??
			firstString(record.snippet) ??
			firstString(record.highlight) ??
			firstString(record.highlights);
		sources.push({ title, url, domain: getUrlDomain(url), snippet });
		return;
	}

	for (const key of [
		"results",
		"items",
		"data",
		"searchResults",
		"organicResults",
	]) {
		if (key in record) {
			collectResearchSources(record[key], sources);
		}
		if (sources.length >= RESEARCH_LENS_SOURCE_LIMIT) {
			return;
		}
	}
}

function scanResearchSourcesFromText(
	text: string,
): readonly ResearchSearchSource[] {
	const window = text.slice(0, PREVIEW_MAX_PARSE_CHARS);
	const sources: ResearchSearchSource[] = [];
	const seen = new Set<string>();
	const urlRe = /https?:\/\/[^\s"'\\<>]+/g;
	for (const match of window.match(urlRe) ?? []) {
		const url = match.replace(/[),.;]+$/, "");
		if (seen.has(url)) {
			continue;
		}
		seen.add(url);
		sources.push({ url, domain: getUrlDomain(url) });
		if (sources.length >= RESEARCH_LENS_SOURCE_LIMIT) {
			break;
		}
	}
	return sources;
}

function parseResearchSourcesFromText(
	text: string,
): readonly ResearchSearchSource[] {
	const trimmed = text.trim();
	if (!trimmed) {
		return [];
	}
	if (trimmed.length <= PREVIEW_MAX_PARSE_CHARS) {
		try {
			const parsed: unknown = JSON.parse(trimmed);
			const sources: ResearchSearchSource[] = [];
			collectResearchSources(parsed, sources);
			return sources;
		} catch {
			return scanResearchSourcesFromText(trimmed);
		}
	}
	return scanResearchSourcesFromText(trimmed);
}

function formatLensValue(label: string, value: string): string {
	return `${label.padEnd(10)}${value}`;
}

function formatResearchSearchFilters(args: unknown): readonly string[] {
	const filters: string[] = [];
	const includeDomains = getStringArrayArg(args, "includeDomains");
	const excludeDomains = getStringArrayArg(args, "excludeDomains");
	const startPublishedDate = getStringArg(args, "startPublishedDate");
	const endPublishedDate = getStringArg(args, "endPublishedDate");
	const numResults = getRecord(args)?.numResults;
	if (includeDomains.length > 0) {
		filters.push(
			formatLensValue("include", includeDomains.slice(0, 3).join(", ")),
		);
	}
	if (excludeDomains.length > 0) {
		filters.push(
			formatLensValue("exclude", excludeDomains.slice(0, 3).join(", ")),
		);
	}
	if (startPublishedDate || endPublishedDate) {
		filters.push(
			formatLensValue(
				"dates",
				[startPublishedDate, endPublishedDate].filter(Boolean).join(" → "),
			),
		);
	}
	if (typeof numResults === "number") {
		filters.push(formatLensValue("limit", `${numResults} results`));
	}
	return filters;
}

function formatResearchSearchLensLines(
	args: unknown,
	status: OperationDockStatus,
	resultText: string | undefined,
): { readonly lines: readonly string[]; readonly truncated: boolean } {
	const query = getResearchSearchQuery(args);
	const sources = resultText ? parseResearchSourcesFromText(resultText) : [];
	const lines: string[] = [];
	if (query) {
		lines.push(formatLensValue("query", query));
	}
	lines.push(
		formatLensValue(
			"status",
			status === "queued"
				? "queued"
				: status === "running"
					? "searching"
					: "ranked",
		),
	);
	lines.push(...formatResearchSearchFilters(args));
	if (sources.length === 0) {
		lines.push(
			formatLensValue(
				"sources",
				status === "done" ? "no parsed candidates" : "waiting for candidates",
			),
		);
		return { lines, truncated: false };
	}
	lines.push(
		formatLensValue(
			"found",
			`${sources.length} candidate${sources.length === 1 ? "" : "s"}`,
		),
	);
	for (const [index, source] of sources.entries()) {
		const title = truncateLabel(
			source.title ?? source.domain ?? source.url ?? "untitled source",
			92,
		);
		lines.push(`source ${index + 1}  ${title}`);
		const locator = source.domain ?? source.url;
		if (locator) {
			lines.push(`          ${truncateLabel(locator, 92)}`);
		}
		if (source.snippet) {
			lines.push(`          ${truncateLabel(source.snippet, 120)}`);
		}
	}
	return { lines, truncated: false };
}

function formatBashCommandContext(command: string): string | undefined {
	const normalized = command.trim().replace(/\s+/g, " ");
	if (!normalized) {
		return undefined;
	}
	const vitestContext = formatVitestContext(normalized);
	if (vitestContext) {
		return vitestContext;
	}
	if (/\bnpm run check\b/.test(normalized)) {
		return "full repo check";
	}
	if (/\bgit diff --stat\b/.test(normalized)) {
		return "diff stat";
	}
	if (/\bgit diff\b/.test(normalized)) {
		return "diff snapshot";
	}
	if (/\bgit status\b/.test(normalized)) {
		return "worktree status";
	}
	if (/\bgit add\b/.test(normalized)) {
		return "stage selected files";
	}
	if (/\bgit commit\b/.test(normalized)) {
		return "commit changes";
	}
	if (/\bgit log\b/.test(normalized)) {
		return "latest commit";
	}
	if (/\brg\b/.test(normalized)) {
		return "search code";
	}
	return truncateLabel(normalized);
}

function toolGlyphForName(toolName: string): string {
	switch (toolName) {
		case "bash":
			return "›_";
		case "read":
			return "▧";
		case "write":
			return "✎";
		case "edit":
			return "⌁";
		case "find":
		case "grep":
		case "ls":
			return "⌕";
		default:
			return "◦";
	}
}

function formatToolLabel(toolName: string): string {
	const glyph = toolGlyphForName(toolName);
	return `${theme.fg("iconAccent", glyph)} ${theme.fg("toolTitle", toolName)}`;
}

function getTextBlocks(
	content: Array<{ type: string; text?: string }>,
): string {
	return content
		.filter((block) => block.type === "text" && typeof block.text === "string")
		.map((block) => block.text)
		.join("\n");
}

function isMissingInlineScreenshotRead(
	toolName: string,
	args: unknown,
	result?: {
		content: Array<{ type: string; text?: string }>;
		isError: boolean;
	},
): boolean {
	if (toolName !== "read" || !result?.isError) return false;
	const path = getToolPathArg(args);
	if (!path || !INLINE_SCREENSHOT_PLACEHOLDER_RE.test(path)) return false;
	const text = getTextBlocks(result.content);
	return /\bENOENT\b|no such file or directory/i.test(text);
}

function isSuccessfulEmbeddedAttachmentImageRead(
	toolName: string,
	args: unknown,
	result?: {
		content: Array<{
			type: string;
			text?: string;
			data?: string;
			mimeType?: string;
		}>;
		isError: boolean;
	},
): boolean {
	if (process.env.AURELIAN_EMBEDDED_TERMINAL !== "1") return false;
	if (toolName !== "read" || !result || result.isError) return false;
	const path = getToolPathArg(args);
	if (!path || !path.includes(".aurelian/attachments/")) return false;
	return result.content.some((block) => block.type === "image");
}

export class ToolExecutionComponent extends Container {
	private readingView?: ToolReadingView;
	private contentBox: Box;
	private contentText: Text;
	private callRendererComponent?: Component;
	private resultRendererComponent?: Component;
	private rendererState: any = {};
	private imageComponents: Image[] = [];
	private imageSpacers: Spacer[] = [];
	private toolName: string;
	private toolCallId: string;
	private args: any;
	private expanded = false;
	private showImages: boolean;
	private isPartial = true;
	private toolDefinition?: ToolDefinition<any, any>;
	private builtInToolDefinition?: ToolDefinition<any, any>;
	private ui: TUI;
	private cwd: string;
	private executionStarted = false;
	private argsComplete = false;
	private result?: {
		content: Array<{
			type: string;
			text?: string;
			data?: string;
			mimeType?: string;
		}>;
		isError: boolean;
		details?: any;
	};
	private convertedImages: Map<number, { data: string; mimeType: string }> =
		new Map();
	private hideComponent = false;
	private tracePosition: ToolTracePosition = "single";
	private lensCache?: {
		result: ToolExecutionComponent["result"];
		args: unknown;
		status: OperationDockStatus;
		payload: OperationDockLensPayload | undefined;
	};

	constructor(
		toolName: string,
		toolCallId: string,
		args: any,
		options: ToolExecutionOptions = {},
		toolDefinition: ToolDefinition<any, any> | undefined,
		ui: TUI,
		cwd: string = process.cwd(),
	) {
		super();
		this.toolName = toolName;
		this.toolCallId = toolCallId;
		this.args = args;
		this.toolDefinition = toolDefinition;
		this.builtInToolDefinition =
			allToolDefinitions[toolName as keyof typeof allToolDefinitions];
		this.showImages = options.showImages ?? true;
		this.ui = ui;
		this.cwd = cwd;

		// Always create both. contentBox is used for tools with renderer-based call/result composition.
		// contentText is reserved for generic fallback rendering when no tool definition exists.
		this.contentBox = new Box(
			MESSAGE_RHYTHM.toolTrace.expandedToolPaddingX,
			0,
			PLAIN_BG,
		);
		this.contentText = new Text(
			"",
			MESSAGE_RHYTHM.toolTrace.expandedToolPaddingX,
			0,
			PLAIN_BG,
		);

		if (["read", "bash", "edit", "write"].includes(toolName)) {
			this.readingView = new ToolReadingView({
				header: "",
				expanded: false,
				source: "",
				onClose: () => this.setExpanded(false),
			});
			this.addChild(this.readingView);
		} else if (this.hasRendererDefinition()) {
			this.addChild(this.contentBox);
		} else {
			this.addChild(this.contentText);
		}

		this.updateDisplay();
	}

	private getCallRenderer():
		| ToolDefinition<any, any>["renderCall"]
		| undefined {
		if (!this.builtInToolDefinition) {
			return this.toolDefinition?.renderCall;
		}
		if (!this.toolDefinition) {
			return this.builtInToolDefinition.renderCall;
		}
		return (
			this.toolDefinition.renderCall ?? this.builtInToolDefinition.renderCall
		);
	}

	private getResultRenderer():
		| ToolDefinition<any, any>["renderResult"]
		| undefined {
		if (!this.builtInToolDefinition) {
			return this.toolDefinition?.renderResult;
		}
		if (!this.toolDefinition) {
			return this.builtInToolDefinition.renderResult;
		}
		return (
			this.toolDefinition.renderResult ??
			this.builtInToolDefinition.renderResult
		);
	}

	private hasRendererDefinition(): boolean {
		return (
			this.builtInToolDefinition !== undefined ||
			this.toolDefinition !== undefined
		);
	}

	private getRenderContext(
		lastComponent: Component | undefined,
	): ToolRenderContext {
		return {
			args: this.args,
			toolCallId: this.toolCallId,
			invalidate: () => {
				this.invalidate();
				this.ui.requestRender();
			},
			lastComponent,
			state: this.rendererState,
			cwd: this.cwd,
			executionStarted: this.executionStarted,
			argsComplete: this.argsComplete,
			isPartial: this.isPartial,
			expanded: this.expanded,
			showImages: this.showImages,
			isError: this.result?.isError ?? false,
		};
	}

	private createCallFallback(): Component {
		return new Text(this.formatCompactLabel(), 0, 0);
	}

	private createResultFallback(): Component | undefined {
		const output = this.getTextOutput();
		if (!output) {
			return undefined;
		}
		return new Text(
			this.formatBranchedOutput(output),
			MESSAGE_RHYTHM.toolTrace.outputPaddingX,
			0,
		);
	}

	updateArgs(args: any): void {
		this.args = args;
		this.updateDisplay();
	}

	markExecutionStarted(): void {
		this.executionStarted = true;
		this.updateDisplay();
		this.ui.requestRender();
	}

	setArgsComplete(): void {
		this.argsComplete = true;
		this.updateDisplay();
		this.ui.requestRender();
	}

	updateResult(
		result: {
			content: Array<{
				type: string;
				text?: string;
				data?: string;
				mimeType?: string;
			}>;
			details?: any;
			isError: boolean;
		},
		isPartial = false,
	): void {
		this.result = result;
		this.isPartial = isPartial;
		this.updateDisplay();
		this.maybeConvertImagesForKitty();
	}

	private maybeConvertImagesForKitty(): void {
		const caps = getCapabilities();
		if (caps.images !== "kitty") return;
		if (!this.result) return;

		const imageBlocks = this.result.content.filter((c) => c.type === "image");
		for (let i = 0; i < imageBlocks.length; i++) {
			const img = imageBlocks[i];
			if (!img.data || !img.mimeType) continue;
			if (img.mimeType === "image/png") continue;
			if (this.convertedImages.has(i)) continue;

			const index = i;
			convertToPng(img.data, img.mimeType).then((converted) => {
				if (converted) {
					this.convertedImages.set(index, converted);
					this.updateDisplay();
					this.ui.requestRender();
				}
			});
		}
	}

	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
		this.updateDisplay();
	}

	setShowImages(show: boolean): void {
		this.showImages = show;
		this.updateDisplay();
	}

	setTracePosition(position: ToolTracePosition): void {
		if (this.tracePosition === position) {
			return;
		}
		this.tracePosition = position;
		this.updateDisplay();
	}

	getTraceSection(): ToolTraceSection {
		if (
			this.toolName === "read" ||
			this.toolName === "find" ||
			this.toolName === "grep" ||
			this.toolName === "ls" ||
			isResearchSearchTool(this.toolName)
		) {
			return "inspect";
		}
		if (this.toolName === "edit" || this.toolName === "write") {
			return "modify";
		}
		if (this.toolName === "bash") {
			const command = getBashCommandArg(this.args)?.trim() ?? "";
			if (/\b(vitest|npm run check|git diff|git status)\b/.test(command)) {
				return "verify";
			}
			return "execute";
		}
		return "execute";
	}

	getOperationDockItem(): OperationDockItem | undefined {
		if (this.hideComponent) {
			return undefined;
		}
		return {
			id: this.toolCallId,
			toolName: this.toolName,
			section: this.getTraceSection(),
			status: this.getOperationDockStatus(),
			summary: this.formatOperationDockSummary(),
			target: cleanToolReadingText(
				this.getToolArgPath() ??
					getBashCommandArg(this.args) ??
					this.formatOperationDockSummary(),
			),
			headerLabel: this.readingView ? this.getReadingHeaderLabel() : undefined,
			lensPayload: this.createOperationDockLensPayload(),
		};
	}

	override invalidate(): void {
		super.invalidate();
		this.updateDisplay();
	}

	override render(width: number): string[] {
		if (this.hideComponent) {
			return [];
		}
		return super.render(width);
	}

	/** Body clicks never collapse a reading view; only its explicit controls act. */
	handleBodyAction(localRow: number, paintedLine: string): boolean {
		return this.readingView?.activate(localRow, paintedLine) ?? false;
	}

	private getReadingHeaderLabel(): string {
		const name = this.toolName.charAt(0).toUpperCase() + this.toolName.slice(1);
		const path = this.getToolArgPath();
		const summary = path ? basename(path) : this.formatOperationDockSummary();
		const status = this.getOperationDockStatus();
		const state =
			status === "error"
				? " · Failed"
				: status === "running"
					? " · Running"
					: status === "queued"
						? " · Queued"
						: "";
		return cleanToolReadingText(`${name}${state}  ${summary}`)
			.replace(/\s+/g, " ")
			.trim();
	}

	private updateReadingView(): void {
		if (!this.readingView) return;
		const output = this.getTextOutput();
		const details = getRecord(this.result?.details);
		const status = this.getOperationDockStatus();
		let source =
			output ||
			(status === "done"
				? "(no text output)"
				: status === "error"
					? "(tool failed without text output)"
					: "(waiting for output)");
		let markdown = false;
		let diff = false;
		let code: ToolCodeRange | undefined;
		const withCode = (
			prefix: string,
			body: string,
			suffix: string,
			language: string | undefined,
			kind: ToolCodeRange["kind"] = "code",
		): void => {
			const before = cleanToolReadingText(prefix);
			const content = cleanToolReadingText(body);
			source = before + content + cleanToolReadingText(suffix);
			code = {
				start: before.length,
				end: before.length + content.length,
				language,
				kind,
			};
		};
		const language = getLanguageFromPath(this.getToolArgPath() ?? "");
		if (this.toolName === "bash") {
			const command = getBashCommandArg(this.args) ?? "";
			const exit =
				typeof details?.exitCode === "number" &&
				Number.isInteger(details.exitCode)
					? details.exitCode
					: output.match(/(?:^|\n)Command exited with code (-?\d+)\s*$/)?.[1];
			withCode(
				"Command\n",
				`$ ${command}`,
				`\n\nOutput${exit !== undefined ? ` · Exit code ${exit}` : ""}\n${output || (status === "done" ? "(no output)" : "(waiting for output)")}`,
				"bash",
			);
		} else if (this.toolName === "write") {
			const content = getStringArg(this.args, "content") ?? "";
			withCode(
				`Tool response\n${output || "(pending)"}\n\nSubmitted content\n`,
				content,
				"",
				language,
			);
		} else if (this.toolName === "edit" && status !== "error") {
			if (typeof details?.diff === "string") {
				withCode(
					`${output}\n\n${status === "done" ? "Applied diff" : "Returned diff (execution incomplete)"}\n`,
					details.diff,
					"",
					language,
					"diff",
				);
				diff = true;
			} else {
				const pairs = getEditPairs(this.args);
				const oldText = getStringArg(this.args, "oldText");
				const newText = getStringArg(this.args, "newText");
				const edits = pairs.length
					? pairs
					: oldText !== undefined && newText !== undefined
						? [{ oldText, newText }]
						: [];
				const replacements = edits
					.map(
						(edit) =>
							edit.oldText
								.split("\n")
								.map((line) => `- ${line}`)
								.join("\n") +
							"\n" +
							edit.newText
								.split("\n")
								.map((line) => `+ ${line}`)
								.join("\n"),
					)
					.join("\n\n");
				withCode(
					`${output || "(pending)"}\n\nSubmitted replacements (no contextual diff returned)\n`,
					replacements,
					"",
					language,
					"replacements",
				);
				diff = true;
			}
		} else if (this.toolName === "read") {
			markdown =
				output.length > 0 &&
				status !== "error" &&
				/\.(md|markdown)$/i.test(this.getToolArgPath() ?? "");
			if (
				output.length > 0 &&
				status !== "error" &&
				!markdown &&
				language &&
				getRecord(details?.truncation)?.firstLineExceedsLimit !== true
			) {
				// The native Read tool appends an actionable footer, not file code.
				// Bound suffix recognition independently of arbitrary captured line size.
				const footerStart = output.lastIndexOf("\n\n[");
				const tail = footerStart >= 0 ? output.slice(footerStart) : "";
				const hasFooter =
					tail.length <= 300 &&
					/^\n\n\[(?:Showing lines [^\]\n]+|\d+ more lines in file\.[^\]\n]*)Use offset=\d+ to continue\.\]$/.test(
						tail,
					);
				withCode(
					"",
					hasFooter ? output.slice(0, footerStart) : output,
					hasFooter ? tail : "",
					language,
				);
			}
		}
		const truncation = getRecord(details?.truncation);
		const notices: string[] = [];
		if (
			truncation?.truncated === true ||
			/\[(?:Showing (?:lines|last)|[^\]\n]*more lines in file\.)/.test(output)
		) {
			notices.push(
				"Tool returned a partial capture. Full captured output shows only the text received, not omitted file/output data.",
			);
		}
		if (typeof details?.fullOutputPath === "string")
			notices.push(`Complete output saved at: ${details.fullOutputPath}`);
		const path = this.getToolArgPath();
		this.readingView.setData({
			header: this.getReadingHeaderLabel(),
			path:
				path && formatToolPath(path) !== basename(path)
					? cleanToolReadingText(formatToolPath(path))
					: undefined,
			expanded: this.expanded,
			source: cleanToolReadingText(source),
			markdown,
			diff,
			code,
			notice: notices.length
				? cleanToolReadingText(notices.join("\n"))
				: undefined,
			onClose: () => this.setExpanded(false),
		});
	}

	private getToolArgPath(): string | undefined {
		return getToolPathArg(this.args);
	}

	/** Disclosure indicates expansion only; status is carried by explicit text. */
	private getRowChevron(): string {
		return this.expanded ? "▾" : "▸";
	}

	/**
	 * One-line operation row (collapsed and expanded header share this):
	 *   ❯  docs/ARCHITECTURE_MAP.md                    write
	 *   ❯  $ vitest --run …                              bash
	 */
	private formatCompactLabel(): string {
		const status = this.getOperationDockStatus();
		const chevron = theme.fg("dim", this.getRowChevron());
		const summary = this.formatOperationDockSummary();
		const summaryText =
			status === "error"
				? theme.fg("error", summary)
				: status === "done"
					? theme.fg("text", summary)
					: theme.fg("muted", summary);
		const tool = theme.fg("dim", this.toolName);
		// Primary fact first; tool name trails quiet (instrument, not log tree).
		return `${chevron}  ${summaryText}  ${tool}`;
	}

	/**
	 * Expanded body: evidence peek under the compact header.
	 * Short enough to verify the op — never a monologue dump between ops and answer.
	 */
	private formatExpandedBody(): string {
		const status = this.getOperationDockStatus();
		const header = this.formatCompactLabel();
		const meta: string[] = [];
		// Thin boundary rail (Grok-style): marks the start→end extent of the
		// evidence peek. Same 3-column geometry as the old space indent.
		const rail = theme.fg("railLine", "│  ");

		// Bash: when summary is a named context ("full repo check"), surface the real cmd.
		if (this.toolName === "bash") {
			const command = getBashCommandArg(this.args)?.trim();
			const summary = this.formatOperationDockSummary();
			if (command && !summary.startsWith("$ ") && summary !== command) {
				meta.push(
					`${rail}${theme.fg("muted", `$ ${truncateLabel(command, 100)}`)}`,
				);
			}
		}

		// Status only when it still carries information (not completed-ok).
		if (status === "queued" || status === "running" || status === "error") {
			const statusLabel =
				status === "queued"
					? "queued"
					: status === "running"
						? "running"
						: "error";
			meta.push(
				`${rail}${theme.fg(status === "error" ? "error" : "muted", statusLabel)}`,
			);
		}

		const payload = this.createOperationDockLensPayload();
		const bodyLines: string[] = [];
		if (payload) {
			// Payload already capped by peek builders — no second higher ceiling.
			const lines = payload.lines;
			const summary = this.formatOperationDockSummary();
			const showedCmdMeta = meta.some((line) => line.includes("$ "));
			for (const line of lines) {
				const clipped = capPreviewLine(line);
				// Skip redundant $ command line when already in header or meta.
				if (this.toolName === "bash" && line.startsWith("$ ")) {
					if (showedCmdMeta || summary.startsWith("$ ")) {
						continue;
					}
				}
				// Diff/command signs carry their meaning color inside the rail.
				const lineColor = line.startsWith("+ ")
					? "toolDiffAdded"
					: line.startsWith("- ")
						? "toolDiffRemoved"
						: line.startsWith("$ ")
							? "accent"
							: "toolOutput";
				bodyLines.push(`${rail}${theme.fg(lineColor, clipped)}`);
			}
			if (payload.truncated) {
				bodyLines.push(`${rail}${theme.fg("dim", "…")}`);
			}
		}

		// Always show *something* when expanded so click feedback is never invisible.
		if (bodyLines.length === 0 && meta.length === 0) {
			bodyLines.push(`${rail}${theme.fg("dim", "no preview yet")}`);
		}

		const blocks: string[] = [header];
		if (meta.length > 0) {
			blocks.push(...meta);
		}
		if (bodyLines.length > 0) {
			// Rail continues through the quiet gap — one unbroken boundary line
			// from the first body row to the last.
			blocks.push(theme.fg("railLine", "│"));
			blocks.push(...bodyLines);
		}
		return blocks.join("\n");
	}

	isExpanded(): boolean {
		return this.expanded;
	}

	toggleExpanded(): void {
		this.setExpanded(!this.expanded);
	}

	private getOperationDockStatus(): OperationDockStatus {
		if (this.result?.isError) {
			return "error";
		}
		if (this.result && !this.isPartial) {
			return "done";
		}
		if (
			(this.result && this.isPartial) ||
			this.executionStarted ||
			this.argsComplete
		) {
			return "running";
		}
		return "queued";
	}

	private formatOperationDockSummary(): string {
		// An operation row is one scannable line. A multi-line summary (e.g. a
		// bash script) breaks that invariant AND the click hit-test: the painted
		// header shows only line 1, so matchToolFromHeaderLine can't associate the
		// row with its operation. Collapse all whitespace to guarantee one line —
		// the full command still shows in the expanded body via getBashCommandArg.
		return this.computeOperationDockSummary().replace(/\s+/g, " ").trim();
	}

	private computeOperationDockSummary(): string {
		if (isResearchSearchTool(this.toolName)) {
			return getResearchSearchQuery(this.args) ?? "web research";
		}
		const path = this.getToolArgPath();
		if (path) {
			return formatToolPath(path);
		}
		if (this.toolName === "bash") {
			const command = getBashCommandArg(this.args)?.trim() ?? "";
			if (!command) {
				return "shell command";
			}
			// Prefer $ command for scannable rows; fall back to short context labels.
			const context = formatBashCommandContext(command);
			if (
				context &&
				context !== truncateLabel(command) &&
				!context.startsWith(command.slice(0, 12))
			) {
				// Named context (e.g. "full repo check") is useful when command is long
				return context.length < 40
					? context
					: `$ ${truncateLabel(command, 72)}`;
			}
			return `$ ${truncateLabel(command.replace(/\s+/g, " "), 72)}`;
		}
		return this.toolName;
	}

	private createOperationDockLensPayload():
		| OperationDockLensPayload
		| undefined {
		const status = this.getOperationDockStatus();
		if (
			this.lensCache &&
			this.lensCache.result === this.result &&
			this.lensCache.args === this.args &&
			this.lensCache.status === status
		) {
			return this.lensCache.payload;
		}
		const payload = this.computeOperationDockLensPayload(status);
		this.lensCache = {
			result: this.result,
			args: this.args,
			status,
			payload,
		};
		return payload;
	}

	private computeOperationDockLensPayload(
		status: OperationDockStatus,
	): OperationDockLensPayload | undefined {
		if (isResearchSearchTool(this.toolName)) {
			const preview = formatResearchSearchLensLines(
				this.args,
				status,
				this.getTextOutput(),
			);
			return {
				kind: "researchSearch",
				lines: preview.lines,
				truncated: preview.truncated,
			};
		}

		if (this.toolName === "read") {
			const output = this.getTextOutput();
			if (!output) {
				return undefined;
			}
			const preview = buildReadEvidencePeek(output, PEEK_READ_LINES);
			return {
				kind: "readExcerpt",
				lines: preview.lines,
				truncated: preview.truncated,
			};
		}

		if (this.toolName === "write") {
			const content =
				getStringArg(this.args, "content") ?? getStringArg(this.args, "text");
			if (!content) {
				return undefined;
			}
			// Writes: head peek (what we authored), still short.
			const preview = buildReadEvidencePeek(content, PEEK_WRITE_LINES);
			return {
				kind: "writePreview",
				lines: preview.lines,
				truncated: preview.truncated,
			};
		}

		if (this.toolName === "edit") {
			const preview = previewEditDiffLines(this.args);
			return preview
				? {
						kind: "editDiff",
						lines: preview.lines,
						truncated: preview.truncated,
					}
				: undefined;
		}

		if (this.toolName === "bash") {
			const command = getBashCommandArg(this.args)?.trim() ?? "";
			const output = this.getTextOutput();
			if (!command && !output) {
				return undefined;
			}
			const outputPreview = output
				? previewTextLines(output, {
						maxLines: PEEK_COMMAND_LINES - 1,
						from: "tail",
					})
				: undefined;
			return {
				kind: "commandOutput",
				lines: [
					`$ ${command || "shell command"}`,
					...(outputPreview?.lines ?? []),
				],
				truncated: outputPreview?.truncated ?? false,
			};
		}

		const output = this.getTextOutput();
		if (!output) {
			return undefined;
		}
		const preview = previewTextLines(output, { maxLines: PEEK_COMMAND_LINES });
		return {
			kind: "commandOutput",
			lines: preview.lines,
			truncated: preview.truncated,
		};
	}

	private formatBranchedOutput(output: string): string {
		const lines = output.split("\n");
		return lines
			.map((line, index) => {
				const branch = index === lines.length - 1 ? "└─" : "├─";
				return `${theme.fg("borderAccent", branch)} ${theme.fg("toolOutput", line)}`;
			})
			.join("\n");
	}

	private updateDisplay(): void {
		if (
			isMissingInlineScreenshotRead(this.toolName, this.args, this.result) ||
			isSuccessfulEmbeddedAttachmentImageRead(
				this.toolName,
				this.args,
				this.result,
			)
		) {
			const wasVisible = !this.hideComponent;
			this.hideComponent = true;
			if (wasVisible) {
				if (this.ui.requestFullRedrawPreservingViewport) {
					this.ui.requestFullRedrawPreservingViewport();
				} else {
					this.ui.requestRender(true);
				}
			}
			return;
		}

		let hasContent = false;
		this.hideComponent = false;

		// Expansion is not selection. Keep the transcript background unchanged.
		const cardBg = PLAIN_BG;

		if (this.readingView) {
			this.updateReadingView();
			hasContent = true;
		} else if (!this.expanded) {
			// Collapsed: Grok-style one-line operation row
			if (this.hasRendererDefinition()) {
				this.contentBox.setBgFn(cardBg);
				this.contentBox.clear();
				this.contentBox.addChild(
					new Text(
						this.formatCompactLabel(),
						MESSAGE_RHYTHM.toolTrace.compactToolPaddingX,
						0,
					),
				);
				hasContent = true;
			} else {
				this.contentText.setCustomBgFn(cardBg);
				this.contentText.setText(this.formatCompactLabel());
				hasContent = true;
			}
		} else {
			// Expanded: instrument body (path/cmd/status + lens preview), not full renderer dump
			const body = this.formatExpandedBody();
			if (this.hasRendererDefinition()) {
				this.contentBox.setBgFn(cardBg);
				this.contentBox.clear();
				this.contentBox.addChild(
					new Text(body, MESSAGE_RHYTHM.toolTrace.compactToolPaddingX, 0),
				);
				hasContent = true;
			} else {
				this.contentText.setCustomBgFn(cardBg);
				this.contentText.setText(body);
				hasContent = true;
			}
		}

		for (const img of this.imageComponents) {
			this.removeChild(img);
		}
		this.imageComponents = [];
		for (const spacer of this.imageSpacers) {
			this.removeChild(spacer);
		}
		this.imageSpacers = [];

		if (this.result && shouldRenderInlineToolImages()) {
			const imageBlocks = this.result.content.filter((c) => c.type === "image");
			const caps = getCapabilities();
			for (let i = 0; i < imageBlocks.length; i++) {
				const img = imageBlocks[i];
				if (caps.images && this.showImages && img.data && img.mimeType) {
					const converted = this.convertedImages.get(i);
					const imageData = converted?.data ?? img.data;
					const imageMimeType = converted?.mimeType ?? img.mimeType;
					if (caps.images === "kitty" && imageMimeType !== "image/png")
						continue;

					const spacer = new Spacer(MESSAGE_RHYTHM.toolTrace.imageGapRows);
					this.addChild(spacer);
					this.imageSpacers.push(spacer);
					const imageComponent = new Image(
						imageData,
						imageMimeType,
						{ fallbackColor: (s: string) => theme.fg("toolOutput", s) },
						{ maxWidthCells: 60 },
					);
					this.imageComponents.push(imageComponent);
					this.addChild(imageComponent);
				}
			}
		}

		if (
			this.hasRendererDefinition() &&
			!hasContent &&
			this.imageComponents.length === 0
		) {
			this.hideComponent = true;
		}
	}

	private getTextOutput(): string {
		return getRenderedTextOutput(this.result, this.showImages);
	}

	private formatToolExecution(): string {
		let text = this.formatCompactLabel();
		const content = JSON.stringify(this.args, null, 2);
		if (content) {
			text += `\n${this.formatBranchedOutput(content)}`;
		}
		const output = this.getTextOutput();
		if (output) {
			text += `\n${this.formatBranchedOutput(output)}`;
		}
		return text;
	}
}
