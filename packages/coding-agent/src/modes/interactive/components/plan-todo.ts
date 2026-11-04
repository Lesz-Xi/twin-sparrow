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
import {
	hasStepEffects,
	type StepEffects,
} from "../../../core/plan-steps/step-effects.js";
import { theme } from "../theme/theme.js";
import { cleanToolReadingText } from "./tool-reading-view.js";

const displayText = (text: string): string =>
	cleanToolReadingText(text).replace(/\s+/g, " ");

export interface PlanTodoOptions {
	readonly ui: TUI;
	readonly getSnapshot: () => PlanStepSnapshot | undefined;
	readonly getEffects?: () => ReadonlyMap<string, StepEffects>;
	/** The collapsed line shows only while work is live. */
	readonly isLive: () => boolean;
	readonly onOpenResult?: (toolCallId: string) => boolean;
	readonly onClose?: () => void;
	readonly onReturnToComposer?: (input?: string) => void;
	readonly isToggleKey?: (input: string) => boolean;
	readonly toggleHint?: () => string;
}

/** Keep the existing dock lifecycle: show steps while work remains. */
export function planTodoApplies(
	snapshot: PlanStepSnapshot | undefined,
): snapshot is PlanStepSnapshot {
	return Boolean(snapshot?.steps.some((step) => step.status !== "done"));
}
function doneCount(snapshot: PlanStepSnapshot): number {
	return snapshot.steps.filter((step) => step.status === "done").length;
}
/** A claimed completed step must not conceal a failed captured check or command. */
function stepFailure(
	effects: StepEffects | undefined,
	compact = false,
): string {
	if (effects?.checked.some((check) => !check.passed))
		return compact ? "failed" : "check failed";
	if (effects?.ran.some((run) => run.failed))
		return compact ? "failed" : "command failed";
	return "";
}
function stepFailureAcrossList(
	effects: ReadonlyMap<string, StepEffects>,
	compact: boolean,
	visibleSteps?: ReadonlySet<string>,
): string {
	for (const [id, effect] of effects) {
		if (visibleSteps?.has(id)) continue;
		const failure = stepFailure(effect, compact);
		if (failure) return failure;
	}
	return "";
}
interface TodoRow {
	readonly key: string;
	readonly step?: PlanStep;
	readonly before?: boolean;
	readonly text?: string;
	readonly toolCallId?: string;
	readonly failed?: boolean;
}

/** Step claims lead; receipts derive only from persisted tool calls/results. */
export class PlanTodoComponent implements Component {
	focused = false;
	private expanded = false;
	private scope: string | undefined;
	private selected: string | undefined;
	private readonly opened = new Set<string>();
	private inspectingId: string | undefined;
	private feedback = "";

	constructor(private readonly options: PlanTodoOptions) {}
	isExpanded(): boolean {
		return this.expanded;
	}
	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
		if (!expanded) this.leaveResult();
	}
	isInspectingResult(): boolean {
		return this.inspectingId !== undefined;
	}
	getSelectedId(): string | undefined {
		this.rows(); // Fence deferred reveals against a replaced list authority.
		return this.inspectingId;
	}
	leaveResult(): void {
		this.inspectingId = undefined;
	}
	showIndex(): void {
		this.leaveResult();
		this.options.ui.scrollViewportToBottom?.();
		this.repaint();
	}
	resultUnavailable(): void {
		this.leaveResult();
		this.feedback = "Captured result unavailable in this transcript.";
		this.repaint();
	}
	invalidate(): void {
		/* Derived from the branch snapshot on paint. */
	}
	dispose(): void {
		this.focused = false;
		this.leaveResult();
	}
	private repaint(): void {
		this.options.ui.requestRender({ repaint: true, preserveViewport: true });
	}
	private effects(): ReadonlyMap<string, StepEffects> {
		return this.options.getEffects?.() ?? new Map();
	}
	private capacity(): number {
		return Math.max(
			3,
			Math.min(18, (this.options.ui.terminal?.rows ?? 24) - 8),
		);
	}

	private rows(): TodoRow[] {
		const snapshot = this.options.getSnapshot();
		if (!snapshot) return [];
		const scope =
			snapshot.source === "own" ? snapshot.listId : snapshot.planDigest;
		const active = snapshot.steps.find((step) => step.status === "active")?.id;
		if (this.scope !== scope) {
			this.scope = scope;
			this.opened.clear();
			this.selected = `step:${active ?? snapshot.steps[0]?.id}`;
			this.feedback = "";
			this.leaveResult();
		}
		const effects = this.effects();
		const rows: TodoRow[] = [];
		if (hasStepEffects(effects.get("before"))) {
			rows.push({ key: "step:before", before: true });
			if (this.opened.has("before"))
				rows.push(...this.effectRows("before", effects.get("before")));
		}
		for (const step of snapshot.steps) {
			rows.push({ key: `step:${step.id}`, step });
			if (this.opened.has(step.id))
				rows.push(...this.effectRows(step.id, effects.get(step.id)));
		}
		if (!rows.some((row) => row.key === this.selected))
			this.selected =
				rows.find((row) => row.step?.id === active)?.key ?? rows[0]?.key;
		return rows;
	}

	private effectRows(
		stepId: string,
		effects: StepEffects | undefined,
	): TodoRow[] {
		if (!effects) return [];
		const rows: TodoRow[] = [];
		for (const [index, item] of effects.changed.entries()) {
			const counts = item.written
				? "written"
				: item.added === undefined
					? "changed"
					: `+${item.added} −${item.removed ?? 0}`;
			rows.push({
				key: `effect:${stepId}:changed:${item.target}`,
				text: `${index === 0 ? `Changed  ${effects.changed.length} file${effects.changed.length === 1 ? "" : "s"}  ` : "         "}${displayText(item.target.split(/[\\/]/).at(-1) ?? item.target)}  ${counts}`,
				toolCallId: item.toolCallId,
			});
		}
		const passed = effects.checked.filter((check) => check.passed).length;
		for (const [index, item] of effects.checked.entries())
			rows.push({
				key: `effect:${stepId}:checked:${item.command}`,
				text: `${index === 0 ? `Checked  ${passed} of ${effects.checked.length}  ` : "         "}${item.passed ? "✓" : "×"} ${displayText(item.label)}`,
				toolCallId: item.toolCallId,
				failed: !item.passed,
			});
		for (const [index, item] of effects.read.entries())
			rows.push({
				key: `effect:${stepId}:read:${item.target}:${item.toolCallId}`,
				text: `${index === 0 ? `Read  ${effects.read.length}  ` : "      "}${displayText(item.target)}`,
				toolCallId: item.toolCallId,
			});
		for (const [index, item] of effects.ran.entries())
			rows.push({
				key: `effect:${stepId}:ran:${item.toolCallId}`,
				text: `${index === 0 ? `Ran  ${effects.ran.length}  ` : "     "}${displayText(item.label)}`,
				toolCallId: item.toolCallId,
				failed: item.failed,
			});
		return rows;
	}

	scrollBy(lines: number): void {
		if (this.isInspectingResult()) {
			this.options.ui.scrollViewport(lines);
			return;
		}
		const rows = this.rows();
		const current = rows.findIndex((row) => row.key === this.selected);
		this.selected =
			rows[Math.max(0, Math.min(rows.length - 1, current + lines))]?.key;
		this.feedback = "";
		this.repaint();
	}
	handleInput(data: string): void {
		if (!this.expanded || !this.focused) return;
		const toggle =
			this.options.isToggleKey ??
			((input: string) => matchesKey(input, "ctrl+o"));
		if (toggle(data)) {
			if (this.isInspectingResult()) this.showIndex();
			else this.options.onClose?.();
			return;
		}
		if (matchesKey(data, "escape")) {
			this.leaveResult();
			this.options.onReturnToComposer?.();
			return;
		}
		if (
			matchesKey(data, "up") ||
			matchesKey(data, "down") ||
			matchesKey(data, "pageUp") ||
			matchesKey(data, "pageDown")
		) {
			const backwards = matchesKey(data, "up") || matchesKey(data, "pageUp");
			const page = matchesKey(data, "pageUp") || matchesKey(data, "pageDown");
			this.scrollBy((backwards ? -1 : 1) * (page ? this.capacity() : 1));
			return;
		}
		if (matchesKey(data, "home") || matchesKey(data, "end")) {
			this.scrollBy(
				matchesKey(data, "home")
					? -Number.MAX_SAFE_INTEGER
					: Number.MAX_SAFE_INTEGER,
			);
			return;
		}
		if (matchesKey(data, "enter")) {
			if (this.isInspectingResult()) return;
			const row = this.rows().find((item) => item.key === this.selected);
			this.feedback = "";
			if (row?.toolCallId) {
				this.inspectingId = row.toolCallId;
				if (!this.options.onOpenResult?.(row.toolCallId))
					this.resultUnavailable();
			} else if (row) {
				const id = row.before ? "before" : row.step?.id;
				if (id) {
					if (this.opened.has(id)) this.opened.delete(id);
					else this.opened.add(id);
				}
			}
			this.repaint();
			return; // Never submit the composer's draft.
		}
		this.leaveResult();
		this.options.onReturnToComposer?.(data);
	}

	render(width: number): string[] {
		const snapshot = this.options.getSnapshot();
		if (!snapshot) return [];
		const hint = this.options.toggleHint?.() ?? "ctrl+o";
		const done = doneCount(snapshot);
		const effects = this.effects();
		if (!this.expanded) {
			if (!this.options.isLive()) return [];
			const active = snapshot.steps.find((step) => step.status === "active");
			// Include failures from completed and unassigned work, not just the current step.
			const failure = stepFailureAcrossList(effects, width < 40);
			const prefix = `  ${theme.fg("muted", "Todo")}  `;
			const status = ` · ${done}/${snapshot.steps.length}${failure ? ` · ${theme.fg("error", failure)}` : ""}`;
			const navigation = `  ${theme.fg("dim", hint)}`;
			const tail =
				visibleWidth(prefix) +
					visibleWidth(status) +
					visibleWidth(navigation) <=
				width
					? `${status}${navigation}`
					: status;
			const label = truncateToWidth(
				active ? displayText(active.label) : "",
				Math.max(0, width - visibleWidth(prefix) - visibleWidth(tail)),
			);
			return [
				truncateToWidth(`${prefix}${theme.fg("text", label)}${tail}`, width),
			];
		}
		const available = Math.max(1, width - 2);
		const rows = this.rows();
		const selectedIndex = Math.max(
			0,
			rows.findIndex((row) => row.key === this.selected),
		);
		const from = Math.max(
			0,
			Math.min(
				selectedIndex - Math.floor(this.capacity() / 2),
				rows.length - this.capacity(),
			),
		);
		const visibleRows = rows.slice(from, from + this.capacity());
		const visibleSteps = new Set(
			visibleRows.flatMap((row) =>
				row.step ? [row.step.id] : row.before ? ["before"] : [],
			),
		);
		// An off-screen failure still needs a visible route to its evidence.
		const hiddenFailure = stepFailureAcrossList(
			effects,
			width < 40,
			visibleSteps,
		);
		const tally = `${hiddenFailure ? `${hiddenFailure} · ` : ""}${done} of ${snapshot.steps.length}`;
		const title = truncateToWidth(
			`Todo · ${displayText(snapshot.planLabel)}`,
			Math.max(0, available - visibleWidth(tally) - 2),
		);
		const gap = Math.max(
			2,
			available - visibleWidth(title) - visibleWidth(tally),
		);
		const source = snapshot.source === "own" ? "own list" : "approved plan";
		const page =
			rows.length > this.capacity()
				? ` · rows ${from + 1}–${Math.min(rows.length, from + this.capacity())}/${rows.length}`
				: "";
		const lines = [
			`  ${theme.fg("text", theme.bold(title))}${" ".repeat(gap)}${theme.fg(hiddenFailure ? "error" : "muted", tally)}`,
			`  ${theme.fg("dim", `${source}${page}`)}`,
			"",
		];
		const idWidth = Math.max(
			1,
			...snapshot.steps.map((step) => step.id.length),
		);
		for (const row of visibleRows) {
			const selected = row.key === this.selected;
			if (row.step)
				lines.push(
					this.renderStep(
						row.step,
						idWidth,
						width,
						effects.get(row.step.id),
						selected,
					),
				);
			else if (row.before) {
				const failure = stepFailure(effects.get("before"), width < 40);
				const label = theme.fg("dim", "before the list");
				const alert = failure ? theme.fg("error", failure) : "";
				lines.push(
					`  ${selected ? "›" : " "} ${width < 40 && alert ? `${alert} · ${label}` : `${label}${alert ? `  ${alert}` : ""}`}`,
				);
			} else
				lines.push(
					`  ${selected ? "›" : " "}      ${theme.fg(row.failed ? "error" : "muted", row.text ?? "")}`,
				);
		}
		if (this.feedback) lines.push(`  ${theme.fg("muted", this.feedback)}`);
		const keys = this.isInspectingResult()
			? width >= 40
				? `↑↓ scroll · ${hint} list · Esc`
				: `↑↓ · ${hint} · Esc`
			: width >= 40
				? "↑↓ select · Enter details · Esc"
				: "↑↓ · Enter · Esc";
		lines.push("", `  ${theme.fg("dim", keys)}`);
		return lines.map((line) => truncateToWidth(line, width));
	}

	private renderStep(
		step: PlanStep,
		idWidth: number,
		width: number,
		effects: StepEffects | undefined,
		selected: boolean,
	): string {
		const active = step.status === "active";
		const mark = step.status === "done" ? "[x]" : "[ ]";
		const color = step.status === "done" ? "dim" : active ? "accent" : "muted";
		const prefix = `  ${selected ? "›" : " "} ${theme.fg(color, `${mark} ${displayText(step.id).padEnd(idWidth)}  `)}`;
		const failure = stepFailure(effects, width < 40);
		const tail = [failure, active && (!failure || width >= 40) ? "now" : ""]
			.filter(Boolean)
			.join("  ");
		const room = Math.max(
			1,
			width - visibleWidth(prefix) - visibleWidth(tail) - (tail ? 2 : 0),
		);
		const label = truncateToWidth(displayText(step.label), room);
		const pad = tail
			? " ".repeat(
					Math.max(
						2,
						width -
							visibleWidth(prefix) -
							visibleWidth(label) -
							visibleWidth(tail),
					),
				)
			: "";
		return `${prefix}${theme.fg(active ? "text" : step.status === "done" ? "dim" : "text", active ? theme.bold(label) : label)}${pad}${theme.fg(failure ? "error" : "muted", tail)}`;
	}
}
