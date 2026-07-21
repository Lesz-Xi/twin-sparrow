import { describe, expect, it } from "vitest";
import { isSessionIdLike, parseArgs } from "../src/cli/args.js";

describe("isSessionIdLike", () => {
	it("accepts full UUIDs", () => {
		expect(isSessionIdLike("019f4a3e-8e67-71a2-9d52-0b12b4956e87")).toBe(true);
		expect(isSessionIdLike("a1b2c3d4-e5f6-7890-abcd-ef1234567890")).toBe(true);
	});

	it("accepts UUID prefixes with dashes", () => {
		expect(isSessionIdLike("019f4a3e")).toBe(true);
		expect(isSessionIdLike("019f4a3e-8e67")).toBe(true);
		expect(isSessionIdLike("019f4a3e-8e67-71a2")).toBe(true);
	});

	it("accepts pure hex prefixes of length >= 8", () => {
		expect(isSessionIdLike("019f4a3e")).toBe(true);
		expect(isSessionIdLike("deadbeef")).toBe(true);
		expect(isSessionIdLike("deadbeefcafebabe")).toBe(true);
	});

	it("rejects free-text messages and short tokens", () => {
		expect(isSessionIdLike("hello")).toBe(false);
		expect(isSessionIdLike("What did we discuss?")).toBe(false);
		expect(isSessionIdLike("abc")).toBe(false);
		expect(isSessionIdLike("deadbee")).toBe(false); // 7 hex chars
		expect(isSessionIdLike("--resume")).toBe(false);
		expect(isSessionIdLike("@file.md")).toBe(false);
		expect(isSessionIdLike("")).toBe(false);
	});
});

describe("parseArgs --resume [id]", () => {
	it("treats bare --resume as picker mode (no resumeSession)", () => {
		const parsed = parseArgs(["--resume"]);
		expect(parsed.resume).toBe(true);
		expect(parsed.resumeSession).toBeUndefined();
	});

	it("consumes a session-id-like token after --resume", () => {
		const id = "019f4a3e-8e67-71a2-9d52-0b12b4956e87";
		const parsed = parseArgs(["--resume", id]);
		expect(parsed.resume).toBe(true);
		expect(parsed.resumeSession).toBe(id);
		expect(parsed.messages).toEqual([]);
	});

	it("consumes hex prefixes after -r", () => {
		const parsed = parseArgs(["-r", "019f4a3e"]);
		expect(parsed.resume).toBe(true);
		expect(parsed.resumeSession).toBe("019f4a3e");
	});

	it("does not consume free-text after --resume (leaves as message)", () => {
		const parsed = parseArgs(["--resume", "What did we discuss?"]);
		expect(parsed.resume).toBe(true);
		expect(parsed.resumeSession).toBeUndefined();
		expect(parsed.messages).toEqual(["What did we discuss?"]);
	});

	it("allows a message after a resume id", () => {
		const id = "019f4a3e-8e67-71a2-9d52-0b12b4956e87";
		const parsed = parseArgs(["--resume", id, "continue from here"]);
		expect(parsed.resumeSession).toBe(id);
		expect(parsed.messages).toEqual(["continue from here"]);
	});
});
