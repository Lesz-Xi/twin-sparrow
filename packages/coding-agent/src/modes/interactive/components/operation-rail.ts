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

const DESIGN_POLISH_CONTRACT_STRONG_PATTERNS: readonly string[] = [
	"04-twin-sparrow-tui-handoff-prompt.md",
	"high-production template polish",
];

const DESIGN_POLISH_CONTRACT_SUPPORTING_PATTERNS: readonly string[] = [
	"xi-frontend-design-pro",
	"product-design/skill.md",
	"standalone html",
];

const REDUCED_MOTION_PATTERNS: readonly string[] = [
	"reduced-motion",
	"reduced motion",
	"prefers-reduced",
];

interface DesignPolishProofState {
	readonly voiceStatus: string;
	readonly consoleStatus: string;
	readonly screenshotStatus: string;
	readonly mobileStatus: string;
	readonly reducedMotionStatus: string;
	readonly standaloneStatus: string;
}

interface DesignPolishContractState extends DesignPolishProofState {
	readonly artifactStatus: string;
}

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
			? this.renderExpanded(
					contentWidth,
					snapshot.items,
					snapshot.counts,
					running,
					queued,
					completed,
				)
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
		items: readonly OperationDockItem[],
		counts: Readonly<Record<OperationDockItem["section"], number>>,
		running: readonly OperationDockItem[],
		queued: readonly OperationDockItem[],
		completed: readonly OperationDockItem[],
	): string[] {
		if (this.shouldRenderDesignPolishContract(items)) {
			return this.renderDesignPolishContract(width, items, counts);
		}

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

	private shouldRenderDesignPolishContract(
		items: readonly OperationDockItem[],
	): boolean {
		const haystack = items
			.map((item) => this.operationSearchText(item))
			.join("\n");
		if (
			DESIGN_POLISH_CONTRACT_STRONG_PATTERNS.some((pattern) =>
				haystack.includes(pattern),
			)
		) {
			return true;
		}
		const supportingHits = DESIGN_POLISH_CONTRACT_SUPPORTING_PATTERNS.filter(
			(pattern) => haystack.includes(pattern),
		);
		return supportingHits.length >= 2;
	}

	private renderDesignPolishContract(
		width: number,
		items: readonly OperationDockItem[],
		counts: Readonly<Record<OperationDockItem["section"], number>>,
	): string[] {
		const state = this.deriveDesignPolishContractState(items);
		const lines: string[] = [];
		const glyph = theme.bold(theme.fg("iconAccent", "⬡"));
		const header = `${glyph}  ${theme.fg("muted", "operations contract")}`;
		const status = theme.fg("muted", `status ${state.artifactStatus}`);
		lines.push(
			`  ${this.padRight(header, width - 2 - visibleWidth(status))}${status}`,
		);
		lines.push(
			`  ${theme.fg("borderMuted", "─".repeat(Math.max(8, width - 2)))}`,
		);
		lines.push(
			this.contractRow(width, "operation", "high-production template polish"),
		);
		lines.push(
			this.contractRow(
				width,
				"gate",
				"direction unset · scroll unset · instrument unset",
			),
		);
		lines.push(
			this.contractRow(width, "spines", "value missing · behavior missing"),
		);
		lines.push(
			this.contractRow(
				width,
				"budget",
				"gesture ?/1 · handoffs ?/2 · reveals ?/2 · hover unset · colors ?/4 · type ?/2",
			),
		);
		lines.push(
			this.contractRow(
				width,
				"proof",
				`voices ${state.voiceStatus} · console ${state.consoleStatus} · shots ${state.screenshotStatus}`,
			),
		);
		lines.push(
			this.contractRow(
				width,
				"proof+",
				`mobile ${state.mobileStatus} · reduced ${state.reducedMotionStatus} · file:// ${state.standaloneStatus}`,
			),
		);
		lines.push(
			this.contractRow(
				width,
				"artifact",
				`owner single · deliverable standalone html · status ${state.artifactStatus}`,
			),
		);
		lines.push(
			`  ${theme.fg("borderMuted", "─".repeat(Math.max(8, width - 2)))}`,
		);
		const activity =
			this.formatSectionCounts(counts) || "inspect details on rows";
		const hint = theme.fg("dim", HINT_CLOSE);
		const activityText = theme.fg("muted", activity);
		lines.push(
			`     ${this.padRight(activityText, width - visibleWidth(hint) - 5)}${hint}`,
		);
		return lines;
	}

	private deriveDesignPolishContractState(
		items: readonly OperationDockItem[],
	): DesignPolishContractState {
		const proofState: DesignPolishProofState = {
			voiceStatus: this.deriveVoiceProofStatus(items),
			consoleStatus: this.deriveVerificationProbeStatus(
				items,
				(text) => text.includes("console"),
				"clean",
			),
			screenshotStatus: this.deriveVerificationProbeStatus(
				items,
				(text) =>
					text.includes("screenshot") ||
					(["entry", "mid", "end"] as const).every((term) =>
						text.includes(term),
					),
				"captured",
				"entry·mid·end",
			),
			mobileStatus: this.deriveVerificationProbeStatus(
				items,
				(text) => text.includes("mobile") || text.includes("viewport"),
				"pass",
			),
			reducedMotionStatus: this.deriveVerificationProbeStatus(
				items,
				(text) =>
					REDUCED_MOTION_PATTERNS.some((pattern) => text.includes(pattern)),
				"pass",
			),
			standaloneStatus: this.deriveVerificationProbeStatus(
				items,
				(text) =>
					text.includes("file://") ||
					(text.includes("standalone") && text.includes("html")),
				"pass",
			),
		};
		return {
			...proofState,
			artifactStatus: this.deriveArtifactStatus(items, proofState),
		};
	}

	private deriveArtifactStatus(
		items: readonly OperationDockItem[],
		proofState: DesignPolishProofState,
	): string {
		if (items.some((item) => item.status === "error")) {
			return "blocked";
		}
		if (items.some((item) => item.status === "running")) {
			return items.some((item) => item.section === "verify")
				? "verifying"
				: "building";
		}
		if (items.some((item) => item.status === "queued")) {
			return "queued";
		}
		if (this.isDesignPolishProofComplete(proofState)) {
			return "verified";
		}
		const hasModify = items.some((item) => item.section === "modify");
		if (hasModify) {
			return "built · proof open";
		}
		const hasVerification = items.some(
			(item) => item.section === "verify" && item.status === "done",
		);
		if (hasVerification) {
			return "proof open";
		}
		return "planning";
	}

	private deriveVoiceProofStatus(items: readonly OperationDockItem[]): string {
		const matchingItems = items.filter((item) => {
			const text = this.operationSearchText(item);
			return (
				text.includes("fabricated") ||
				text.includes("fake") ||
				text.includes("testimonial") ||
				text.includes("proof theater")
			);
		});
		if (matchingItems.some((item) => item.status === "error")) {
			return "risk";
		}
		if (
			matchingItems.some((item) => {
				const text = this.operationSearchText(item);
				return (
					item.section === "verify" &&
					item.status === "done" &&
					(/\b(no|none|zero)\b.*\bfabricated\b/.test(text) ||
						/\bfabricated\b.*\b(no|none|zero)\b/.test(text))
				);
			})
		) {
			return "none";
		}
		return "unverified";
	}

	private isDesignPolishProofComplete(
		proofState: DesignPolishProofState,
	): boolean {
		return (
			proofState.voiceStatus === "none" &&
			proofState.consoleStatus === "clean" &&
			proofState.screenshotStatus === "captured" &&
			proofState.mobileStatus === "pass" &&
			proofState.reducedMotionStatus === "pass" &&
			proofState.standaloneStatus === "pass"
		);
	}

	private deriveVerificationProbeStatus(
		items: readonly OperationDockItem[],
		matchesProbe: (text: string) => boolean,
		verifiedLabel: string,
		unverifiedLabel = "unverified",
	): string {
		const matchingItems = items.filter((item) =>
			matchesProbe(this.operationSearchText(item)),
		);
		if (matchingItems.some((item) => item.status === "error")) {
			return "failed";
		}
		if (
			matchingItems.some(
				(item) => item.section === "verify" && item.status === "done",
			)
		) {
			return verifiedLabel;
		}
		return unverifiedLabel;
	}

	private formatSectionCounts(
		counts: Readonly<Record<OperationDockItem["section"], number>>,
	): string {
		return (["inspect", "modify", "verify", "execute"] as const)
			.filter((section) => counts[section] > 0)
			.map((section) => `${section} ${counts[section]}`)
			.join(" · ");
	}

	private contractRow(width: number, label: string, value: string): string {
		const rail = theme.fg("railLine", "│");
		const labelText = theme.fg("muted", label.padEnd(9));
		const lead = `  ${rail}  ${labelText} `;
		const valueBudget = Math.max(8, width - visibleWidth(lead));
		return `${lead}${theme.fg("text", truncateToWidth(value, valueBudget))}`;
	}

	private operationSearchText(item: OperationDockItem): string {
		return [item.toolName, item.summary, ...(item.lensPayload?.lines ?? [])]
			.join("\n")
			.toLowerCase();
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
