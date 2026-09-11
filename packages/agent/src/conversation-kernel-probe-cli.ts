import type {
	AnyConversationEvent,
	CompanionId,
	SessionId,
	SurfaceKind,
} from "@twin-sparrow/conversation-kernel";
import { toSessionId } from "@twin-sparrow/conversation-kernel";
import {
	isConversationKernelRuntimeError,
	runAgentConversationKernelProbe,
} from "./conversation-kernel-runtime.js";

export type ProbeCliOptions = {
	readonly text: string;
	readonly companionId?: CompanionId;
	readonly sessionId?: SessionId;
	readonly sessionContext?: string;
	readonly surface: SurfaceKind;
	readonly endSession: boolean;
	readonly pretty: boolean;
};

export type ProbeCliParseResult =
	| { readonly ok: true; readonly options: ProbeCliOptions }
	| {
			readonly ok: false;
			readonly exitCode: 0 | 1;
			readonly message: string;
	  };

export type ProbeCliSuccessOutput = {
	readonly ok: true;
	readonly session: {
		readonly id: string;
		readonly companionId: CompanionId;
		readonly status: string;
		readonly nextSeq: number;
		readonly nextTurnIdx: number;
	};
	readonly profile: {
		readonly id: CompanionId;
		readonly displayName: string;
		readonly activation: string;
	};
	readonly turn: {
		readonly turnIdx: number;
		readonly inferenceId: string;
	};
	readonly finalized: boolean;
	readonly ghostStateValid: boolean;
	readonly ghostStateIssues: readonly unknown[];
	readonly events: readonly AnyConversationEvent[];
};

export type ProbeCliErrorOutput = {
	readonly ok: false;
	readonly error: {
		readonly code: string;
		readonly message: string;
		readonly details?: unknown;
	};
};

export type ProbeCliOutput = ProbeCliSuccessOutput | ProbeCliErrorOutput;

type OutputWriter = {
	write(chunk: string): unknown;
};

const helpText = `Usage:
  npm --workspace @twin-sparrow/agent run kernel:probe -- --text "tool:echo alpha goal: inspect secret remember: proof"

Options:
  --text <text>          Required text turn to process.
  --companion <id>       atoman | solaris | twin-sparrow-base. Defaults to twin-sparrow-base.
  --session-id <id>      Optional deterministic session id.
  --context <text>       Optional initial session context.
  --surface <kind>       test | tui | web | mobile. Defaults to test.
  --no-end               Do not finalize the session.
  --compact              Print compact JSON instead of pretty JSON.
  --help                 Show this help.
`;

const companionIds = ["atoman", "solaris", "twin-sparrow-base"] as const;
const surfaceKinds = ["test", "tui", "web", "mobile"] as const;

const isCompanionId = (value: string): value is CompanionId =>
	companionIds.some((candidate) => candidate === value);

const isSurfaceKind = (value: string): value is SurfaceKind =>
	surfaceKinds.some((candidate) => candidate === value);

const requireValue = (
	args: readonly string[],
	index: number,
	flag: string,
): string | ProbeCliParseResult => {
	const value = args[index + 1];
	if (value === undefined || value.startsWith("--")) {
		return {
			ok: false,
			exitCode: 1,
			message: `Missing value for ${flag}.`,
		};
	}
	return value;
};

export const parseProbeCliArgs = (
	args: readonly string[],
): ProbeCliParseResult => {
	let text: string | undefined;
	let companionId: CompanionId | undefined;
	let sessionId: SessionId | undefined;
	let sessionContext: string | undefined;
	let surface: SurfaceKind = "test";
	let endSession = true;
	let pretty = true;

	for (let index = 0; index < args.length; index += 1) {
		const arg = args[index];
		if (arg === undefined) {
			continue;
		}

		switch (arg) {
			case "--help":
			case "-h":
				return { ok: false, exitCode: 0, message: helpText };
			case "--text": {
				const value = requireValue(args, index, arg);
				if (typeof value !== "string") {
					return value;
				}
				text = value;
				index += 1;
				break;
			}
			case "--companion": {
				const value = requireValue(args, index, arg);
				if (typeof value !== "string") {
					return value;
				}
				if (!isCompanionId(value)) {
					return {
						ok: false,
						exitCode: 1,
						message: `Invalid companion '${value}'. Expected one of: ${companionIds.join(", ")}.`,
					};
				}
				companionId = value;
				index += 1;
				break;
			}
			case "--session-id": {
				const value = requireValue(args, index, arg);
				if (typeof value !== "string") {
					return value;
				}
				sessionId = toSessionId(value);
				index += 1;
				break;
			}
			case "--context": {
				const value = requireValue(args, index, arg);
				if (typeof value !== "string") {
					return value;
				}
				sessionContext = value;
				index += 1;
				break;
			}
			case "--surface": {
				const value = requireValue(args, index, arg);
				if (typeof value !== "string") {
					return value;
				}
				if (!isSurfaceKind(value)) {
					return {
						ok: false,
						exitCode: 1,
						message: `Invalid surface '${value}'. Expected one of: ${surfaceKinds.join(", ")}.`,
					};
				}
				surface = value;
				index += 1;
				break;
			}
			case "--no-end":
				endSession = false;
				break;
			case "--compact":
				pretty = false;
				break;
			default:
				return {
					ok: false,
					exitCode: 1,
					message: `Unknown option '${arg}'. Run with --help for usage.`,
				};
		}
	}

	if (text === undefined || text.trim().length === 0) {
		return {
			ok: false,
			exitCode: 1,
			message: "Missing required --text value.",
		};
	}

	return {
		ok: true,
		options: {
			text,
			...(companionId === undefined ? {} : { companionId }),
			...(sessionId === undefined ? {} : { sessionId }),
			...(sessionContext === undefined ? {} : { sessionContext }),
			surface,
			endSession,
			pretty,
		},
	};
};

export const formatProbeOutput = (
	output: ProbeCliOutput,
	pretty: boolean,
): string => `${JSON.stringify(output, undefined, pretty ? 2 : undefined)}\n`;

export const runProbeCli = async (
	args: readonly string[],
	stdout: OutputWriter,
	stderr: OutputWriter,
): Promise<number> => {
	const parsed = parseProbeCliArgs(args);
	if (parsed.ok === false) {
		const writer = parsed.exitCode === 0 ? stdout : stderr;
		writer.write(`${parsed.message}\n`);
		return parsed.exitCode;
	}

	try {
		const result = await runAgentConversationKernelProbe({
			text: parsed.options.text,
			...(parsed.options.companionId === undefined
				? {}
				: { companionId: parsed.options.companionId }),
			...(parsed.options.sessionId === undefined
				? {}
				: { sessionId: parsed.options.sessionId }),
			...(parsed.options.sessionContext === undefined
				? {}
				: { sessionContext: parsed.options.sessionContext }),
			surface: parsed.options.surface,
			endSession: parsed.options.endSession,
		});
		const events = [
			...result.created.events,
			...result.turn.events,
			...(result.ended?.events ?? []),
		];
		const output: ProbeCliSuccessOutput = {
			ok: true,
			session: {
				id: result.turn.session.id,
				companionId: result.turn.session.companionId,
				status: result.ended?.session.status ?? result.turn.session.status,
				nextSeq: result.ended?.session.nextSeq ?? result.turn.session.nextSeq,
				nextTurnIdx:
					result.ended?.session.nextTurnIdx ?? result.turn.session.nextTurnIdx,
			},
			profile: {
				id: result.created.profile.id,
				displayName: result.created.profile.displayName,
				activation: result.created.profile.activation,
			},
			turn: {
				turnIdx: result.turn.turnIdx,
				inferenceId: result.turn.inferenceId,
			},
			finalized: result.ended !== undefined,
			ghostStateValid: result.ghostStateValid,
			ghostStateIssues: result.ghostStateIssues,
			events,
		};
		stdout.write(formatProbeOutput(output, parsed.options.pretty));
		return 0;
	} catch (error) {
		const output: ProbeCliErrorOutput = isConversationKernelRuntimeError(error)
			? {
					ok: false,
					error: {
						code: error.code,
						message: error.message,
						...(error.details === undefined ? {} : { details: error.details }),
					},
				}
			: {
					ok: false,
					error: {
						code: "UNKNOWN_ERROR",
						message: error instanceof Error ? error.message : "Unknown error.",
					},
				};
		stderr.write(formatProbeOutput(output, parsed.options.pretty));
		return 1;
	}
};

if (process.argv[1]?.endsWith("conversation-kernel-probe-cli.ts") === true) {
	process.exitCode = await runProbeCli(
		process.argv.slice(2),
		process.stdout,
		process.stderr,
	);
}
