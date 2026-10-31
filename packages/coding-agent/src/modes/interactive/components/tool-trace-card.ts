import {
	Box,
	type Component,
	Container,
	Spacer,
	Text,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import { formatOpsEvidenceSummary } from "./evidence-grammar.js";
import {
	MESSAGE_RHYTHM,
	toolTraceSummaryToToolsRows,
} from "./message-rhythm.js";
import { formatPhaseMark, formatThoughtAperture } from "./thought-aperture.js";
import { ThoughtRowComponent } from "./thought-row.js";
import type { OperationDockItem, ToolTraceSection } from "./tool-execution.js";

const PLAIN_BG = (text: string): string => text;

export type ToolOutputViewMode = "compact" | "outline" | "detail";
/** Full aperture at turn open; one-line phase mark for later tool batches. */
export type TraceSummaryMode = "aperture" | "phase";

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

function isExpandableTraceChild(
	component: Component,
): component is Component & ExpandableTraceChild {
	return (
		"setExpanded" in component && typeof component.setExpanded === "function"
	);
}

function isImageTraceChild(
	component: Component,
): component is Component & ImageTraceChild {
	return (
		"setShowImages" in component &&
		typeof component.setShowImages === "function"
	);
}

function isSectionedTraceChild(
	component: Component,
): component is Component & SectionedTraceChild {
	return (
		"getTraceSection" in component &&
		typeof component.getTraceSection === "function"
	);
}

function isOperationDockTraceChild(
	component: Component,
): component is Component & OperationDockTraceChild {
	return (
		"getOperationDockItem" in component &&
		typeof component.getOperationDockItem === "function"
	);
}

export const TOOL_TRACE_SECTIONS: readonly ToolTraceSection[] = [
	"inspect",
	"modify",
	"verify",
	"execute",
];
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

function stripOperationBranch(line: string): string {
	return line
		.replace(/^[├└]─\s+/, "")
		.trim()
		.replace(/^·\s+/, "")
		.trim();
}

function formatTraceSummary(summary: string, mode: TraceSummaryMode): string {
	return mode === "phase"
		? formatPhaseMark(summary)
		: formatThoughtAperture(summary);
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
	private traceSummaryMode: TraceSummaryMode = "aperture";
	/** Persistent thought row: expansion state survives streaming updates. */
	private traceThought?: ThoughtRowComponent;
	private toolCount = 0;
	private viewMode: ToolOutputViewMode = "compact";
	private readonly sectionCounts = new Map<ToolTraceSection, number>();
	private streamRenderCache?: { source: readonly string[]; lines: string[] };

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
		const section = isSectionedTraceChild(component)
			? component.getTraceSection()
			: "execute";
		this.sectionCounts.set(section, (this.sectionCounts.get(section) ?? 0) + 1);
		// Stream layout: tools are a flat list of collapsible rows (no section headers).
		this.toolContainer.addChild(component);
		// Always start collapsed — expand is per-row (ctrl+o / click), never expand-all.
		if (isExpandableTraceChild(component)) {
			component.setExpanded(false);
		}
		this.toolCount += 1;
		this.updateTraceSpacing();
		this.updateHeader();
	}

	/** Latest tool row (for ctrl+o toggle). */
	getLatestTool(): Component | undefined {
		return this.tools.at(-1);
	}

	/** Tools list for mouse hit-testing (read-only). Includes the thought row when it opens. */
	getToolsForHitTest(): readonly Component[] {
		if (this.traceThought?.isExpandable()) {
			return [this.traceThought, ...this.tools];
		}
		return this.tools;
	}

	/**
	 * Map a line relative to this card's render output onto a tool row.
	 * Layout matches stream mode: header + summary + spacer + tools (Box pad 0).
	 */
	hitTestLocalLine(
		width: number,
		localLine: number,
	): { tool: Component & ExpandableTraceChild; localRow: number } | undefined {
		if (localLine < 0) {
			return undefined;
		}
		let y = 0;
		y += this.header.render(width).length;
		// The trace group's thought row (traceThought) lives inside
		// traceContainer. Map its region to a hit so the STRUCTURAL fallback
		// resolves it like a leaf row. Without this it is reachable only via the
		// painted frame, so clicks die whenever that frame is unavailable (e.g.
		// right after a force-clear). A thought with nothing to open is no target.
		const traceThought = this.traceThought;
		const traceLines = this.traceContainer.render(width).length;
		if (
			traceThought?.isExpandable() &&
			localLine >= y &&
			localLine < y + traceLines
		) {
			return { tool: traceThought, localRow: localLine - y };
		}
		y += traceLines;
		y += this.traceToolSpacer.render(width).length;
		for (const tool of this.tools) {
			if (!isExpandableTraceChild(tool)) {
				const h = tool.render(width).length;
				if (localLine >= y && localLine < y + h) {
					return undefined;
				}
				y += h;
				continue;
			}
			const h = tool.render(width).length;
			if (localLine >= y && localLine < y + h) {
				return { tool, localRow: localLine - y };
			}
			y += h;
		}
		return undefined;
	}

	/** Toggle a specific tool row (click). Accordion: one open proof at a time. */
	toggleToolExpanded(tool: Component): boolean | undefined {
		const isThoughtRow =
			this.traceThought !== undefined && tool === this.traceThought;
		if (
			!isExpandableTraceChild(tool) ||
			(!this.tools.includes(tool) && !isThoughtRow) ||
			(isThoughtRow && !this.traceThought?.isExpandable())
		) {
			return undefined;
		}
		const next =
			"isExpanded" in tool &&
			typeof (tool as { isExpanded?: () => boolean }).isExpanded === "function"
				? !(tool as { isExpanded: () => boolean }).isExpanded()
				: true;
		if (next) {
			for (const sibling of this.tools) {
				if (sibling !== tool && isExpandableTraceChild(sibling)) {
					sibling.setExpanded(false);
				}
			}
			if (!isThoughtRow) {
				this.traceThought?.setExpanded(false);
			}
		}
		tool.setExpanded(next);
		return next;
	}

	/** Toggle expand/collapse on the latest operation row. Returns new expanded state if any. */
	toggleLatestToolExpanded(): boolean | undefined {
		const latest = this.tools.at(-1);
		if (!latest) {
			return undefined;
		}
		return this.toggleToolExpanded(latest);
	}

	setTraceSummary(
		summary: string | undefined,
		options: { readonly mode?: TraceSummaryMode } = {},
	): void {
		const nextSummary = summary?.trim() ?? "";
		const nextMode = options.mode ?? "aperture";
		if (
			nextSummary === this.traceSummary &&
			nextMode === this.traceSummaryMode
		) {
			return;
		}
		this.traceSummary = nextSummary;
		this.traceSummaryMode = nextMode;
		this.traceContainer.clear();
		if (this.traceSummary) {
			const formatted = formatTraceSummary(
				this.traceSummary,
				this.traceSummaryMode,
			);
			if (formatted) {
				// The thought row (persistent: expand state survives updates):
				// one narration line, body = full thinking.
				this.traceThought ??= new ThoughtRowComponent(
					MESSAGE_RHYTHM.toolTrace.summaryPaddingX,
				);
				this.traceThought.setContent(formatted, this.traceSummary);
				this.traceContainer.addChild(this.traceThought);
			}
		}
		this.updateTraceSpacing();
		this.updateHeader();
	}

	setExpanded(expanded: boolean): void {
		// Legacy: expanding the card no longer dumps every tool — toggle latest only.
		if (expanded) {
			this.toggleLatestToolExpanded();
		} else {
			for (const tool of this.tools) {
				if (isExpandableTraceChild(tool)) {
					tool.setExpanded(false);
				}
			}
		}
	}

	setToolOutputViewMode(mode: ToolOutputViewMode): void {
		this.viewMode = mode;
		// Per-row expand state is independent; do not force expand-all on detail mode.
		if (mode === "compact") {
			for (const tool of this.tools) {
				if (isExpandableTraceChild(tool)) {
					tool.setExpanded(false);
				}
			}
		}
	}

	renderOperationInspector(
		width: number,
		mode: Exclude<ToolOutputViewMode, "compact">,
	): string[] {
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
		const contentWidth = Math.max(1, width - 2);
		const visibleTraceLines = this.traceContainer.render(contentWidth);
		const visibleToolLines = this.toolContainer.render(contentWidth);
		if (visibleTraceLines.length === 0 && visibleToolLines.length === 0) {
			return [];
		}

		// Stream mode (default): always paint collapsible operation rows inline.
		// Former compact mode hid tools behind RAIL dock — that representation is cut.
		if (this.viewMode === "outline") {
			// Outline kept only as a soft fallback (no RAIL chrome) — same as stream rows.
			return this.renderStream(width);
		}

		return this.renderStream(width);
	}

	/** Inline operation ledger: optional thought summary + one row per tool. */
	private renderStream(width: number): string[] {
		const source = super.render(width);
		if (this.streamRenderCache?.source === source) {
			return this.streamRenderCache.lines;
		}
		// Preserve one boundary row after the final operation too: adjacent
		// groups must have the same gap as operations within a group. Never
		// shift/pop the parent Container's cached array in place.
		let start = 0;
		let end = source.length;
		while (start < end && !(source[start] ?? "").trim()) start += 1;
		while (end > start && !(source[end - 1] ?? "").trim()) end -= 1;
		const lines = source.slice(start, end);
		if (lines.length > 0) lines.push("");
		this.streamRenderCache = { source, lines };
		return lines;
	}

	private renderOutline(width: number): string[] {
		const lines = this.header.render(width);
		// Shared evidence grammar — quiet section summary (no "N ops" header)
		const countMap: Partial<
			Record<"inspect" | "modify" | "verify" | "execute", number>
		> = {};
		for (const section of TOOL_TRACE_SECTIONS) {
			const count = this.sectionCounts.get(section) ?? 0;
			if (count > 0) {
				countMap[section] = count;
			}
		}
		const evidenceSummary = formatOpsEvidenceSummary(countMap);
		if (evidenceSummary) {
			lines.push(`  ${evidenceSummary}`);
		}

		const recentOperations = this.tools
			.slice(-OUTLINE_RECENT_LIMIT)
			.map((tool) => {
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
				lines.push(
					`${theme.fg("borderAccent", `  ${branch}`)} ${theme.fg("text", recentOperations[index] ?? "")}`,
				);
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
			new Text(
				theme.fg("muted", formatSectionLabel(section)),
				MESSAGE_RHYTHM.toolTrace.sectionLabelPaddingX,
				0,
			),
		);
		this.toolContainer.addChild(sectionContainer);
		this.sectionContainers.set(section, sectionContainer);
		return sectionContainer;
	}

	private updateTraceSpacing(): void {
		this.traceToolSpacer.setLines(
			toolTraceSummaryToToolsRows(this.traceSummary.length > 0, this.toolCount),
		);
	}

	private updateHeader(): void {
		// Main transcript stays quiet — no "1 note · N ops" chrome
		this.header.setText("");
	}
}
