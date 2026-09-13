import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	appearanceFromColorFgBg,
	detectSystemAppearance,
} from "../src/modes/interactive/theme/system-appearance.js";

vi.mock("node:child_process", () => ({ spawnSync: vi.fn() }));
afterEach(() => {
	vi.unstubAllEnvs();
	vi.clearAllMocks();
});

function reply(
	status: number | null,
	stdout: string,
	stderr = "",
	error?: Error,
): void {
	vi.mocked(spawnSync).mockReturnValue({
		pid: 0,
		status,
		signal: null,
		output: [null, stdout, stderr],
		stdout,
		stderr,
		...(error ? { error } : {}),
	});
}

describe("bounded system appearance detection", () => {
	it("reads macOS dark appearance with a timeout", () => {
		reply(0, "Dark\n");
		expect(detectSystemAppearance("darwin")).toBe("dark");
		expect(spawnSync).toHaveBeenCalledWith(
			"/usr/bin/defaults",
			["read", "-g", "AppleInterfaceStyle"],
			expect.objectContaining({ timeout: 300 }),
		);
	});
	it("recognizes the missing macOS dark preference as light", () => {
		reply(
			1,
			"",
			"The domain/default pair of (kCFPreferencesAnyApplication, AppleInterfaceStyle) does not exist",
		);
		expect(detectSystemAppearance("darwin")).toBe("light");
	});
	it("falls back to terminal background if the OS probe fails", () => {
		reply(null, "", "", new Error("timeout"));
		vi.stubEnv("COLORFGBG", "0;15");
		expect(detectSystemAppearance("darwin")).toBe("light");
	});
	it("uses terminal hints on other platforms and dark only when unknown", () => {
		vi.stubEnv("COLORFGBG", "15;0");
		expect(detectSystemAppearance("linux")).toBe("dark");
		expect(spawnSync).not.toHaveBeenCalled();
		vi.stubEnv("COLORFGBG", "");
		expect(detectSystemAppearance("win32")).toBe("dark");
	});
	it.each([
		["0;15", "light"],
		["15;default;0", "dark"],
		["15;232", "dark"],
		["0;255", "light"],
		["0;16", "dark"],
		["0;231", "light"],
		["0;invalid", undefined],
		["0;256", undefined],
	] as const)("parses background from %s", (input, expected) => {
		expect(appearanceFromColorFgBg(input)).toBe(expected);
	});
});
