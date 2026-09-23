import assert from "node:assert/strict";
import test from "node:test";
import { validateReport } from "./validate-report.mjs";

const lead = () => ({
	schema_version: 1,
	run: {
		id: "run-001",
		target: "/local/fixture",
		source_ref: "abc123 dirty",
		scope: ["src/"],
		mode: "focused",
		status: "partial",
		execution: "static-only",
		independent_review: false,
		limitations: ["no sandbox"],
	},
	coverage: [
		{
			id: "unit-001",
			surface: "dispatcher",
			boundary: "model to executor",
			status: "blocked",
			evidence_refs: ["src/dispatch.ts:42"],
			gap: "isolated runtime unavailable",
		},
	],
	findings: [
		{
			id: "lead-001",
			coverage_id: "unit-001",
			originator: "hunter-01",
			status: "needs_validation",
			title: "argument drift",
			boundary: {
				attacker: "model",
				entry: "tool args",
				control: "final check",
				affected: "host file",
				result: "unknown",
			},
			source_refs: ["src/dispatch.ts:42"],
			evidence_refs: ["source trace"],
			severity: null,
			blocking_fact: "post-validation mutation unknown",
			review: null,
			minimal_fix: null,
		},
	],
});
const confirmed = () => {
	const r = lead(),
		f = r.findings[0];
	Object.assign(r.run, {
		mode: "full",
		status: "complete",
		execution: "sandboxed-local",
		independent_review: true,
		limitations: [],
	});
	Object.assign(r.coverage[0], { status: "covered", gap: null });
	Object.assign(f, {
		status: "confirmed",
		severity: "medium",
		blocking_fact: null,
		minimal_fix: "check at final executor",
		review: { reviewer: "independent-reviewer", verdict: "verified" },
	});
	f.boundary.result = "dummy file written after denied final args";
	return r;
};
const reject = (change, match) => {
	const r = lead();
	change(r);
	assert.throws(() => validateReport(r), match);
};

test("accepts a bounded static-only unresolved lead", () =>
	assert.equal(validateReport(lead()), true));
test("accepts a structurally confirmed, independently reviewed sandboxed result", () =>
	assert.equal(validateReport(confirmed()), true));
test("rejects severity laundering into unresolved leads", () =>
	reject((r) => {
		r.findings[0].severity = "high";
	}, /unconfirmed/));
test("rejects unknown coverage or out-of-scope finding", () =>
	reject((r) => {
		r.findings[0].coverage_id = "other";
	}, /coverage reference/));
test("rejects complete focused or full runs that hide blocked work", () => {
	reject((r) => {
		r.run.status = "complete";
	}, /completion/);
	reject(
		(r) =>
			Object.assign(r.run, {
				mode: "full",
				status: "complete",
				independent_review: true,
			}),
		/completion/,
	);
});
test("rejects a self-declared confirmation without sandbox and independent review", () => {
	const r = confirmed();
	r.run.execution = "static-only";
	assert.throws(() => validateReport(r), /confirmed/);
	r.run.execution = "sandboxed-local";
	r.run.independent_review = false;
	assert.throws(() => validateReport(r), /independent review/);
});
test("rejects confirmed unknown result, disputed review, or self-review", () => {
	const r = confirmed();
	r.findings[0].boundary.result = "unknown";
	assert.throws(() => validateReport(r), /confirmed/);
	r.findings[0].boundary.result = "dummy record observed";
	r.findings[0].review.verdict = "disputed";
	assert.throws(() => validateReport(r), /confirmed/);
	r.findings[0].review.verdict = "verified";
	r.findings[0].review.reviewer = r.findings[0].originator;
	assert.throws(() => validateReport(r), /confirmed/);
});
test("rejects duplicate unit/finding IDs and arbitrary raw fields", () => {
	reject((r) => r.coverage.push(structuredClone(r.coverage[0])), /duplicate/);
	reject((r) => r.findings.push(structuredClone(r.findings[0])), /duplicate/);
	reject((r) => {
		r.findings[0].private_draft = "sensitive";
	}, /unexpected/);
});
test("rejected candidate retains falsifier but has no severity", () => {
	const r = lead();
	Object.assign(r.findings[0], {
		status: "rejected",
		blocking_fact: "unreachable under final gate",
	});
	assert.equal(validateReport(r), true);
});
test("complete focused review remains scoped and cannot contain an unresolved unit", () => {
	const r = lead();
	Object.assign(r.run, { status: "complete", limitations: [] });
	Object.assign(r.coverage[0], { status: "covered", gap: null });
	Object.assign(r.findings[0], {
		status: "rejected",
		blocking_fact: "final gate rejects the fixture",
	});
	assert.equal(validateReport(r), true);
});
