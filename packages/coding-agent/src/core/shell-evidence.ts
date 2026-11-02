/**
 * Shell evidence carried by a custom message: a command that ran outside the
 * bash tool (a background run) and its result. The session notes it exactly
 * as it notes a bash tool result, so a background test run is verification
 * evidence like a foreground one. It is counted when the run ends — a run
 * that is still going, or was stopped before it finished, proves nothing and
 * carries no evidence.
 */

import { noteBashActivity, type WorkingState } from "./working-state.js";

export interface ShellEvidence {
	readonly command: string;
	/** The output the outcome is read from (a tail is enough for a summary line). */
	readonly output: string;
	readonly isError: boolean;
	/** Where the full output is, when it was kept. */
	readonly fullOutputPath?: string;
}

/** The `shellEvidence` field of a custom message's details, if well-formed. */
export function readShellEvidence(details: unknown): ShellEvidence | undefined {
	if (!details || typeof details !== "object") return undefined;
	const evidence = (details as { shellEvidence?: unknown }).shellEvidence;
	if (!evidence || typeof evidence !== "object") return undefined;
	const { command, output, isError, fullOutputPath } = evidence as Record<
		string,
		unknown
	>;
	if (typeof command !== "string" || command.trim() === "") return undefined;
	if (typeof output !== "string" || typeof isError !== "boolean")
		return undefined;
	if (fullOutputPath !== undefined && typeof fullOutputPath !== "string")
		return undefined;
	return {
		command,
		output,
		isError,
		...(typeof fullOutputPath === "string" && { fullOutputPath }),
	};
}

/** Note a message's shell evidence in the working state, as bash results are. */
export function noteShellEvidence(
	state: WorkingState,
	details: unknown,
): WorkingState {
	const evidence = readShellEvidence(details);
	if (!evidence) return state;
	return noteBashActivity(
		state,
		{ command: evidence.command },
		{
			text: evidence.output,
			fullOutputPath: evidence.fullOutputPath,
			isError: evidence.isError,
		},
	);
}
