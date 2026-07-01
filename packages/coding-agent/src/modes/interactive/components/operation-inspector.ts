import { type Component, type TUI, truncateToWidth, visibleWidth } from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import type {
	OperationDockItem,
	OperationDockLensPayload,
	OperationDockStatus,
	ToolTraceSection,
} from "./tool-execution.js";
import { TOOL_TRACE_SECTIONS, type ToolOutputViewMode, type ToolTraceCardComponent } from "./tool-trace-card.js";

export type OperationInspectorMode = Exclude<ToolOutputViewMode, "compact">;

export interface OperationInspectorOptions {
	traceCard: ToolTraceCardComponent;
	mode: OperationInspectorMode;
	ui: TUI;
}

const MAX_DOCK_ROWS = 6;
const LENS_LABEL_WIDTH = 10;
const MAX_OUTLINE_PANEL_WIDTH = 112;
const MAX_DETAIL_PANEL_WIDTH = 180;
const MAX_DETAIL_READOUT_ROWS = 10;
const MAX_LENS_PAYLOAD_ROWS = 5;
const MAX_COMMAND_TAIL_ROWS = 3;
const MAX_WRAPPED_ROWS_PER_PAYLOAD_LINE = 2;
const PAYLOAD_TAB_WIDTH = 4;
const PULSE_FRAMES: readonly string[] = ["◐", "◓", "◑", "◒"];

function expandTerminalTabs(text: string): string {
	return text.replace(/\t/g, " ".repeat(PAYLOAD_TAB_WIDTH));
}

function takeVisiblePrefix(text: string, maxWidth: number): string {
	let output = "";
	let width = 0;
	for (const char of text) {
		const charWidth = visibleWidth(char);
		if (width + charWidth > maxWidth) {
			break;
		}
		output += char;
		width += charWidth;
	}
	return output;
}

export class OperationInspectorComponent implements Component {
	private traceCard: ToolTraceCardComponent;
	private mode: OperationInspectorMode;
	private readonly ui: TUI;
	private pulseFrame = 0;
	private pulseTimer: ReturnType<typeof setInterval> | undefined = undefined;

	constructor(options: OperationInspectorOptions) {
		this.traceCard = options.traceCard;
		this.mode = options.mode;
		this.ui = options.ui;
	}

	setState(options: Omit<OperationInspectorOptions, "ui">): void {
		this.traceCard = options.traceCard;
		this.mode = options.mode;
	}

	dispose(): void {
		this.stopPulse();
	}

	render(width: number): string[] {
		const snapshot = this.traceCard.getOperationDockSnapshot();
		const panelWidth = this.estimatePanelWidth(width, snapshot.items, snapshot.counts, snapshot.totalOperations);
		const innerWidth = Math.max(24, panelWidth - 2);
		const shouldPulse = snapshot.items.some((item) => item.status === "running");
		if (shouldPulse) {
			this.startPulse();
		} else {
			this.stopPulse();
		}

		const statusSummary = this.formatStatusSummary(snapshot.items);
		if (this.mode === "detail") {
			return this.renderEvidenceLensReadout(width, snapshot.items, statusSummary);
		}

		const title = "Proof Rail";
		const bodyLines = this.renderDock(
			innerWidth,
			snapshot.items,
			snapshot.counts,
			snapshot.totalOperations,
			statusSummary,
		);
		const lines = [this.border("┌", "─", "┐", innerWidth, `${title} · ${statusSummary || "empty"}`), ...bodyLines];

		lines.push(this.row(theme.fg("dim", "ctrl+o inspect · proof aperture"), innerWidth));
		lines.push(this.border("└", "─", "┘", innerWidth));
		return lines.map((line) => this.padRenderLine(line, width));
	}

	private estimatePanelWidth(
		availableWidth: number,
		items: readonly OperationDockItem[],
		counts: Readonly<Record<ToolTraceSection, number>>,
		totalOperations: number,
	): number {
		const countSummary = TOOL_TRACE_SECTIONS.filter((section) => counts[section] > 0)
			.map((section) => `${section} ${counts[section]}`)
			.join(" · ");
		const statusSummary = this.formatStatusSummary(items);
		const title = `${this.mode === "detail" ? "Evidence Lens" : "Proof Rail"} · ${statusSummary || "empty"}`;
		const summary = `${totalOperations} operation${totalOperations === 1 ? "" : "s"}${countSummary ? ` · ${countSummary}` : ""}${statusSummary ? ` · ${statusSummary}` : ""}`;
		const rowWidths = items.map((item) => `${item.section} ${item.toolName} · ${item.summary}`.length + 8);
		const focusItem = this.mode === "detail" && items.length > 0 ? this.getFocusOperation(items) : undefined;
		const payloadWidths = focusItem?.lensPayload?.lines.map((line) => visibleWidth(line) + 6) ?? [];
		const desiredInnerWidth = Math.max(54, title.length + 8, summary.length + 4, ...rowWidths, ...payloadWidths);
		const maxPanelWidth = this.mode === "detail" ? MAX_DETAIL_PANEL_WIDTH : MAX_OUTLINE_PANEL_WIDTH;
		return Math.min(Math.max(40, availableWidth), Math.min(maxPanelWidth, desiredInnerWidth + 2));
	}

	private renderDock(
		width: number,
		items: readonly OperationDockItem[],
		counts: Readonly<Record<ToolTraceSection, number>>,
		totalOperations: number,
		statusSummary: string,
	): string[] {
		const activeItem =
			items.find((item) => item.status === "running") ?? items.find((item) => item.status === "queued");
		const countSummary = this.formatSectionCounts(counts);
		const lines = [
			this.row(
				`${theme.fg("accent", "▤")} ${theme.fg("text", theme.bold(`${totalOperations} operation${totalOperations === 1 ? "" : "s"}`))}${countSummary ? theme.fg("muted", ` · ${countSummary}`) : ""}${statusSummary ? theme.fg("muted", ` · ${statusSummary}`) : ""}`,
				width,
			),
		];

		if (activeItem) {
			lines.push(this.row(theme.fg("muted", "active"), width));
			lines.push(this.row(this.formatOperationRow(activeItem, { active: true }), width));
		}

		const recentItems = items
			.filter((item) => item.id !== activeItem?.id)
			.slice(-MAX_DOCK_ROWS)
			.reverse();
		if (recentItems.length > 0) {
			lines.push(this.row(theme.fg("muted", activeItem ? "recent proof" : "proof"), width));
			for (const item of recentItems) {
				lines.push(this.row(this.formatOperationRow(item, { active: false }), width));
			}
		}

		if (items.length === 0) {
			lines.push(this.row(theme.fg("muted", "No visible operations in this trace."), width));
		}

		return lines;
	}

	private renderEvidenceLensReadout(
		width: number,
		items: readonly OperationDockItem[],
		statusSummary: string,
	): string[] {
		const contentWidth = Math.max(24, Math.min(width, MAX_DETAIL_PANEL_WIDTH));
		const lines = [
			this.plainRow(
				`${theme.fg("accent", "Evidence Lens")}${theme.fg("muted", ` · ${statusSummary || "empty"}`)}`,
				width,
			),
		];
		if (items.length === 0) {
			lines.push(this.plainRow(theme.fg("muted", "No visible source is available for evidence inspection."), width));
			lines.push(this.plainRow(theme.fg("dim", "ctrl+o compact · evidence lens"), width));
			return this.boundReadoutRows(lines, width);
		}

		const focusItem = this.getFocusOperation(items);
		if (this.isTransientLensOnly(focusItem)) {
			lines.push(this.formatPlainLensField("status", this.formatTransientStatus(focusItem), contentWidth, width));
			lines.push(this.formatPlainLensField("source", focusItem.summary, contentWidth, width));
			lines.push(this.plainRow(theme.fg("dim", "ctrl+o compact · evidence lens"), width));
			return this.boundReadoutRows(lines, width);
		}

		lines.push(this.formatPlainLensField("source", focusItem.summary, contentWidth, width));
		if (focusItem.lensPayload) {
			lines.push(this.plainRow("", width));
			lines.push(...this.renderPlainLensPayload(focusItem.lensPayload, contentWidth, width));
		}
		lines.push(this.plainRow("", width));
		lines.push(this.plainRow(theme.fg("dim", "ctrl+o compact · evidence lens"), width));
		return this.boundReadoutRows(lines, width);
	}

	private isTransientLensOnly(item: OperationDockItem): boolean {
		return item.status === "queued" || item.status === "running";
	}

	private formatTransientStatus(item: OperationDockItem): string {
		return item.status === "queued" ? "queued" : "working";
	}

	private boundReadoutRows(lines: readonly string[], width: number): string[] {
		if (lines.length <= MAX_DETAIL_READOUT_ROWS) {
			return lines.map((line) => this.padRenderLine(line, width));
		}
		const footer = lines.at(-1) ?? this.plainRow(theme.fg("dim", "ctrl+o compact · evidence lens"), width);
		const bodyLimit = Math.max(1, MAX_DETAIL_READOUT_ROWS - 2);
		const visibleLines = lines.slice(0, bodyLimit);
		visibleLines.push(
			this.plainRow(theme.fg("dim", `… ${lines.length - bodyLimit - 1} more lens rows clipped`), width),
		);
		visibleLines.push(footer);
		return visibleLines.map((line) => this.padRenderLine(line, width));
	}

	private getFocusOperation(items: readonly OperationDockItem[]): OperationDockItem {
		return (
			items.find((item) => item.status === "error") ??
			items.find((item) => item.status === "running") ??
			items.find((item) => item.status === "queued") ??
			this.findLastOperation(items, (item) => item.section === "modify") ??
			this.findLastOperation(items, (item) => item.section === "verify") ??
			items.at(-1) ??
			items[0]
		);
	}

	private findLastOperation(
		items: readonly OperationDockItem[],
		predicate: (item: OperationDockItem) => boolean,
	): OperationDockItem | undefined {
		for (let index = items.length - 1; index >= 0; index -= 1) {
			const item = items[index];
			if (item && predicate(item)) {
				return item;
			}
		}
		return undefined;
	}

	private formatPlainLensField(label: string, value: string, contentWidth: number, renderWidth: number): string {
		return this.plainRow(
			`${theme.fg("muted", label.padEnd(LENS_LABEL_WIDTH))}${theme.fg("text", truncateToWidth(value, Math.max(1, contentWidth - LENS_LABEL_WIDTH), "…", true))}`,
			renderWidth,
		);
	}

	private renderPlainLensPayload(
		payload: OperationDockLensPayload,
		contentWidth: number,
		renderWidth: number,
	): string[] {
		if (payload.kind === "commandOutput") {
			return this.renderCommandLensPayload(payload, contentWidth, renderWidth);
		}
		const lines = [
			this.formatPlainLensField(
				this.formatLensPayloadLabel(payload),
				this.formatLensPayloadState(payload),
				contentWidth,
				renderWidth,
			),
		];
		if (payload.lines.length === 0) {
			lines.push(this.plainRow(theme.fg("dim", "  no text available yet"), renderWidth));
			return lines;
		}
		let renderedRows = 0;
		for (const line of payload.lines) {
			const wrappedLines = this.formatPlainLensPayloadLine(line, contentWidth, renderWidth);
			for (const wrappedLine of wrappedLines) {
				if (renderedRows >= MAX_LENS_PAYLOAD_ROWS) {
					lines.push(this.plainRow(theme.fg("dim", "  … payload clipped"), renderWidth));
					return lines;
				}
				lines.push(wrappedLine);
				renderedRows += 1;
			}
		}
		return lines;
	}

	private renderCommandLensPayload(
		payload: OperationDockLensPayload,
		contentWidth: number,
		renderWidth: number,
	): string[] {
		const [commandLine, ...outputLines] = payload.lines;
		const lines: string[] = [];
		if (commandLine) {
			lines.push(this.formatPlainLensField("command", commandLine.replace(/^\$\s*/, ""), contentWidth, renderWidth));
		}
		const meaningfulOutputLines = outputLines.filter((line) => {
			const normalized = line.trim().toLowerCase();
			return normalized.length > 0 && normalized !== "(no output)";
		});
		if (meaningfulOutputLines.length === 0) {
			lines.push(this.formatPlainLensField("result", "no output", contentWidth, renderWidth));
			return lines;
		}
		const tailLines = meaningfulOutputLines.slice(-MAX_COMMAND_TAIL_ROWS);
		lines.push(
			this.formatPlainLensField(
				"tail",
				`${tailLines.length} line${tailLines.length === 1 ? "" : "s"}`,
				contentWidth,
				renderWidth,
			),
		);
		for (const line of tailLines) {
			lines.push(...this.formatPlainLensPayloadLine(line, contentWidth, renderWidth));
		}
		if (meaningfulOutputLines.length > tailLines.length || payload.truncated) {
			lines.push(this.plainRow(theme.fg("dim", "  … command output clipped"), renderWidth));
		}
		return lines;
	}

	private formatLensPayloadLabel(payload: OperationDockLensPayload): string {
		switch (payload.kind) {
			case "readExcerpt":
				return "excerpt";
			case "writePreview":
				return "written";
			case "editDiff":
				return "diff";
			case "commandOutput":
				return "output";
			case "researchSearch":
				return "research";
		}
	}

	private formatLensPayloadState(payload: OperationDockLensPayload): string {
		switch (payload.kind) {
			case "readExcerpt":
				return payload.truncated ? "source text · clipped" : "source text";
			case "writePreview":
				return payload.truncated ? "write text · clipped" : "write text";
			case "editDiff":
				return payload.truncated ? "compact diff · clipped" : "compact diff";
			case "commandOutput":
				return payload.truncated ? "command tail · clipped" : "command tail";
			case "researchSearch":
				return payload.truncated ? "source queue · clipped" : "source queue";
		}
	}

	private formatPlainLensPayloadLine(line: string, contentWidth: number, renderWidth: number): string[] {
		if (line.startsWith("+ ")) {
			return this.formatPlainWrappedPayloadLine(line, contentWidth, renderWidth, "toolDiffAdded");
		}
		if (line.startsWith("- ")) {
			return this.formatPlainWrappedPayloadLine(line, contentWidth, renderWidth, "toolDiffRemoved");
		}
		if (line.startsWith("$ ")) {
			return this.formatPlainWrappedPayloadLine(line, contentWidth, renderWidth, "accent");
		}
		return this.formatPlainWrappedPayloadLine(line, contentWidth, renderWidth, "toolOutput");
	}

	private formatPlainWrappedPayloadLine(
		line: string,
		contentWidth: number,
		renderWidth: number,
		color: "accent" | "toolDiffAdded" | "toolDiffRemoved" | "toolOutput",
	): string[] {
		const firstPrefix = "  ";
		const continuationPrefix = "    ";
		const segments = this.wrapPayloadText(line, Math.max(12, contentWidth - continuationPrefix.length));
		if (segments.length === 0) {
			return [this.plainRow(theme.fg("dim", firstPrefix), renderWidth)];
		}
		return segments.map((segment, index) => {
			const prefix = index === 0 ? firstPrefix : continuationPrefix;
			return this.plainRow(`${theme.fg("dim", prefix)}${theme.fg(color, segment)}`, renderWidth);
		});
	}

	private wrapPayloadText(text: string, maxWidth: number): readonly string[] {
		const normalizedText = expandTerminalTabs(text);
		if (normalizedText.length === 0) {
			return [""];
		}
		const segments: string[] = [];
		let remaining = normalizedText;
		while (remaining.length > 0 && segments.length < MAX_WRAPPED_ROWS_PER_PAYLOAD_LINE) {
			if (visibleWidth(remaining) <= maxWidth) {
				segments.push(remaining);
				return segments;
			}
			const candidate = takeVisiblePrefix(remaining, maxWidth);
			const breakIndex = candidate.lastIndexOf(" ");
			const splitWidth =
				breakIndex >= Math.floor(maxWidth * 0.55) ? visibleWidth(candidate.slice(0, breakIndex + 1)) : maxWidth;
			const segment = takeVisiblePrefix(remaining, splitWidth);
			segments.push(segment.trimEnd());
			remaining = remaining.slice(segment.length).trimStart();
		}
		if (remaining.length > 0 && segments.length > 0) {
			const lastIndex = segments.length - 1;
			segments[lastIndex] = truncateToWidth(`${segments[lastIndex]}…`, maxWidth, "…", true);
		}
		return segments;
	}

	private formatStatusSummary(items: readonly OperationDockItem[]): string {
		const running = items.filter((item) => item.status === "running").length;
		const queued = items.filter((item) => item.status === "queued").length;
		const errors = items.filter((item) => item.status === "error").length;
		if (errors > 0) {
			return `${errors} attention`;
		}
		if (running > 0) {
			return `${running} live`;
		}
		if (queued > 0) {
			return `${queued} queued`;
		}
		if (items.length > 0) {
			return "settled · no blockers";
		}
		return "";
	}

	private formatSectionCounts(counts: Readonly<Record<ToolTraceSection, number>>): string {
		return TOOL_TRACE_SECTIONS.filter((section) => counts[section] > 0)
			.map((section) => `${theme.fg("muted", section)} ${theme.fg("text", String(counts[section]))}`)
			.join(theme.fg("dim", " · "));
	}

	private formatOperationRow(item: OperationDockItem, options: { active: boolean }): string {
		const statusIcon = this.formatStatusIcon(item.status, options.active);
		const section = theme.fg("muted", item.section.padEnd(7));
		const toolName = theme.fg("toolTitle", item.toolName.padEnd(6));
		const summary = theme.fg(item.status === "error" ? "error" : "text", item.summary);
		return `${statusIcon} ${section} ${toolName} ${theme.fg("dim", "·")} ${summary}`;
	}

	private formatStatusIcon(status: OperationDockStatus, active: boolean): string {
		switch (status) {
			case "running":
				return theme.fg("accent", active ? (PULSE_FRAMES[this.pulseFrame] ?? "◐") : "◌");
			case "queued":
				return theme.fg("dim", "◇");
			case "done":
				return theme.fg("success", "✓");
			case "error":
				return theme.fg("error", "△");
		}
	}

	private startPulse(): void {
		if (this.pulseTimer) {
			return;
		}
		this.pulseTimer = setInterval(() => {
			this.pulseFrame = (this.pulseFrame + 1) % PULSE_FRAMES.length;
			this.ui.requestRender();
		}, 160);
	}

	private stopPulse(): void {
		if (!this.pulseTimer) {
			return;
		}
		clearInterval(this.pulseTimer);
		this.pulseTimer = undefined;
	}

	private border(left: string, fill: string, right: string, width: number, title?: string): string {
		if (!title) {
			return `${theme.fg("borderAccent", left)}${theme.fg("borderAccent", fill.repeat(width))}${theme.fg("borderAccent", right)}`;
		}
		const titleText = ` ${title} `;
		const titleWidth = Math.min(width, visibleWidth(titleText));
		const leading = Math.max(0, Math.floor((width - titleWidth) / 2));
		const trailing = Math.max(0, width - titleWidth - leading);
		return `${theme.fg("borderAccent", left)}${theme.fg("borderAccent", fill.repeat(leading))}${theme.fg("accent", truncateToWidth(titleText, width))}${theme.fg("borderAccent", fill.repeat(trailing))}${theme.fg("borderAccent", right)}`;
	}

	private row(content: string, width: number): string {
		const tabSafeContent = expandTerminalTabs(content);
		const visibleContent = truncateToWidth(tabSafeContent, width);
		const padding = " ".repeat(Math.max(0, width - visibleWidth(visibleContent)));
		return `${theme.fg("borderAccent", "│")}${visibleContent}${padding}${theme.fg("borderAccent", "│")}`;
	}

	private plainRow(content: string, width: number): string {
		const tabSafeContent = expandTerminalTabs(content);
		const visibleContent = truncateToWidth(tabSafeContent, width);
		const padding = " ".repeat(Math.max(0, width - visibleWidth(visibleContent)));
		return `${visibleContent}${padding}`;
	}

	private padRenderLine(line: string, width: number): string {
		const clippedLine = truncateToWidth(line, width);
		return `${clippedLine}${" ".repeat(Math.max(0, width - visibleWidth(clippedLine)))}`;
	}

	invalidate(): void {
		// Stateless render against the latest trace card snapshot.
	}
}
