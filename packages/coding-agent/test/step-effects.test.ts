import { describe, expect, it } from "vitest";
import {
	PLAN_STEP_EVENT_CUSTOM_TYPE,
	type PlanStepSnapshot,
} from "../src/core/plan-steps/plan-steps.js";
import {
	projectStepEffects,
	type StepEffectsEntry,
	summarizeStepEffects,
} from "../src/core/plan-steps/step-effects.js";
import {
	bashPurpose,
	getTraceSection,
	normalizeEffectCommand,
} from "../src/core/tool-effects.js";

const SNAPSHOT: PlanStepSnapshot = {
	source: "own",
	listId: "own:1",
	planLabel: "Work",
	steps: [
		{ id: "1", label: "Trace", status: "done" },
		{ id: "2", label: "Implement", status: "active" },
	],
};
const call = (
	id: string,
	name: string,
	args: Readonly<Record<string, unknown>> = {},
) => ({ type: "toolCall", id, name, arguments: args });
const assistant = (
	...content: ReturnType<typeof call>[]
): StepEffectsEntry => ({
	type: "message",
	message: { role: "assistant", content },
});
const result = (
	toolCallId: string,
	isError = false,
	details?: unknown,
): StepEffectsEntry => ({
	type: "message",
	message: { role: "toolResult", toolCallId, isError, details },
});
const status = (
	stepId: string,
	status: "active" | "done" = "active",
	listId = "own:1",
): StepEffectsEntry => ({
	type: "custom",
	customType: PLAN_STEP_EVENT_CUSTOM_TYPE,
	data: {
		schemaVersion: 1,
		type: "plan_step.list_status",
		listId,
		stepId,
		status,
		at: "2026-11-02T01:00:00.000Z",
	},
});

describe("shared effect classifier", () => {
	it.each(["git status --short", "git diff", "echo done"])(
		"%s is Ran, not a check",
		(command) => {
			expect(getTraceSection("bash", { command })).toBe("execute");
		},
	);
	it.each([
		"node_modules/.bin/tsgo --noEmit",
		"./node_modules/.bin/vitest run",
		"tsc --noEmit",
		"pnpm run lint",
		"yarn check",
		"pytest",
		"swift test",
	])("%s uses the core check detector", (command) => {
		expect(getTraceSection("bash", { command })).toBe("verify");
	});
	it("labels a command's purpose without raw-command fallback", () => {
		expect(bashPurpose("git status --short")).toBe("worktree status");
		expect(bashPurpose("./node_modules/.bin/tsgo --noEmit")).toBe("typecheck");
		expect(bashPurpose("./private-script --token something")).toBeUndefined();
	});
	it("normalizes unquoted spacing without merging different quoted arguments", () => {
		expect(normalizeEffectCommand(" npm   test  ")).toBe("npm test");
		expect(normalizeEffectCommand("npm test -- 'a  b'")).not.toBe(
			normalizeEffectCommand("npm test -- 'a b'"),
		);
	});
});

describe("projectStepEffects", () => {
	it.each([true, false])(
		"same-message attribution follows call order, results reversed=%s",
		(reversed) => {
			const first = result("read", false);
			const entries = [
				assistant(
					call("start1", "plan_step", { action: "start", step: "1" }),
					call("read", "read", { path: "a.ts" }),
					call("start2", "plan_step", { action: "start", step: "2" }),
					call("edit", "edit", { path: "b.ts" }),
				),
				status("1"),
				result("start1"),
				...(reversed ? [] : [first]),
				status("2"),
				result("start2"),
				result("edit", false, { diff: "-1 old\n+1 new\n+2 next" }),
				...(reversed ? [first] : []),
			];
			const effects = projectStepEffects(entries, SNAPSHOT);
			expect(summarizeStepEffects(effects.get("1"))).toBe("read 1");
			expect(summarizeStepEffects(effects.get("2"))).toBe("changed 1");
			expect(effects.get("2")?.changed[0]).toMatchObject({
				target: "b.ts",
				added: 2,
				removed: 1,
			});
		},
	);

	it("replacement declarations and repeated starts remain call-ordered even when all results are reversed", () => {
		const declaration = (listId: string): StepEffectsEntry => ({
			type: "custom",
			customType: PLAN_STEP_EVENT_CUSTOM_TYPE,
			data: {
				schemaVersion: 1,
				type: "plan_step.list_declared",
				listId,
				steps: [
					{ id: "1", label: "One" },
					{ id: "2", label: "Two" },
				],
				at: "2026-11-02T01:00:00.000Z",
			},
		});
		const entries = [
			assistant(
				call("declare-old", "plan_step", {
					action: "declare",
					steps: ["One", "Two"],
				}),
				call("start-old", "plan_step", { action: "start", step: "1" }),
				call("old-read", "read", { path: "old" }),
				call("declare-new", "plan_step", {
					action: "declare",
					steps: ["One", "Two"],
				}),
				call("start-new", "plan_step", { action: "start", step: "1" }),
				call("repeat-new", "plan_step", { action: "start", step: "1" }),
				call("new-read", "read", { path: "new" }),
				call("start-two", "plan_step", { action: "start", step: "2" }),
				call("two-read", "read", { path: "two" }),
				call("start-one-again", "plan_step", { action: "start", step: "1" }),
			),
			declaration("old-list"),
			status("1", "active", "old-list"),
			declaration("own:1"),
			status("1"),
			status("2"),
			status("1"),
			...[
				"start-one-again",
				"two-read",
				"start-two",
				"new-read",
				"repeat-new",
				"start-new",
				"declare-new",
				"old-read",
				"start-old",
				"declare-old",
			].map((id) => result(id)),
		];
		const effects = projectStepEffects(entries, SNAPSHOT);
		expect(effects.get("1")?.read.map((item) => item.target)).toEqual(["new"]);
		expect(effects.get("2")?.read.map((item) => item.target)).toEqual(["two"]);
		expect(effects.get("before")).toBeUndefined();
	});

	it("failed and pending step calls do not move attribution", () => {
		const effects = projectStepEffects(
			[
				assistant(call("start1", "plan_step", { action: "start", step: "1" })),
				status("1"),
				result("start1"),
				assistant(
					call("fail", "plan_step", { action: "start", step: "2" }),
					call("read", "read", { path: "a" }),
					call("pending", "plan_step", { action: "start", step: "2" }),
				),
				result("fail", true),
				result("read"),
			],
			SNAPSHOT,
		);
		expect(summarizeStepEffects(effects.get("1"))).toBe("read 1");
		expect(effects.has("2")).toBe(false);
	});

	it("done leaves no active step and unassigned calls go before the list", () => {
		const effects = projectStepEffects(
			[
				assistant(
					call("initial", "read", { path: "before.ts" }),
					call("start", "plan_step", { action: "start", step: "1" }),
					call("inside", "read", { path: "inside.ts" }),
					call("done", "plan_step", { action: "done", step: "1" }),
					call("after", "read", { path: "after.ts" }),
				),
				result("initial"),
				status("1"),
				result("start"),
				result("inside"),
				status("1", "done"),
				result("done"),
				result("after"),
			],
			SNAPSHOT,
		);
		expect(effects.get("before")?.read.map((item) => item.target)).toEqual([
			"before.ts",
			"after.ts",
		]);
		expect(effects.get("1")?.read.map((item) => item.target)).toEqual([
			"inside.ts",
		]);
	});

	it.each([true, false])(
		"the latest check call decides passed=%s, not the last result",
		(passed) => {
			const effects = projectStepEffects(
				[
					assistant(call("start", "plan_step", { action: "start", step: "1" })),
					status("1"),
					result("start"),
					assistant(
						call("older", "bash", { command: "npm   test" }),
						call("latest", "bash", { command: "npm test" }),
						call("other", "bash", { command: "tsgo --noEmit" }),
					),
					result("latest", !passed),
					result("older", passed),
					result("other", true),
				],
				SNAPSHOT,
			);
			const checks = effects.get("1")?.checked;
			expect(checks).toHaveLength(2);
			expect(
				checks?.find((check) => check.command === "npm test"),
			).toMatchObject({ passed, toolCallId: "latest" });
			expect(checks?.[0]?.passed).toBe(false);
			expect(summarizeStepEffects(effects.get("1"))).toBe(
				`checked ${passed ? 1 : 0} of 2`,
			);
		},
	);

	it("counts distinct successful paths, writes without diff counts, and git commands as Ran", () => {
		const effects = projectStepEffects(
			[
				assistant(call("start", "plan_step", { action: "start", step: "2" })),
				status("2"),
				result("start"),
				assistant(
					call("r1", "read", { path: "a" }),
					call("r2", "read", { path: "a" }),
					call("badread", "read", { path: "bad" }),
					call("w", "write", { path: "b" }),
					call("badedit", "edit", { path: "c" }),
					call("git", "bash", { command: "git status --short" }),
				),
				result("r1"),
				result("r2"),
				result("badread", true),
				result("w", false, { path: "b", beforeHash: "x", afterHash: "y" }),
				result("badedit", true),
				result("git"),
			],
			SNAPSHOT,
		);
		expect(summarizeStepEffects(effects.get("2"))).toBe(
			"changed 1 · read 1 · ran 1",
		);
		expect(effects.get("2")?.changed[0]).toEqual({
			target: "b",
			toolCallId: "w",
			written: true,
		});
		expect(effects.get("2")?.ran[0]?.label).toBe("worktree status");
	});

	it("does not use stale-list status events or infer effects from assistant text", () => {
		const effects = projectStepEffects(
			[
				assistant(call("start", "plan_step", { action: "start", step: "1" })),
				status("1", "active", "old-list"),
				result("start"),
				{
					type: "message",
					message: {
						role: "assistant",
						content: [
							{ type: "text", text: "Changed 5 files. All checks passed." },
						],
					},
				},
				assistant(
					call("old-read", "read", { path: "old-owned-work" }),
					call("old-done", "plan_step", { action: "done", step: "1" }),
					call("read", "read", { path: "current" }),
				),
				result("old-read"),
				status("1", "done", "old-list"),
				result("old-done"),
				result("read"),
			],
			SNAPSHOT,
		);
		expect(effects.get("1")).toBeUndefined();
		expect(summarizeStepEffects(effects.get("before"))).toBe("read 1");
	});

	it("does not present partial diff totals after a mutation omitted its diff", () => {
		const effects = projectStepEffects(
			[
				assistant(
					call("missing", "edit", { path: "a" }),
					call("known", "edit", { path: "a" }),
				),
				result("missing"),
				result("known", false, { diff: "+1 new" }),
			],
			SNAPSHOT,
		);
		expect(effects.get("before")?.changed[0]).toEqual({
			target: "a",
			toolCallId: "known",
			written: false,
		});
	});

	it("counts each fetched target without counting failed inspection as a read", () => {
		const effects = projectStepEffects(
			[
				assistant(
					call("fetch", "mcp__exa__web_fetch_exa", {
						urls: ["https://a.test/one", "https://b.test/two"],
					}),
				),
				result("fetch"),
			],
			SNAPSHOT,
		);
		expect(effects.get("before")?.read.map((item) => item.target)).toEqual([
			"https://a.test/one",
			"https://b.test/two",
		]);
	});

	it("does not count pending mutations or omitted large-file diff statistics as changed lines", () => {
		const effects = projectStepEffects(
			[
				assistant(
					call("pending", "write", { path: "not-written" }),
					call("big", "edit", { path: "big" }),
				),
				result("big", false, {
					diff: "+10000 lines, -10000 lines (diff omitted for large file)",
				}),
			],
			SNAPSHOT,
		);
		expect(effects.get("before")?.changed).toEqual([
			{ target: "big", toolCallId: "big", written: false },
		]);
	});
});
