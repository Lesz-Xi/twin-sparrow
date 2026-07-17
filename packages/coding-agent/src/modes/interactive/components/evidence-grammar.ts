/**
 * Evidence ledger grammar — one quiet dialect for consequence chrome.
 *
 * Used by Plan Aperture Phase TODO, compact ops summaries, and related instruments.
 * Not for free companion prose (monograph register stays free).
 */

import { theme } from "../theme/theme.js";

export type EvidenceKind =
	| "fact"
	| "action"
	| "open"
	| "done"
	| "blocked"
	| "verify"
	| "infer"
	| "stale";

const MARKS: Readonly<Record<EvidenceKind, string>> = {
	fact: "·",
	action: "›",
	open: "[ ]",
	done: "[x]",
	blocked: "◈",
	verify: "✓",
	infer: "~",
	stale: "↻",
};

export function formatEvidenceMark(kind: EvidenceKind): string {
	return MARKS[kind];
}

/**
 * Single instrument line: mark + label + optional detail.
 * Styling is quiet (dim/muted); caller may recolor for "current".
 */
export function formatEvidenceLine(
	kind: EvidenceKind,
	label: string,
	detail?: string,
): string {
	const mark = formatEvidenceMark(kind);
	const body = detail?.trim()
		? `${label.trim()}  ${detail.trim()}`
		: label.trim();
	const plain = `${mark} ${body}`.trim();
	if (kind === "blocked") {
		return theme.fg("warning", plain);
	}
	if (kind === "verify" || kind === "done") {
		return theme.fg("dim", plain);
	}
	if (kind === "infer") {
		return theme.fg("dim", plain);
	}
	if (kind === "stale") {
		// Quieter than "blocked": nothing failed, evidence just aged out.
		return theme.fg("dim", plain);
	}
	return theme.fg("muted", plain);
}

/** Map tool-trace sections onto evidence kinds for compact summaries. */
export function evidenceKindForToolSection(
	section: "inspect" | "modify" | "verify" | "execute",
): EvidenceKind {
	switch (section) {
		case "inspect":
			return "fact";
		case "modify":
			return "action";
		case "verify":
			return "verify";
		case "execute":
			return "action";
	}
}

/**
 * Compact ops summary like: `✓ verify · 2  › modify · 1`
 * Returns undefined when nothing to show (absence).
 */
export function formatOpsEvidenceSummary(
	counts: Partial<Record<"inspect" | "modify" | "verify" | "execute", number>>,
): string | undefined {
	const order = ["verify", "modify", "execute", "inspect"] as const;
	const parts: string[] = [];
	for (const section of order) {
		const n = counts[section] ?? 0;
		if (n <= 0) continue;
		const kind = evidenceKindForToolSection(section);
		parts.push(
			`${theme.fg("dim", formatEvidenceMark(kind))} ${theme.fg("muted", section)} ${theme.fg("text", String(n))}`,
		);
	}
	if (parts.length === 0) return undefined;
	return parts.join(theme.fg("dim", "  ·  "));
}
