/**
 * Tells 2041 (Aurelian) what this agent is doing, so its sidebar can show who
 * needs you: working, waiting for you, finished or failed. It speaks only
 * inside 2041 (AURELIAN_EMBEDDED_TERMINAL=1), through the tab status escape
 * that 2041 already reads (OSC 21337: `status=…;detail=…`). 2041 decides the
 * mark; "idle" while you are looking elsewhere becomes done there.
 */

export type AurelianTabState = "working" | "waiting" | "idle" | "failed";

const DETAIL_LIMIT = 160;

/**
 * One OSC 21337 sequence. The detail is a single line: control characters
 * (including BEL and ESC, which would end or break the sequence) become
 * spaces, and the separators 2041's parser reads (`;` and `\`) are escaped.
 * An empty detail clears the previous one.
 */
export function formatAurelianTabStatus(
	state: AurelianTabState | "",
	detail?: string,
): string {
	const line = Array.from(detail ?? "", (char) => {
		const code = char.charCodeAt(0);
		return code < 0x20 || code === 0x7f ? " " : char;
	})
		.join("")
		.replace(/\s+/g, " ")
		.trim();
	// Counted in characters, so the cut never splits one.
	const characters = Array.from(line);
	const shortened =
		characters.length > DETAIL_LIMIT
			? `${characters
					.slice(0, DETAIL_LIMIT - 1)
					.join("")
					.trimEnd()}…`
			: line;
	const escaped = shortened.replace(/\\/g, "\\\\").replace(/;/g, "\\;");
	return `\x1b]21337;status=${state};detail=${escaped}\x07`;
}

export class AurelianTabStatusReporter {
	private last = "";

	constructor(
		private readonly write: (data: string) => void,
		private readonly enabled: boolean,
	) {}

	/** Sends the state only when it differs from the last one sent. */
	report(state: AurelianTabState, detail?: string): void {
		this.send(formatAurelianTabStatus(state, detail));
	}

	/** Clears the status, so a closed agent leaves no mark behind. */
	clear(): void {
		if (!this.last) return;
		this.send(formatAurelianTabStatus(""));
	}

	private send(sequence: string): void {
		if (!this.enabled || sequence === this.last) return;
		this.last = sequence;
		this.write(sequence);
	}
}

/** The first line of an error message, for the failed reason. */
export function aurelianFailureDetail(
	errorMessage: string | undefined,
): string {
	const first =
		(errorMessage ?? "").split(/\r?\n/).find((line) => line.trim()) ?? "";
	return first.trim() || "the turn ended with an error";
}
