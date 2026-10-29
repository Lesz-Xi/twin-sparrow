import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	AurelianTabStatusReporter,
	aurelianFailureDetail,
	formatAurelianTabStatus,
} from "../src/modes/interactive/aurelian-tab-status.js";

const OSC = "\x1b]21337;";
const BEL = "\x07";

describe("formatAurelianTabStatus", () => {
	it("writes one OSC 21337 sequence with the state and the detail", () => {
		expect(formatAurelianTabStatus("waiting", "approve: push PR #14")).toBe(
			`${OSC}status=waiting;detail=approve: push PR #14${BEL}`,
		);
	});

	it("escapes the separators 2041 reads, so a detail cannot add fields", () => {
		expect(formatAurelianTabStatus("waiting", "a;status=idle\\b")).toBe(
			`${OSC}status=waiting;detail=a\\;status=idle\\\\b${BEL}`,
		);
	});

	it("keeps the detail on one line, without anything that would end the sequence", () => {
		const sequence = formatAurelianTabStatus(
			"failed",
			"line one\nline\u0007two\u001b[31m",
		);
		expect(sequence).toBe(
			`${OSC}status=failed;detail=line one line two [31m${BEL}`,
		);
		expect(sequence.slice(0, -1)).not.toContain(BEL);
		expect(sequence.slice(1)).not.toContain("\x1b");
	});

	it("shortens a long detail", () => {
		const sequence = formatAurelianTabStatus("waiting", "x".repeat(400));
		const detail = sequence.slice(sequence.indexOf("detail=") + 7, -1);
		expect(detail.length).toBe(160);
		expect(detail.endsWith("…")).toBe(true);
	});

	it("never cuts through a character", () => {
		const sequence = formatAurelianTabStatus(
			"waiting",
			`${"x".repeat(158)}👋🏽 tail`,
		);
		const detail = sequence.slice(sequence.indexOf("detail=") + 7, -1);
		expect(Array.from(detail).length).toBe(160);
		// No lone surrogate (String.prototype.isWellFormed is ES2024).
		expect(detail).not.toMatch(
			/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/,
		);
	});

	it("clears the detail when there is none", () => {
		expect(formatAurelianTabStatus("idle")).toBe(
			`${OSC}status=idle;detail=${BEL}`,
		);
	});
});

describe("AurelianTabStatusReporter", () => {
	it("says nothing outside 2041", () => {
		const written: string[] = [];
		const reporter = new AurelianTabStatusReporter(
			(data) => written.push(data),
			false,
		);
		reporter.report("working");
		reporter.clear();
		expect(written).toEqual([]);
	});

	it("sends a state only when it changes", () => {
		const written: string[] = [];
		const reporter = new AurelianTabStatusReporter(
			(data) => written.push(data),
			true,
		);
		reporter.report("working");
		reporter.report("working");
		reporter.report("waiting", "pick A or B");
		reporter.report("waiting", "pick A or B");
		reporter.report("waiting", "pick C");
		expect(written).toEqual([
			formatAurelianTabStatus("working"),
			formatAurelianTabStatus("waiting", "pick A or B"),
			formatAurelianTabStatus("waiting", "pick C"),
		]);
	});

	it("clears on exit only if it said anything, so a closed agent leaves no mark", () => {
		const silent: string[] = [];
		new AurelianTabStatusReporter((data) => silent.push(data), true).clear();
		expect(silent).toEqual([]);

		const written: string[] = [];
		const reporter = new AurelianTabStatusReporter(
			(data) => written.push(data),
			true,
		);
		reporter.report("working");
		reporter.clear();
		expect(written.at(-1)).toBe(`${OSC}status=;detail=${BEL}`);
	});
});

describe("aurelianFailureDetail", () => {
	it("uses the error's first line", () => {
		expect(aurelianFailureDetail("\n429 rate limited\nretry later")).toBe(
			"429 rate limited",
		);
		expect(aurelianFailureDetail(undefined)).toBe(
			"the turn ended with an error",
		);
	});
});

describe("interactive mode wiring", () => {
	const source = readFileSync(
		new URL("../src/modes/interactive/interactive-mode.ts", import.meta.url),
		"utf8",
	);

	it("speaks only when embedded in 2041", () => {
		expect(source).toMatch(
			/new AurelianTabStatusReporter\(\s*\(data\) => this\.ui\.terminal\.write\(data\),\s*isAurelianEmbeddedTerminal\(\),\s*\)/,
		);
	});

	it("reports working when a turn starts, and idle or failed when it ends", () => {
		expect(source).toMatch(
			/case "agent_start":\s*this\.aurelianTabStatus\.report\("working"\);/,
		);
		expect(source).toMatch(
			/case "agent_end":\s*this\.reportAgentEndToAurelian\(event\);/,
		);
	});

	it("reports waiting while an extension asks you something", () => {
		for (const ask of [
			"showExtensionSelector",
			"showExtensionConfirm",
			"showExtensionInput",
			"showExtensionEditor",
		]) {
			expect(source).toMatch(
				new RegExp(
					`this\\.whileWaitingOnYou\\(title, \\(\\) =>\\s*this\\.${ask}\\(`,
				),
			);
		}
	});

	it("keeps waiting while an earlier question is still open", () => {
		expect(source).toMatch(/this\.openQuestions\.push\(question\);/);
		expect(source).toMatch(
			/const stillOpen = this\.openQuestions\.at\(-1\);\s*if \(stillOpen !== undefined\) \{\s*this\.aurelianTabStatus\.report\("waiting", stillOpen\);/,
		);
	});

	it("clears when the agent stops", () => {
		expect(source).toMatch(
			/\tstop\(\): void \{\s*this\.aurelianTabStatus\.clear\(\);/,
		);
	});
});
