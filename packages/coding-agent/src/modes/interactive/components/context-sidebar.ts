import {
	type Component,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import type {
	ContextItem,
	ContextSidebarState,
} from "../../../core/context-sidebar-state.js";
import { theme } from "../theme/theme.js";

export class ContextSidebarComponent implements Component {
	private static readonly MIN_WIDTH = 40;
	private static readonly MAX_WIDTH = 132;
	private state: ContextSidebarState;

	constructor(state: ContextSidebarState) {
		this.state = state;
	}

	setState(next: ContextSidebarState): void {
		this.state = next;
	}

	private pad(text: string, width: number): string {
		return `${text}${" ".repeat(Math.max(0, width - visibleWidth(text)))}`;
	}

	private renderBorder(
		width: number,
		left: string,
		fill: string,
		right: string,
		title?: string,
	): string {
		if (!title) {
			return `${left}${theme.fg("borderAccent", fill.repeat(width))}${right}`;
		}
		const compactTitle = truncateToWidth(
			title,
			Math.max(12, Math.floor(width * 0.4)),
		);
		const titleText = ` ${compactTitle} `;
		const titleWidth = Math.min(width, visibleWidth(titleText));
		const leading = Math.max(0, Math.floor((width - titleWidth) / 2));
		const trailing = Math.max(0, width - titleWidth - leading);
		return `${left}${theme.fg("borderAccent", fill.repeat(leading))}${theme.fg("borderAccent", titleText)}${theme.fg("borderAccent", fill.repeat(trailing))}${right}`;
	}

	private renderRow(content: string, innerWidth: number): string {
		return `${theme.fg("borderAccent", "│")}${this.pad(truncateToWidth(content, innerWidth), innerWidth)}${theme.fg("borderAccent", "│")}`;
	}

	private renderItem(item: ContextItem, innerWidth: number): string[] {
		const label = `${theme.fg("dim", "•")} ${item.title}`;
		if (!item.detail) {
			return [this.renderRow(label, innerWidth)];
		}
		return [
			this.renderRow(label, innerWidth),
			this.renderRow(`  ${theme.fg("muted", item.detail)}`, innerWidth),
		];
	}

	private renderSection(
		title: string,
		items: ContextItem[],
		innerWidth: number,
	): string[] {
		const lines = [
			this.renderRow(theme.bold(theme.fg("accent", title)), innerWidth),
		];
		if (items.length === 0) {
			lines.push(this.renderRow(theme.fg("dim", "  No items"), innerWidth));
			return lines;
		}
		for (const item of items) {
			lines.push(...this.renderItem(item, innerWidth));
		}
		return lines;
	}

	render(width: number): string[] {
		const cardWidth = Math.min(
			Math.max(ContextSidebarComponent.MIN_WIDTH, width),
			ContextSidebarComponent.MAX_WIDTH,
		);
		const innerWidth = Math.max(24, cardWidth - 2);

		return [
			this.renderBorder(
				innerWidth,
				theme.fg("borderAccent", "┌"),
				"─",
				theme.fg("borderAccent", "┐"),
				"Context Sidebar",
			),
			...this.renderSection("Active", this.state.active, innerWidth),
			this.renderRow("", innerWidth),
			...this.renderSection("Suggested", this.state.suggested, innerWidth),
			this.renderRow("", innerWidth),
			...this.renderSection("Available", this.state.available, innerWidth),
			this.renderBorder(
				innerWidth,
				theme.fg("borderAccent", "└"),
				"─",
				theme.fg("borderAccent", "┘"),
			),
		];
	}

	invalidate(): void {
		// stateless render against provided snapshot
	}
}
