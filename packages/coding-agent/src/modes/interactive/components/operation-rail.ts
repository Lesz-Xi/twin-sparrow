import {
	type Component,
	matchesKey,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { bashPurpose } from "../../../core/tool-effects.js";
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

/** A display-only summary; commands and full targets stay in the existing result reader. */
function describeOperation(item: OperationDockItem): string {
	const name = item.toolName.charAt(0).toUpperCase() + item.toolName.slice(1);
	if (item.toolName === "bash")
		return `${name}  ${cleanLabel(bashPurpose(item.target ?? item.summary) ?? "command")}`;
	const target = cleanLabel(item.target ?? item.summary);
	const isFile = ["read", "write", "edit"].includes(item.toolName);
	const label = isFile
		? (target.split(/[/\\]/).filter(Boolean).at(-1) ?? target)
		: cleanLabel(item.summary);
	return `${name}  ${label}`;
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
			const prefix = `  ${theme.fg("muted", width < 40 ? "Ops" : "Operations")}  `;
			const tail = ` · ${counts.error ? `${theme.fg("error", `${counts.error} failed`)} · ` : ""}${active.status === "running" ? "now" : "queued"}  ${theme.fg("dim", hint)}`;
			const label = truncateToWidth(
				describeOperation(active),
				Math.max(0, width - visibleWidth(prefix) - visibleWidth(tail)),
			);
			return [
				truncateToWidth(`${prefix}${theme.fg("text", label)}${tail}`, width),
			];
		}
		const lines: string[] = [];
		const rowIds = new Map<number, string>();
		const available = Math.max(1, width - 2);
		const latest = this.traceCard === this.latestTraceCard;
		const title = latest ? "Operations" : "Operations · earlier";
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
		const count =
			items.length > capacity
				? `${this.windowStart + 1}–${this.windowStart + visible.length}/${items.length}`
				: String(items.length);
		const tally = `${counts.error ? `${counts.error} failed · ` : ""}${count}`;
		const heading = truncateToWidth(
			title,
			Math.max(0, available - visibleWidth(tally) - 2),
		);
		const gap = Math.max(
			2,
			available - visibleWidth(heading) - visibleWidth(tally),
		);
		lines.push(
			`  ${theme.fg("text", theme.bold(heading))}${" ".repeat(gap)}${theme.fg(counts.error ? "error" : "muted", tally)}`,
			"",
		);
		for (const item of visible) {
			const selected = this.focused && item.id === this.selectedId;
			const status =
				item.status === "error"
					? "failed"
					: item.status === "running"
						? "now"
						: item.status === "queued"
							? "queued"
							: "";
			const prefix = `  ${selected ? "›" : " "} `;
			const label = truncateToWidth(
				describeOperation(item),
				Math.max(
					0,
					width -
						visibleWidth(prefix) -
						visibleWidth(status) -
						(status ? 2 : 0),
				),
			);
			const gap = status
				? " ".repeat(
						Math.max(
							2,
							width -
								visibleWidth(prefix) -
								visibleWidth(label) -
								visibleWidth(status),
						),
					)
				: "";
			const color =
				item.status === "error"
					? "error"
					: item.status === "done"
						? "dim"
						: "text";
			rowIds.set(lines.length, item.id);
			lines.push(
				`${prefix}${theme.fg(color, label)}${gap}${theme.fg(item.status === "error" ? "error" : "muted", status)}`,
			);
		}
		if (!items.length)
			lines.push(`  ${theme.fg("muted", "No operations in this group.")}`);
		if (this.feedback) lines.push(`  ${theme.fg("warning", this.feedback)}`);
		const keys = this.inspecting
			? width >= 40
				? `↑↓ scroll · ${hint} list · Esc`
				: `↑↓ · ${hint} · Esc`
			: width >= 40
				? "↑↓ select · Enter result · Esc"
				: "↑↓ · Enter · Esc";
		const footer =
			width < 40 && !latest && !this.inspecting
				? "↑↓ · Enter · L · Esc"
				: `${keys}${!latest ? " · L latest" : ""}`;
		lines.push("", `  ${theme.fg("dim", footer)}`);
		const fitted = lines.map((line) => truncateToWidth(line, width));
		this.painted = {
			lines: fitted.map((line) => stripAnsiForHitTest(line).trimEnd()),
			rowIds,
		};
		return fitted;
	}
}
