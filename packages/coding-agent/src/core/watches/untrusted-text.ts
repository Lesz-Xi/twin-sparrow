/**
 * Text another seat or a process chose — a letter's filename, a delivered
 * path, a run's output — on its way to Chief's terminal or the companion's
 * context. Such text must not move the cursor, clear the screen, switch
 * mouse reporting off, or start a line of its own in a message the model
 * reads as framing.
 */

import stripAnsi from "strip-ansi";

/**
 * C0 and C1 controls, DEL, the Unicode line and paragraph separators, and
 * the bidirectional controls: characters that break a line, drive a
 * terminal, or reorder what is shown.
 */
function unsafe(code: number): boolean {
	return (
		code <= 0x1f ||
		(code >= 0x7f && code <= 0x9f) ||
		code === 0x2028 ||
		code === 0x2029 ||
		code === 0x200e ||
		code === 0x200f ||
		(code >= 0x202a && code <= 0x202e) ||
		(code >= 0x2066 && code <= 0x2069)
	);
}

/** True when `text` holds a character no name should hold (see `unsafe`). */
export function hasUnsafeCharacters(text: string): boolean {
	for (const char of text) {
		if (unsafe(char.codePointAt(0) ?? 0)) return true;
	}
	return false;
}

/**
 * One line for the terminal: escape sequences removed, a tab as two spaces,
 * every other unsafe character shown as U+FFFD.
 */
export function printable(text: string): string {
	let out = "";
	for (const char of stripAnsi(text)) {
		const code = char.codePointAt(0) ?? 0;
		out += code === 0x09 ? "  " : unsafe(code) ? "�" : char;
	}
	return out;
}

/**
 * `text` as a quoted string for the model: JSON, with the characters JSON
 * leaves raw (DEL, C1, the separators, bidi controls) escaped as well, so a
 * quoted name always stays on its line.
 */
export function quoted(text: string): string {
	let out = "";
	for (const char of JSON.stringify(text)) {
		const code = char.codePointAt(0) ?? 0;
		out += unsafe(code) ? `\\u${code.toString(16).padStart(4, "0")}` : char;
	}
	return out;
}
