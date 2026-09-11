import { describe, expect, it } from "vitest";
import {
	formatProbeOutput,
	parseProbeCliArgs,
	runProbeCli,
} from "../src/conversation-kernel-probe-cli.js";

type CapturedWriter = {
	readonly chunks: string[];
	write(chunk: string): void;
};

const createWriter = (): CapturedWriter => {
	const chunks: string[] = [];
	return {
		chunks,
		write: (chunk: string) => {
			chunks.push(chunk);
		},
	};
};

const parseJson = (text: string): unknown => JSON.parse(text) as unknown;

describe("conversation-kernel probe CLI", () => {
	it("parses explicit probe options", () => {
		const parsed = parseProbeCliArgs([
			"--text",
			"tool:echo alpha",
			"--companion",
			"atoman",
			"--session-id",
			"cli-session",
			"--context",
			"operator inspection",
			"--surface",
			"tui",
			"--no-end",
			"--compact",
		]);

		expect(parsed).toMatchObject({
			ok: true,
			options: {
				text: "tool:echo alpha",
				companionId: "atoman",
				sessionId: "cli-session",
				sessionContext: "operator inspection",
				surface: "tui",
				endSession: false,
				pretty: false,
			},
		});
	});

	it("rejects missing text", () => {
		expect(parseProbeCliArgs([])).toEqual({
			ok: false,
			exitCode: 1,
			message: "Missing required --text value.",
		});
	});

	it("rejects invalid companion ids", () => {
		expect(
			parseProbeCliArgs(["--text", "hello", "--companion", "unknown"]),
		).toEqual({
			ok: false,
			exitCode: 1,
			message:
				"Invalid companion 'unknown'. Expected one of: atoman, solaris, twin-sparrow-base.",
		});
	});

	it("formats compact and pretty JSON", () => {
		const output = {
			ok: false,
			error: { code: "TEST_ERROR", message: "test" },
		} as const;
		const compact = formatProbeOutput(output, false);
		const pretty = formatProbeOutput(output, true);

		expect(compact).toBe(
			'{"ok":false,"error":{"code":"TEST_ERROR","message":"test"}}\n',
		);
		expect(pretty).toContain('\n  "ok": false,');
	});

	it("runs the probe and writes an inspectable event ledger", async () => {
		const stdout = createWriter();
		const stderr = createWriter();

		const exitCode = await runProbeCli(
			[
				"--text",
				"tool:echo cli goal: operator visibility secret remember: ledger inspection",
				"--companion",
				"atoman",
				"--session-id",
				"cli-probe-session",
				"--compact",
			],
			stdout,
			stderr,
		);
		const output = parseJson(stdout.chunks.join(""));

		expect(exitCode).toBe(0);
		expect(stderr.chunks).toEqual([]);
		expect(output).toMatchObject({
			ok: true,
			session: {
				id: "cli-probe-session",
				companionId: "atoman",
				status: "ended",
			},
			profile: {
				displayName: "Atoman",
			},
			turn: {
				turnIdx: 1,
			},
			finalized: true,
			ghostStateValid: true,
			ghostStateIssues: [],
		});
		expect(output).toHaveProperty("events");
		if (
			typeof output !== "object" ||
			output === null ||
			!("events" in output) ||
			!Array.isArray(output.events)
		) {
			throw new Error("Expected events array in CLI output");
		}
		expect(output.events.map((event) => event.eventType)).toEqual([
			"session.created",
			"session.started",
			"user.input.text",
			"tool.call",
			"tool.result",
			"assistant.utterance",
			"objective.completed",
			"guardrail.triggered",
			"memory.candidate",
			"session.ending",
			"transcript.ready",
			"summary.ready",
			"session.ended",
		]);
	});

	it("writes parse errors to stderr", async () => {
		const stdout = createWriter();
		const stderr = createWriter();

		const exitCode = await runProbeCli(["--text"], stdout, stderr);

		expect(exitCode).toBe(1);
		expect(stdout.chunks).toEqual([]);
		expect(stderr.chunks.join("")).toBe("Missing value for --text.\n");
	});
});
