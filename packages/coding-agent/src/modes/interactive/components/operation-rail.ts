import {
	type Component,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import type { OperationDockItem } from "./tool-execution.js";
import type { ToolTraceCardComponent } from "./tool-trace-card.js";

export interface OperationRailOptions {
	readonly traceCard: ToolTraceCardComponent;
	readonly ui: TUI;
}

const HINT_OPEN = "⌃O";
const HINT_CLOSE = "⌃O  close";
const MAX_QUEUED_ROWS = 4;
const MAX_COMPLETED_ROWS = 6;

/**
 * Pinned operations trail (ctrl+o). Sits just above the prompt and shows the
 * live operation ledger — the running command, what is queued behind it, and
 * recent completed/error steps — in our own language (sage ⬡, the │ boundary
 * rail, one accent pip on the running op, everything else muted).
 *
 * Two zoom levels:
 *   collapsed — one live line while work is active
 *   expanded  — an explicitly opened trail that remains useful at rest
 *
 * Stateless against the trace card: reads getOperationDockSnapshot() on every
 * render, so status changes (queued → running → done) update in place on the
 * existing streaming render cadence — no timers.
 */
export class OperationRailComponent implements Component {
	private traceCard: ToolTraceCardComponent;
	private readonly ui: TUI;
	private expanded = false;

	constructor(options: OperationRailOptions) {
		this.traceCard = options.traceCard;
		this.ui = options.ui;
	}

	/** Point at a different (newer) trace card without losing zoom state. */
	setTraceCard(traceCard: ToolTraceCardComponent): void {
		this.traceCard = traceCard;
	}

	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
	}

	isExpanded(): boolean {
		return this.expanded;
	}

	toggleExpanded(): boolean {
		this.expanded = !this.expanded;
		return this.expanded;
	}

	dispose(): void {
		// Stateless (no timers) — nothing to tear down.
	}

	invalidate(): void {
		// Content is derived live from the trace card; nothing cached.
	}

	render(width: number): string[] {
		const snapshot = this.traceCard.getOperationDockSnapshot();
		const running = snapshot.items.filter((i) => i.status === "running");
		const queued = snapshot.items.filter((i) => i.status === "queued");
		const completed = snapshot.items.filter(
			(i) => i.status === "done" || i.status === "error",
		);
		if (!this.expanded && running.length + queued.length === 0) {
			// The automatic collapsed line is live-only. An explicitly opened trail
			// remains visible at rest so completed work can still be inspected.
			return [];
		}
		if (snapshot.items.length === 0) {
			return [];
		}
		const contentWidth = Math.max(24, width);
		const lines = this.expanded
			? this.renderExpanded(contentWidth, running, queued, completed)
			: this.renderCollapsed(contentWidth, running, queued);
		// Hard backstop: the engine throws on any line wider than the terminal.
		// The budget math above should already fit; truncate to the real width
		// so arithmetic drift (or a sub-24 terminal) can never crash the TUI.
		return lines.map((line) => truncateToWidth(line, width));
	}

	/** ⬡  running  <cmd>   · N queued                              ⌃O */
	private renderCollapsed(
		width: number,
		running: readonly OperationDockItem[],
		queued: readonly OperationDockItem[],
	): string[] {
		const focus = running[0] ?? queued[0];
		if (!focus) {
			return [];
		}
		const isRunning = running.length > 0;
		const glyph = theme.bold(theme.fg("iconAccent", "⬡"));
		const label = isRunning
			? theme.fg("accent", "running")
			: theme.fg("muted", "queued");
		const behind = running.length + queued.length - 1;
		const tail = behind > 0 ? theme.fg("muted", `· ${behind} queued`) : "";
		const hint = theme.fg("dim", HINT_OPEN);

		// Budget the command to what's left after the fixed chrome + hint.
		// The tail is joined with a 3-space gap ("   "), so reserve 3 — not 2 —
		// or the row is width + 1 when a queued tail is present.
		const lead = `${glyph}  ${label}  `;
		const fixed = visibleWidth(lead) + (tail ? visibleWidth(tail) + 3 : 0);
		const hintW = visibleWidth(hint) + 2;
		const cmdBudget = Math.max(8, width - fixed - hintW);
		const cmd = theme.fg(
			"text",
			truncateToWidth(this.commandText(focus), cmdBudget),
		);

		const left = tail ? `${lead}${cmd}   ${tail}` : `${lead}${cmd}`;
		return [`  ${this.padRight(left, width - hintW)}${hint}`];
	}

	private renderExpanded(
		width: number,
		running: readonly OperationDockItem[],
		queued: readonly OperationDockItem[],
		completed: readonly OperationDockItem[],
	): string[] {
		const lines: string[] = [];
		const active = running.length + queued.length;
		const glyph = theme.bold(theme.fg("iconAccent", "⬡"));
		const tallyText = [
			active > 0 ? `${active} active` : "",
			completed.length > 0 ? `${completed.length} done` : "",
		]
			.filter(Boolean)
			.join(" · ");
		const tally = theme.fg("muted", tallyText || "idle");
		const header = `${glyph}  ${theme.fg("muted", "operations")}`;
		// `- 2` accounts for the 2-space lead below; without it the row is
		// width + 2 and trips the engine render guard at every terminal width.
		lines.push(
			`  ${this.padRight(header, width - 2 - visibleWidth(tally))}${tally}`,
		);
		lines.push(
			`  ${theme.fg("borderMuted", "─".repeat(Math.max(8, width - 2)))}`,
		);

		const rail = theme.fg("railLine", "│");
		const cmdBudget = Math.max(8, width - 18);
		for (const item of running) {
			const pip = theme.fg("accent", "▶");
			const word = theme.fg("accent", "running");
			lines.push(
				`  ${rail}  ${pip}  ${word}   ${theme.fg("text", truncateToWidth(this.commandText(item), cmdBudget))}`,
			);
		}
		let shown = 0;
		for (const item of queued) {
			if (shown >= MAX_QUEUED_ROWS) {
				lines.push(
					`  ${rail}  ${theme.fg("muted", `· ${queued.length - shown} more queued`)}`,
				);
				break;
			}
			const pip = theme.fg("muted", "·");
			const word = theme.fg("muted", "queued");
			lines.push(
				`  ${rail}  ${pip}  ${word}    ${theme.fg("dim", truncateToWidth(this.commandText(item), cmdBudget))}`,
			);
			shown += 1;
		}

		const recentCompleted = completed.slice(-MAX_COMPLETED_ROWS).reverse();
		for (const item of recentCompleted) {
			const isError = item.status === "error";
			const pip = theme.fg(isError ? "error" : "muted", isError ? "×" : "✓");
			const label = (isError ? "failed" : "done").padEnd(7);
			const word = theme.fg(isError ? "error" : "muted", label);
			lines.push(
				`  ${rail}  ${pip}  ${word} ${theme.fg("dim", truncateToWidth(this.commandText(item), cmdBudget))}`,
			);
		}
		if (completed.length > recentCompleted.length) {
			lines.push(
				`  ${rail}  ${theme.fg("muted", `· ${completed.length - recentCompleted.length} earlier`)}`,
			);
		}

		lines.push(
			`  ${theme.fg("borderMuted", "─".repeat(Math.max(8, width - 2)))}`,
		);
		const counts = this.traceCard.getOperationDockSnapshot().counts;
		const sections = (["inspect", "execute", "verify", "modify"] as const)
			.filter((s) => counts[s] > 0)
			.map((s) => `${s} ${counts[s]}`)
			.join(" · ");
		const hint = theme.fg("dim", HINT_CLOSE);
		const sectionText = theme.fg("muted", sections || "operations");
		lines.push(
			`     ${this.padRight(sectionText, width - visibleWidth(hint) - 5)}${hint}`,
		);
		return lines;
	}

	/** Single-line command, `$ ` prefix trimmed for a cleaner rail. */
	private commandText(item: OperationDockItem): string {
		return item.summary.replace(/^\$\s+/, "").trim();
	}

	private padRight(text: string, width: number): string {
		const pad = Math.max(0, width - visibleWidth(text));
		return `${text}${" ".repeat(pad)}`;
	}
}
