/**
 * SGR mouse helpers shared by exclusive instruments and transcript hit-testing.
 * Terminal enables button-event reporting (1000h) + SGR (1006h) for wheel and clicks.
 */

/** Left-button press or release (1-based terminal col/row). Wheel handled by TUI. */
export function parseSgrMouseClick(
	data: string,
): { col: number; row: number; press: boolean } | undefined {
	const m = data.match(/^\x1b\[<(\d+);(\d+);(\d+)([Mm])$/);
	if (!m) {
		return undefined;
	}
	const buttonCode = Number.parseInt(m[1]!, 10);
	if (!Number.isFinite(buttonCode)) {
		return undefined;
	}
	const baseButton = buttonCode & ~0b11100;
	// 0 = left click; 64/65 = wheel (TUI scroll)
	if (baseButton !== 0) {
		return undefined;
	}
	const col = Number.parseInt(m[2]!, 10);
	const row = Number.parseInt(m[3]!, 10);
	if (!Number.isFinite(col) || !Number.isFinite(row)) {
		return undefined;
	}
	// M = press, m = release — some hosts only deliver one reliably.
	const press = m[4] === "M";
	return { col, row, press };
}

export function isSgrMouseEvent(data: string): boolean {
	return /^\x1b\[<\d+;\d+;\d+[Mm]$/.test(data);
}

/** Strip ANSI CSI/OSC so painted lines can be matched as plain text. */
export function stripAnsiForHitTest(text: string): string {
	return text
		.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
		.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
		.replace(/\x1b./g, "");
}
