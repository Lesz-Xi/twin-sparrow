import type { Component } from "@twin-sparrow/tui";
import type { Theme } from "../theme/theme.js";
import type {
	CausalEdgeComponentOptions,
	CausalNodeComponentOptions,
	EpistemicStateSummaryComponentOptions,
} from "./crucible-semantic-ui.js";
import {
	CausalEdgeComponent,
	CausalNodeComponent,
	EpistemicStateSummaryComponent,
} from "./crucible-semantic-ui.js";

export interface CrucibleSemanticPreviewOptions {
	title?: string;
	node: CausalNodeComponentOptions;
	edge: CausalEdgeComponentOptions;
	summary: EpistemicStateSummaryComponentOptions;
}

export class CrucibleSemanticPreviewComponent implements Component {
	private nodeComponent: CausalNodeComponent;
	private edgeComponent: CausalEdgeComponent;
	private summaryComponent: EpistemicStateSummaryComponent;

	constructor(
		private options: CrucibleSemanticPreviewOptions,
		private theme: Theme,
	) {
		this.nodeComponent = new CausalNodeComponent(options.node, theme);
		this.edgeComponent = new CausalEdgeComponent(options.edge, theme);
		this.summaryComponent = new EpistemicStateSummaryComponent(
			options.summary,
			theme,
		);
	}

	invalidate(): void {
		this.nodeComponent.invalidate();
		this.edgeComponent.invalidate();
		this.summaryComponent.invalidate();
	}

	render(width: number): string[] {
		const innerWidth = Math.max(24, width - 4);
		const border = this.theme.fg("borderAccent", "─".repeat(innerWidth + 2));
		const title = this.options.title ?? "Crucible Semantic Preview";
		const header = `${this.theme.fg("borderAccent", "┌")}${border}${this.theme.fg("borderAccent", "┐")}`;
		const footer = `${this.theme.fg("borderAccent", "└")}${border}${this.theme.fg("borderAccent", "┘")}`;
		const titleLine = this.wrapLine(
			`${this.theme.fg("accent", this.theme.bold(title))}`,
			innerWidth,
		);
		const summaryLines = this.summaryComponent
			.render(innerWidth)
			.map((line) => this.wrapLine(line, innerWidth));
		const nodeLines = this.nodeComponent
			.render(innerWidth)
			.map((line) => this.wrapLine(line, innerWidth));
		const edgeLines = this.edgeComponent
			.render(innerWidth)
			.map((line) => this.wrapLine(line, innerWidth));

		return [
			header,
			this.row(titleLine, innerWidth),
			this.row(this.theme.fg("dim", "·"), innerWidth),
			...summaryLines.map((line) => this.row(line, innerWidth)),
			this.row(this.theme.fg("dim", "·"), innerWidth),
			...nodeLines.map((line) => this.row(line, innerWidth)),
			...edgeLines.map((line) => this.row(line, innerWidth)),
			footer,
		];
	}

	private row(content: string, width: number): string {
		const visibleWidth = content.replace(/\x1b\[[0-9;]*m/g, "").length;
		return `${this.theme.fg("borderAccent", "│")} ${content}${" ".repeat(Math.max(0, width - visibleWidth))} ${this.theme.fg("borderAccent", "│")}`;
	}

	private wrapLine(content: string, width: number): string {
		const visible = content.replace(/\x1b\[[0-9;]*m/g, "");
		if (visible.length <= width) {
			return content;
		}
		return `${visible.slice(0, Math.max(0, width - 1))}…`;
	}
}
