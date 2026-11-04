import { type FocusMode, isFocusMode } from "./focus-mode-context.js";

/**
 * Next-mode proposals (plan 10, Phase 5). When a mode's work is done and the
 * next kind of work is clear, a reply ends with `<next-mode>MODE</next-mode>`.
 * The tag is never shown: the TUI offers the mode in the footer's focus item,
 * and Chief confirms with Enter; anything else keeps the mode (decision D3).
 */
export const NEXT_MODE_TAG = {
	open: "<next-mode>",
	close: "</next-mode>",
} as const;

const COMPLETE = /<next-mode>\s*([a-z]*)\s*<\/next-mode>/g;

/**
 * A reply's proposed next mode, peeled off: the last complete tag naming a
 * focus mode is the proposal, and every tag leaves the text. While a reply
 * streams, an unfinished tag is held back rather than shown.
 */
export function extractNextMode(text: string): {
	remainder: string;
	nextMode?: FocusMode;
} {
	let nextMode: FocusMode | undefined;
	for (const match of text.matchAll(COMPLETE))
		if (isFocusMode(match[1])) nextMode = match[1];
	let remainder = text.replace(COMPLETE, "");
	const unfinished = remainder.lastIndexOf(NEXT_MODE_TAG.open);
	if (unfinished !== -1) remainder = remainder.slice(0, unfinished);
	remainder = remainder.replace(
		/<n(?:e(?:x(?:t(?:-(?:m(?:o(?:d(?:e)?)?)?)?)?)?)?)?$/,
		"",
	);
	return nextMode ? { remainder, nextMode } : { remainder };
}

/** The reply without its next-mode tags, for surfaces that show plain text. */
export function stripNextModeTags(text: string): string {
	return extractNextMode(text).remainder;
}

export type FocusModeProposalOutcome = "accepted" | "declined" | "superseded";

export interface FocusModeProposalRecord {
	readonly from: FocusMode;
	readonly to: FocusMode;
	readonly outcome: FocusModeProposalOutcome;
}

/**
 * The one pending proposal, and the rule for offering another: only a mode
 * the current mode's doctrine names as next, never the mode itself, and not
 * a mode Chief declined within the last `quietReplies` replies.
 */
export class FocusModeProposals {
	private pendingProposal: { from: FocusMode; to: FocusMode } | undefined;
	private readonly declinedAt = new Map<FocusMode, number>();

	constructor(private readonly quietReplies = 5) {}

	get pending():
		| { readonly from: FocusMode; readonly to: FocusMode }
		| undefined {
		return this.pendingProposal;
	}

	/** Offers `to` after reply number `reply`; false when it is not worth asking. */
	offer(
		from: FocusMode,
		to: FocusMode | undefined,
		next: readonly FocusMode[],
		reply: number,
	): boolean {
		if (!to || to === from || !next.includes(to)) return false;
		const declined = this.declinedAt.get(to);
		if (declined !== undefined && reply - declined < this.quietReplies)
			return false;
		this.pendingProposal = { from, to };
		return true;
	}

	/** Settles the pending proposal, and returns it with its outcome for the record. */
	settle(
		outcome: FocusModeProposalOutcome,
		reply: number,
	): FocusModeProposalRecord | undefined {
		const proposal = this.pendingProposal;
		if (!proposal) return undefined;
		this.pendingProposal = undefined;
		if (outcome === "declined") this.declinedAt.set(proposal.to, reply);
		return { ...proposal, outcome };
	}
}
