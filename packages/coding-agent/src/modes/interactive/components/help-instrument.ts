/**
 * Quiet /help instrument — Twin taste list chrome (no markdown table grid).
 * Shared layout helpers for HelpCard and any transcript fallback.
 */
import { truncateToWidth, visibleWidth } from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";

/** List / index instrument (same family as Phase TODO) */
export const GLYPH_HELP = "☰";
/**
 * Skills / command craft mark — spark of capability (not a generic diamond).
 * Distinct from keyboard Shortcuts chrome.
 */
export const GLYPH_SKILLS = "✦";
/** Key / binding column */
export const GLYPH_KEY = "⌨";
/** Action / consequence column */
export const GLYPH_ACTION = "→";
/** Quiet section lead */
export const GLYPH_SECTION = "·";
/** Minimal close mark */
export const GLYPH_CLOSE = "×";

const KEY_COL_MAX = 32;
const KEY_COL_MIN = 14;
const ROW_INDENT = "  ";
const COL_GAP = "  ";

export interface HelpRow {
	key: string;
	action: string;
}

export interface HelpSection {
	title: string;
	rows: HelpRow[];
}

/**
 * Catalog entry for the `>` pane — slash commands, skills, prompts, etc.
 * Stacked use-case format (separate from key/action shortcuts table).
 */
export interface HelpSkillItem {
	name: string;
	/** Slash form, e.g. /wake-up */
	slash: string;
	/** Use-case description */
	useCase: string;
	/** Optional group for quiet sectioning */
	group?: "Commands" | "Skills" | "Prompts" | "Extensions" | "By name";
}

export type HelpPane = "shortcuts" | "skills";

export function formatHelpTitle(): string {
	return `${theme.fg("muted", GLYPH_HELP)}  ${theme.fg("muted", "Shortcuts")}`;
}

export function formatSkillsTitle(): string {
	// Pane holds built-in commands, agent skills, prompts — craft catalog under one mark
	return `${theme.fg("muted", GLYPH_SKILLS)}  ${theme.fg("muted", "Commands")}`;
}

/**
 * Twin crest with a space between chevrons: `< >`
 * Active side (pane) reads a touch brighter so Chief sees which side is live.
 */
export const CARD_CREST = "< >";

export function formatCardCrest(
	innerWidth: number,
	active: HelpPane | "none" = "none",
): string {
	const leftOn = active === "shortcuts";
	const rightOn = active === "skills";
	const left = theme.fg(leftOn ? "muted" : "dim", "<");
	const right = theme.fg(rightOn ? "muted" : "dim", ">");
	const mark = `${left} ${right}`;
	const markW = visibleWidth("< >");
	const width = Math.max(markW, innerWidth);
	const padL = Math.floor((width - markW) / 2);
	const padR = Math.max(0, width - padL - markW);
	return `${" ".repeat(padL)}${mark}${" ".repeat(padR)}`;
}

/** Global key column width so actions align across every section. */
export function computeGlobalKeyWidth(sections: HelpSection[]): number {
	let max = KEY_COL_MIN;
	for (const section of sections) {
		for (const row of section.rows) {
			max = Math.max(max, visibleWidth(row.key));
		}
	}
	return Math.min(KEY_COL_MAX, max);
}

function padKeyColumn(key: string, width: number): string {
	const clipped =
		visibleWidth(key) > width ? truncateToWidth(key, width, "…", true) : key;
	const w = visibleWidth(clipped);
	if (w >= width) {
		return clipped;
	}
	return clipped + " ".repeat(width - w);
}

/**
 * Legend aligned to the same columns as rows (no middle dot).
 * `⌨  key············→  action`
 */
export function formatHelpLegend(keyWidth: number): string {
	const keyLabel = padKeyColumn(`${GLYPH_KEY}  key`, keyWidth);
	return (
		`${ROW_INDENT}${theme.fg("dim", keyLabel)}` +
		`${COL_GAP}${theme.fg("dim", `${GLYPH_ACTION}  action`)}`
	);
}

/**
 * Format one section body (title + rows) with a fixed global key width.
 * Legend is rendered once by the card/instrument, not per section.
 */
export function formatHelpSectionLines(
	section: HelpSection,
	keyWidth: number,
	actionBudget?: number,
): string[] {
	const lines: string[] = [];
	lines.push(
		`${theme.fg("dim", GLYPH_SECTION)}  ${theme.fg("muted", section.title)}`,
	);

	for (const row of section.rows) {
		const keyPart = theme.fg("text", padKeyColumn(row.key, keyWidth));
		let action = row.action;
		if (actionBudget !== undefined && visibleWidth(action) > actionBudget) {
			action = truncateToWidth(action, actionBudget, "…", true);
		}
		const actionPart = theme.fg("dim", action);
		lines.push(`${ROW_INDENT}${keyPart}${COL_GAP}${actionPart}`);
	}
	return lines;
}

/**
 * Full help body lines (global alignment, one legend at top).
 */
export function formatHelpBodyLines(
	sections: HelpSection[],
	maxWidth?: number,
): string[] {
	const active = sections.filter((s) => s.rows.length > 0);
	if (active.length === 0) {
		return [];
	}
	const keyW = computeGlobalKeyWidth(active);
	const actionBudget =
		maxWidth !== undefined
			? Math.max(12, maxWidth - ROW_INDENT.length - keyW - COL_GAP.length - 2)
			: undefined;

	const lines: string[] = [];
	lines.push(formatHelpLegend(keyW));
	lines.push(""); // ma under legend
	for (let i = 0; i < active.length; i++) {
		if (i > 0) {
			lines.push(""); // ma between sections
		}
		lines.push(...formatHelpSectionLines(active[i]!, keyW, actionBudget));
	}
	return lines;
}

/**
 * Separate catalog pane format — stacked use cases (not the key/action table).
 * No "use cases" label — the slash + description pair is enough.
 *
 *   ·  Commands
 *     /wake-up
 *     Run deterministic wake-up summary…
 *
 *   ·  Skills
 *     /japanese-design
 *     Apply Japanese design doctrine…
 */
export function formatSkillsBodyLines(
	skills: HelpSkillItem[],
	maxWidth?: number,
): string[] {
	if (skills.length === 0) {
		return [
			theme.fg("dim", "  nothing loaded"),
			"",
			theme.fg("dim", "  <  back to shortcuts"),
		];
	}

	const useCaseBudget =
		maxWidth !== undefined
			? Math.max(16, maxWidth - ROW_INDENT.length - 2)
			: undefined;

	const lines: string[] = [];
	const groupOrder: Array<NonNullable<HelpSkillItem["group"]>> = [
		"Commands",
		"Skills",
		"Prompts",
		"Extensions",
		"By name",
	];

	const hasGroups = skills.some((s) => s.group);
	if (hasGroups) {
		for (const group of groupOrder) {
			const items = skills.filter((s) => s.group === group);
			if (items.length === 0) {
				continue;
			}
			if (lines.length > 0) {
				lines.push("");
			}
			lines.push(
				`${theme.fg("dim", GLYPH_SECTION)}  ${theme.fg("muted", group)}`,
			);
			for (let i = 0; i < items.length; i++) {
				if (i > 0) {
					lines.push("");
				}
				lines.push(...formatCatalogEntryLines(items[i]!, useCaseBudget));
			}
		}
		// Ungrouped leftovers
		const loose = skills.filter((s) => !s.group);
		if (loose.length > 0) {
			if (lines.length > 0) {
				lines.push("");
			}
			for (let i = 0; i < loose.length; i++) {
				if (i > 0) {
					lines.push("");
				}
				lines.push(...formatCatalogEntryLines(loose[i]!, useCaseBudget));
			}
		}
		return lines;
	}

	for (let i = 0; i < skills.length; i++) {
		if (i > 0) {
			lines.push("");
		}
		lines.push(...formatCatalogEntryLines(skills[i]!, useCaseBudget));
	}
	return lines;
}

function formatCatalogEntryLines(
	item: HelpSkillItem,
	useCaseBudget?: number,
): string[] {
	const lines: string[] = [];
	lines.push(`${ROW_INDENT}${theme.fg("text", item.slash)}`);
	let useCase = item.useCase.trim() || item.name;
	if (useCaseBudget !== undefined && visibleWidth(useCase) > useCaseBudget) {
		useCase = truncateToWidth(useCase, useCaseBudget, "…", true);
	}
	lines.push(`${ROW_INDENT}${theme.fg("dim", useCase)}`);
	return lines;
}

/**
 * Full help body as a single multi-line string (transcript fallback).
 */
export function formatHelpInstrument(
	sections: HelpSection[],
	maxWidth?: number,
): string {
	return formatHelpBodyLines(sections, maxWidth).join("\n");
}
