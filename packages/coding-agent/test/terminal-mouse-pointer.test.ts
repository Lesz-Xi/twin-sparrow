import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProcessTerminal } from "../../tui/src/terminal.js";

let terminal: ProcessTerminal | undefined;
let writes: string[] = [];
const CLASSIC_ARROW = [
	"\x1b]22;default\x07",
	"\x1b]22;left_ptr\x07",
	"\x1b]22;arrow\x07",
];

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
		"requests the classic arrow, not the custom hand, for %s",
		(key) => {
			vi.stubEnv(key, "1");
			start();
			expect(shapes()).toEqual(CLASSIC_ARROW);
		},
	);

	it("keeps the classic arrow behavior in other terminal hosts", () => {
		start();
		expect(shapes()).toEqual(CLASSIC_ARROW);
	});

	it("keeps the classic arrow with an explicit Aurelian host profile", () => {
		vi.stubEnv("PI_TUI_HOST", "aurelian");
		start();
		expect(shapes()).toEqual(CLASSIC_ARROW);
	});

	it("resets host ownership on stop and restores the classic arrow on restart", () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
		start();
		terminal?.stop();
		expect(shapes().at(-1)).toBe("\x1b]22;\x07");
		writes = [];
		start();
		expect(shapes()).toEqual(CLASSIC_ARROW);
	});
});
