import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/**
 * Who led each assistant turn of a session, from the `companion` stamp the
 * session writes on it. Every turn should have a lead (Solaris or Atoman);
 * "shared" (blended) should come only from a turn the two share on purpose,
 * such as /twin, and "unstamped" not at all. It also counts the witness lines
 * replies carried: Phase 4 of plan 10 asks that they come on at most a third
 * of replies, each one earning its line (`--witness` lists them). And it
 * counts focus-mode changes and what became of next-mode proposals (Phase 5:
 * if fewer than about half are accepted, proposals are tuned or removed).
 */
export interface CompanionLeadAudit {
	readonly assistantTurns: number;
	readonly solaris: number;
	readonly atoman: number;
	readonly shared: number;
	readonly unstamped: number;
	/** Replies that end a turn (stopReason "stop"), the witness line's denominator. */
	readonly replies: number;
	/** The witness lines those replies carried, with who led the turn (plan 10, Phase 4). */
	readonly witnessLines: readonly {
		readonly lead: string;
		readonly line: string;
	}[];
	/** Focus-mode changes recorded in the session (plan 10, Phase 5). */
	readonly modeChanges: number;
	/**
	 * What became of next-mode proposals: Enter took them, a prompt declined
	 * them, or another mode change superseded them.
	 */
	readonly proposals: {
		readonly accepted: number;
		readonly declined: number;
		readonly superseded: number;
	};
}

/** The last complete witness line in a reply's text (see assistant-message.ts). */
function witnessLineOf(content: unknown): string | undefined {
	const text = Array.isArray(content)
		? content
				.map((part) =>
					(part as { type?: unknown }).type === "text"
						? String((part as { text?: unknown }).text ?? "")
						: "",
				)
				.join("\n")
		: typeof content === "string"
			? content
			: "";
	const matches = [...text.matchAll(/<witness>([\s\S]*?)<\/witness>/g)];
	return matches.at(-1)?.[1]?.replace(/\s+/g, " ").trim() || undefined;
}

/** Audits one session file's JSONL text. Lines that are not JSON are skipped. */
export function auditCompanionLeads(jsonl: string): CompanionLeadAudit {
	const audit = {
		assistantTurns: 0,
		solaris: 0,
		atoman: 0,
		shared: 0,
		unstamped: 0,
		replies: 0,
		witnessLines: [] as { lead: string; line: string }[],
		modeChanges: 0,
		proposals: { accepted: 0, declined: 0, superseded: 0 },
	};
	for (const line of jsonl.split("\n")) {
		let entry: unknown;
		try {
			entry = JSON.parse(line);
		} catch {
			continue;
		}
		const custom = entry as {
			type?: unknown;
			customType?: unknown;
			data?: { outcome?: unknown };
		};
		if (custom?.type === "custom") {
			if (custom.customType === "focus-mode-change") audit.modeChanges += 1;
			const outcome = custom.data?.outcome;
			if (
				custom.customType === "focus-mode-proposal" &&
				(outcome === "accepted" ||
					outcome === "declined" ||
					outcome === "superseded")
			)
				audit.proposals[outcome] += 1;
			continue;
		}
		const message = (
			entry as {
				message?: {
					role?: unknown;
					companion?: unknown;
					stopReason?: unknown;
					content?: unknown;
				};
			}
		)?.message;
		if (message?.role !== "assistant") continue;
		audit.assistantTurns += 1;
		if (message.companion === "solaris") audit.solaris += 1;
		else if (message.companion === "atoman") audit.atoman += 1;
		else if (message.companion === "blended") audit.shared += 1;
		else audit.unstamped += 1;
		if (message.stopReason === "stop") {
			audit.replies += 1;
			const line = witnessLineOf(message.content);
			if (line)
				audit.witnessLines.push({
					lead: String(message.companion ?? "unstamped"),
					line,
				});
		}
	}
	return audit;
}

/** Session files are named by their start time, `2026-10-31T05-48-26-820Z_<id>.jsonl`. */
function sessionFiles(dir: string, since?: string): string[] {
	return readdirSync(dir, { recursive: true, encoding: "utf8" })
		.filter((file) => file.endsWith(".jsonl"))
		.filter((file) => !since || basename(file) >= since)
		.map((file) => join(dir, file))
		.sort();
}

function main(): void {
	const { values } = parseArgs({
		options: {
			dir: {
				type: "string",
				default: join(homedir(), ".twin-sparrow", "agent", "sessions"),
			},
			since: { type: "string" },
			witness: { type: "boolean", default: false },
		},
	});
	const files = sessionFiles(values.dir, values.since);
	let withoutLead = 0;
	let replies = 0;
	let witnessed = 0;
	let modeChanges = 0;
	const proposals = { accepted: 0, declined: 0, superseded: 0 };
	for (const file of files) {
		const audit = auditCompanionLeads(readFileSync(file, "utf8"));
		modeChanges += audit.modeChanges;
		for (const outcome of ["accepted", "declined", "superseded"] as const)
			proposals[outcome] += audit.proposals[outcome];
		if (audit.assistantTurns === 0) continue;
		withoutLead += audit.shared + audit.unstamped;
		replies += audit.replies;
		witnessed += audit.witnessLines.length;
		process.stdout.write(
			`${basename(file).slice(0, 24)}  turns ${audit.assistantTurns}  solaris ${audit.solaris}  atoman ${audit.atoman}  shared ${audit.shared}  unstamped ${audit.unstamped}  witness ${audit.witnessLines.length}/${audit.replies}\n`,
		);
		if (values.witness)
			for (const { lead, line } of audit.witnessLines)
				process.stdout.write(`    ${lead} led · witness: ${line}\n`);
	}
	process.stdout.write(
		`${files.length} session files; ${withoutLead} turns without a lead (shared or unstamped); witness lines on ${witnessed} of ${replies} replies.\n`,
	);
	process.stdout.write(
		`${modeChanges} focus-mode changes; next-mode proposals: ${proposals.accepted} accepted, ${proposals.declined} declined, ${proposals.superseded} superseded.\n`,
	);
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	try {
		main();
	} catch (error) {
		process.stderr.write(
			`${error instanceof Error ? error.message : "Audit failed."}\n`,
		);
		process.exitCode = 1;
	}
}
