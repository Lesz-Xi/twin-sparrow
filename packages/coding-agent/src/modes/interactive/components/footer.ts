import { type Component, truncateToWidth } from "@twin-sparrow/tui";
import type { AgentSession } from "../../../core/agent-session.js";
import {
	formatAutonomyPostureSignal,
	normalizeAutonomyPosture,
} from "../../../core/autonomy-posture.js";
import type { FocusMode } from "../../../core/focus-mode-context.js";
import type { ReadonlyFooterDataProvider } from "../../../core/footer-data-provider.js";
import { theme } from "../theme/theme.js";
import {
	DEFAULT_TRANSCRIPT_FOCUS_MODE,
	footerSignalSeparator,
	getTranscriptFocusMode,
	MESSAGE_RHYTHM,
} from "./message-rhythm.js";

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
	const homeRelative = home && cwd.startsWith(home) ? `~${cwd.slice(home.length)}` : cwd;
	const documentsPrefix = "~/Documents/";
	if (homeRelative.startsWith(documentsPrefix)) {
		const projectName = homeRelative.slice(documentsPrefix.length).split("/")[0];
		return projectName ? `~/${projectName}` : homeRelative;
	}
	return homeRelative;
}

function shouldShowSidecarContext(display: string): boolean {
	const normalized = display.toLowerCase();
	return normalized.includes("transcript") || normalized.includes("unavailable") || normalized.includes("loading");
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

const FOCUS_MODE_ICONS: Readonly<Record<FocusMode, string>> = {
	ship: "▸",
	reading: "◫",
	curious: "✧",
	review: "◈",
	craft: "✦",
};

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

function formatFocusSignal(mode: FocusMode): string {
	return `${FOCUS_MODE_ICONS[mode]} ${mode}`;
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
 * Footer component that shows pwd, token stats, and context usage.
 * Computes token/context stats from session, gets git branch and extension statuses from provider.
 */
export class FooterComponent implements Component {
	private autonomyPosture = "auto";

	constructor(
		private session: AgentSession,
		private footerData: ReadonlyFooterDataProvider,
	) {}

	setSession(session: AgentSession): void {
		this.session = session;
	}

	setAutonomyPosture(posture: string): void {
		this.autonomyPosture = posture;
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

		// Calculate context usage from session (handles compaction correctly).
		// After compaction, tokens are unknown until the next LLM response.
		const contextUsage = this.session.getContextUsage();
		const contextPercentValue = contextUsage?.percent ?? 0;
		const contextPercent = contextUsage?.percent !== null ? contextPercentValue.toFixed(1) : "?";

		const signalParts = [theme.fg("muted", formatCockpitPath(this.session.sessionManager.getCwd()))];

		const branch = this.footerData.getGitBranch();
		if (branch) {
			signalParts.push(theme.fg("muted", branch));
		}

		const sessionName = this.session.sessionManager.getSessionName();
		if (sessionName) {
			signalParts.push(theme.fg("muted", sessionName));
		}

		let contextSignal: string;
		if (contextPercent === "?") {
			contextSignal = formatContextSignal("? ctx");
		} else {
			contextSignal = formatContextSignal(`${Math.round(contextPercentValue)}% ctx`);
		}
		if (contextPercentValue > 90) {
			signalParts.push(theme.fg("error", contextSignal));
		} else if (contextPercentValue > 70) {
			signalParts.push(theme.fg("warning", contextSignal));
		} else {
			signalParts.push(theme.fg("muted", contextSignal));
		}

		const modelName = state.model?.id || "no-model";
		signalParts.push(theme.fg("muted", formatModelSignal(modelName)));
		if (state.model?.reasoning) {
			const thinkingLevel = state.thinkingLevel || "off";
			if (thinkingLevel !== "off") {
				signalParts.push(theme.fg("muted", formatThinkingSignal(thinkingLevel)));
			}
		}

		const focusMode = getTranscriptFocusMode();
		if (focusMode !== DEFAULT_TRANSCRIPT_FOCUS_MODE) {
			signalParts.push(theme.fg("muted", formatFocusSignal(focusMode)));
		}

		const autonomySignal = formatAutonomyPostureSignal(
			normalizeAutonomyPosture(this.autonomyPosture),
		);
		if (autonomySignal) {
			signalParts.push(theme.fg("muted", autonomySignal));
		}

		const sidecarContext = this.footerData.getSidecarContextDisplay();
		if (sidecarContext && shouldShowSidecarContext(sidecarContext)) {
			signalParts.push(theme.fg("muted", sidecarContext.replace(/^Sidecar:\s*/i, "sidecar: ")));
		}

		const extensionStatuses = this.footerData.getExtensionStatuses();
		if (extensionStatuses.size > 0) {
			const sortedStatuses = Array.from(extensionStatuses.entries())
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([, text]) => formatExtensionStatusSignal(text));
			signalParts.push(theme.fg("muted", sortedStatuses.join(MESSAGE_RHYTHM.footer.extensionStatusSeparator)));
		}

		const separator = theme.fg("dim", footerSignalSeparator());
		const signalLine = signalParts.filter(Boolean).join(separator);
		return [truncateToWidth(signalLine, width, theme.fg("muted", MESSAGE_RHYTHM.footer.truncationMarker))];
	}
}
