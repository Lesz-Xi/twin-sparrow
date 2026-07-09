import { theme } from "../theme/theme.js";

/**
 * Thought aperture lead glyph — static hexagon from the thinking morph family.
 * Prefer widely available geometric codepoints; fallback if a font tofus: ◈ then ·
 */
export const THOUGHT_APERTURE_GLYPH = "⬡";

const MAX_CHILDREN = 4;

function stripThoughtBullet(line: string): string {
	return line.replace(/^[-›]\s+/, "").trim();
}

/**
 * Format a thinking / rationale summary as an aperture instrument block:
 *
 *   ⬡  Title of the thought
 *      · first branch concept
 *      · second branch concept
 *
 * Shared by assistant-message thinking display and tool-trace stream summary
 * so the stream never diverges on icon or branch grammar.
 */
export function formatThoughtAperture(summary: string): string {
	const lines = summary
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
	if (lines.length === 0) {
		return "";
	}

	const firstLine = lines[0] ?? "";
	const firstLineIsBullet = /^[-›]\s+/.test(firstLine);
	const title = firstLineIsBullet ? "Reasoning" : stripThoughtBullet(firstLine);
	const children = (firstLineIsBullet ? lines : lines.slice(1))
		.map(stripThoughtBullet)
		.filter(Boolean)
		.slice(0, MAX_CHILDREN);

	// Lead: muted hex + normal-weight title (seijaku — no bold costume)
	const output = [
		`${theme.fg("muted", THOUGHT_APERTURE_GLYPH)}  ${theme.fg("text", title)}`,
	];
	for (const child of children) {
		// Branch concepts as dim dots — not box-drawing ├─/└─
		output.push(`${theme.fg("dim", "   ·")} ${theme.fg("muted", child)}`);
	}
	return output.join("\n");
}
