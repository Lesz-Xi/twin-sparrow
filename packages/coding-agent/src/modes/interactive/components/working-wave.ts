import { visibleWidth } from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";

/** XI Lab Text Shimmer Wave adaptation: fixed cells, one-way brightness crest. */
export const WORKING_WAVE_DURATION_MS = 1400;
const LABEL = "Working";
const RESET_FOREGROUND = "\x1b[39m";
type RGB = readonly [number, number, number];

function rgbFromAnsi(ansi: string): RGB | undefined {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: match our theme's truecolor SGR only
	const match = ansi.match(/^\x1b\[38;2;(\d+);(\d+);(\d+)m$/u);
	if (!match) return undefined;
	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Working stays neutral; Shaping can blend toward the current theme's accent. */
function activityInk(
	peakRole: "text" | "accent" = "text",
): (amount: number) => string {
	const baseAnsi = theme.getFgAnsi("muted");
	const peakAnsi = theme.getFgAnsi(peakRole);
	const base = rgbFromAnsi(baseAnsi);
	const peak = rgbFromAnsi(peakAnsi);
	return (amount) => {
		const strength = Math.min(1, Math.max(0, amount));
		// Indexed/default terminal colours cannot be interpolated reliably: keep
		// authored endpoints, not guessed RGB values for a user-defined palette.
		if (!base || !peak || theme.getColorMode() !== "truecolor") {
			return strength >= 0.5 ? peakAnsi : baseAnsi;
		}
		const rgb = base.map((channel, index) =>
			Math.round(channel + ((peak[index] ?? channel) - channel) * strength),
		);
		return `\x1b[38;2;${rgb.join(";")}m`;
	};
}

function safeElapsed(elapsedMs: number): number {
	return Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
}

/** A broad crest crosses W → g, then leaves a quiet resting interval. */
export function workingWaveStrength(
	letterIndex: number,
	elapsedMs: number,
): number {
	const phase =
		(safeElapsed(elapsedMs) % WORKING_WAVE_DURATION_MS) /
		WORKING_WAVE_DURATION_MS;
	if (phase >= 0.75) return 0;
	const center = -2 + (phase / 0.75) * (LABEL.length + 3);
	const distance = Math.abs(letterIndex - center);
	return distance < 1.5 ? (1 + Math.cos((Math.PI * distance) / 1.5)) / 2 : 0;
}

/**
 * Only the leading Working word shimmers. Already-formatted dots, spaces and
 * interrupt hints keep their muted ink. Arbitrary pending messages stay static.
 * No timer, cursor movement, scale, italic, bold or whole-line reset is added.
 */
export function formatWorkingWave(
	message: string,
	elapsedMs: number,
	width = Infinity,
): string {
	// Text's ANSI-aware wrapper treats coloured whitespace differently. Keep
	// its original whole-message ink whenever padding + glyph + label must wrap.
	if (visibleWidth(message) + 4 > width) return theme.fg("muted", message);
	if (!/^Working(?=$|[\s.…(])/u.test(message))
		return theme.fg("muted", message);
	const ink = activityInk();
	const word = [...LABEL]
		.map(
			(letter, index) =>
				`${ink(workingWaveStrength(index, elapsedMs))}${letter}`,
		)
		.join("");
	const suffix = message.slice(LABEL.length);
	return word + (suffix ? theme.fg("muted", suffix) : RESET_FOREGROUND);
}

/** Glyph stays visible as brightness eases around each 1.1s phase. */
export function formatShapingGlyph(glyph: string, elapsedMs: number): string {
	const phase = (safeElapsed(elapsedMs) % 1100) / 1100;
	const rise = Math.min(1, phase / 0.2);
	const fall = Math.min(1, (1 - phase) / 0.3);
	const envelope = Math.min(rise, fall);
	const eased = envelope * envelope * (3 - 2 * envelope);
	return `${activityInk("accent")(0.2 + 0.5 * eased)}${glyph}${RESET_FOREGROUND}`;
}
