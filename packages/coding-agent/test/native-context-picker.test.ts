import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", async () => {
	const { promisify } = await import("node:util");
	return { execFile: Object.assign(() => {}, { [promisify.custom]: execute }) };
});

import {
	CONTEXT_PICKER_SCRIPT,
	chooseContextPath,
	parseContextPickerResult,
} from "../src/modes/interactive/native-context-picker.js";

beforeEach(() => {
	execute.mockReset();
	vi.stubEnv("SSH_CONNECTION", "");
	vi.stubEnv("SSH_TTY", "");
});
afterEach(() => vi.unstubAllEnvs());

it("accepts selected absolute paths without decoding or executing their characters", () => {
	const candidate = '/tmp/a "quoted" file; $(echo no).txt';
	expect(parseContextPickerResult(JSON.stringify([candidate]))).toEqual({
		kind: "selected",
		path: candidate,
	});
	expect(parseContextPickerResult("[]")).toEqual({ kind: "cancelled" });
	expect(parseContextPickerResult('["/one", "/two"]')).toEqual({
		kind: "selected",
		path: "/one",
		paths: ["/one", "/two"],
	});
	for (const input of ['["relative"]', "[null]", "{}", "null", "bad output"])
		expect(() => parseContextPickerResult(input)).toThrow();
});
it("configures native multi-selection without automatic admission", () => {
	expect(CONTEXT_PICKER_SCRIPT).toContain("$.NSOpenPanel.openPanel");
	expect(CONTEXT_PICKER_SCRIPT).toContain("panel.canChooseFiles = true");
	expect(CONTEXT_PICKER_SCRIPT).toContain("panel.canChooseDirectories = true");
	expect(CONTEXT_PICKER_SCRIPT).toContain(
		"panel.allowsMultipleSelection = true",
	);
	expect(CONTEXT_PICKER_SCRIPT).toContain("panel.resolvesAliases = false");
	expect(CONTEXT_PICKER_SCRIPT).toContain(
		"Nothing is attached until you confirm",
	);
});
it("uses manual entry on remote terminals without starting a local dialog", async () => {
	vi.stubEnv("SSH_CONNECTION", "remote-session");
	expect((await chooseContextPath("/tmp")).kind).toBe("unavailable");
	expect(execute).not.toHaveBeenCalled();
});
describe.skipIf(process.platform !== "darwin")(
	"macOS subprocess boundary",
	() => {
		it("passes cwd as an argument, never as executable source; forwards cancellation", async () => {
			const cwd = '/tmp/a "quoted" folder';
			const controller = new AbortController();
			execute.mockResolvedValue({ stdout: '["/tmp/example.txt"]', stderr: "" });
			expect(await chooseContextPath(cwd, controller.signal)).toEqual({
				kind: "selected",
				path: "/tmp/example.txt",
			});
			expect(execute).toHaveBeenCalledWith(
				"/usr/bin/osascript",
				["-l", "JavaScript", "-e", CONTEXT_PICKER_SCRIPT, cwd],
				expect.objectContaining({
					signal: controller.signal,
					timeout: 120000,
					maxBuffer: 32768,
					encoding: "utf8",
				}),
			);
		});
		it("returns cancellation without surfacing an error or fallback dialog", async () => {
			execute.mockResolvedValue({ stdout: "[]\n", stderr: "" });
			expect(await chooseContextPath("/tmp")).toEqual({ kind: "cancelled" });
			const controller = new AbortController();
			controller.abort();
			execute.mockRejectedValue(new Error("abort"));
			expect(await chooseContextPath("/tmp", controller.signal)).toEqual({
				kind: "cancelled",
			});
		});
		it("offers manual entry for timeout, unavailable automation, or malformed output", async () => {
			execute.mockRejectedValueOnce(new Error("timeout"));
			expect((await chooseContextPath("/tmp")).kind).toBe("unavailable");
			execute.mockResolvedValueOnce({ stdout: "not JSON", stderr: "" });
			expect((await chooseContextPath("/tmp")).kind).toBe("unavailable");
		});
	},
);
