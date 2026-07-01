import * as os from "node:os";
import { Box, type Component, Container, getCapabilities, Image, Spacer, Text, type TUI } from "@twin-sparrow/tui";
import type { ToolDefinition, ToolRenderContext } from "../../../core/extensions/types.js";
import { allToolDefinitions } from "../../../core/tools/index.js";
import { getTextOutput as getRenderedTextOutput } from "../../../core/tools/render-utils.js";
import { convertToPng } from "../../../utils/image-convert.js";
import { theme } from "../theme/theme.js";
import { MESSAGE_RHYTHM } from "./message-rhythm.js";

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
	readonly lensPayload?: OperationDockLensPayload;
}

const INLINE_SCREENSHOT_PLACEHOLDER_RE = /(?:^|[/\\])image-\d+\.(?:png|jpe?g|gif|webp)$/i;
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

function getRecord(value: unknown): Readonly<Record<string, unknown>> | undefined {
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

function getEditPairs(args: unknown): readonly { readonly oldText: string; readonly newText: string }[] {
	const edits = getRecord(args)?.edits;
	if (!Array.isArray(edits)) {
		return [];
	}
	return edits.flatMap((edit) => {
		const record = getRecord(edit);
		const oldText = record?.oldText;
		const newText = record?.newText;
		return typeof oldText === "string" && typeof newText === "string" ? [{ oldText, newText }] : [];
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
	return label.length <= maxLength ? label : `${label.slice(0, maxLength - 1)}…`;
}

const READ_LENS_LINES = 18;
const WRITE_LENS_LINES = 36;
const EDIT_LENS_LINES = 44;
const COMMAND_LENS_LINES = 24;
const RESEARCH_LENS_SOURCE_LIMIT = 5;

type ResearchSearchSource = {
	readonly title?: string;
	readonly url?: string;
	readonly domain?: string;
	readonly snippet?: string;
};

function previewTextLines(
	text: string,
	options: { readonly maxLines?: number; readonly from?: "head" | "tail" } = {},
): { readonly lines: readonly string[]; readonly truncated: boolean } {
	const maxLines = options.maxLines ?? READ_LENS_LINES;
	const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
	const rawLines = normalized.split("\n");
	const meaningfulLines = rawLines.length === 1 && rawLines[0] === "" ? [] : rawLines;
	const truncated = meaningfulLines.length > maxLines;
	const selected = options.from === "tail" ? meaningfulLines.slice(-maxLines) : meaningfulLines.slice(0, maxLines);
	return {
		lines: selected,
		truncated,
	};
}

function previewEditDiffLines(
	args: unknown,
): { readonly lines: readonly string[]; readonly truncated: boolean } | undefined {
	const pairs = getEditPairs(args);
	if (pairs.length === 0) {
		return undefined;
	}
	const lines: string[] = [];
	for (const pair of pairs.slice(0, 6)) {
		const oldPreview = previewTextLines(pair.oldText, { maxLines: 6 });
		const newPreview = previewTextLines(pair.newText, { maxLines: 10 });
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
		lines: lines.slice(0, EDIT_LENS_LINES),
		truncated: pairs.length > 6 || lines.length > EDIT_LENS_LINES,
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
	const normalized = toolName.toLowerCase();
	return normalized === "exa-web-search-exa" || normalized === "exa-web-search-advanced-exa";
}

function getResearchSearchQuery(args: unknown): string | undefined {
	return getStringArg(args, "query") ?? getStringArg(args, "q") ?? getStringArg(args, "searchQuery");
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

function collectResearchSources(value: unknown, sources: ResearchSearchSource[]): void {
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

	for (const key of ["results", "items", "data", "searchResults", "organicResults"]) {
		if (key in record) {
			collectResearchSources(record[key], sources);
		}
		if (sources.length >= RESEARCH_LENS_SOURCE_LIMIT) {
			return;
		}
	}
}

function parseResearchSourcesFromText(text: string): readonly ResearchSearchSource[] {
	const trimmed = text.trim();
	if (!trimmed) {
		return [];
	}
	try {
		const parsed: unknown = JSON.parse(trimmed);
		const sources: ResearchSearchSource[] = [];
		collectResearchSources(parsed, sources);
		return sources;
	} catch {
		return [];
	}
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
		filters.push(formatLensValue("include", includeDomains.slice(0, 3).join(", ")));
	}
	if (excludeDomains.length > 0) {
		filters.push(formatLensValue("exclude", excludeDomains.slice(0, 3).join(", ")));
	}
	if (startPublishedDate || endPublishedDate) {
		filters.push(formatLensValue("dates", [startPublishedDate, endPublishedDate].filter(Boolean).join(" → ")));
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
		formatLensValue("status", status === "queued" ? "queued" : status === "running" ? "searching" : "ranked"),
	);
	lines.push(...formatResearchSearchFilters(args));
	if (sources.length === 0) {
		lines.push(formatLensValue("sources", status === "done" ? "no parsed candidates" : "waiting for candidates"));
		return { lines, truncated: false };
	}
	lines.push(formatLensValue("found", `${sources.length} candidate${sources.length === 1 ? "" : "s"}`));
	for (const [index, source] of sources.entries()) {
		const title = truncateLabel(source.title ?? source.domain ?? source.url ?? "untitled source", 92);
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
	return `${theme.fg("accent", glyph)} ${theme.fg("toolTitle", toolName)}`;
}

function getTextBlocks(content: Array<{ type: string; text?: string }>): string {
	return content
		.filter((block) => block.type === "text" && typeof block.text === "string")
		.map((block) => block.text)
		.join("\n");
}

function isMissingInlineScreenshotRead(
	toolName: string,
	args: unknown,
	result?: { content: Array<{ type: string; text?: string }>; isError: boolean },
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
	result?: { content: Array<{ type: string; text?: string; data?: string; mimeType?: string }>; isError: boolean },
): boolean {
	if (process.env.AURELIAN_EMBEDDED_TERMINAL !== "1") return false;
	if (toolName !== "read" || !result || result.isError) return false;
	const path = getToolPathArg(args);
	if (!path || !path.includes(".aurelian/attachments/")) return false;
	return result.content.some((block) => block.type === "image");
}

export class ToolExecutionComponent extends Container {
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
		content: Array<{ type: string; text?: string; data?: string; mimeType?: string }>;
		isError: boolean;
		details?: any;
	};
	private convertedImages: Map<number, { data: string; mimeType: string }> = new Map();
	private hideComponent = false;
	private tracePosition: ToolTracePosition = "single";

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
		this.builtInToolDefinition = allToolDefinitions[toolName as keyof typeof allToolDefinitions];
		this.showImages = options.showImages ?? true;
		this.ui = ui;
		this.cwd = cwd;

		// Always create both. contentBox is used for tools with renderer-based call/result composition.
		// contentText is reserved for generic fallback rendering when no tool definition exists.
		this.contentBox = new Box(MESSAGE_RHYTHM.toolTrace.expandedToolPaddingX, 0, PLAIN_BG);
		this.contentText = new Text("", MESSAGE_RHYTHM.toolTrace.expandedToolPaddingX, 0, PLAIN_BG);

		if (this.hasRendererDefinition()) {
			this.addChild(this.contentBox);
		} else {
			this.addChild(this.contentText);
		}

		this.updateDisplay();
	}

	private getCallRenderer(): ToolDefinition<any, any>["renderCall"] | undefined {
		if (!this.builtInToolDefinition) {
			return this.toolDefinition?.renderCall;
		}
		if (!this.toolDefinition) {
			return this.builtInToolDefinition.renderCall;
		}
		return this.toolDefinition.renderCall ?? this.builtInToolDefinition.renderCall;
	}

	private getResultRenderer(): ToolDefinition<any, any>["renderResult"] | undefined {
		if (!this.builtInToolDefinition) {
			return this.toolDefinition?.renderResult;
		}
		if (!this.toolDefinition) {
			return this.builtInToolDefinition.renderResult;
		}
		return this.toolDefinition.renderResult ?? this.builtInToolDefinition.renderResult;
	}

	private hasRendererDefinition(): boolean {
		return this.builtInToolDefinition !== undefined || this.toolDefinition !== undefined;
	}

	private getRenderContext(lastComponent: Component | undefined): ToolRenderContext {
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
		return new Text(this.formatBranchedOutput(output), MESSAGE_RHYTHM.toolTrace.outputPaddingX, 0);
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
			content: Array<{ type: string; text?: string; data?: string; mimeType?: string }>;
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

	private getToolArgPath(): string | undefined {
		return getToolPathArg(this.args);
	}

	private getCompactBranchGlyph(): string {
		if (this.result?.isError || this.tracePosition === "last" || this.tracePosition === "single") {
			return "└─";
		}
		return "├─";
	}

	private formatCompactLabel(): string {
		const branch = this.result?.isError
			? theme.fg("error", this.getCompactBranchGlyph())
			: theme.fg("borderAccent", this.getCompactBranchGlyph());
		const toolLabel = formatToolLabel(this.toolName);
		const labelSuffix = this.formatOperationDockSummary();
		let label = `${branch} ${toolLabel}`;
		if (labelSuffix) {
			label += theme.fg("muted", ` · ${labelSuffix}`);
		}
		if (this.tracePosition === "last") {
			label += "\n";
		}
		return label;
	}

	private getOperationDockStatus(): OperationDockStatus {
		if (this.result?.isError) {
			return "error";
		}
		if (this.result && !this.isPartial) {
			return "done";
		}
		if ((this.result && this.isPartial) || this.executionStarted || this.argsComplete) {
			return "running";
		}
		return "queued";
	}

	private formatOperationDockSummary(): string {
		if (isResearchSearchTool(this.toolName)) {
			return getResearchSearchQuery(this.args) ?? "web research";
		}
		const path = this.getToolArgPath();
		if (path) {
			return formatToolPath(path);
		}
		if (this.toolName === "bash") {
			return formatBashCommandContext(getBashCommandArg(this.args) ?? "") ?? "shell command";
		}
		return this.toolName;
	}

	private createOperationDockLensPayload(): OperationDockLensPayload | undefined {
		if (isResearchSearchTool(this.toolName)) {
			const preview = formatResearchSearchLensLines(this.args, this.getOperationDockStatus(), this.getTextOutput());
			return { kind: "researchSearch", lines: preview.lines, truncated: preview.truncated };
		}

		if (this.toolName === "read") {
			const output = this.getTextOutput();
			if (!output) {
				return undefined;
			}
			const preview = previewTextLines(output, { maxLines: READ_LENS_LINES });
			return { kind: "readExcerpt", lines: preview.lines, truncated: preview.truncated };
		}

		if (this.toolName === "write") {
			const content = getStringArg(this.args, "content") ?? getStringArg(this.args, "text");
			if (!content) {
				return undefined;
			}
			const preview = previewTextLines(content, { maxLines: WRITE_LENS_LINES });
			return { kind: "writePreview", lines: preview.lines, truncated: preview.truncated };
		}

		if (this.toolName === "edit") {
			const preview = previewEditDiffLines(this.args);
			return preview ? { kind: "editDiff", lines: preview.lines, truncated: preview.truncated } : undefined;
		}

		if (this.toolName === "bash") {
			const command = getBashCommandArg(this.args)?.trim() ?? "";
			const output = this.getTextOutput();
			if (!command && !output) {
				return undefined;
			}
			const outputPreview = output
				? previewTextLines(output, { maxLines: COMMAND_LENS_LINES - 1, from: "tail" })
				: undefined;
			return {
				kind: "commandOutput",
				lines: [`$ ${command || "shell command"}`, ...(outputPreview?.lines ?? [])],
				truncated: outputPreview?.truncated ?? false,
			};
		}

		return undefined;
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
			isSuccessfulEmbeddedAttachmentImageRead(this.toolName, this.args, this.result)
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

		if (!this.expanded) {
			// Compact mode: show a single-line label with tool name + path
			if (this.hasRendererDefinition()) {
				this.contentBox.setBgFn(PLAIN_BG);
				this.contentBox.clear();
				this.contentBox.addChild(
					new Text(this.formatCompactLabel(), MESSAGE_RHYTHM.toolTrace.compactToolPaddingX, 0),
				);
				hasContent = true;
			} else {
				this.contentText.setCustomBgFn(PLAIN_BG);
				this.contentText.setText(this.formatCompactLabel());
				hasContent = true;
			}
		} else if (this.hasRendererDefinition()) {
			this.contentBox.setBgFn(PLAIN_BG);
			this.contentBox.clear();

			const callRenderer = this.getCallRenderer();
			if (!callRenderer) {
				this.contentBox.addChild(this.createCallFallback());
				hasContent = true;
			} else {
				try {
					const component = callRenderer(this.args, theme, this.getRenderContext(this.callRendererComponent));
					this.callRendererComponent = component;
					this.contentBox.addChild(component);
					hasContent = true;
				} catch {
					this.callRendererComponent = undefined;
					this.contentBox.addChild(this.createCallFallback());
					hasContent = true;
				}
			}

			if (this.result) {
				const resultRenderer = this.getResultRenderer();
				if (!resultRenderer) {
					const component = this.createResultFallback();
					if (component) {
						this.contentBox.addChild(component);
						hasContent = true;
					}
				} else {
					try {
						const component = resultRenderer(
							{ content: this.result.content as any, details: this.result.details },
							{ expanded: this.expanded, isPartial: this.isPartial },
							theme,
							this.getRenderContext(this.resultRendererComponent),
						);
						this.resultRendererComponent = component;
						this.contentBox.addChild(component);
						hasContent = true;
					} catch {
						this.resultRendererComponent = undefined;
						const component = this.createResultFallback();
						if (component) {
							this.contentBox.addChild(component);
							hasContent = true;
						}
					}
				}
			}
		} else {
			this.contentText.setCustomBgFn(PLAIN_BG);
			this.contentText.setText(this.formatToolExecution());
			hasContent = true;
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
					if (caps.images === "kitty" && imageMimeType !== "image/png") continue;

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

		if (this.hasRendererDefinition() && !hasContent && this.imageComponents.length === 0) {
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
