import {
	type Component,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import type {
	OperationDockItem,
	OperationDockLensPayload,
	OperationDockStatus,
} from "./tool-execution.js";
import type {
	ToolOutputViewMode,
	ToolTraceCardComponent,
} from "./tool-trace-card.js";

export type OperationInspectorMode = Exclude<ToolOutputViewMode, "compact">;

export interface OperationInspectorOptions {
	traceCard: ToolTraceCardComponent;
	mode: OperationInspectorMode;
	ui: TUI;
}

const MAX_DOCK_ROWS = 6;
const MAX_OUTLINE_PANEL_WIDTH = 112;
const MAX_DETAIL_PANEL_WIDTH = 180;
const MAX_DETAIL_READOUT_ROWS = 12;
const MAX_LENS_PAYLOAD_ROWS = 6;
const MAX_COMMAND_TAIL_ROWS = 4;
const MAX_WRAPPED_ROWS_PER_PAYLOAD_LINE = 2;
const PAYLOAD_TAB_WIDTH = 4;
const PULSE_FRAMES: readonly string[] = ["◐", "◓", "◑", "◒"];
const GLYPH_PAD = 3; // "✓  " visual pad for path alignment

/** Aperture HUD micro-labels — modern instrument, not form chrome */
const RAIL_LABEL = "RAIL";
const LENS_LABEL = "LENS";
/** Minimal glyphs: stack (rail density) · optical ring (lens focus) */
const RAIL_GLYPH = "☰";
const LENS_GLYPH = "◎";
const RAIL_HELP = "ctrl+o  close";
const LENS_HELP = "ctrl+o  rail";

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
		const panelWidth = this.estimatePanelWidth(
			width,
			snapshot.items,
			snapshot.totalOperations,
		);
		const contentWidth = Math.max(24, panelWidth);
		const shouldPulse = snapshot.items.some(
			(item) => item.status === "running",
		);
		if (shouldPulse) {
			this.startPulse();
		} else {
			this.stopPulse();
		}

		if (this.mode === "detail") {
			return this.renderLensViewport(width, contentWidth, snapshot.items);
		}

		const lines = [
			this.hairline(contentWidth),
			this.hudHeader(
				RAIL_GLYPH,
				RAIL_LABEL,
				snapshot.totalOperations,
				contentWidth,
			),
			...this.renderRailBody(contentWidth, snapshot.items),
			this.plainRow(theme.fg("dim", RAIL_HELP), contentWidth),
		];
		return lines.map((line) => this.padRenderLine(line, width));
	}

	private estimatePanelWidth(
		availableWidth: number,
		items: readonly OperationDockItem[],
		totalOperations: number,
	): number {
		const headerSample = `${RAIL_GLYPH}  ${RAIL_LABEL}  ·  ${totalOperations}`;
		const rowWidths = items.map(
			(item) =>
				GLYPH_PAD +
				visibleWidth(item.summary) +
				2 +
				visibleWidth(item.toolName),
		);
		const focusItem =
			this.mode === "detail" && items.length > 0
				? this.getFocusOperation(items)
				: undefined;
		const payloadWidths =
			focusItem?.lensPayload?.lines.map((line) => visibleWidth(line) + 2) ?? [];
		const desired = Math.max(
			48,
			visibleWidth(headerSample) + 4,
			...rowWidths,
			...payloadWidths,
		);
		const maxPanelWidth =
			this.mode === "detail" ? MAX_DETAIL_PANEL_WIDTH : MAX_OUTLINE_PANEL_WIDTH;
		return Math.min(
			Math.max(40, availableWidth),
			Math.min(maxPanelWidth, desired),
		);
	}

	private renderRailBody(
		width: number,
		items: readonly OperationDockItem[],
	): string[] {
		const activeItem =
			items.find((item) => item.status === "running") ??
			items.find((item) => item.status === "queued");
		const lines: string[] = [];

		if (activeItem) {
			lines.push(this.plainRow(theme.fg("muted", "live"), width));
			lines.push(
				this.plainRow(
					this.formatPathFirstRow(activeItem, { active: true }, width),
					width,
				),
			);
		}

		const recentItems = items
			.filter((item) => item.id !== activeItem?.id)
			.slice(-MAX_DOCK_ROWS)
			.reverse();
		for (const item of recentItems) {
			lines.push(
				this.plainRow(
					this.formatPathFirstRow(item, { active: false }, width),
					width,
				),
			);
		}

		if (items.length === 0) {
			lines.push(
				this.plainRow(theme.fg("muted", "no operations in aperture"), width),
			);
		}

		return lines;
	}

	private renderLensViewport(
		renderWidth: number,
		contentWidth: number,
		items: readonly OperationDockItem[],
	): string[] {
		const lines = [
			this.hairline(contentWidth),
			this.hudHeader(LENS_GLYPH, LENS_LABEL, undefined, contentWidth),
		];

		if (items.length === 0) {
			lines.push(
				this.plainRow(theme.fg("muted", "no source in aperture"), contentWidth),
			);
			lines.push(this.plainRow(theme.fg("dim", LENS_HELP), contentWidth));
			return this.boundReadoutRows(lines, renderWidth);
		}

		const focusItem = this.getFocusOperation(items);
		// Path / primary object — not a form field
		lines.push(
			this.plainRow(
				theme.fg(
					focusItem.status === "error" ? "error" : "text",
					truncateToWidth(focusItem.summary, contentWidth, "…", true),
				),
				contentWidth,
			),
		);

		if (this.isTransientLensOnly(focusItem)) {
			lines.push(
				this.plainRow(
					theme.fg("muted", this.formatTransientStatus(focusItem)),
					contentWidth,
				),
			);
			lines.push(this.plainRow(theme.fg("dim", LENS_HELP), contentWidth));
			return this.boundReadoutRows(lines, renderWidth);
		}

		if (focusItem.lensPayload) {
			lines.push(this.plainRow("", contentWidth));
			lines.push(
				...this.renderViewportPayload(focusItem.lensPayload, contentWidth),
			);
		}

		lines.push(this.plainRow(theme.fg("dim", LENS_HELP), contentWidth));
		return this.boundReadoutRows(lines, renderWidth);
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
		const footer =
			lines.at(-1) ?? this.plainRow(theme.fg("dim", LENS_HELP), width);
		const bodyLimit = Math.max(1, MAX_DETAIL_READOUT_ROWS - 2);
		const clippedCount = lines.length - bodyLimit - 1;
		const visibleLines = lines.slice(0, bodyLimit);
		visibleLines.push(
			this.plainRow(theme.fg("dim", `… +${Math.max(0, clippedCount)}`), width),
		);
		visibleLines.push(footer);
		return visibleLines.map((line) => this.padRenderLine(line, width));
	}

	private getFocusOperation(
		items: readonly OperationDockItem[],
	): OperationDockItem {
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

	/** Unlabeled viewport body — path already shown above */
	private renderViewportPayload(
		payload: OperationDockLensPayload,
		contentWidth: number,
	): string[] {
		if (payload.kind === "commandOutput") {
			return this.renderCommandViewport(payload, contentWidth);
		}

		if (payload.lines.length === 0) {
			return [
				this.plainRow(theme.fg("dim", "no text available yet"), contentWidth),
			];
		}

		const lines: string[] = [];
		let renderedRows = 0;
		for (const line of payload.lines) {
			const wrappedLines = this.formatViewportPayloadLine(line, contentWidth);
			for (const wrappedLine of wrappedLines) {
				if (renderedRows >= MAX_LENS_PAYLOAD_ROWS) {
					lines.push(this.plainRow(theme.fg("dim", "… +"), contentWidth));
					return lines;
				}
				lines.push(wrappedLine);
				renderedRows += 1;
			}
		}
		if (payload.truncated) {
			lines.push(this.plainRow(theme.fg("dim", "… clipped"), contentWidth));
		}
		return lines;
	}

	private renderCommandViewport(
		payload: OperationDockLensPayload,
		contentWidth: number,
	): string[] {
		const [commandLine, ...outputLines] = payload.lines;
		const lines: string[] = [];
		if (commandLine) {
			lines.push(
				this.plainRow(
					theme.fg(
						"accent",
						truncateToWidth(
							commandLine.replace(/^\$\s*/, ""),
							contentWidth,
							"…",
							true,
						),
					),
					contentWidth,
				),
			);
		}
		const meaningfulOutputLines = outputLines.filter((line) => {
			const normalized = line.trim().toLowerCase();
			return normalized.length > 0 && normalized !== "(no output)";
		});
		if (meaningfulOutputLines.length === 0) {
			lines.push(this.plainRow(theme.fg("dim", "no output"), contentWidth));
			return lines;
		}
		const tailLines = meaningfulOutputLines.slice(-MAX_COMMAND_TAIL_ROWS);
		for (const line of tailLines) {
			lines.push(...this.formatViewportPayloadLine(line, contentWidth));
		}
		if (meaningfulOutputLines.length > tailLines.length || payload.truncated) {
			lines.push(this.plainRow(theme.fg("dim", "… +"), contentWidth));
		}
		return lines;
	}

	private formatViewportPayloadLine(
		line: string,
		contentWidth: number,
	): string[] {
		if (line.startsWith("+ ")) {
			return this.formatWrappedPayloadLine(line, contentWidth, "toolDiffAdded");
		}
		if (line.startsWith("- ")) {
			return this.formatWrappedPayloadLine(
				line,
				contentWidth,
				"toolDiffRemoved",
			);
		}
		if (line.startsWith("$ ")) {
			return this.formatWrappedPayloadLine(line, contentWidth, "accent");
		}
		return this.formatWrappedPayloadLine(line, contentWidth, "toolOutput");
	}

	private formatWrappedPayloadLine(
		line: string,
		contentWidth: number,
		color: "accent" | "toolDiffAdded" | "toolDiffRemoved" | "toolOutput",
	): string[] {
		const segments = this.wrapPayloadText(line, Math.max(12, contentWidth));
		if (segments.length === 0) {
			return [this.plainRow("", contentWidth)];
		}
		return segments.map((segment) =>
			this.plainRow(
				theme.fg(color, truncateToWidth(segment, contentWidth, "…", true)),
				contentWidth,
			),
		);
	}

	private wrapPayloadText(text: string, maxWidth: number): readonly string[] {
		const normalizedText = expandTerminalTabs(text);
		if (normalizedText.length === 0) {
			return [""];
		}
		const segments: string[] = [];
		let remaining = normalizedText;
		while (
			remaining.length > 0 &&
			segments.length < MAX_WRAPPED_ROWS_PER_PAYLOAD_LINE
		) {
			if (visibleWidth(remaining) <= maxWidth) {
				segments.push(remaining);
				return segments;
			}
			const candidate = takeVisiblePrefix(remaining, maxWidth);
			const breakIndex = candidate.lastIndexOf(" ");
			const splitWidth =
				breakIndex >= Math.floor(maxWidth * 0.55)
					? visibleWidth(candidate.slice(0, breakIndex + 1))
					: maxWidth;
			const segment = takeVisiblePrefix(remaining, splitWidth);
			segments.push(segment.trimEnd());
			remaining = remaining.slice(segment.length).trimStart();
		}
		if (remaining.length > 0 && segments.length > 0) {
			const lastIndex = segments.length - 1;
			segments[lastIndex] = truncateToWidth(
				`${segments[lastIndex]}…`,
				maxWidth,
				"…",
				true,
			);
		}
		return segments;
	}

	/** Path-first row: glyph + path/summary, tool trailing dim */
	private formatPathFirstRow(
		item: OperationDockItem,
		options: { active: boolean },
		width: number,
	): string {
		const glyph = this.formatStatusIcon(item.status, options.active);
		const tool = item.toolName;
		const toolWidth = visibleWidth(tool);
		const pathBudget = Math.max(8, width - GLYPH_PAD - 2 - toolWidth);
		const pathColor = item.status === "error" ? "error" : "text";
		const path = truncateToWidth(item.summary, pathBudget, "…", true);
		const pathStyled = theme.fg(pathColor, path);
		const used = GLYPH_PAD + visibleWidth(path);
		const gap = Math.max(2, width - used - toolWidth);
		return `${glyph}  ${pathStyled}${" ".repeat(gap)}${theme.fg("dim", tool)}`;
	}

	private formatStatusIcon(
		status: OperationDockStatus,
		active: boolean,
	): string {
		switch (status) {
			case "running":
				// Motion explains state — pulse keeps the accent voice.
				return theme.fg(
					"accent",
					active ? (PULSE_FRAMES[this.pulseFrame] ?? "◐") : "◌",
				);
			case "queued":
				return theme.fg("iconAccent", "◇");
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

	/** Top hairline rule — aperture edge, not a box */
	private hairline(width: number): string {
		return theme.fg("borderMuted", "─".repeat(Math.max(1, width)));
	}

	/** Micro-header: ☰ RAIL · 3  (no idle status costume like “clear”) */
	private hudHeader(
		glyph: string,
		label: string,
		opsCount: number | undefined,
		width: number,
	): string {
		const parts = [theme.fg("muted", glyph), theme.fg("muted", label)];
		if (opsCount !== undefined && opsCount > 0) {
			parts.push(theme.fg("dim", "·"), theme.fg("text", String(opsCount)));
		}
		return this.plainRow(parts.join(" "), width);
	}

	private plainRow(content: string, width: number): string {
		const tabSafeContent = expandTerminalTabs(content);
		const visibleContent = truncateToWidth(tabSafeContent, width);
		const padding = " ".repeat(
			Math.max(0, width - visibleWidth(visibleContent)),
		);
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
