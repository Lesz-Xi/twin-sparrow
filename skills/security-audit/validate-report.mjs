#!/usr/bin/env node
/** Structural audit-report checks. This does not attest evidence or reviewer identity. */
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const choices = (value, allowed, label) => {
	if (!allowed.includes(value)) throw new Error(`${label}: invalid value`);
};
const object = (value, label) => {
	if (value === null || typeof value !== "object" || Array.isArray(value))
		throw new Error(`${label}: object required`);
};
const keys = (value, expected, label) => {
	object(value, label);
	if (Object.keys(value).sort().join("|") !== [...expected].sort().join("|"))
		throw new Error(`${label}: unexpected or missing fields`);
};
const text = (value, label) => {
	if (typeof value !== "string" || !value.trim() || value.length > 4096)
		throw new Error(`${label}: nonempty bounded text required`);
};
const texts = (value, label, nonempty = false) => {
	if (
		!Array.isArray(value) ||
		(nonempty && value.length === 0) ||
		value.length > 10000
	)
		throw new Error(`${label}: bounded array required`);
	for (const [index, item] of value.entries()) text(item, `${label}[${index}]`);
};
const optionalText = (value, label) => {
	if (value !== null) text(value, label);
};
const unique = (id, seen, label) => {
	text(id, label);
	if (seen.has(id)) throw new Error(`${label}: duplicate id`);
	seen.add(id);
};

export function validateReport(report) {
	keys(report, ["schema_version", "run", "coverage", "findings"], "report");
	if (report.schema_version !== 1)
		throw new Error("schema_version: unsupported");
	const run = report.run;
	keys(
		run,
		[
			"id",
			"target",
			"source_ref",
			"scope",
			"mode",
			"status",
			"execution",
			"independent_review",
			"limitations",
		],
		"run",
	);
	for (const field of ["id", "target", "source_ref"])
		text(run[field], `run.${field}`);
	texts(run.scope, "run.scope", true);
	texts(run.limitations, "run.limitations");
	choices(run.mode, ["focused", "full"], "run.mode");
	choices(run.status, ["complete", "partial", "blocked"], "run.status");
	choices(run.execution, ["static-only", "sandboxed-local"], "run.execution");
	if (typeof run.independent_review !== "boolean")
		throw new Error("run.independent_review: boolean required");
	if (
		!run.independent_review &&
		run.status === "complete" &&
		run.mode === "full"
	)
		throw new Error("full completion requires independent review");
	if (
		!Array.isArray(report.coverage) ||
		report.coverage.length === 0 ||
		report.coverage.length > 10000
	)
		throw new Error("coverage: nonempty bounded array required");
	if (!Array.isArray(report.findings) || report.findings.length > 10000)
		throw new Error("findings: bounded array required");

	const units = new Map();
	const unitIds = new Set();
	for (const unit of report.coverage) {
		keys(
			unit,
			["id", "surface", "boundary", "status", "evidence_refs", "gap"],
			"coverage unit",
		);
		unique(unit.id, unitIds, "coverage.id");
		text(unit.surface, "coverage.surface");
		text(unit.boundary, "coverage.boundary");
		choices(
			unit.status,
			["covered", "partial", "blocked", "out_of_scope"],
			"coverage.status",
		);
		texts(
			unit.evidence_refs,
			"coverage.evidence_refs",
			unit.status === "covered",
		);
		optionalText(unit.gap, "coverage.gap");
		if (
			["partial", "blocked", "out_of_scope"].includes(unit.status) &&
			unit.gap === null
		)
			throw new Error("uncovered unit requires gap");
		if (unit.status === "covered" && unit.gap !== null)
			throw new Error("covered unit cannot have gap");
		units.set(unit.id, unit);
	}
	const ids = new Set();
	for (const finding of report.findings) {
		keys(
			finding,
			[
				"id",
				"coverage_id",
				"originator",
				"status",
				"title",
				"boundary",
				"source_refs",
				"evidence_refs",
				"severity",
				"blocking_fact",
				"review",
				"minimal_fix",
			],
			"finding",
		);
		unique(finding.id, ids, "finding.id");
		text(finding.coverage_id, "finding.coverage_id");
		text(finding.originator, "finding.originator");
		const unit = units.get(finding.coverage_id);
		if (!unit || unit.status === "out_of_scope")
			throw new Error("finding: invalid coverage reference");
		choices(
			finding.status,
			["confirmed", "needs_validation", "rejected"],
			"finding.status",
		);
		text(finding.title, "finding.title");
		keys(
			finding.boundary,
			["attacker", "entry", "control", "affected", "result"],
			"finding.boundary",
		);
		for (const key of ["attacker", "entry", "control", "affected", "result"])
			text(finding.boundary[key], `boundary.${key}`);
		texts(finding.source_refs, "finding.source_refs", true);
		texts(finding.evidence_refs, "finding.evidence_refs", true);
		optionalText(finding.severity, "finding.severity");
		optionalText(finding.blocking_fact, "finding.blocking_fact");
		optionalText(finding.minimal_fix, "finding.minimal_fix");
		if (finding.review !== null) {
			keys(finding.review, ["reviewer", "verdict"], "finding.review");
			text(finding.review.reviewer, "reviewer");
			choices(
				finding.review.verdict,
				["verified", "disputed", "unavailable"],
				"review.verdict",
			);
		}
		if (finding.status === "confirmed") {
			choices(
				finding.severity,
				["critical", "high", "medium", "low", "informational"],
				"finding.severity",
			);
			if (
				finding.blocking_fact !== null ||
				finding.minimal_fix === null ||
				finding.boundary.result === "unknown" ||
				run.execution !== "sandboxed-local" ||
				!run.independent_review ||
				finding.review?.verdict !== "verified" ||
				finding.review.reviewer === finding.originator ||
				unit.status !== "covered"
			)
				throw new Error("confirmed: evidence or independence contract unmet");
		} else {
			if (finding.severity !== null || finding.blocking_fact === null)
				throw new Error(
					"unconfirmed: severity prohibited; falsifier/blocker required",
				);
			if (
				finding.status === "needs_validation" &&
				(finding.boundary.result !== "unknown" || finding.minimal_fix !== null)
			)
				throw new Error("needs_validation: result and fix not established");
		}
	}
	if (
		run.status === "complete" &&
		(report.coverage.some((unit) =>
			["partial", "blocked"].includes(unit.status),
		) ||
			report.findings.some((finding) => finding.status === "needs_validation"))
	) {
		throw new Error("completion cannot hide unresolved in-scope work");
	}
	return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	try {
		if (process.argv.length !== 3)
			throw new Error("usage: node validate-report.mjs <findings.json>");
		const input = process.argv[2];
		const inputStat = statSync(input);
		if (!inputStat.isFile() || inputStat.size > 16 * 1024 * 1024)
			throw new Error("report must be a regular file under 16 MiB");
		validateReport(JSON.parse(readFileSync(input, "utf8")));
		console.log(
			"security-audit report structure: valid (not an evidence attestation)",
		);
	} catch (error) {
		console.error(error instanceof Error ? error.message : "validation failed");
		process.exitCode = 1;
	}
}
