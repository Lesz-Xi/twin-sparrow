/**
 * The witness line (plan 10, Phase 4): when the companion that does not lead
 * a turn checks the work and the check changes or sharpens the answer, the
 * reply ends with one `<witness>…</witness>` line. The TUI shows it as one dim
 * line under the reply; everywhere else (print output, voice, copy) the tag is
 * unwrapped, leaving the sentence as the reply's last line.
 */
export const WITNESS_TAG = { open: "<witness>", close: "</witness>" } as const;

const COMPLETE = /<witness>([\s\S]*?)<\/witness>/g;

/**
 * The witness's line peeled off a reply: the last complete tag is the line,
 * and every tag leaves the text. While a reply streams, an unfinished tag is
 * held back rather than shown.
 */
export function extractWitnessLine(text: string): {
	remainder: string;
	witness?: string;
} {
	let witness: string | undefined;
	for (const match of text.matchAll(COMPLETE)) {
		const found = match[1]?.replace(/\s+/g, " ").trim();
		if (found) witness = found;
	}
	let remainder = text.replace(COMPLETE, "");
	const unfinished = remainder.lastIndexOf(WITNESS_TAG.open);
	if (unfinished !== -1) remainder = remainder.slice(0, unfinished);
	remainder = remainder.replace(/<w(?:i(?:t(?:n(?:e(?:s(?:s)?)?)?)?)?)?$/, "");
	return witness ? { remainder, witness } : { remainder };
}

/** The reply with each witness tag unwrapped to its sentence, for surfaces that show plain text. */
export function unwrapWitnessTags(text: string): string {
	return text.replace(COMPLETE, (_, line: string) =>
		line.replace(/\s+/g, " ").trim(),
	);
}
