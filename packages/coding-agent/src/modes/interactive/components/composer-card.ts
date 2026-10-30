import { truncateToWidth, visibleWidth } from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";

/**
 * The composer is one full-width band: the prompt sits on the editor surface
 * from edge to edge, with no border, between one quiet surface row above and
 * one below. The footer line sits under the band on the terminal's own
 * background. CustomEditor paints the band and FooterComponent the line under
 * it; both take their horizontal inset from bandInset so the prompt, the
 * aperture and the footer text share one left edge.
 */

/** Columns between the terminal edge and band content (Folio's gutter). */
export function bandInset(width: number): number {
	if (!Number.isFinite(width) || width < 4) return 0;
	return width >= 40 ? 2 : 1;
}

function surface(text: string): string {
	return theme.bg("editorSurfaceBg", text);
}

/**
 * The band is the background of everything inside it: a row that ends its
 * own fill (a selected list row, a reset) falls back to the band surface,
 * not to the terminal's default background.
 */
function onSurface(line: string): string {
	const band = theme.getBgAnsi("editorSurfaceBg");
	return line
		.replaceAll("\x1b[49m", `\x1b[49m${band}`)
		.replaceAll("\x1b[0m", `\x1b[0m${band}`);
}

/** One band row: inset, the line (already on the surface or not), fill to width. */
export function bandRow(line: string, width: number): string {
	const columns = Math.max(0, Math.floor(width));
	if (columns === 0) return "";
	const inset = bandInset(columns);
	const inner = Math.max(0, columns - inset * 2);
	const fitted =
		visibleWidth(line) > inner ? truncateToWidth(line, inner, "") : line;
	const fill = " ".repeat(Math.max(0, inner - visibleWidth(fitted)));
	const pad = surface(" ".repeat(inset));
	return pad + surface(onSurface(fitted)) + (fill ? surface(fill) : "") + pad;
}
