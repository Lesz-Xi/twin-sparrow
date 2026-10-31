export type FocusMode = "craft" | "ship" | "review" | "reading" | "curious";

export const DEFAULT_FOCUS_MODE: FocusMode = "ship";

export const FOCUS_MODES = [
	"craft",
	"ship",
	"review",
	"reading",
	"curious",
] as const satisfies readonly FocusMode[];

export const FOCUS_MODE_CYCLE_ORDER = [
	"ship",
	"reading",
	"curious",
	"review",
	"craft",
] as const satisfies readonly FocusMode[];

/**
 * Who leads, in each mode, a turn that gives no lead of its own: Atoman in
 * ship and review, Solaris in craft, reading and curious. Part of the routing
 * spec shared with the Claude plugin (test/fixtures/companion-routing-spec.json),
 * so it is set here rather than in a mode's doctrine file. What else a mode
 * carries is its doctrine (focus-mode-doctrine.ts).
 */
export const FOCUS_MODE_LEADS: Readonly<
	Record<FocusMode, "solaris" | "atoman">
> = {
	craft: "solaris",
	ship: "atoman",
	review: "atoman",
	reading: "solaris",
	curious: "solaris",
};

export function isFocusMode(value: unknown): value is FocusMode {
	return typeof value === "string" && FOCUS_MODES.includes(value as FocusMode);
}

export function normalizeFocusMode(value: unknown): FocusMode | undefined {
	return isFocusMode(value) ? value : undefined;
}

export function formatFocusModeList(separator = ", "): string {
	return FOCUS_MODES.join(separator);
}

export function getNextFocusMode(
	mode: FocusMode = DEFAULT_FOCUS_MODE,
): FocusMode {
	const currentIndex = FOCUS_MODE_CYCLE_ORDER.indexOf(mode);
	const nextIndex =
		currentIndex === -1
			? 0
			: (currentIndex + 1) % FOCUS_MODE_CYCLE_ORDER.length;
	return FOCUS_MODE_CYCLE_ORDER[nextIndex] ?? DEFAULT_FOCUS_MODE;
}
