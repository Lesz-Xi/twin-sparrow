/**
 * Skill gate display — quiet instrument chrome for protocol/role acknowledgment lines.
 *
 * Model skills still emit exact enforcement strings; the transcript renders them as
 * load-bearing gate state (skill + sources/roles), not protocol cosplay.
 */

import { theme } from "../theme/theme.js";
import { GLYPH_SKILLS } from "./help-instrument.js";

export type SkillGateKind = "protocol" | "roles";

export type SkillGateLine = {
	readonly kind: SkillGateKind;
	readonly name: string;
	readonly details: readonly string[];
};

const PROTOCOL_LINE =
	/^\[([^\]]+)\]\s*Protocol engaged\.\s*Source skills required:\s*(.+?)\.?\s*$/i;
const ROLES_LINE = /^\[([^\]]+)\]\s*Active roles:\s*(.+?)\.?\s*$/i;

function splitList(raw: string): string[] {
	return raw
		.split(/,|\band\b/i)
		.map((part) => part.trim())
		.filter(Boolean);
}

/** Compress role titles into short instrument tokens. */
export function compressRoleLabel(role: string): string {
	return role
		.replace(/\bSenior\b/gi, "")
		.replace(/\bJunior\b/gi, "")
		.replace(/\bFull[-\s]?Stack\b/gi, "full-stack")
		.replace(/\bTypeScript\b/gi, "typescript")
		.replace(/\bBackend\b/gi, "backend")
		.replace(/\bFrontend\b/gi, "frontend")
		.replace(/\bCode\s+Reviewer\b/gi, "review")
		.replace(/\bEngineer\b/gi, "")
		.replace(/\bSpecialist\b/gi, "")
		.replace(/\bReviewer\b/gi, "review")
		.replace(/\s{2,}/g, " ")
		.trim()
		.toLowerCase()
		.replace(/^-+|-+$/g, "");
}

export function parseSkillGateLine(line: string): SkillGateLine | undefined {
	const trimmed = line.trim();
	if (!trimmed) return undefined;

	const protocol = trimmed.match(PROTOCOL_LINE);
	if (protocol) {
		const name = (protocol[1] ?? "").trim();
		const details = splitList(protocol[2] ?? "");
		if (!name || details.length === 0) return undefined;
		return { kind: "protocol", name, details };
	}

	const roles = trimmed.match(ROLES_LINE);
	if (roles) {
		const name = (roles[1] ?? "").trim();
		const details = splitList(roles[2] ?? "")
			.map(compressRoleLabel)
			.filter(Boolean);
		if (!name || details.length === 0) return undefined;
		return { kind: "roles", name, details };
	}

	return undefined;
}

const MAX_ROLE_CHIPS = 6;

function visibleLen(text: string): number {
	return text.replace(/\x1b\[[0-9;]*m/g, "").length;
}

/**
 * Format one skill gate as quiet craft chrome:
 *
 *   ✦ architect-review  · oppus-reasoning-contract · expert-engineer
 */
export function formatSkillGateLine(gate: SkillGateLine): string {
	const lead = `${theme.fg("muted", GLYPH_SKILLS)}  ${theme.fg("text", gate.name)}`;
	const chips = gate.details.join(" · ");
	if (!chips) {
		return lead;
	}
	// Single line when short; two-line instrument when many sources/roles
	const single = `${lead}  ${theme.fg("dim", "·")} ${theme.fg("muted", chips)}`;
	if (visibleLen(single) <= 88) {
		return single;
	}
	return `${lead}\n${theme.fg("dim", "   ·")} ${theme.fg("muted", chips)}`;
}

type MergedSkillGate = {
	readonly name: string;
	readonly sources: string[];
	readonly roles: string[];
};

/**
 * Merge protocol + roles for the same skill name into one instrument block.
 * Avoids dual ✦ lines (protocol costume stacked on roles costume).
 *
 *   ✦ architect-review  · oppus-reasoning-contract · expert-engineer
 *      · backend · typescript · review · refactor · security
 */
export function formatSkillGateLines(gates: readonly SkillGateLine[]): string {
	if (gates.length === 0) {
		return "";
	}

	const order: string[] = [];
	const byName = new Map<string, MergedSkillGate>();

	for (const gate of gates) {
		const key = gate.name.trim().toLowerCase();
		if (!key) continue;
		let merged = byName.get(key);
		if (!merged) {
			merged = { name: gate.name.trim(), sources: [], roles: [] };
			byName.set(key, merged);
			order.push(key);
		}
		const target = gate.kind === "protocol" ? merged.sources : merged.roles;
		for (const detail of gate.details) {
			const d = detail.trim();
			if (!d) continue;
			const exists = target.some((x) => x.toLowerCase() === d.toLowerCase());
			if (!exists) target.push(d);
		}
	}

	const blocks: string[] = [];
	for (const key of order) {
		const merged = byName.get(key);
		if (!merged) continue;

		const lead = `${theme.fg("muted", GLYPH_SKILLS)}  ${theme.fg("text", merged.name)}`;
		const sourceLine =
			merged.sources.length > 0
				? `${lead}  ${theme.fg("dim", "·")} ${theme.fg("muted", merged.sources.join(" · "))}`
				: lead;

		const roleDetails =
			merged.roles.length > MAX_ROLE_CHIPS
				? [
						...merged.roles.slice(0, MAX_ROLE_CHIPS),
						`+${merged.roles.length - MAX_ROLE_CHIPS}`,
					]
				: merged.roles;
		const roleLine =
			roleDetails.length > 0
				? `${theme.fg("dim", "   ·")} ${theme.fg("muted", roleDetails.join(" · "))}`
				: "";

		// Prefer one line when sources fit and there are no separate roles
		if (!roleLine && visibleLen(sourceLine) <= 96) {
			blocks.push(sourceLine);
			continue;
		}
		if (merged.sources.length === 0 && roleLine) {
			// Roles-only: lead + role chips
			const single = `${lead}  ${theme.fg("dim", "·")} ${theme.fg("muted", roleDetails.join(" · "))}`;
			blocks.push(visibleLen(single) <= 96 ? single : `${lead}\n${roleLine}`);
			continue;
		}
		blocks.push(roleLine ? `${sourceLine}\n${roleLine}` : sourceLine);
	}

	return blocks.join("\n");
}

export type SkillGateExtract = {
	/** Structured gates peeled from the text (order preserved, adjacent deduped by name+kind). */
	readonly gates: SkillGateLine[];
	/** Remaining prose with protocol/role lines removed. */
	readonly remainder: string;
};

/**
 * Peel skill-gate acknowledgment lines from assistant text.
 * Returns gates for instrument chrome and remainder for Markdown/prose.
 */
export function extractSkillGateFromText(text: string): SkillGateExtract {
	const lines = text.replace(/\r\n/g, "\n").split("\n");
	const gates: SkillGateLine[] = [];
	const remainderLines: string[] = [];
	const seen = new Set<string>();

	for (const line of lines) {
		const gate = parseSkillGateLine(line);
		if (gate) {
			const key = `${gate.kind}:${gate.name.toLowerCase()}`;
			if (!seen.has(key)) {
				seen.add(key);
				gates.push(gate);
			}
			continue;
		}
		remainderLines.push(line);
	}

	const remainder = remainderLines
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();

	return { gates, remainder };
}
