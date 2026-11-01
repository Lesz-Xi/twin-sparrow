import {
	type FocusSelection,
	MODE_LEADS,
	type WorkMode,
} from "./companion/routing-policy.js";
export type FocusMode = WorkMode;
export type { FocusSelection } from "./companion/routing-policy.js";

export const DEFAULT_FOCUS_MODE: FocusMode = "ship";

export const FOCUS_MODES = [
	"craft",
	"ship",
	"review",
	"reading",
	"curious",
] as const satisfies readonly FocusMode[];

export const FOCUS_SELECTIONS = [...FOCUS_MODES, "auto"] as const;
export function isFocusSelection(value: unknown): value is FocusSelection {
	return value === "auto" || isFocusMode(value);
}
export function normalizeFocusSelection(
	value: unknown,
): FocusSelection | undefined {
	return isFocusSelection(value) ? value : undefined;
}

export const FOCUS_MODE_CYCLE_ORDER = [
	"ship",
	"reading",
	"curious",
	"review",
	"craft",
	"auto",
] as const satisfies readonly FocusSelection[];

/** Concrete work-mode leads from the canonical routing policy; Auto is not a work mode. */
export const FOCUS_MODE_LEADS = MODE_LEADS;

export function isFocusMode(value: unknown): value is FocusMode {
	return typeof value === "string" && FOCUS_MODES.includes(value as FocusMode);
}

export function normalizeFocusMode(value: unknown): FocusMode | undefined {
	return isFocusMode(value) ? value : undefined;
}

export function formatFocusModeList(separator = ", "): string {
	return FOCUS_SELECTIONS.join(separator);
}

export function getNextFocusMode(
	mode: FocusSelection = DEFAULT_FOCUS_MODE,
): FocusSelection {
	const currentIndex = FOCUS_MODE_CYCLE_ORDER.indexOf(mode);
	const nextIndex =
		currentIndex === -1
			? 0
			: (currentIndex + 1) % FOCUS_MODE_CYCLE_ORDER.length;
	return FOCUS_MODE_CYCLE_ORDER[nextIndex] ?? DEFAULT_FOCUS_MODE;
}
