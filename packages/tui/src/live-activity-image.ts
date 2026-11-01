import { encodeITerm2 } from "./terminal-image.js";

/** Reserved file name identifies our single-row owned image, never transcript images. */
const NAME = "twin-working-dreaming-v1.png";
/** The start screen's blossom: one owned strip per row of the mark. */
const BLOSSOM_STRIP_NAME = "twin-mark-blossom-v1.png";
const PLAN_STRIP_NAME = "twin-plan-field-v1.png";
// Recognize the prior owned name during retirement; never classify arbitrary images.
const OWNED_NAME_PARAMETERS = [
	NAME,
	"twin-working-grinding-v1.png",
	BLOSSOM_STRIP_NAME,
	PLAN_STRIP_NAME,
].map((name) => `name=${Buffer.from(name).toString("base64")}`);
export const ACTIVITY_IMAGE_POSITION = "\r\x1b[2G";
/**
 * Where an owned image starts: a carriage return and an absolute column
 * (CHA), then the iTerm2 payload. The activity glyph sits at column 2; the
 * blossom strips sit over the mark's gap.
 */
// biome-ignore lint/suspicious/noControlCharactersInRegex: CR + CHA + OSC 1337 framing
const OWNED_IMAGE_START = /\r\x1b\[\d+G\x1b\]1337;File=/;
export type LoaderGraphic = Readonly<{ base64: string; columns: number }>;

/** Paint text first, then place at column 2. No nested saved-cursor register. */
export function activityImageSuffix(graphic: LoaderGraphic): string {
	return (
		ACTIVITY_IMAGE_POSITION +
		encodeITerm2(graphic.base64, {
			width: graphic.columns,
			height: 1,
			name: NAME,
		})
	);
}

/**
 * One row of the start-screen blossom, painted after the row's text at the
 * 1-based `column`, stretched to exactly `graphic.columns` cells by one row.
 * Like the activity glyph, the row stays ordinary text to the renderer, so a
 * rewrite of the row clears and repaints its strip.
 */
export function blossomStripSuffix(
	graphic: LoaderGraphic,
	column: number,
): string {
	return (
		`\r\x1b[${Math.max(1, Math.floor(column))}G` +
		encodeITerm2(graphic.base64, {
			width: graphic.columns,
			height: 1,
			name: BLOSSOM_STRIP_NAME,
			preserveAspectRatio: false,
		})
	);
}

/** Plan owns each strip's row; replacement/overlay retirement clears it normally. */
export function planningStripSuffix(
	graphic: LoaderGraphic,
	column: number,
): string {
	return (
		`\r\x1b[${Math.max(1, Math.floor(column))}G` +
		encodeITerm2(graphic.base64, {
			width: graphic.columns,
			height: 1,
			name: PLAN_STRIP_NAME,
			preserveAspectRatio: false,
		})
	);
}

/** True for a row carrying an explicitly named owned single-row image. */
export function isActivityImageLine(line: string): boolean {
	const start = line.search(OWNED_IMAGE_START);
	if (start < 0) return false;
	const headerStart =
		line.indexOf("\x1b]1337;File=", start) + "\x1b]1337;File=".length;
	const colon = line.indexOf(":", headerStart);
	if (colon < 0) return false;
	const header = line.slice(headerStart, colon).split(";");
	return (
		OWNED_NAME_PARAMETERS.some((name) => header.includes(name)) &&
		header.includes("inline=1") &&
		header.includes("height=1")
	);
}
export function withoutActivityImage(line: string): string {
	return isActivityImageLine(line)
		? line.slice(0, line.search(OWNED_IMAGE_START))
		: line;
}
