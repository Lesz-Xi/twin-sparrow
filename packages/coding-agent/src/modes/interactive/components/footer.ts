import {
	type Component,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import type { AgentSession } from "../../../core/agent-session.js";
import { normalizeAutonomyPosture } from "../../../core/autonomy-posture.js";
import { getContextPressureLevel } from "../../../core/context-pressure.js";
import type { FocusMode } from "../../../core/focus-mode-context.js";
import type { ReadonlyFooterDataProvider } from "../../../core/footer-data-provider.js";
import { theme } from "../theme/theme.js";
import { cardBottomBorder, cardGeometry, cardRail } from "./composer-card.js";
import {
	type ContinuitySnapshot,
	emptyContinuitySnapshot,
} from "./continuity-ribbon.js";

/** A runtime line, not a second session panel. Metadata remains in /session. */
export class FooterComponent implements Component {
	private continuity: ContinuitySnapshot = emptyContinuitySnapshot();
	private composerSurface = false;
	setComposerSurface(enabled: boolean): void {
		this.composerSurface = enabled;
	}

	constructor(
		private session: AgentSession,
		_footerData: ReadonlyFooterDataProvider,
	) {}

	setSession(session: AgentSession): void {
		this.session = session;
	}

	setAutonomyPosture(posture: string): void {
		this.continuity = {
			...this.continuity,
			posture: normalizeAutonomyPosture(posture),
		};
	}

	setContinuity(snapshot: ContinuitySnapshot): void {
		this.continuity = { ...snapshot };
	}

	setAutoCompactEnabled(_enabled: boolean): void {}
	invalidate(): void {}
	dispose(): void {}

	render(width: number): string[] {
		const geometry = this.composerSurface ? cardGeometry(width) : undefined;
		if (geometry) {
			// Bottom half of the centered composer card: rails + rounded base.
			const contentWidth = Math.max(1, geometry.cardWidth - 2);
			const leftPad = " ".repeat(geometry.left);
			return [
				...this.renderSignals(contentWidth).map(
					(line) => leftPad + cardRail(line, geometry.cardWidth),
				),
				leftPad + cardBottomBorder(geometry.cardWidth),
			];
		}
		const inset = this.composerSurface && width >= 4 ? 1 : 0;
		const contentWidth = Math.max(0, width - inset * 2);
		const lines = this.renderSignals(contentWidth);
		if (!this.composerSurface) return lines;
		const pad = " ".repeat(inset);
		return lines.map((line) =>
			theme.bg(
				"editorSurfaceBg",
				pad +
					line +
					" ".repeat(Math.max(0, contentWidth - visibleWidth(line))) +
					pad,
			),
		);
	}

	private renderSignals(width: number): string[] {
		const columns = Math.max(0, Math.floor(width));
		if (columns === 0) return [""];
		// Never infer a global block from one artifact's gate. Its actionable
		// reason remains on the existing review surface; enforcement is untouched.
		const state = this.continuity.liveness;
		const operational =
			state === "error"
				? theme.fg("error", "error")
				: theme.fg(
						"muted",
						this.session.isCompacting
							? "compacting"
							: this.session.isStreaming
								? "working"
								: state === "plan"
									? "review"
									: state === "working"
										? "working"
										: "ready",
					);
		const attention = [
			operational,
			theme.fg("muted", normalizeAutonomyPosture(this.continuity.posture)),
		];
		if (this.continuity.artifactGate?.state === "stale") {
			attention.push(theme.fg("warning", "stale"));
		}
		const percent = this.session.getContextUsage()?.percent;
		if (typeof percent === "number" && Number.isFinite(percent)) {
			const pressure = getContextPressureLevel(percent);
			attention.push(
				theme.fg(
					pressure === "critical"
						? "error"
						: pressure === "warning"
							? "warning"
							: "muted",
					`${Math.round(percent)}% ctx`,
				),
			);
		} else {
			// Unknown usage is not a measured zero.
			attention.push(theme.fg("muted", "? ctx"));
		}
		const separator = theme.fg("muted", " · ");
		const fullAttention = attention.join(separator);
		// Tight spacing preserves the mode and percentage before identity yields
		// on narrow terminals (notably the longer always-approve posture).
		const attentionLine =
			visibleWidth(fullAttention) <= columns
				? fullAttention
				: attention.join(" ");
		const left = truncateToWidth(attentionLine, columns, "…");
		const { model, thinkingLevel } = this.session.state;
		// A level is configuration, not a claim that thinking is happening now.
		const modelLabel = model?.id || "no-model";
		const level = model?.reasoning ? thinkingLevel || "off" : undefined;
		const clean = (text: string): string => text.replace(/[\r\n\t]/g, " ");
		const identity = `${clean(modelLabel)}${level ? ` · ${clean(level)}` : ""}`;
		const remaining = columns - visibleWidth(left) - 2;
		// Keep operational/attention state ahead of model identity at narrow widths.
		if (remaining < 8) return [left];
		const right = truncateToWidth(theme.fg("muted", identity), remaining, "…");
		return [
			`${left}${" ".repeat(columns - visibleWidth(left) - visibleWidth(right))}${right}`,
		];
	}
}

export type { FocusMode };
