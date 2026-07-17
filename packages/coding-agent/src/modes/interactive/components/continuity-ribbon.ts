/**
 * Continuity ribbon — one orientation line for the sovereign instrument.
 *
 *   [pole] · [arc] · [posture] · [liveness] · [next]
 *
 * Lives in the footer left cluster. Transcript companion labels stay per-turn
 * but must match the stamped pole (session routing + lock).
 */

import {
	type AutonomyPosture,
	autonomyPostureGlyph,
	DEFAULT_AUTONOMY_POSTURE,
	normalizeAutonomyPosture,
} from "../../../core/autonomy-posture.js";
import {
	DEFAULT_FOCUS_MODE,
	type FocusMode,
} from "../../../core/focus-mode-context.js";
import { theme } from "../theme/theme.js";
import { formatEvidenceLine } from "./evidence-grammar.js";
import { footerSignalSeparator } from "./message-rhythm.js";

export type ContinuityPole = "solaris" | "atoman" | "blended" | "none";
export type ContinuityLiveness = "idle" | "working" | "plan" | "error";

export type ContinuitySnapshot = {
	pole: ContinuityPole;
	/** Optional short task/goal label (omit in v1 if noisy) */
	arc?: string;
	posture: AutonomyPosture;
	/** Only shown when non-default focus */
	focus?: FocusMode;
	liveness: ContinuityLiveness;
	/** ≤ ~40 chars when present */
	nextHint?: string;
	/**
	 * Current code artifact's derived gate state. Only "blocked"/"stale" render
	 * — "locked" (the normal mid-edit resting state, before anything has
	 * re-evaluated it) and "ready" stay silent, so this slot can never be
	 * misread as a "verified" badge for mere absence of evidence
	 * (reviewable-artifact-contract.md invariants 6/7/9).
	 */
	artifactGate?: { readonly state: "locked" | "ready" | "blocked" | "stale" };
};

const POLE_GLYPH: Readonly<
	Record<Exclude<ContinuityPole, "none" | "blended">, string>
> = {
	solaris: "◌",
	atoman: "›",
};

const MAX_NEXT_HINT = 40;
const MAX_ARC = 24;

export function emptyContinuitySnapshot(
	partial?: Partial<ContinuitySnapshot>,
): ContinuitySnapshot {
	return {
		pole: "none",
		posture: DEFAULT_AUTONOMY_POSTURE,
		liveness: "idle",
		...partial,
	};
}

function truncateQuiet(text: string, max: number): string {
	const t = text.replace(/\s+/g, " ").trim();
	if (t.length <= max) return t;
	return `${t.slice(0, Math.max(1, max - 1))}…`;
}

function formatPoleSlot(pole: ContinuityPole): string | undefined {
	if (pole === "none" || pole === "blended") {
		return undefined;
	}
	const glyph = POLE_GLYPH[pole];
	const name = pole === "solaris" ? "Solaris" : "Atoman";
	return `${theme.fg("dim", glyph)} ${theme.fg("muted", name)}`;
}

function formatPostureSlot(posture: AutonomyPosture): string | undefined {
	const normalized = normalizeAutonomyPosture(posture);
	// Quiet default/auto: show glyph+label only when not the quiet execution default
	if (normalized === "default") {
		return undefined;
	}
	const glyph = autonomyPostureGlyph(normalized);
	if (!glyph) {
		return theme.fg("muted", normalized);
	}
	return theme.fg("muted", `${glyph} ${normalized}`);
}

function formatFocusSlot(focus: FocusMode | undefined): string | undefined {
	if (!focus || focus === DEFAULT_FOCUS_MODE) {
		return undefined;
	}
	return theme.fg("muted", focus);
}

function formatLivenessSlot(liveness: ContinuityLiveness): string | undefined {
	// Idle and ordinary work are already expressed by the transcript/operation
	// trail. Keep only exceptional liveness states in the footer.
	if (liveness === "idle" || liveness === "working") {
		return undefined;
	}
	if (liveness === "error") {
		return theme.fg("error", "error");
	}
	return theme.fg("muted", "plan");
}

function formatArtifactGateSlot(
	gate: ContinuitySnapshot["artifactGate"],
): string | undefined {
	if (gate?.state === "blocked") return formatEvidenceLine("blocked", "blocked");
	if (gate?.state === "stale") return formatEvidenceLine("stale", "stale");
	return undefined;
}

function formatArcSlot(arc: string | undefined): string | undefined {
	if (!arc?.trim()) return undefined;
	return theme.fg("dim", truncateQuiet(arc, MAX_ARC));
}

function formatNextSlot(nextHint: string | undefined): string | undefined {
	if (!nextHint?.trim()) return undefined;
	return theme.fg("dim", truncateQuiet(nextHint, MAX_NEXT_HINT));
}

/**
 * Build the continuity ribbon string for a given terminal width.
 * Drops low-priority slots when narrow: next → arc → focus → posture.
 */
export function formatContinuityRibbon(
	snapshot: ContinuitySnapshot,
	width: number,
): string {
	const slots: Array<{ id: string; priority: number; text: string }> = [];

	const pole = formatPoleSlot(snapshot.pole);
	if (pole) slots.push({ id: "pole", priority: 0, text: pole });

	const liveness = formatLivenessSlot(snapshot.liveness);
	if (liveness) slots.push({ id: "liveness", priority: 1, text: liveness });

	const artifactGate = formatArtifactGateSlot(snapshot.artifactGate);
	if (artifactGate) {
		slots.push({ id: "artifactGate", priority: 2, text: artifactGate });
	}

	const posture = formatPostureSlot(snapshot.posture);
	if (posture) slots.push({ id: "posture", priority: 3, text: posture });

	const focus = formatFocusSlot(snapshot.focus);
	if (focus) slots.push({ id: "focus", priority: 4, text: focus });

	const arc = formatArcSlot(snapshot.arc);
	if (arc) slots.push({ id: "arc", priority: 5, text: arc });

	const next = formatNextSlot(snapshot.nextHint);
	if (next) slots.push({ id: "next", priority: 6, text: next });

	if (slots.length === 0) {
		return "";
	}

	const sep = theme.fg("dim", footerSignalSeparator());
	// Drop lowest-priority until it fits (or one slot left)
	let active = [...slots].sort((a, b) => a.priority - b.priority);
	// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI strip
	const visibleWidth = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "").length;

	while (active.length > 1) {
		const line = active.map((s) => s.text).join(sep);
		if (visibleWidth(line) <= Math.max(8, width)) {
			return line;
		}
		// Drop highest priority number (least important)
		active = active.slice(0, -1);
	}

	return active[0]?.text ?? "";
}
