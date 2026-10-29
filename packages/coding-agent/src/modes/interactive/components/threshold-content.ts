/**
 * Quotes for the start screen, from people Chief is drawn to. Each one keeps
 * its author: a line on the threshold is attributed, never anonymous.
 */
export interface ThresholdQuote {
	readonly text: string;
	readonly author: string;
}

export const THRESHOLD_QUOTES: readonly ThresholdQuote[] = [
	{ text: "Good explanations are hard to vary.", author: "David Deutsch" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** One quote per local day, so reopening the TUI keeps the same line. */
export function quoteForDay(
	date: Date,
	quotes: readonly ThresholdQuote[] = THRESHOLD_QUOTES,
): ThresholdQuote {
	const localDay = Math.floor(
		(date.getTime() - date.getTimezoneOffset() * 60 * 1000) / DAY_MS,
	);
	const index = ((localDay % quotes.length) + quotes.length) % quotes.length;
	const quote = quotes[index];
	if (!quote) throw new Error("THRESHOLD_QUOTES must not be empty");
	return quote;
}

export function greetingForHour(hour: number): string {
	if (hour >= 5 && hour < 12) return "Good morning";
	if (hour >= 12 && hour < 18) return "Good afternoon";
	return "Good evening";
}

/** A past session offered on the start screen. Built only from the session store. */
export interface RecentArc {
	readonly title: string;
	readonly modified: Date;
	/** The session file to resume; an arc without one is shown, not offered. */
	readonly path?: string;
}

/** Compact age: "now", "7m", "3h", "2d". Future timestamps read as "now". */
export function formatArcAge(modified: Date, now: Date): string {
	const minutes = Math.floor((now.getTime() - modified.getTime()) / 60000);
	if (!Number.isFinite(minutes) || minutes < 1) return "now";
	if (minutes < 60) return `${minutes}m`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h`;
	return `${Math.floor(hours / 24)}d`;
}
