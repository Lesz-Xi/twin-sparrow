import { visibleWidth } from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";

/**
 * Centered composer card geometry and border builders.
 *
 * The card is one tonal surface floating over the transcript: hairline rounded
 * corners and rails in composerBorder with no fill of their own, quiet terminal
 * flanks, surface only inside the rails. CustomEditor paints the top half,
 * FooterComponent the bottom half — both must resolve geometry and rails
 * through these helpers so the halves never drift.
 */
export interface CardGeometry {
	readonly left: number;
	readonly cardWidth: number;
}

const MIN_CARD_WIDTH = 72;
const MAX_CARD_WIDTH = 100;
const CARD_WIDTH_RATIO = 0.62;

/** Narrow terminals keep today's full-bleed composer (undefined geometry). */
export function cardGeometry(width: number): CardGeometry | undefined {
	if (!Number.isFinite(width) || width < MIN_CARD_WIDTH) return undefined;
	const cardWidth = Math.min(
		MAX_CARD_WIDTH,
		Math.max(MIN_CARD_WIDTH, Math.floor(width * CARD_WIDTH_RATIO)),
	);
	return { left: Math.floor((width - cardWidth) / 2), cardWidth };
}

function styleCard(text: string): string {
	// Hairline outline only: no surface fill on border cells, or the card
	// reads as a thick tinted frame instead of a thin outline.
	return theme.fg("composerBorder", text);
}

/** `╭──── hint ────╮` — the hint sits in the top-right quarter, muted. */
export function cardTopBorder(cardWidth: number, hint = ""): string {
	const inner = Math.max(0, cardWidth - 2);
	const label = hint.trim() ? ` ${hint.trim()} ` : "";
	const labelWidth = visibleWidth(label);
	if (labelWidth === 0 || inner < labelWidth + 4) {
		return styleCard(`╭${"─".repeat(inner)}╮`);
	}
	const fill = inner - labelWidth;
	const before = Math.floor(fill / 4);
	return (
		styleCard(`╭${"─".repeat(before)}`) +
		theme.fg("muted", label) +
		styleCard(`${"─".repeat(fill - before)}╮`)
	);
}

/** `│ line padded to card width │` — line may already carry surface styling. */
export function cardRail(line: string, cardWidth: number): string {
	const contentWidth = Math.max(0, cardWidth - 2);
	const pad = " ".repeat(Math.max(0, contentWidth - visibleWidth(line)));
	return `${styleCard("│")}${theme.bg("editorSurfaceBg", line + pad)}${styleCard("│")}`;
}

export function cardBottomBorder(cardWidth: number): string {
	return styleCard(`╰${"─".repeat(Math.max(0, cardWidth - 2))}╯`);
}
