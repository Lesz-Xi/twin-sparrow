/**
 * Watches, built in: background runs and Coms mailboxes for the interactive
 * session. See watch-registry.ts for the model; this file binds it to the
 * session — tools for the companion, `/watch` and `!&` for Chief, arrivals
 * delivered as messages, and the catchword at the foot of the prompt.
 *
 * Delivery rule. An arrival for this seat wakes the companion only in an
 * acting posture (auto, always-approve) and only as many times in a row as
 * the wake limit allows (`/watch wakes <n>`, default 3, 0 = never) without
 * Chief's own input; otherwise it is held — appended to the transcript when
 * the companion is idle, attached to Chief's next prompt when it is busy —
 * and the catchword says it waits for him. A message that is not for this
 * seat is never delivered.
 */

import { join } from "node:path";
import { Type } from "@sinclair/typebox";
import { Text } from "@twin-sparrow/tui";
import {
	formatCatchword,
	WatchLedgerComponent,
} from "../../modes/interactive/components/watch-ledger.js";
import { theme } from "../../modes/interactive/theme/theme.js";
import type { BashResult } from "../bash-executor.js";
import type {
	ExtensionAPI,
	ExtensionContext,
	MessageRenderer,
} from "../extensions/types.js";
import type { ShellEvidence } from "../shell-evidence.js";
import { resolveReadPath } from "../tools/path-utils.js";
import type { ComsLanding, MailboxWatch } from "./coms-mailbox.js";
import {
	attributeShellPosts,
	findMailbox,
	listMessageNames,
	shownInFull,
} from "./coms-mailbox.js";
import {
	type ArrivalDelivery,
	CATCHWORD_STATUS_KEY,
	currentWatchPosture,
	decideDelivery,
	describeLanding,
	describeRun,
	describeWakes,
	formatElapsed,
	getWatchRegistry,
	type LabelledRun,
	MAX_WAKE_LIMIT,
	WATCH_MARKS,
	type WatchEvent,
	type WatchRegistry,
} from "./watch-registry.js";

export { CATCHWORD_STATUS_KEY };
export const WATCH_ARRIVAL_TYPE = "watch-arrival";

const TAIL_LINES = 20;

export type WatchArrivalDetails =
	| {
			readonly kind: "run";
			readonly id: string;
			readonly label: string;
			readonly outcome: string;
			readonly failed: boolean;
			readonly logPath: string;
			/** Read by the session as bash evidence; absent for a stopped run. */
			readonly shellEvidence?: ShellEvidence;
	  }
	| {
			readonly kind: "coms";
			readonly mailbox: string;
			readonly items: readonly {
				readonly label: string;
				readonly slug: string;
				readonly path: string;
				readonly change: "added" | "modified";
			}[];
	  };

function runOutcomeText(run: LabelledRun): string {
	if (run.status === "stopped") return "stopped";
	if (run.status === "failed")
		return `could not start (${run.error ?? "unknown error"})`;
	if (run.signal) return `killed by ${run.signal}`;
	return `exit ${run.exitCode ?? "?"}`;
}

/** What the companion receives when a run ends. */
export function formatRunArrival(run: LabelledRun): {
	content: string;
	details: WatchArrivalDetails;
} {
	const outcome = runOutcomeText(run);
	const failed = run.outcome === "failed";
	const tail = run.tail(TAIL_LINES);
	const lines = [
		`Background run ${run.id} (${describeRun(run)}) ended: ${outcome} after ${formatElapsed(run.elapsed())}.`,
		`Started by ${run.origin === "chief" ? "Chief" : "you"}. command: ${run.command}`,
		`cwd: ${run.cwd}`,
		`log: ${run.logPath} (the full output; read it for more than the tail below)`,
	];
	if (run.ranPastShell)
		lines.push(
			`Its shell exited first (${run.shellExit?.signal ?? `code ${run.shellExit?.code ?? "?"}`}); processes it started kept the run going until they ended.`,
		);
	if (run.logResets > 0)
		lines.push(
			`The log passed its size cap and was emptied ${run.logResets}×; earlier output is gone.`,
		);
	if (run.status === "stopped")
		lines.push(
			"It was stopped before it finished, so it proves nothing either way.",
		);
	lines.push(
		tail.length > 0
			? `last ${tail.length} lines:\n${tail.join("\n")}`
			: "No output was written.",
	);
	return {
		content: lines.join("\n"),
		details: {
			kind: "run",
			id: run.id,
			label: describeRun(run),
			outcome: `${outcome} · ${formatElapsed(run.elapsed())}`,
			failed,
			logPath: run.logPath,
			// A finished run is evidence like a bash result; a stopped one is not.
			...(run.outcome === "succeeded" || run.outcome === "failed"
				? {
						shellEvidence: {
							command: run.command,
							output: tail.join("\n"),
							isError: failed,
							fullOutputPath: run.logPath,
						},
					}
				: {}),
		},
	};
}

/** What the companion receives when messages land for its seat. */
export function formatComsArrival(
	mailbox: MailboxWatch,
	landings: readonly ComsLanding[],
): { content: string; details: WatchArrivalDetails } {
	const seat = mailbox.seat;
	const lines = [
		`Coms landed in ${mailbox.dir} — observed, not read. A landing is not a read receipt or an approval.`,
	];
	for (const landing of landings) {
		const route = landing.coms
			? `from ${landing.coms.from} to ${landing.coms.to}`
			: "non-conforming name";
		const change = landing.change === "added" ? "new" : "edited after posting";
		lines.push(`- ${landing.path} (${route}; ${change})`);
		for (const pointer of landing.delivers) {
			lines.push(
				`  Delivers: ${pointer.path} ${pointer.state === "resolves" ? "resolves" : `is broken (${pointer.reason})`}`,
			);
		}
	}
	lines.push(
		seat
			? `This seat is "${seat}". Read each message in full before acting on it (coms-wait).`
			: "This seat is unknown, so these may not be addressed to you. Read before acting (coms-wait).",
	);
	return {
		content: lines.join("\n"),
		details: {
			kind: "coms",
			mailbox: mailbox.dir,
			items: landings.map((landing) => ({
				label: describeLanding(landing),
				slug: landing.coms?.slug ?? "",
				path: landing.path,
				change: landing.change,
			})),
		},
	};
}

const renderArrival: MessageRenderer<WatchArrivalDetails> = (
	message,
	options,
) => {
	const details = message.details;
	const summary: string[] = [];
	if (details?.kind === "run") {
		summary.push(
			`${details.failed ? theme.fg("error", WATCH_MARKS.failed) : theme.fg("muted", WATCH_MARKS.succeeded)} ${theme.fg("text", `${details.id} ${details.label}`)} ${theme.fg("muted", `· ${details.outcome}`)}`,
		);
	} else if (details?.kind === "coms") {
		for (const item of details.items) {
			summary.push(
				`${theme.fg("accent", WATCH_MARKS.awaits)} ${theme.fg("text", item.label)}  ${theme.fg("muted", item.slug)} ${theme.fg("dim", `· landed${item.change === "modified" ? " (edited)" : ""}, unread`)}`,
			);
		}
	}
	const content =
		typeof message.content === "string"
			? message.content
			: message.content
					.map((part) => (part.type === "text" ? part.text : ""))
					.join("");
	const body = options.expanded
		? `${summary.join("\n")}\n${theme.fg("muted", content)}`
		: summary.join("\n") || theme.fg("muted", content.split("\n")[0] ?? "");
	return new Text(body, 1, 0);
};

/**
 * `/watch` argument grammar: `coms [dir] [as <seat>]`, `as <seat>`,
 * `stop <id|coms>`, `wakes [n]`.
 */
export function parseWatchArgs(
	args: string,
):
	| { readonly kind: "ledger" }
	| { readonly kind: "coms"; readonly dir?: string; readonly seat?: string }
	| { readonly kind: "seat"; readonly seat: string }
	| { readonly kind: "stop"; readonly target: string }
	| { readonly kind: "wakes"; readonly limit?: number }
	| { readonly kind: "invalid"; readonly reason: string } {
	const words = args.trim().split(/\s+/).filter(Boolean);
	const [verb, ...rest] = words;
	if (!verb) return { kind: "ledger" };
	if (verb === "coms") {
		const asIndex = rest.indexOf("as");
		const seat = asIndex >= 0 ? rest[asIndex + 1] : undefined;
		if (asIndex >= 0 && !seat)
			return { kind: "invalid", reason: "`as` needs a seat name" };
		const dir = (asIndex >= 0 ? rest.slice(0, asIndex) : rest).join(" ");
		return { kind: "coms", ...(dir && { dir }), ...(seat && { seat }) };
	}
	if (verb === "as") {
		return rest[0]
			? { kind: "seat", seat: rest[0] }
			: { kind: "invalid", reason: "`/watch as <seat>` needs a seat name" };
	}
	if (verb === "stop") {
		return rest[0]
			? { kind: "stop", target: rest[0] }
			: { kind: "invalid", reason: "`/watch stop <run id | coms>`" };
	}
	if (verb === "wakes") {
		const value = rest[0];
		if (value === undefined) return { kind: "wakes" };
		const limit = /^\d+$/.test(value) ? Number(value) : Number.NaN;
		return Number.isInteger(limit) && limit <= MAX_WAKE_LIMIT
			? { kind: "wakes", limit }
			: {
					kind: "invalid",
					reason: `\`/watch wakes <0–${MAX_WAKE_LIMIT}>\`: how many arrivals in a row may wake the companion (0 = none)`,
				};
	}
	return {
		kind: "invalid",
		reason:
			"use `/watch`, `/watch coms [dir] [as <seat>]`, `/watch as <seat>`, `/watch wakes [n]`, or `/watch stop <id|coms>`",
	};
}

export default function watchExtension(pi: ExtensionAPI): void {
	bindWatches(pi, getWatchRegistry());
}

/** Bind a registry to one extension runtime (tests pass their own registry). */
export function bindWatches(pi: ExtensionAPI, registry: WatchRegistry): void {
	let ctx: ExtensionContext | undefined;
	let unbind: (() => void) | undefined;
	let ticker: ReturnType<typeof setInterval> | undefined;

	const publish = (): void => {
		if (registry.runningRuns().length > 0 && !ticker) {
			ticker = setInterval(publish, 1000);
			ticker.unref?.();
		} else if (registry.runningRuns().length === 0 && ticker) {
			clearInterval(ticker);
			ticker = undefined;
		}
		if (!ctx?.hasUI) return;
		const catchword = registry.catchword();
		ctx.ui.setStatus(
			CATCHWORD_STATUS_KEY,
			catchword ? formatCatchword(catchword) : undefined,
		);
	};

	const send = (
		arrival: { content: string; details: WatchArrivalDetails },
		delivery: ArrivalDelivery,
		heldRun?: LabelledRun,
	): void => {
		const message = {
			customType: WATCH_ARRIVAL_TYPE,
			content: arrival.content,
			display: true,
			details: arrival.details,
		};
		const idle = ctx?.isIdle() ?? true;
		if (delivery === "wake") {
			registry.consumeWake();
			pi.sendMessage(
				message,
				idle ? { triggerTurn: true } : { deliverAs: "followUp" },
			);
			return;
		}
		if (idle) {
			pi.sendMessage(message);
			return;
		}
		pi.sendMessage(message, { deliverAs: "nextTurn" });
		if (heldRun) registry.hold(heldRun.id);
	};

	const handle = (event: WatchEvent): void => {
		if (!ctx) return;
		if (event.type === "run-ended") {
			const run = event.run as LabelledRun;
			const arrival = formatRunArrival(run);
			if (run.origin === "chief") {
				// Chief's own runs never wake the companion.
				if (run.excludeFromContext) {
					ctx.ui.notify(
						`${run.id} ${describeRun(run)} · ${runOutcomeText(run)} · log ${run.logPath}`,
						arrival.details.kind === "run" && arrival.details.failed
							? "warning"
							: "info",
					);
				} else send(arrival, "hold", run);
			} else {
				send(
					arrival,
					decideDelivery({
						posture: currentWatchPosture(),
						wakesLeft: registry.wakesLeft,
					}),
					run,
				);
			}
		} else if (event.type === "landed") {
			const forSeat = event.landings.filter(
				(landing) => !landing.own && landing.addressed !== false,
			);
			if (forSeat.length > 0) {
				const addressed = forSeat.some((landing) => landing.addressed === true);
				const delivery = addressed
					? decideDelivery({
							posture: currentWatchPosture(),
							wakesLeft: registry.wakesLeft,
						})
					: "hold";
				send(formatComsArrival(event.mailbox, forSeat), delivery);
				// The corner and ledger say when a message waits for Chief.
				registry.markDelivery(forSeat, delivery === "wake" ? "woke" : "held");
			}
		}
		publish();
	};

	const attach = (context: ExtensionContext): void => {
		ctx = context;
		unbind?.();
		// Arrivals kept while no session was bound are delivered here.
		unbind = registry.bindDeliverer(handle);
		publish();
	};

	pi.registerMessageRenderer(WATCH_ARRIVAL_TYPE, renderArrival);

	pi.registerTool({
		name: "background",
		label: "background",
		description:
			"Start a shell command that keeps running after this call returns: a build, a full test suite, a dev server, a long wait. Returns at once with a run id and a log path. When the command exits, its exit status, duration and last lines arrive as a message, so do not poll it with sleep loops; read the log for interim output. Stop it with background_stop. Do not use this to wait on a Coms mailbox: an active mailbox watch already reports landings.",
		promptSnippet:
			"Run long commands in the background; their result arrives when they exit",
		parameters: Type.Object({
			command: Type.String({ description: "Shell command to run" }),
			label: Type.Optional(
				Type.String({
					description:
						"Two or three words saying what the run is for (e.g. 'dev server', 'full tests'); shown at the foot of Chief's screen",
				}),
			),
		}),
		async execute(_toolCallId, params, _signal, _onUpdate, toolCtx) {
			const run = registry.startRun({
				command: params.command,
				label: params.label,
				cwd: toolCtx?.cwd ?? ctx?.cwd ?? process.cwd(),
				origin: "companion",
			});
			if (run.status === "failed") {
				throw new Error(`Could not start ${run.id}: ${run.error}`);
			}
			publish();
			return {
				content: [
					{
						type: "text",
						text: `Started ${run.id} (${describeRun(run)}) in the background, pid ${run.pid}.\nlog: ${run.logPath}\nIts exit status will arrive as a message when it ends. Stop it with background_stop { "id": "${run.id}" }.`,
					},
				],
				details: { id: run.id, pid: run.pid, logPath: run.logPath },
			};
		},
		renderCall(args, _theme) {
			const command = typeof args?.command === "string" ? args.command : "…";
			const label = typeof args?.label === "string" ? args.label : undefined;
			return new Text(
				`${theme.fg("toolTitle", theme.bold(`$ ${command}`))}${theme.fg("dim", ` · background${label ? ` · ${label}` : ""}`)}`,
				0,
				0,
			);
		},
	});

	pi.registerTool({
		name: "background_stop",
		label: "background stop",
		description:
			"Stop a background run started with the background tool, and every process it started. Its ending still arrives as a message.",
		parameters: Type.Object({
			id: Type.String({ description: "Run id, e.g. r2" }),
		}),
		async execute(_toolCallId, params) {
			const run = registry.getRun(params.id);
			if (!run) throw new Error(`No background run ${params.id}.`);
			if (!run.stop())
				throw new Error(`${run.id} already ended (${runOutcomeText(run)}).`);
			return {
				content: [
					{ type: "text", text: `Stopping ${run.id} (${describeRun(run)}).` },
				],
				details: { id: run.id },
			};
		},
	});

	pi.registerCommand("watch", {
		description: "What this session is waiting on: background runs and Coms",
		handler: async (args, commandCtx) => {
			const parsed = parseWatchArgs(args);
			switch (parsed.kind) {
				case "invalid":
					commandCtx.ui.notify(parsed.reason, "warning");
					return;
				case "coms": {
					const dir = parsed.dir ?? findMailbox(commandCtx.cwd);
					if (!dir) {
						commandCtx.ui.notify(
							"No Coms mailbox here. Name it: /watch coms <dir> [as <seat>]",
							"warning",
						);
						return;
					}
					try {
						const mailbox = registry.watchMailbox(dir, parsed.seat);
						commandCtx.ui.notify(
							`Watching ${mailbox.dir}${mailbox.seat ? ` as ${mailbox.seat}` : " (seat unknown until this seat posts, or /watch as <seat>)"}`,
							"info",
						);
					} catch (error) {
						commandCtx.ui.notify(
							`Cannot watch ${dir}: ${error instanceof Error ? error.message : String(error)}`,
							"error",
						);
					}
					publish();
					return;
				}
				case "wakes": {
					if (parsed.limit === undefined) {
						commandCtx.ui.notify(describeWakes(registry), "info");
						return;
					}
					registry.setWakeLimit(parsed.limit);
					commandCtx.ui.notify(
						parsed.limit === 0
							? "Arrivals will not wake the companion; each one waits for you."
							: `Up to ${parsed.limit} arrival${parsed.limit === 1 ? "" : "s"} in a row may wake the companion; your next message refills the count.`,
						"info",
					);
					publish();
					return;
				}
				case "seat": {
					if (registry.mailboxes.length === 0) {
						commandCtx.ui.notify(
							"No mailbox is watched. /watch coms first.",
							"warning",
						);
						return;
					}
					for (const mailbox of registry.mailboxes) {
						registry.watchMailbox(mailbox.dir, parsed.seat);
					}
					commandCtx.ui.notify(
						`This seat is ${parsed.seat.toLowerCase()}.`,
						"info",
					);
					publish();
					return;
				}
				case "stop": {
					if (parsed.target === "coms") {
						registry.unwatchMailbox();
						commandCtx.ui.notify("Stopped watching Coms.", "info");
					} else if (!registry.stopRun(parsed.target)) {
						commandCtx.ui.notify(
							`${parsed.target} is not a live run.`,
							"warning",
						);
					}
					publish();
					return;
				}
				case "ledger": {
					if (!commandCtx.hasUI) {
						const catchword = registry.catchword();
						commandCtx.ui.notify(
							catchword
								? `${catchword.mark} ${catchword.label}`
								: "Nothing is being watched.",
							"info",
						);
						return;
					}
					await commandCtx.ui.custom<void>((tui, _theme, _keys, done) => {
						return new WatchLedgerComponent(registry, tui, {
							onHand: (landing) => {
								const text = `Read ${landing.path} in full before acting on it.`;
								if (commandCtx.isIdle()) pi.sendUserMessage(text);
								else pi.sendUserMessage(text, { deliverAs: "followUp" });
							},
							onStopRun: (run) => {
								run.stop();
								publish();
							},
							onUnwatch: (mailbox) => {
								registry.unwatchMailbox(mailbox.dir);
								publish();
							},
							onMarkRead: (landing) => {
								registry.dismissLanding(landing.path);
								publish();
							},
							onClose: () => done(undefined),
						});
					});
				}
			}
		},
	});

	// `!& cmd` (and `!!& cmd`) runs cmd in the background. A leading `&` is a
	// syntax error in every shell, so no real command is taken from Chief.
	pi.on("user_bash", async (event, eventCtx) => {
		const command = event.command.trimStart();
		if (!command.startsWith("&")) return undefined;
		const body = command.slice(1).trim();
		if (!body) return undefined;
		const run = registry.startRun({
			command: body,
			cwd: event.cwd ?? eventCtx.cwd,
			origin: "chief",
			excludeFromContext: event.excludeFromContext,
		});
		publish();
		const result: BashResult = {
			output:
				run.status === "failed"
					? `Could not start ${run.id}: ${run.error}`
					: `${run.id} running in the background · pid ${run.pid}\nlog: ${run.logPath}`,
			exitCode: run.status === "failed" ? 1 : 0,
			cancelled: false,
			truncated: false,
		};
		return { result };
	});

	pi.on("input", async (event) => {
		if (event.source === "interactive") registry.noteChiefInput();
		return undefined;
	});

	// A coms this seat writes through bash teaches the seat too: the mailbox
	// is listed as each bash call starts, and what the command both named and
	// produced is this seat's post (attributeShellPosts).
	const listedBeforeShell = new Map<string, Map<string, Set<string>>>();
	pi.on("tool_call", async (event) => {
		if (event.toolName !== "bash" || registry.mailboxes.length === 0)
			return undefined;
		listedBeforeShell.set(
			event.toolCallId,
			new Map(
				registry.mailboxes.map((mailbox) => [
					mailbox.dir,
					new Set(listMessageNames(mailbox.dir)),
				]),
			),
		);
		return undefined;
	});

	// A full read of a landed message makes it read; a post into the mailbox
	// teaches this seat its name. A ranged or truncated read is not a full read.
	pi.on("tool_result", async (event) => {
		if (event.toolName === "bash") {
			const before = listedBeforeShell.get(event.toolCallId);
			listedBeforeShell.delete(event.toolCallId);
			const command = (event.input as { command?: unknown }).command;
			if (before && typeof command === "string") {
				// Even a failing command may have written its post before failing.
				for (const [dir, names] of before) {
					const appeared = listMessageNames(dir).filter(
						(name) => !names.has(name),
					);
					for (const name of attributeShellPosts(command, appeared))
						registry.noteWrite(join(dir, name));
				}
			}
			// Seats read coms through bash too (`cat`, a script): a message is
			// read once a command's output has shown it whole.
			const output = (event.content ?? [])
				.map((part) => (part.type === "text" ? part.text : ""))
				.join("\n");
			if (output) {
				for (const mailbox of registry.mailboxes)
					for (const landing of mailbox.unreadForSeat())
						if (shownInFull(output, landing.path))
							registry.noteRead(landing.path);
			}
			return undefined;
		}
		if (event.isError) return undefined;
		const input = event.input as {
			path?: unknown;
			offset?: unknown;
			limit?: unknown;
		};
		if (typeof input.path !== "string") return undefined;
		const absolute = resolveReadPath(input.path, ctx?.cwd ?? process.cwd());
		if (event.toolName === "read") {
			const truncated =
				(event.details as { truncation?: { truncated?: boolean } } | undefined)
					?.truncation?.truncated === true;
			if (input.offset === undefined && input.limit === undefined && !truncated)
				registry.noteRead(absolute);
		} else if (event.toolName === "write") {
			registry.noteWrite(absolute);
		}
		// A read or a learned seat emits "changed", which republishes.
		return undefined;
	});

	pi.on("session_start", async (_event, sessionCtx) => {
		attach(sessionCtx);
		// A round's mailbox in this project is watched without asking; the
		// watch only observes, and `/watch stop coms` ends it.
		const dir = findMailbox(sessionCtx.cwd);
		if (dir && !registry.findMailbox(dir)) {
			try {
				registry.watchMailbox(dir);
			} catch {}
		}
		publish();
	});

	pi.on("session_shutdown", async () => {
		// Runs and mailboxes belong to the process and keep going; only this
		// session's binding ends. The registry keeps arrivals until the next
		// session binds.
		unbind?.();
		unbind = undefined;
		ctx = undefined;
		if (ticker) {
			clearInterval(ticker);
			ticker = undefined;
		}
	});
}
