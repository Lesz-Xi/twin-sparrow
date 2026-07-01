import { Box, type Component, Container, Spacer, Text } from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import { MESSAGE_RHYTHM, toolTraceSummaryToToolsRows } from "./message-rhythm.js";
import type { OperationDockItem, ToolTraceSection } from "./tool-execution.js";

const PLAIN_BG = (text: string): string => text;

export type ToolOutputViewMode = "compact" | "outline" | "detail";

interface ExpandableTraceChild {
	setExpanded(expanded: boolean): void;
}

interface ImageTraceChild {
	setShowImages(show: boolean): void;
}

interface SectionedTraceChild {
	getTraceSection(): ToolTraceSection;
}

interface OperationDockTraceChild {
	getOperationDockItem(): OperationDockItem | undefined;
}

export interface OperationDockSnapshot {
	readonly items: readonly OperationDockItem[];
	readonly counts: Readonly<Record<ToolTraceSection, number>>;
	readonly totalOperations: number;
	readonly hasTraceSummary: boolean;
}

function isExpandableTraceChild(component: Component): component is Component & ExpandableTraceChild {
	return "setExpanded" in component && typeof component.setExpanded === "function";
}

function isImageTraceChild(component: Component): component is Component & ImageTraceChild {
	return "setShowImages" in component && typeof component.setShowImages === "function";
}

function isSectionedTraceChild(component: Component): component is Component & SectionedTraceChild {
	return "getTraceSection" in component && typeof component.getTraceSection === "function";
}

function isOperationDockTraceChild(component: Component): component is Component & OperationDockTraceChild {
	return "getOperationDockItem" in component && typeof component.getOperationDockItem === "function";
}

function formatActionCount(count: number): string {
	return `${count} operation${count === 1 ? "" : "s"}`;
}

export const TOOL_TRACE_SECTIONS: readonly ToolTraceSection[] = ["inspect", "modify", "verify", "execute"];
const OUTLINE_RECENT_LIMIT = 5;

function createEmptySectionCounts(): Record<ToolTraceSection, number> {
	return {
		inspect: 0,
		modify: 0,
		verify: 0,
		execute: 0,
	};
}

function formatSectionLabel(section: ToolTraceSection): string {
	switch (section) {
		case "inspect":
			return "inspect";
		case "modify":
			return "modify";
		case "verify":
			return "verify";
		case "execute":
			return "execute";
	}
}

function stripTraceBullet(line: string): string {
	return line.replace(/^[-›]\s+/, "").trim();
}

function stripOperationBranch(line: string): string {
	return line.replace(/^[├└]─\s+/, "").trim();
}

function formatTraceSummary(summary: string): string {
	const lines = summary
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
	if (lines.length === 0) {
		return "";
	}

	const firstLine = lines[0] ?? "";
	const firstLineIsBullet = /^[-›]\s+/.test(firstLine);
	const title = firstLineIsBullet ? "Reasoning" : stripTraceBullet(firstLine);
	const children = (firstLineIsBullet ? lines : lines.slice(1)).map(stripTraceBullet).filter(Boolean).slice(0, 4);
	const output = [`${theme.fg("text", "◌")} ${theme.fg("text", theme.bold(title))}`];
	for (let index = 0; index < children.length; index += 1) {
		const branch = index === children.length - 1 ? "└─" : "├─";
		output.push(`${theme.fg("text", `  ${branch}`)} ${theme.fg("text", children[index] ?? "")}`);
	}
	return output.join("\n");
}

export class ToolTraceCardComponent extends Container {
	private readonly shell: Box;
	private readonly header: Text;
	private readonly traceContainer: Container;
	private readonly traceToolSpacer: Spacer;
	private readonly toolContainer: Container;
	private readonly tools: Component[] = [];
	private readonly sectionContainers = new Map<ToolTraceSection, Container>();
	private traceSummary = "";
	private toolCount = 0;
	private viewMode: ToolOutputViewMode = "compact";
	private readonly sectionCounts = new Map<ToolTraceSection, number>();

	constructor() {
		super();
		this.shell = new Box(MESSAGE_RHYTHM.toolTrace.cardPaddingX, 0, PLAIN_BG);
		this.header = new Text("", 0, 0);
		this.traceContainer = new Container();
		this.traceToolSpacer = new Spacer(0);
		this.toolContainer = new Container();

		this.shell.addChild(this.header);
		this.shell.addChild(this.traceContainer);
		this.shell.addChild(this.traceToolSpacer);
		this.shell.addChild(this.toolContainer);
		this.addChild(this.shell);
		this.updateHeader();
	}

	addTool(component: Component): void {
		this.tools.push(component);
		const section = isSectionedTraceChild(component) ? component.getTraceSection() : "execute";
		this.sectionCounts.set(section, (this.sectionCounts.get(section) ?? 0) + 1);
		this.getSectionContainer(section).addChild(component);
		if (isExpandableTraceChild(component)) {
			component.setExpanded(this.viewMode === "detail");
		}
		this.toolCount += 1;
		this.updateTraceSpacing();
		this.updateHeader();
	}

	setTraceSummary(summary: string | undefined): void {
		const nextSummary = summary?.trim() ?? "";
		if (nextSummary === this.traceSummary) {
			return;
		}
		this.traceSummary = nextSummary;
		this.traceContainer.clear();
		if (this.traceSummary) {
			this.traceContainer.addChild(
				new Text(formatTraceSummary(this.traceSummary), MESSAGE_RHYTHM.toolTrace.summaryPaddingX, 0),
			);
		}
		this.updateTraceSpacing();
		this.updateHeader();
	}

	setExpanded(expanded: boolean): void {
		this.setToolOutputViewMode(expanded ? "detail" : "compact");
	}

	setToolOutputViewMode(mode: ToolOutputViewMode): void {
		this.viewMode = mode;
		const expandTools = mode === "detail";
		for (const tool of this.tools) {
			if (isExpandableTraceChild(tool)) {
				tool.setExpanded(expandTools);
			}
		}
	}

	renderOperationInspector(width: number, mode: Exclude<ToolOutputViewMode, "compact">): string[] {
		if (mode === "outline") {
			return this.renderOutline(width);
		}
		return this.renderDetailSnapshot(width);
	}

	getOperationDockSnapshot(): OperationDockSnapshot {
		const counts = createEmptySectionCounts();
		for (const section of TOOL_TRACE_SECTIONS) {
			counts[section] = this.sectionCounts.get(section) ?? 0;
		}
		const items = this.tools.flatMap((tool) => {
			if (!isOperationDockTraceChild(tool)) {
				return [];
			}
			const item = tool.getOperationDockItem();
			return item ? [item] : [];
		});
		return {
			items,
			counts,
			totalOperations: this.toolCount,
			hasTraceSummary: this.traceSummary.length > 0,
		};
	}

	setShowImages(show: boolean): void {
		for (const tool of this.tools) {
			if (isImageTraceChild(tool)) {
				tool.setShowImages(show);
			}
		}
	}

	override render(width: number): string[] {
		const contentWidth = Math.max(1, width - 4);
		const visibleTraceLines = this.traceContainer.render(contentWidth);
		const visibleToolLines = this.toolContainer.render(contentWidth);
		if (visibleTraceLines.length === 0 && visibleToolLines.length === 0) {
			return [];
		}

		if (this.viewMode === "compact") {
			return this.header.render(width);
		}

		if (this.viewMode === "outline") {
			return this.renderOutline(width);
		}

		const lines = super.render(width);
		while (lines.length > 0 && (lines.at(-1) ?? "").trim() === "") {
			lines.pop();
		}
		return lines;
	}

	private renderOutline(width: number): string[] {
		const lines = this.header.render(width);
		for (const section of TOOL_TRACE_SECTIONS) {
			const count = this.sectionCounts.get(section) ?? 0;
			if (count > 0) {
				lines.push(
					`${theme.fg("muted", "  ")}${theme.fg("muted", formatSectionLabel(section).padEnd(7))}${theme.fg("text", String(count).padStart(3))}`,
				);
			}
		}

		const recentOperations = this.tools.slice(-OUTLINE_RECENT_LIMIT).map((tool) => {
			const compactLine = tool
				.render(Math.max(1, width - 4))
				.map(stripOperationBranch)
				.find(Boolean);
			return compactLine ?? "operation";
		});
		if (recentOperations.length > 0) {
			lines.push("", theme.fg("muted", "  recent"));
			for (let index = 0; index < recentOperations.length; index += 1) {
				const branch = index === recentOperations.length - 1 ? "└─" : "├─";
				lines.push(`${theme.fg("borderAccent", `  ${branch}`)} ${theme.fg("text", recentOperations[index] ?? "")}`);
			}
		}

		return lines;
	}

	private renderDetailSnapshot(width: number): string[] {
		for (const tool of this.tools) {
			if (isExpandableTraceChild(tool)) {
				tool.setExpanded(true);
			}
		}

		try {
			const lines = super.render(width);
			while (lines.length > 0 && (lines.at(-1) ?? "").trim() === "") {
				lines.pop();
			}
			return lines;
		} finally {
			for (const tool of this.tools) {
				if (isExpandableTraceChild(tool)) {
					tool.setExpanded(this.viewMode === "detail");
				}
			}
		}
	}

	private getSectionContainer(section: ToolTraceSection): Container {
		const existing = this.sectionContainers.get(section);
		if (existing) {
			return existing;
		}

		const sectionContainer = new Container();
		sectionContainer.addChild(
			new Text(theme.fg("muted", formatSectionLabel(section)), MESSAGE_RHYTHM.toolTrace.sectionLabelPaddingX, 0),
		);
		this.toolContainer.addChild(sectionContainer);
		this.sectionContainers.set(section, sectionContainer);
		return sectionContainer;
	}

	private updateTraceSpacing(): void {
		this.traceToolSpacer.setLines(toolTraceSummaryToToolsRows(this.traceSummary.length > 0, this.toolCount));
	}

	private updateHeader(): void {
		const details = [];
		if (this.traceSummary) {
			details.push("1 trace");
		}
		if (this.toolCount > 0) {
			details.push(formatActionCount(this.toolCount));
		}
		const suffix = details.length > 0 ? theme.fg("muted", ` · ${details.join(" · ")}`) : "";
		this.header.setText(`${theme.fg("success", "▤")} ${theme.fg("text", theme.bold("Proof"))}${suffix}`);
	}
}
