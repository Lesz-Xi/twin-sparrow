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
