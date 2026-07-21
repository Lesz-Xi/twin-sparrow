/**
 * Absence Law — silence as material for Twin-Sparrow TUI.
 *
 * Product soul: a sovereign cognitive instrument where Chief’s thought stays primary.
 * If a chrome slot is not load-bearing, it does not appear.
 *
 * Checklist (A1–A10):
 * A1 No orientation toast — Continuity ribbon owns pole/posture/liveness
 * A2 Working only when streaming/tools live
 * A3 No empty chrome (companion strip, ops header, phase block)
 * A4 Mascot room-tone (emit-once, soft resize) — packages/tui + sovereign-mascot
 * A5 One breath after delivery (assistant trailingRows)
 * A6 No mid-stream companion flip — assistant-message lock
 * A7 No meta companion lecture — persona/SOUL/APPEND
 * A8 Force render is rare (allowed reasons only)
 * A9 Plan close leaves intentional marker only
 * A10 Quiet idle: mascot + content + prompt + thin footer
 */

import type { TUI } from "@twin-sparrow/tui";

export const ABSENCE = {
	/** A1 — orientation changes must not dump chat status lines */
	allowOrientationToast: false,
	/** A2 */
	workingOnlyWhenLive: true,
	/** A5 */
	assistantTrailingRows: 1,
	/** A2 / A5 — no extra spacer before Working */
	workingExtraSpacerRows: 0,
	/** A8 — only these reasons may hard-clear the terminal surface */
	forceRenderReasons: [
		"exclusive-overlay-close",
		"terminal-resize-settle",
		"theme-or-surface-rebuild",
		"session-rebuild",
	] as const,
} as const;

export type ForceRenderReason = (typeof ABSENCE.forceRenderReasons)[number];

/** Soft differential update — never full-clears; safe for ribbon/footer/posture. */
export function requestSoftUiRender(ui: TUI): void {
	ui.requestRender();
}

/**
 * Hard clear+repaint. Only for exclusive overlay restore, resize settle,
 * or full surface rebuilds — never orientation or footer tweaks.
 */
export function requestHardUiRender(ui: TUI, reason: ForceRenderReason): void {
	void reason; // kept for call-site auditability / future tracing
	ui.requestRender(true);
}

/** True when a chat status line would violate A1 (orientation theater). */
export function isOrientationStatusMessage(message: string): boolean {
	const m = message.trim().toLowerCase();
	if (!m) return true;
	if (m.startsWith("posture:")) return true;
	if (m.startsWith("focus:")) return true;
	if (/^transcript focus\b/.test(m)) return true;
	if (/\bfocus mode\b/.test(m)) return true;
	// formatTranscriptFocusModeStatus style
	if (/^(ship|reading|curious|review|craft)\b/.test(m) && m.includes("focus"))
		return true;
	return false;
}
