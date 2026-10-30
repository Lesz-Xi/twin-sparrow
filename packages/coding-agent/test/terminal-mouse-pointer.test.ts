import { ProcessTerminal } from "@twin-sparrow/tui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let terminal: ProcessTerminal | undefined;
let writes: string[] = [];
const CLASSIC_ARROW = [
	"\x1b]22;default\x07",
	"\x1b]22;left_ptr\x07",
	"\x1b]22;arrow\x07",
];
const AURELIAN_XMR_CURSOR = ["\x1b]22;aurelian-xmr\x07"];

beforeEach(() => {
	writes = [];
	vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "0");
	vi.stubEnv("AURELIAN_EVENT_BRIDGE", "0");
	vi.stubEnv("PI_TUI_HOST", "generic");
	vi.stubEnv("PI_TUI_ALT_SCREEN", "0");
	vi.stubEnv("PI_TUI_MOUSE_SCROLL", "0");
	vi.stubEnv("PI_TUI_WRITE_LOG", "");
	vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
		writes.push(String(chunk));
		return true;
	});
	vi.spyOn(process.stdin, "resume").mockReturnValue(process.stdin);
	vi.spyOn(process.stdin, "pause").mockReturnValue(process.stdin);
	vi.spyOn(process.stdin, "setEncoding").mockReturnValue(process.stdin);
	if (process.stdin.setRawMode)
		vi.spyOn(process.stdin, "setRawMode").mockReturnValue(process.stdin);
	vi.spyOn(process, "kill").mockReturnValue(true);
	terminal = new ProcessTerminal();
	// Exercise the real startup/stop path without installing stdin listeners or timers.
	vi.spyOn(
		terminal as unknown as { queryAndEnableKittyProtocol(): void },
		"queryAndEnableKittyProtocol",
	).mockImplementation(() => {});
});

afterEach(() => {
	terminal?.stop();
	terminal = undefined;
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
});

function start(): void {
	if (!terminal) throw new Error("Missing test terminal");
	terminal.start(
		() => {},
		() => {},
	);
}

function shapes(): string[] {
	return writes.filter((chunk) => chunk.startsWith("\x1b]22;"));
}

describe("terminal mouse pointer ownership", () => {
	it.each(["AURELIAN_EMBEDDED_TERMINAL", "AURELIAN_EVENT_BRIDGE"])(
		"requests Aurelian's dedicated IBarCursorXMR pointer for %s",
		(key) => {
			vi.stubEnv(key, "1");
			start();
			expect(shapes()).toEqual(AURELIAN_XMR_CURSOR);
		},
	);

	it("keeps the classic arrow behavior in other terminal hosts", () => {
		start();
		expect(shapes()).toEqual(CLASSIC_ARROW);
	});

	it("requests XMR with an explicit Aurelian host profile", () => {
		vi.stubEnv("PI_TUI_HOST", "aurelian");
		start();
		expect(shapes()).toEqual(AURELIAN_XMR_CURSOR);
	});

	it("resets ownership on stop and restores XMR on restart", () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
		start();
		terminal?.stop();
		expect(shapes().at(-1)).toBe("\x1b]22;\x07");
		writes = [];
		start();
		expect(shapes()).toEqual(AURELIAN_XMR_CURSOR);
	});

	it("enables motion only for an explicit interactive surface", () => {
		vi.stubEnv("PI_TUI_MOUSE_SCROLL", "1");
		start();
		expect(writes.join("")).not.toContain("\x1b[?1003h");
		writes = [];
		terminal?.setMouseMotionReporting(true);
		expect(writes.join("")).toContain("\x1b[?1003h");
	});

	it("keeps wheel and click reports when motion is dropped (one mouse mode in iTerm2/2041)", () => {
		vi.stubEnv("PI_TUI_MOUSE_SCROLL", "1");
		start();
		terminal?.setMouseMotionReporting(true);
		writes = [];
		terminal?.setMouseMotionReporting(false);
		const out = writes.join("");
		// Resetting 1003 alone leaves 2041 with no mouse mode at all.
		expect(out).toContain("\x1b[?1003l");
		expect(out.indexOf("\x1b[?1000h")).toBeGreaterThan(
			out.indexOf("\x1b[?1003l"),
		);
		expect(out).toContain("\x1b[?1006h");
	});

	it("reasserts and disables motion together with mouse reporting", () => {
		vi.stubEnv("PI_TUI_MOUSE_SCROLL", "1");
		start();
		terminal?.setMouseMotionReporting(true);
		writes = [];
		terminal?.reassertMouseReporting();
		expect(writes.join("")).toContain("\x1b[?1000h\x1b[?1003h\x1b[?1006h");
		writes = [];
		terminal?.stop();
		expect(writes.join("")).toContain("\x1b[?1003l\x1b[?1006l\x1b[?1000l");
	});
});
