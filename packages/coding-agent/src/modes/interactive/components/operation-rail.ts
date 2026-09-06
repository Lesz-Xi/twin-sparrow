import {
	type Component,
	matchesKey,
	sliceByColumn,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import { stripAnsiForHitTest } from "./sgr-mouse.js";
import type {
	OperationDockItem,
	OperationDockStatus,
} from "./tool-execution.js";
import { cleanToolReadingText } from "./tool-reading-view.js";
import type { ToolTraceCardComponent } from "./tool-trace-card.js";

export interface OperationRailOptions {
	readonly traceCard: ToolTraceCardComponent;
	readonly ui: TUI;
	readonly onOpen?: (id: string, card: ToolTraceCardComponent) => boolean;
	readonly onClose?: () => void;
	readonly onReturnToComposer?: (input?: string) => void;
	readonly isToggleKey?: (input: string) => boolean;
	readonly toggleHint?: () => string;
}

export type OperationStatusCounts = Readonly<
	Record<OperationDockStatus, number>
>;
export function countOperationStatuses(
	items: readonly OperationDockItem[],
): OperationStatusCounts {
	const counts = { queued: 0, running: 0, done: 0, error: 0 };
	for (const item of items) counts[item.status] += 1;
	return counts;
}

function cleanLabel(value: string): string {
	return cleanToolReadingText(value).replace(/\s+/g, " ").trim();
}

/** Keep both command identity and its ending target when a column must be shortened. */
function middleFit(value: string, width: number): string {
	if (visibleWidth(value) <= width) return value;
	if (width < 8) return truncateToWidth(value, Math.max(0, width));
	const head = Math.floor((width - 1) / 3);
	const tail = width - head - 1;
	return `${sliceByColumn(value, 0, head, true)}…${sliceByColumn(value, visibleWidth(value) - tail, tail, true)}`;
}

function describeOperation(item: OperationDockItem): {
	primary: string;
	target: string;
} {
	const name = item.toolName.charAt(0).toUpperCase() + item.toolName.slice(1);
	const target = cleanLabel(item.target ?? item.summary).replace(/^\$\s+/, "");
	const isFile = ["read", "write", "edit"].includes(item.toolName);
	const basename = target.split(/[/\\]/).filter(Boolean).at(-1) ?? target;
	return {
		primary: `${name}  ${isFile ? basename : cleanLabel(item.summary).replace(/^\$\s+/, "")}`,
		target: isFile
			? target.slice(0, Math.max(0, target.length - basename.length))
			: target,
	};
}

/**
 * A bounded index into one operation group, not another output viewer.
 * An open group stays pinned by reference and selection stays keyed by tool ID.
 * Newer groups are offered explicitly, never substituted under a user's cursor.
 */
export class OperationRailComponent implements Component {
	focused = false;
	private traceCard: ToolTraceCardComponent;
	private latestTraceCard: ToolTraceCardComponent;
	private expanded = false;
	private inspecting = false;
	private selectedId: string | undefined;
	private windowStart = 0;
	private feedback = "";
	private painted?: {
		lines: readonly string[];
		rowIds: ReadonlyMap<number, string>;
	};

	constructor(private readonly options: OperationRailOptions) {
		this.traceCard = options.traceCard;
		this.latestTraceCard = options.traceCard;
	}

	getTraceCard(): ToolTraceCardComponent {
		return this.traceCard;
	}
	getSelectedId(): string | undefined {
		this.items();
		return this.selectedId;
	}
	isInspectingResult(): boolean {
		return this.inspecting;
	}
	isExpanded(): boolean {
		return this.expanded;
	}

	setTraceCard(card: ToolTraceCardComponent): void {
		this.latestTraceCard = card;
		if (!this.expanded) this.replaceTraceCard(card);
	}

	/** Rebind after transcript reconstruction; never retain a detached card. */
	replaceTraceCard(card: ToolTraceCardComponent): void {
		const previousId = this.selectedId;
		this.traceCard = card;
		this.latestTraceCard = card;
		this.inspecting = false;
		this.items();
		if (
			this.expanded &&
			previousId !== undefined &&
			previousId !== this.selectedId
		) {
			this.feedback =
				"Previous selection is no longer in this transcript group.";
		}
	}

	setExpanded(expanded: boolean): void {
		if (expanded && !this.expanded && this.traceCard !== this.latestTraceCard) {
			this.replaceTraceCard(this.latestTraceCard);
		}
		this.expanded = expanded;
		if (!expanded) this.inspecting = false;
	}

	toggleExpanded(): boolean {
		this.setExpanded(!this.expanded);
		return this.expanded;
	}
	leaveResult(): void {
		this.inspecting = false;
	}
	dispose(): void {
		this.focused = false;
		this.inspecting = false;
		this.painted = undefined;
	}
	invalidate(): void {
		/* Derived from live tool state on the next paint. */
	}

	private capacity(): number {
		const height = this.options.ui.terminal?.rows ?? 30;
		return Math.max(1, Math.min(6, Math.floor(height / 2) - 6));
	}

	private items(): readonly OperationDockItem[] {
		const items = this.traceCard.getOperationDockSnapshot().items;
		if (!items.some((item) => item.id === this.selectedId)) {
			this.selectedId = (
				items.find((item) => item.status === "running") ??
				items.find((item) => item.status === "queued") ??
				items.at(-1)
			)?.id;
			this.windowStart = Math.max(
				0,
				items.findIndex((item) => item.id === this.selectedId) -
					this.capacity() +
					1,
			);
		}
		return items;
	}

	private repaint(): void {
		this.options.ui.requestRender({ repaint: true, preserveViewport: true });
	}

	select(id: string): boolean {
		if (!this.items().some((item) => item.id === id)) return false;
		this.selectedId = id;
		this.feedback = "";
		return true;
	}

	moveSelection(delta: number): void {
		const items = this.items();
		if (!items.length) return;
		const current = Math.max(
			0,
			items.findIndex((item) => item.id === this.selectedId),
		);
		this.selectedId =
			items[Math.max(0, Math.min(items.length - 1, current + delta))]?.id;
		this.feedback = "";
		this.repaint();
	}

	openSelected(): boolean {
		const id = this.getSelectedId();
		if (!id || !this.options.onOpen?.(id, this.traceCard)) {
			this.feedback = "Result no longer available in this transcript.";
			this.repaint();
			return false;
		}
		this.inspecting = true;
		return true;
	}

	resultUnavailable(): void {
		this.feedback = "Result no longer available in this transcript.";
		this.showIndex();
	}

	showIndex(): void {
		this.inspecting = false;
		this.options.ui.scrollViewportToBottom();
		this.repaint();
	}

	private followLatest(): void {
		this.selectedId = undefined;
		this.replaceTraceCard(this.latestTraceCard);
		this.feedback = "";
		this.repaint();
	}

	private nextFailed(): void {
		const items = this.items();
		const current = items.findIndex((item) => item.id === this.selectedId);
		const failed = [
			...items.slice(current + 1),
			...items.slice(0, current + 1),
		].find((item) => item.status === "error");
		if (failed) this.select(failed.id);
		else this.feedback = "No failed operations in this group.";
		this.repaint();
	}

	scrollBy(lines: number): void {
		if (this.inspecting) this.options.ui.scrollViewport(lines);
		else this.moveSelection(lines);
	}

	handleInput(data: string): void {
		if (!this.expanded || !this.focused) return;
		if (
			(this.options.isToggleKey ?? ((input) => matchesKey(input, "ctrl+o")))(
				data,
			)
		) {
			if (this.inspecting) this.showIndex();
			else this.options.onClose?.();
			return;
		}
		if (matchesKey(data, "escape")) {
			this.inspecting = false;
			this.options.onReturnToComposer?.();
			return;
		}
		const down = matchesKey(data, "down");
		const up = matchesKey(data, "up");
		const pageDown = matchesKey(data, "pageDown");
		const pageUp = matchesKey(data, "pageUp");
		if (down || up || pageDown || pageUp) {
			const page = this.inspecting
				? Math.max(1, (this.options.ui.terminal?.rows ?? 24) - 2)
				: this.capacity();
			this.scrollBy(
				(down || pageDown ? 1 : -1) * (pageUp || pageDown ? page : 1),
			);
			return;
		}
		if (matchesKey(data, "home") || matchesKey(data, "end")) {
			const end = matchesKey(data, "end");
			if (this.inspecting)
				this.options.ui.scrollViewport(
					end ? Number.MAX_SAFE_INTEGER : -Number.MAX_SAFE_INTEGER,
				);
			else
				this.moveSelection(
					end ? Number.MAX_SAFE_INTEGER : -Number.MAX_SAFE_INTEGER,
				);
			return;
		}
		if (matchesKey(data, "enter")) {
			if (!this.inspecting) this.openSelected();
			return; // Never submit the composer's draft from the index or result reader.
		}
		if (!this.inspecting && (data === "f" || data === "F")) {
			this.nextFailed();
			return;
		}
		if (!this.inspecting && (data === "l" || data === "L")) {
			this.followLatest();
			return;
		}
		// Normal typing/pasting returns to the composer and forwards the bytes once.
		this.inspecting = false;
		this.options.onReturnToComposer?.(data);
	}

	/** Resolve only the actual painted panel, not a tool output with similar words. */
	getPaintedRange(
		frame: readonly string[],
	): { start: number; end: number } | undefined {
		const painted = this.painted;
		if (!painted || !this.expanded || !painted.lines.length) return undefined;
		const first = painted.lines[0];
		for (
			let start = frame.length - painted.lines.length;
			start >= 0;
			start -= 1
		) {
			if (stripAnsiForHitTest(frame[start] ?? "").trimEnd() !== first) continue;
			if (
				!painted.lines.every(
					(line, offset) =>
						stripAnsiForHitTest(frame[start + offset] ?? "").trimEnd() === line,
				)
			)
				continue;
			return { start, end: start + painted.lines.length };
		}
		return undefined;
	}

	resolveClick(
		frame: readonly string[],
		contentLine: number,
	): { id?: string } | undefined {
		const range = this.getPaintedRange(frame);
		if (!range || contentLine < range.start || contentLine >= range.end)
			return undefined;
		return { id: this.painted?.rowIds.get(contentLine - range.start) };
	}

	render(width: number): string[] {
		const items = this.items();
		const counts = countOperationStatuses(items);
		const hint = this.options.toggleHint?.() ?? "⌃O";
		if (!this.expanded) {
			this.painted = undefined;
			const active =
				items.find((item) => item.status === "running") ??
				items.find((item) => item.status === "queued");
			if (!active) return [];
			const tally = [
				counts.running ? `${counts.running} running` : "",
				counts.queued ? `${counts.queued} queued` : "",
			]
				.filter(Boolean)
				.join(" · ");
			return [
				truncateToWidth(
					`  ${theme.fg("muted", "Operations")}  ${theme.fg("text", describeOperation(active).primary)}  ${theme.fg("muted", tally)}  ${theme.fg("dim", hint)}`,
					width,
				),
			];
		}
		const lines: string[] = [];
		const rowIds = new Map<number, string>();
		const available = Math.max(1, width - 2);
		const latest = this.traceCard === this.latestTraceCard;
		const title = `Operations · ${latest ? "latest group" : "pinned group"}`;
		const tally = `${counts.running} running · ${counts.queued} queued · ${counts.done} completed · ${counts.error} failed`;
		lines.push(`  ${theme.fg("text", theme.bold(title))}`);
		if (visibleWidth(tally) <= available)
			lines.push(`  ${theme.fg("muted", tally)}`);
		else {
			lines.push(
				`  ${theme.fg("muted", `${counts.running} running · ${counts.queued} queued`)}`,
			);
			lines.push(
				`  ${theme.fg("muted", `${counts.done} completed · ${counts.error} failed`)}`,
			);
		}
		lines.push(`  ${theme.fg("borderMuted", "─".repeat(available))}`);
		const selected = Math.max(
			0,
			items.findIndex((item) => item.id === this.selectedId),
		);
		const capacity = this.capacity();
		this.windowStart = Math.max(
			0,
			Math.min(this.windowStart, Math.max(0, items.length - capacity)),
		);
		if (selected < this.windowStart) this.windowStart = selected;
		if (selected >= this.windowStart + capacity)
			this.windowStart = selected - capacity + 1;
		const visible = items.slice(this.windowStart, this.windowStart + capacity);
		for (const item of visible) {
			const selected = this.focused && item.id === this.selectedId;
			const label = describeOperation(item);
			const status =
				item.status === "error"
					? "× Failed  "
					: item.status === "running"
						? "Running  "
						: item.status === "queued"
							? "Queued  "
							: "";
			const lead = `${selected ? "›" : " "} ${status}${label.primary}`;
			const primaryWidth = Math.max(
				12,
				Math.min(visibleWidth(lead), Math.floor(available * 0.55)),
			);
			const primary = truncateToWidth(
				lead,
				label.target && width >= 55 ? primaryWidth : available,
			);
			const primaryText = theme.fg(
				item.status === "error" ? "error" : "text",
				selected ? theme.bold(primary) : primary,
			);
			const row =
				label.target && width >= 55
					? `${primaryText}${" ".repeat(Math.max(2, primaryWidth - visibleWidth(primary) + 2))}${theme.fg("muted", middleFit(label.target, Math.max(1, available - primaryWidth - 2)))}`
					: primaryText;
			rowIds.set(lines.length, item.id);
			lines.push(`  ${row}`);
		}
		if (!items.length)
			lines.push(`  ${theme.fg("muted", "No operations in this group.")}`);
		const current = items.find((item) => item.id === this.selectedId);
		if (current)
			lines.push(
				`  ${theme.fg("dim", middleFit(`Target: ${cleanLabel(current.target ?? current.summary)}`, available))}`,
			);
		lines.push(
			`  ${theme.fg("muted", `Showing ${visible.length ? this.windowStart + 1 : 0}–${this.windowStart + visible.length} of ${items.length}${!latest ? " · L Latest group" : ""}`)}`,
		);
		if (this.feedback) lines.push(`  ${theme.fg("warning", this.feedback)}`);
		if (width >= 85)
			lines.push(
				`  ${theme.fg("dim", `↑↓ Select · Enter Open result · F Next failed · Esc Composer · ${hint} Close`)}`,
			);
		else {
			lines.push(`  ${theme.fg("dim", "↑↓ Select · Enter Open result")}`);
			lines.push(
				`  ${theme.fg("dim", `F Failed · Esc Composer · ${hint} Close`)}`,
			);
		}
		const fitted = lines.map((line) => truncateToWidth(line, width));
		this.painted = {
			lines: fitted.map((line) => stripAnsiForHitTest(line).trimEnd()),
			rowIds,
		};
		return fitted;
	}
}
