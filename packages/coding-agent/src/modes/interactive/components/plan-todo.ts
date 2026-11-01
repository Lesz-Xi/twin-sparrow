import {
	type Component,
	matchesKey,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import type {
	PlanStep,
	PlanStepSnapshot,
} from "../../../core/plan-steps/plan-steps.js";
import { theme } from "../theme/theme.js";

export interface PlanTodoOptions {
	readonly ui: TUI;
	readonly getSnapshot: () => PlanStepSnapshot | undefined;
	/** The collapsed line shows only while work is live. */
	readonly isLive: () => boolean;
	readonly onClose?: () => void;
	readonly onReturnToComposer?: (input?: string) => void;
	readonly isToggleKey?: (input: string) => boolean;
	readonly toggleHint?: () => string;
}

/** A list with at least one step still to do: the only time ⌃O shows steps. */
export function planTodoApplies(
	snapshot: PlanStepSnapshot | undefined,
): snapshot is PlanStepSnapshot {
	return Boolean(snapshot?.steps.some((step) => step.status !== "done"));
}

function doneCount(snapshot: PlanStepSnapshot): number {
	return snapshot.steps.filter((step) => step.status === "done").length;
}

/**
 * ⌃O todo (T3): the approved plan's steps and where the work is. No tool
 * calls, no gates, no selection: two marks and a lit row. Read-only — it
 * grants nothing and never submits the composer's draft.
 */
export class PlanTodoComponent implements Component {
	focused = false;
	private expanded = false;

	constructor(private readonly options: PlanTodoOptions) {}

	isExpanded(): boolean {
		return this.expanded;
	}

	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
	}

	invalidate(): void {
		/* Derived from the session snapshot on every paint. */
	}

	dispose(): void {
		this.focused = false;
	}

	handleInput(data: string): void {
		if (!this.expanded || !this.focused) return;
		const isToggle =
			this.options.isToggleKey ?? ((input) => matchesKey(input, "ctrl+o"));
		if (isToggle(data)) {
			this.options.onClose?.();
			return;
		}
		if (matchesKey(data, "escape")) {
			this.options.onReturnToComposer?.();
			return;
		}
		// Nothing to select; Enter must never submit the composer's draft.
		if (
			matchesKey(data, "enter") ||
			matchesKey(data, "up") ||
			matchesKey(data, "down")
		)
			return;
		// Typing returns to the composer and forwards the bytes once.
		this.options.onReturnToComposer?.(data);
	}

	render(width: number): string[] {
		const snapshot = this.options.getSnapshot();
		if (!snapshot) return [];
		const hint = this.options.toggleHint?.() ?? "ctrl+o";
		const tally = `${doneCount(snapshot)} of ${snapshot.steps.length} done`;
		if (!this.expanded) {
			if (!this.options.isLive()) return [];
			const active = snapshot.steps.find((step) => step.status === "active");
			const now = active
				? `${theme.fg("text", theme.bold(active.id))} ${theme.fg("text", active.label)} ${theme.fg("muted", `· ${tally}`)}`
				: theme.fg("muted", tally);
			return [
				truncateToWidth(
					`  ${theme.fg("muted", "Todo")}  ${now}  ${theme.fg("dim", hint)}`,
					width,
				),
			];
		}
		const available = Math.max(1, width - 2);
		const title = theme.fg("text", theme.bold(`Todo · ${snapshot.planLabel}`));
		const gap = available - visibleWidth(title) - visibleWidth(tally);
		const lines = [
			gap >= 2
				? `  ${title}${" ".repeat(gap)}${theme.fg("muted", tally)}`
				: `  ${title}`,
		];
		if (gap < 2) lines.push(`  ${theme.fg("muted", tally)}`);
		lines.push(`  ${theme.fg("borderMuted", "─".repeat(available))}`);
		const idWidth = Math.max(...snapshot.steps.map((step) => step.id.length));
		for (const step of snapshot.steps) {
			lines.push(this.renderStep(step, idWidth, available));
		}
		lines.push(`  ${theme.fg("dim", `Esc Composer · ${hint} Close`)}`);
		return lines.map((line) => truncateToWidth(line, width));
	}

	private renderStep(
		step: PlanStep,
		idWidth: number,
		available: number,
	): string {
		const id = step.id.padEnd(idWidth);
		if (step.status === "done") {
			return `    ${theme.fg("dim", `[x] ${id}  ${step.label}`)}`;
		}
		if (step.status === "active") {
			const lead = `  ${theme.fg("text", "›")} ${theme.fg("text", "[ ]")} ${theme.fg("accent", theme.bold(id))}  `;
			const tail = theme.fg("muted", "now");
			const room = Math.max(
				1,
				available + 2 - visibleWidth(lead) - visibleWidth(tail) - 2,
			);
			const label = truncateToWidth(step.label, room);
			const pad = " ".repeat(Math.max(2, room - visibleWidth(label) + 2));
			return `${lead}${theme.fg("text", theme.bold(label))}${pad}${tail}`;
		}
		return `    ${theme.fg("muted", "[ ]")} ${theme.fg("muted", id)}  ${theme.fg("text", step.label)}`;
	}
}
