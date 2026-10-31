import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/**
 * Who led each assistant turn of a session, from the `companion` stamp the
 * session writes on it. Every turn should have a lead (Solaris or Atoman);
 * "shared" (blended) should come only from a turn the two share on purpose,
 * such as /twin, and "unstamped" not at all.
 */
export interface CompanionLeadAudit {
	readonly assistantTurns: number;
	readonly solaris: number;
	readonly atoman: number;
	readonly shared: number;
	readonly unstamped: number;
}

/** Audits one session file's JSONL text. Lines that are not JSON are skipped. */
export function auditCompanionLeads(jsonl: string): CompanionLeadAudit {
	const audit = {
		assistantTurns: 0,
		solaris: 0,
		atoman: 0,
		shared: 0,
		unstamped: 0,
	};
	for (const line of jsonl.split("\n")) {
		let entry: unknown;
		try {
			entry = JSON.parse(line);
		} catch {
			continue;
		}
		const message = (
			entry as { message?: { role?: unknown; companion?: unknown } }
		)?.message;
		if (message?.role !== "assistant") continue;
		audit.assistantTurns += 1;
		if (message.companion === "solaris") audit.solaris += 1;
		else if (message.companion === "atoman") audit.atoman += 1;
		else if (message.companion === "blended") audit.shared += 1;
		else audit.unstamped += 1;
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
		},
	});
	const files = sessionFiles(values.dir, values.since);
	let withoutLead = 0;
	for (const file of files) {
		const audit = auditCompanionLeads(readFileSync(file, "utf8"));
		if (audit.assistantTurns === 0) continue;
		withoutLead += audit.shared + audit.unstamped;
		process.stdout.write(
			`${basename(file).slice(0, 24)}  turns ${audit.assistantTurns}  solaris ${audit.solaris}  atoman ${audit.atoman}  shared ${audit.shared}  unstamped ${audit.unstamped}\n`,
		);
	}
	process.stdout.write(
		`${files.length} session files; ${withoutLead} turns without a lead (shared or unstamped).\n`,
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
