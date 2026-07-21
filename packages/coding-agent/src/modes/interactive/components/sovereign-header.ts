import * as os from "node:os";
import * as path from "node:path";
import {
	type Component,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { APP_NAME } from "../../../config.js";
import type {
	SessionCardItem,
	SessionLifecycle,
} from "../../../core/session-card-state.js";
import { theme } from "../theme/theme.js";
import { SovereignMascotComponent } from "./sovereign-mascot.js";

export type SovereignHeaderLifecycle = SessionLifecycle;
export type SovereignHeaderItem = SessionCardItem;

export interface SovereignHeaderOptions {
	username?: string;
	model?: string;
	org?: string;
	cwd?: string;
	sessionTitle?: string;
	activeGoal?: string;
	lifecycle?: SovereignHeaderLifecycle;
	latestStateText?: string;
	activeCompanion?: "solaris" | "atoman" | "blended";
	activeItems?: SovereignHeaderItem[];
	lastUpdatedAt?: number;
	stale?: boolean;
	inProgress?: boolean;
}

export class SovereignHeaderComponent implements Component {
	private static readonly MIN_WIDTH = 36;
	private static readonly MAX_WIDTH = 132;
	private static readonly INLINE_LAYOUT_MIN_WIDTH = 76;
	private static readonly INLINE_MASCOT_WIDTH = 16;
	private options: SovereignHeaderOptions;
	private mascot: SovereignMascotComponent;

	constructor(options: SovereignHeaderOptions) {
		this.options = options;
		this.mascot = new SovereignMascotComponent();
	}

	setState(next: SovereignHeaderOptions): void {
		this.options = next;
	}

	private formatPath(p: string): string {
		const home = os.homedir();
		if (p.startsWith(home)) {
			return `~${p.slice(home.length)}`;
		}
		return p;
	}

	private pad(text: string, width: number): string {
		return `${text}${" ".repeat(Math.max(0, width - visibleWidth(text)))}`;
	}

	private normalize(
		text: string | undefined,
		fallback: string,
		maxWidth = 240,
	): string {
		const normalized = text?.replace(/\s+/g, " ").trim();
		if (!normalized) {
			return fallback;
		}
		return normalized.length > maxWidth
			? `${normalized.slice(0, maxWidth - 3)}...`
			: normalized;
	}

	private formatRelativeTime(timestamp: number | undefined): string {
		if (!timestamp) {
			return "just now";
		}
		const deltaSeconds = Math.max(
			0,
			Math.floor((Date.now() - timestamp) / 1000),
		);
		if (deltaSeconds < 10) return "just now";
		if (deltaSeconds < 60) return `${deltaSeconds}s ago`;
		const deltaMinutes = Math.floor(deltaSeconds / 60);
		if (deltaMinutes < 60) return `${deltaMinutes}m ago`;
		const deltaHours = Math.floor(deltaMinutes / 60);
		if (deltaHours < 24) return `${deltaHours}h ago`;
		const deltaDays = Math.floor(deltaHours / 24);
		return `${deltaDays}d ago`;
	}

	private renderBorder(
		width: number,
		left: string,
		fill: string,
		right: string,
		title?: string,
	): string {
		if (!title) {
			return `${left}${theme.fg("borderMuted", fill.repeat(width))}${right}`;
		}
		const compactTitle = truncateToWidth(
			title,
			Math.max(12, Math.floor(width * 0.45)),
		);
		const titleText = ` ${compactTitle} `;
		const titleWidth = Math.min(width, visibleWidth(titleText));
		const leading = Math.max(0, Math.floor((width - titleWidth) / 2));
		const trailing = Math.max(0, width - titleWidth - leading);
		return `${left}${theme.fg("borderMuted", fill.repeat(leading))}${theme.fg("borderMuted", titleText)}${theme.fg("borderMuted", fill.repeat(trailing))}${right}`;
	}

	private renderRow(content: string, innerWidth: number): string {
		return `${theme.fg("borderMuted", "│")}${this.pad(truncateToWidth(content, innerWidth), innerWidth)}${theme.fg("borderMuted", "│")}`;
	}

	private buildActiveLine(
		items: SovereignHeaderItem[],
		innerWidth: number,
	): string {
		if (items.length === 0) {
			return `${theme.fg("muted", "Active:")} ${theme.fg("dim", "No active context")}`;
		}
		const text = items
			.slice(0, 3)
			.map((item) => (item.kind ? `${item.title} (${item.kind})` : item.title))
			.join(", ");
		return `${theme.fg("muted", "Active:")} ${truncateToWidth(text, Math.max(0, innerWidth - 8))}`;
	}

	private buildMetaLine(innerWidth: number): string {
		const model = this.options.model || "No model";
		return truncateToWidth(
			`${theme.fg("muted", "Model:")} ${model}`,
			innerWidth,
		);
	}

	private buildPathLine(innerWidth: number): string {
		const cwd = this.formatPath(this.options.cwd || process.cwd());
		return truncateToWidth(
			`${theme.fg("muted", "Workspace:")} ${cwd}`,
			innerWidth,
		);
	}

	private buildOperationalLine(innerWidth: number): string {
		const updated = this.formatRelativeTime(this.options.lastUpdatedAt);
		const status = this.options.inProgress
			? theme.fg("accent", "in progress")
			: theme.fg("dim", "stable");
		const content = this.options.activeCompanion
			? `${theme.fg("muted", "Companion:")} ${this.options.activeCompanion} ${theme.fg("dim", "·")} ${theme.fg("muted", "Updated:")} ${updated} ${theme.fg("dim", "·")} ${status}`
			: `${theme.fg("muted", "Updated:")} ${updated} ${theme.fg("dim", "·")} ${status}`;
		return truncateToWidth(content, innerWidth);
	}

	private buildStateLine(innerWidth: number): string {
		const lifecycle = this.options.lifecycle || "idle";
		const latest = this.normalize(this.options.latestStateText, "Ready");
		const stale = this.options.stale
			? ` ${theme.fg("warning", "(stale)")}`
			: "";
		return `${theme.fg("muted", "State:")} ${theme.fg("accent", lifecycle)} ${theme.fg("dim", "—")} ${truncateToWidth(latest, Math.max(0, innerWidth - 14))}${stale}`;
	}

	private renderCard(
		cardWidth: number,
		options?: { title?: string },
	): string[] {
		const innerWidth = Math.max(18, cardWidth - 2);
		const goal = this.normalize(this.options.activeGoal, "No active goal", 220);
		const activeItems = this.options.activeItems ?? [];

		return [
			this.renderBorder(
				innerWidth,
				theme.fg("borderMuted", "┌"),
				"─",
				theme.fg("borderMuted", "┐"),
				options?.title,
			),
			this.renderRow(`${theme.fg("muted", "Goal:")} ${goal}`, innerWidth),
			this.renderRow(this.buildStateLine(innerWidth), innerWidth),
			this.renderRow(this.buildActiveLine(activeItems, innerWidth), innerWidth),
			this.renderRow(this.buildMetaLine(innerWidth), innerWidth),
			this.renderRow(this.buildPathLine(innerWidth), innerWidth),
			this.renderRow(this.buildOperationalLine(innerWidth), innerWidth),
			this.renderBorder(
				innerWidth,
				theme.fg("borderMuted", "└"),
				"─",
				theme.fg("borderMuted", "┘"),
			),
		];
	}

	private renderInlineTitleRow(width: number, title: string): string {
		const availableWidth = Math.max(12, width);
		const compactTitle = truncateToWidth(
			title,
			Math.max(12, Math.floor(availableWidth * 0.32)),
		);
		const titleText = theme.fg("borderMuted", compactTitle);
		const leading = Math.max(
			0,
			Math.floor((availableWidth - visibleWidth(compactTitle)) / 2),
		);
		const trailing = Math.max(
			0,
			availableWidth - visibleWidth(compactTitle) - leading,
		);
		return `${" ".repeat(leading)}${titleText}${" ".repeat(trailing)}`;
	}

	private trimBlankMascotLines(lines: string[]): string[] {
		let start = 0;
		let end = lines.length;
		while (start < end && (lines[start]?.trim().length ?? 0) === 0) {
			start += 1;
		}
		while (end > start && (lines[end - 1]?.trim().length ?? 0) === 0) {
			end -= 1;
		}
		return lines.slice(start, end);
	}

	private renderInlineLayout(width: number): string[] | undefined {
		if (width < SovereignHeaderComponent.INLINE_LAYOUT_MIN_WIDTH) {
			return undefined;
		}

		const cardWidth = Math.min(width, SovereignHeaderComponent.MAX_WIDTH);
		const sessionTitle = this.normalize(
			this.options.sessionTitle,
			path.basename(this.options.cwd || process.cwd()) || APP_NAME,
			80,
		);
		const mascotWidth = Math.min(
			SovereignHeaderComponent.INLINE_MASCOT_WIDTH,
			Math.max(12, Math.floor(width * 0.2)),
		);
		const mascotLines = this.trimBlankMascotLines(
			this.mascot.render(mascotWidth),
		);
		const titleRow = this.renderInlineTitleRow(cardWidth, sessionTitle);
		const cardLines = this.renderCard(cardWidth);

		return [...mascotLines, titleRow, ...cardLines];
	}

	render(width: number): string[] {
		const outerWidth = Math.max(SovereignHeaderComponent.MIN_WIDTH, width);
		const inlineLines = this.renderInlineLayout(outerWidth);
		if (inlineLines) {
			return inlineLines;
		}
		const sessionTitle = this.normalize(
			this.options.sessionTitle,
			path.basename(this.options.cwd || process.cwd()) || APP_NAME,
			80,
		);
		return this.renderCard(
			Math.min(outerWidth, SovereignHeaderComponent.MAX_WIDTH),
			{ title: sessionTitle },
		);
	}

	invalidate(): void {
		this.mascot.invalidate();
	}
}
