/**
 * Quotes for the start screen, from people Chief is drawn to. Each one keeps
 * its author: a line on the threshold is attributed, never anonymous.
 */
export interface ThresholdQuote {
	readonly text: string;
	readonly author: string;
	/** Where the words were said or written, so the line can be checked. Not shown. */
	readonly source: string;
}

/**
 * Steve Jobs, Naval Ravikant, a philosopher and a physicist, in that turn,
 * so neighbouring days hear different voices. Every line is its source's own
 * words, at most cut down to the sentence or clause that carries them, and
 * short enough to sit on the front matter's line whole at the start screen's
 * full width.
 */
export const THRESHOLD_QUOTES: readonly ThresholdQuote[] = [
	{
		text: "Focusing is about saying no.",
		author: "Steve Jobs",
		source: "WWDC 1997, the closing fireside chat",
	},
	{
		text: "Seek wealth, not money or status.",
		author: "Naval Ravikant",
		source: "How to Get Rich (without getting lucky), 2018",
	},
	{
		text: "The unexamined life is not worth living.",
		author: "Socrates",
		source: "Plato, Apology 38a, in its usual English rendering",
	},
	{
		text: "Good explanations are hard to vary.",
		author: "David Deutsch",
		source: "The Beginning of Infinity, 2011",
	},
	{
		text: "Design is how it works.",
		author: "Steve Jobs",
		source: "The New York Times Magazine, 30 November 2003",
	},
	{
		text: "Specific knowledge is knowledge that you cannot be trained for.",
		author: "Naval Ravikant",
		source: "How to Get Rich (without getting lucky), 2018",
	},
	{
		text: "The limits of my language mean the limits of my world.",
		author: "Ludwig Wittgenstein",
		source: "Tractatus Logico-Philosophicus 5.6, tr. C. K. Ogden, 1922",
	},
	{
		text: "What I cannot create, I do not understand.",
		author: "Richard Feynman",
		source: "His Caltech blackboard, February 1988",
	},
	{
		text: "Your time is limited, so don't waste it living someone else's life.",
		author: "Steve Jobs",
		source: "Stanford commencement address, 12 June 2005",
	},
	{
		text: "Learn to sell. Learn to build. If you can do both, you will be unstoppable.",
		author: "Naval Ravikant",
		source: "How to Get Rich (without getting lucky), 2018",
	},
	{
		text: "All life is problem solving.",
		author: "Karl Popper",
		source: "All Life Is Problem Solving, 1994 (its title)",
	},
	{
		text: "The eternal mystery of the world is its comprehensibility.",
		author: "Albert Einstein",
		source:
			"Physics and Reality, Journal of the Franklin Institute, March 1936",
	},
	{
		text: "The only way to do great work is to love what you do.",
		author: "Steve Jobs",
		source: "Stanford commencement address, 12 June 2005",
	},
	{
		text: "Code and media are permissionless leverage.",
		author: "Naval Ravikant",
		source: "How to Get Rich (without getting lucky), 2018",
	},
	{
		text: "Have courage to use your own understanding!",
		author: "Immanuel Kant",
		source: "An Answer to the Question: What Is Enlightenment?, 1784",
	},
	{
		text: "Nature cannot be fooled.",
		author: "Richard Feynman",
		source: "Rogers Commission report, Appendix F, 1986",
	},
];

/** A start screen opened in the next three minutes gets the next quote. */
export const QUOTE_WINDOW_MS = 3 * 60 * 1000;

/**
 * The quote for a start screen opened at `date`: one per three-minute window,
 * walking the list in order, so screens opened minutes apart hear the next
 * voice and tabs opened together share one. The caller picks it once, when
 * the screen opens, and keeps it: a line on screen never changes.
 */
export function quoteForOpening(
	date: Date,
	quotes: readonly ThresholdQuote[] = THRESHOLD_QUOTES,
): ThresholdQuote {
	const window = Math.floor(date.getTime() / QUOTE_WINDOW_MS);
	const index = ((window % quotes.length) + quotes.length) % quotes.length;
	const quote = quotes[index];
	if (!quote) throw new Error("THRESHOLD_QUOTES must not be empty");
	return quote;
}

/** A local-time greeting: morning begins at midnight, not at sunrise. */
export function greetingForHour(hour: number): string {
	if (hour >= 0 && hour < 12) return "Good morning";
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
