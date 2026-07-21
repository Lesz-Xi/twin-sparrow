import type { Component } from "@twin-sparrow/tui";
import type { CrucibleRuntimeEvent } from "../../../core/crucible/crucible-orchestrator.js";
import type { Theme } from "../theme/theme.js";
import {
	CrucibleSemanticPreviewComponent,
	type CrucibleSemanticPreviewOptions,
} from "./crucible-semantic-preview.js";
import {
	type CrucibleSemanticState,
	createCrucibleSemanticPreview,
} from "./crucible-semantic-preview-adapter.js";

export interface CrucibleLiveViewState {
	task: string;
	status: "idle" | "running" | "success" | "failed";
	phase: string;
	cycle: number;
	maxCycles: number;
	command?: string;
	location?: string;
	lines: string[];
	resultLine?: string;
	startedAt?: number;
	endedAt?: number;
	lastEventAt?: number;
	semanticPreview?: CrucibleSemanticPreviewOptions;
	semanticState?: CrucibleSemanticState;
}

const MAX_OUTPUT_LINES = 240;

function toTitleCase(value: string): string {
	return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function trimVisualLine(text: string, maxLength = 96): string {
	const normalized = text.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) {
		return normalized;
	}
	return `${normalized.slice(0, maxLength - 1)}…`;
}

function isEnvironmentBoundFailure(
	classification: CrucibleSemanticState["failureClassification"],
): boolean {
	return (
		classification === "missing-dependency" ||
		classification === "module-resolution"
	);
}

function resolveSurfaceStatusLabel(state: CrucibleLiveViewState): string {
	if (state.status === "running") {
		return "Live";
	}
	if (state.status !== "failed") {
		return toTitleCase(state.status);
	}
	const classification = state.semanticState?.failureClassification;
	if (isEnvironmentBoundFailure(classification)) {
		return "Environment blocked";
	}
	if (classification) {
		return "Verification blocked";
	}
	return "Failed";
}

function resolveSurfaceResultLine(
	state: CrucibleLiveViewState,
): string | undefined {
	if (state.status !== "failed") {
		return state.resultLine;
	}
	const classification = state.semanticState?.failureClassification;
	if (isEnvironmentBoundFailure(classification)) {
		return "Environment blocked";
	}
	if (classification) {
		return "Verification blocked";
	}
	return state.resultLine;
}

function pushOutputLines(
	state: CrucibleLiveViewState,
	text: string,
	prefix: string,
): void {
	const nextLines = text
		.split(/\r?\n/)
		.map((line) => line.trimEnd())
		.filter((line) => line.trim().length > 0)
		.map((line) => `${prefix}${trimVisualLine(line, 88)}`);
	if (nextLines.length === 0) {
		return;
	}
	state.lines = [...state.lines, ...nextLines].slice(-MAX_OUTPUT_LINES);
}

export function applyCrucibleRuntimeEvent(
	state: CrucibleLiveViewState,
	event: CrucibleRuntimeEvent,
): void {
	state.lastEventAt = Date.now();
	switch (event.type) {
		case "run_started":
			state.status = "running";
			state.phase = "Analyze";
			state.maxCycles = event.maxCycles;
			state.lines = ["• Preparing Crucible run."];
			state.resultLine = undefined;
			state.command = undefined;
			state.location = undefined;
			state.startedAt = Date.now();
			state.endedAt = undefined;
			return;
		case "phase_changed":
			state.phase = toTitleCase(event.phase);
			state.cycle = event.cycle;
			state.maxCycles = event.maxCycles;
			pushOutputLines(state, event.message, "• ");
			return;
		case "sandbox_created":
			state.location = event.sandboxRoot;
			pushOutputLines(state, `Sandbox ${event.sandboxId} ready.`, "• ");
			return;
		case "cycle_started":
			state.cycle = event.cycle;
			state.maxCycles = event.maxCycles;
			pushOutputLines(state, `Starting refinement cycle ${event.cycle}.`, "• ");
			return;
		case "command_started":
			state.command = [event.command, ...event.args].join(" ").trim();
			state.location = event.cwd;
			pushOutputLines(state, `$ ${state.command}`, "");
			return;
		case "output":
			pushOutputLines(
				state,
				event.text,
				event.stream === "stderr" ? "! " : "› ",
			);
			return;
		case "note":
			pushOutputLines(
				state,
				event.message,
				event.level === "error" ? "! " : "• ",
			);
			return;
		case "completed":
			state.status = event.result.success ? "success" : "failed";
			state.resultLine = event.result.success
				? `Promoted after ${event.result.cycles} cycle${event.result.cycles === 1 ? "" : "s"}.`
				: trimVisualLine(event.result.error ?? "Crucible failed.", 88);
			state.endedAt = Date.now();
			return;
	}
}

function formatElapsed(state: CrucibleLiveViewState): string {
	const start = state.startedAt;
	if (!start) {
		return "0.0s";
	}
	const end = state.endedAt ?? state.lastEventAt ?? Date.now();
	return `${((end - start) / 1000).toFixed(1)}s`;
}

function createViewportLines(
	theme: Theme,
	state: CrucibleLiveViewState,
	height: number,
	width: number,
): string[] {
	const sourceLines =
		state.lines.length > 0
			? state.lines
			: ["• Waiting for Crucible runtime events."];
	const visibleLines = sourceLines.slice(-height);
	const lines = visibleLines.map((line) => {
		if (line.startsWith("! ")) {
			return `${theme.fg("error", "stderr")} ${theme.fg("error", trimVisualLine(line.slice(2), Math.max(8, width - 7)))}`;
		}
		if (line.startsWith("› ")) {
			return `${theme.fg("muted", "stdout")} ${theme.fg("muted", trimVisualLine(line.slice(2), Math.max(8, width - 7)))}`;
		}
		if (line.startsWith("• ")) {
			return `${theme.fg("accent", "event ")} ${theme.fg("text", trimVisualLine(line.slice(2), Math.max(8, width - 7)))}`;
		}
		if (line.startsWith("$ ")) {
			return `${theme.fg("success", "shell ")} ${theme.fg("text", trimVisualLine(line, Math.max(8, width - 6)))}`;
		}
		return theme.fg("text", trimVisualLine(line, width));
	});
	while (lines.length < height) {
		lines.push(theme.fg("dim", "·"));
	}
	return lines;
}

export class CrucibleMainSurfaceComponent implements Component {
	private scrollOffset = 0;

	constructor(
		private state: CrucibleLiveViewState,
		private theme: Theme,
		private scrollKeyHint = "PageUp/PageDown",
	) {}

	invalidate(): void {
		// No cached render state.
	}

	resetToTail(): void {
		this.scrollOffset = 0;
	}

	scrollUp(lines: number): void {
		const maxScrollOffset = Math.max(0, this.state.lines.length - 1);
		this.scrollOffset = Math.min(
			maxScrollOffset,
			this.scrollOffset + Math.max(1, lines),
		);
	}

	scrollDown(lines: number): void {
		this.scrollOffset = Math.max(0, this.scrollOffset - Math.max(1, lines));
	}

	isFollowingTail(): boolean {
		return this.scrollOffset === 0;
	}

	render(width: number): string[] {
		const statusColor =
			this.state.status === "success"
				? "success"
				: this.state.status === "failed"
					? "error"
					: "accent";
		const surfaceWidth = Math.max(48, width - 2);
		const border = this.theme.fg(
			this.state.status === "failed" ? "error" : "borderAccent",
			"═".repeat(surfaceWidth),
		);
		const subtleBorder = this.theme.fg("border", "─".repeat(surfaceWidth));
		const statusLabel = resolveSurfaceStatusLabel(this.state);
		const footerResultLine = resolveSurfaceResultLine(this.state);
		const cycleLabel =
			this.state.maxCycles > 0
				? `Cycle ${Math.max(this.state.cycle, 1)}/${this.state.maxCycles}`
				: "Awaiting";
		const contentWidth = Math.max(36, surfaceWidth - 2);
		const sandboxName =
			this.state.location?.split("/").at(-1) ??
			this.state.location ??
			"preparing";
		const sandboxLabel = trimVisualLine(`sandbox ${sandboxName}`, contentWidth);
		const commandLabel = this.state.command
			? trimVisualLine(`$ ${this.state.command}`, contentWidth)
			: trimVisualLine(`$ waiting for command`, contentWidth);
		const streamLegend = `${this.theme.fg("muted", "stdout")} ${this.theme.fg("error", "stderr")} ${this.theme.fg("accent", "event")} ${this.theme.fg("success", "shell")}`;
		const viewportHeight = width >= 140 ? 18 : width >= 110 ? 14 : 10;
		const sourceLines =
			this.state.lines.length > 0
				? this.state.lines
				: ["• Waiting for Crucible runtime events."];
		const maxScrollOffset = Math.max(0, sourceLines.length - viewportHeight);
		const clampedScrollOffset = Math.min(this.scrollOffset, maxScrollOffset);
		if (clampedScrollOffset !== this.scrollOffset) {
			this.scrollOffset = clampedScrollOffset;
		}
		const footerStats = [
			this.state.phase,
			cycleLabel,
			`elapsed ${formatElapsed(this.state)}`,
			this.scrollOffset > 0
				? `scroll ${this.scrollOffset}/${maxScrollOffset}`
				: "tail",
			footerResultLine
				? trimVisualLine(
						footerResultLine,
						Math.max(24, Math.floor(contentWidth / 3)),
					)
				: undefined,
		]
			.filter((value): value is string => Boolean(value))
			.join("  ·  ");
		const taskLine = trimVisualLine(
			this.state.task,
			Math.max(24, contentWidth - 18),
		);
		const scrollHint =
			this.scrollOffset > 0
				? `${this.scrollKeyHint} scroll · tail paused`
				: `${this.scrollKeyHint} scroll`;
		const semanticPreview =
			this.state.semanticPreview ?? createCrucibleSemanticPreview(this.state);
		const semanticPreviewLines = semanticPreview
			? new CrucibleSemanticPreviewComponent(semanticPreview, this.theme)
					.render(contentWidth)
					.map((line) => ` ${line}`)
			: [];

		return [
			border,
			` ${this.theme.fg("accent", this.theme.bold("Crucible"))} ${this.theme.fg(statusColor, this.theme.bold(`[${statusLabel}]`))} ${this.theme.fg("muted", taskLine)}`,
			` ${this.theme.fg("dim", `${sandboxLabel}  ·  ${cycleLabel}`)}`,
			` ${this.theme.fg("text", this.theme.bold("terminal"))} ${this.theme.fg("dim", `· ${streamLegend}`)}`,
			subtleBorder,
			` ${this.theme.fg("dim", commandLabel)}`,
			...(semanticPreviewLines.length > 0
				? [...semanticPreviewLines, ` ${subtleBorder}`]
				: []),
			...createViewportLines(
				this.theme,
				{
					...this.state,
					lines: sourceLines.slice(
						Math.max(
							0,
							sourceLines.length - viewportHeight - this.scrollOffset,
						),
						sourceLines.length - this.scrollOffset || undefined,
					),
				},
				viewportHeight,
				contentWidth,
			).map((line) => ` ${line}`),
			subtleBorder,
			` ${this.theme.fg("muted", trimVisualLine(footerStats, contentWidth))}`,
			` ${this.theme.fg("dim", trimVisualLine(scrollHint, contentWidth))}`,
			border,
		];
	}
}
