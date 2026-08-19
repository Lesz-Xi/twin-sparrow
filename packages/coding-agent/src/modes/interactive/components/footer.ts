import { type Component, truncateToWidth } from "@twin-sparrow/tui";
import type { AgentSession } from "../../../core/agent-session.js";
import { normalizeAutonomyPosture } from "../../../core/autonomy-posture.js";
import { getContextPressureLevel } from "../../../core/context-pressure.js";
import type { FocusMode } from "../../../core/focus-mode-context.js";
import type { ReadonlyFooterDataProvider } from "../../../core/footer-data-provider.js";
import { theme } from "../theme/theme.js";
import {
	type ContinuitySnapshot,
	emptyContinuitySnapshot,
	formatContinuityRibbon,
} from "./continuity-ribbon.js";
import { footerSignalSeparator, MESSAGE_RHYTHM } from "./message-rhythm.js";

/**
 * Sanitize text for display in a single-line status.
 * Removes newlines, tabs, carriage returns, and other control characters.
 */
function sanitizeStatusText(text: string): string {
	// Replace newlines, tabs, carriage returns with space, then collapse multiple spaces
	return text
		.replace(/[\r\n\t]/g, " ")
		.replace(/ +/g, " ")
		.trim();
}

function formatCockpitPath(cwd: string): string {
	const home = process.env.HOME || process.env.USERPROFILE;
	const homeRelative =
		home && cwd.startsWith(home) ? `~${cwd.slice(home.length)}` : cwd;
	const documentsPrefix = "~/Documents/";
	if (homeRelative.startsWith(documentsPrefix)) {
		const projectName = homeRelative
			.slice(documentsPrefix.length)
			.split("/")[0];
		return projectName ? `~/${projectName}` : homeRelative;
	}
	return homeRelative;
}

function shouldShowSidecarContext(display: string): boolean {
	const normalized = display.toLowerCase();
	return (
		normalized.includes("transcript") ||
		normalized.includes("unavailable") ||
		normalized.includes("loading")
	);
}

const FOOTER_SIGNAL_ICONS = {
	context: "◌",
	model: "◇",
	thinkingLow: "▽",
	thinkingMedium: "△",
	thinkingHigh: "▲",
	thinking: "◇",
	mcp: "⧉",
} as const;

function formatContextSignal(value: string): string {
	return `${FOOTER_SIGNAL_ICONS.context} ${value}`;
}

function formatModelSignal(modelName: string): string {
	return `${FOOTER_SIGNAL_ICONS.model} ${modelName}`;
}

function formatThinkingSignal(level: string): string {
	const icon =
		level === "low"
			? FOOTER_SIGNAL_ICONS.thinkingLow
			: level === "medium"
				? FOOTER_SIGNAL_ICONS.thinkingMedium
				: level === "high"
					? FOOTER_SIGNAL_ICONS.thinkingHigh
					: FOOTER_SIGNAL_ICONS.thinking;
	return `${icon} ${level}`;
}

function formatExtensionStatusSignal(status: string): string {
	const sanitized = sanitizeStatusText(status);
	const mcpMatch = /^MCP:\s*(.+)$/i.exec(sanitized);
	if (mcpMatch) {
		return `${FOOTER_SIGNAL_ICONS.mcp} ${mcpMatch[1] ?? ""}`.trim();
	}
	return sanitized;
}

/**
 * Footer: continuity ribbon (orientation) + secondary instruments (path/ctx/model/mcp).
 * Focus + autonomy are owned by the ribbon — not duplicated as separate tokens.
 */
export class FooterComponent implements Component {
	private autonomyPosture = "auto";
	private continuity: ContinuitySnapshot = emptyContinuitySnapshot();

	constructor(
		private session: AgentSession,
		private footerData: ReadonlyFooterDataProvider,
	) {}

	setSession(session: AgentSession): void {
		this.session = session;
	}

	setAutonomyPosture(posture: string): void {
		this.autonomyPosture = posture;
		this.continuity = {
			...this.continuity,
			posture: normalizeAutonomyPosture(posture),
		};
	}

	/** Full orientation snapshot for the continuity ribbon (left cluster). */
	setContinuity(snapshot: ContinuitySnapshot): void {
		this.continuity = {
			...snapshot,
			posture: normalizeAutonomyPosture(
				snapshot.posture ?? this.autonomyPosture,
			),
		};
		this.autonomyPosture = this.continuity.posture;
	}

	setAutoCompactEnabled(enabled: boolean): void {
		void enabled;
	}

	/**
	 * No-op: git branch caching now handled by provider.
	 * Kept for compatibility with existing call sites in interactive-mode.
	 */
	invalidate(): void {
		// No-op: git branch is cached/invalidated by provider
	}

	/**
	 * Clean up resources.
	 * Git watcher cleanup now handled by provider.
	 */
	dispose(): void {
		// Git watcher cleanup handled by provider
	}

	render(width: number): string[] {
		const state = this.session.state;
		const separator = theme.fg("dim", footerSignalSeparator());

		// ── Left cluster: continuity ribbon (orientation) ──
		const ribbonBudget = Math.max(12, Math.floor(width * 0.42));
		const ribbon = formatContinuityRibbon(this.continuity, ribbonBudget);

		// ── Right / secondary instruments ──
		const contextUsage = this.session.getContextUsage();
		const contextPercentValue = contextUsage?.percent ?? 0;
		const contextPercent =
			contextUsage?.percent !== null ? contextPercentValue.toFixed(1) : "?";

		const secondary: string[] = [
			theme.fg(
				"muted",
				formatCockpitPath(this.session.sessionManager.getCwd()),
			),
		];

		const branch = this.footerData.getGitBranch();
		if (branch) {
			secondary.push(theme.fg("muted", branch));
		}

		const sessionName = this.session.sessionManager.getSessionName();
		if (sessionName) {
			secondary.push(theme.fg("muted", sessionName));
		}

		let contextSignal: string;
		if (contextPercent === "?") {
			contextSignal = formatContextSignal("? ctx");
		} else {
			contextSignal = formatContextSignal(
				`${Math.round(contextPercentValue)}% ctx`,
			);
		}
		const contextPressure = getContextPressureLevel(contextPercentValue);
		if (contextPressure === "critical") {
			secondary.push(theme.fg("error", contextSignal));
		} else if (contextPressure === "warning") {
			secondary.push(theme.fg("warning", contextSignal));
		} else {
			secondary.push(theme.fg("muted", contextSignal));
		}

		const modelName = state.model?.id || "no-model";
		secondary.push(theme.fg("muted", formatModelSignal(modelName)));
		if (state.model?.reasoning) {
			const thinkingLevel = state.thinkingLevel || "off";
			if (thinkingLevel !== "off") {
				secondary.push(theme.fg("muted", formatThinkingSignal(thinkingLevel)));
			}
		}

		// Focus + autonomy collapsed into continuity ribbon (Absence A1 / Workstream 1)

		const sidecarContext = this.footerData.getSidecarContextDisplay();
		if (sidecarContext && shouldShowSidecarContext(sidecarContext)) {
			secondary.push(
				theme.fg("muted", sidecarContext.replace(/^Sidecar:\s*/i, "sidecar: ")),
			);
		}

		const extensionStatuses = this.footerData.getExtensionStatuses();
		if (extensionStatuses.size > 0) {
			const sortedStatuses = Array.from(extensionStatuses.entries())
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([, text]) => formatExtensionStatusSignal(text));
			secondary.push(
				theme.fg(
					"muted",
					sortedStatuses.join(MESSAGE_RHYTHM.footer.extensionStatusSeparator),
				),
			);
		}

		const secondaryLine = secondary.filter(Boolean).join(separator);
		const parts = [ribbon, secondaryLine].filter((p) => p && p.length > 0);
		const signalLine = parts.join(separator);
		return [
			truncateToWidth(
				signalLine,
				width,
				theme.fg("muted", MESSAGE_RHYTHM.footer.truncationMarker),
			),
		];
	}
}

// Keep FocusMode import used if needed by callers via setContinuity focus field
export type { FocusMode };
