export type FocusMode = "craft" | "ship" | "review" | "reading" | "curious";

export type FocusModeCompanionBias = "atoman" | "solaris" | "balanced";

export interface FocusModeContext {
	mode: FocusMode;
	companionBias: FocusModeCompanionBias;
	retrievalBiases: readonly string[];
	responseBiases: readonly string[];
	journalBiases: readonly string[];
}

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

export const FOCUS_MODE_CONTEXTS: Readonly<
	Record<FocusMode, FocusModeContext>
> = {
	craft: {
		mode: "craft",
		companionBias: "balanced",
		retrievalBiases: [
			"creative-notebook-eligible",
			"taste-rules-eligible",
			"product-soul-eligible",
		],
		responseBiases: [
			"taste-aware",
			"creative-loop-eligible",
			"tradeoff-visible",
		],
		journalBiases: [
			"capture-durable-taste-candidates",
			"do-not-auto-promote-notebook-memory",
		],
	},
	ship: {
		mode: "ship",
		companionBias: "atoman",
		retrievalBiases: ["working-state", "active-files", "verification-history"],
		responseBiases: ["direct", "verification-oriented", "execution-first"],
		journalBiases: ["capture-changes", "capture-next-action"],
	},
	review: {
		mode: "review",
		companionBias: "atoman",
		retrievalBiases: [
			"specs",
			"tests",
			"diffs",
			"prior-decisions",
			"audit-rules",
		],
		responseBiases: ["verdict-first", "risk-aware", "acceptance-checks"],
		journalBiases: [
			"capture-risks",
			"capture-decisions",
			"capture-rejected-hypotheses",
		],
	},
	reading: {
		mode: "reading",
		companionBias: "solaris",
		retrievalBiases: [
			"source-material",
			"research-notes",
			"lifetime-research-eligible",
		],
		responseBiases: ["source-aware", "reflective", "avoid-premature-action"],
		journalBiases: ["capture-understanding", "capture-representation-shifts"],
	},
	curious: {
		mode: "curious",
		companionBias: "solaris",
		retrievalBiases: [
			"idea-neighborhoods",
			"prior-notes-eligible",
			"conceptual-bridges-eligible",
		],
		responseBiases: [
			"curious",
			"introspective",
			"deep",
			"associative",
			"non-premature-closure",
		],
		journalBiases: [
			"capture-open-questions",
			"capture-surprising-connections",
			"preserve-speculation-boundaries",
		],
	},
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

export function getFocusModeContext(
	mode: FocusMode = DEFAULT_FOCUS_MODE,
): FocusModeContext {
	return FOCUS_MODE_CONTEXTS[mode];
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

export function formatFocusModePromptSection(
	mode: FocusMode = DEFAULT_FOCUS_MODE,
): string {
	const context = getFocusModeContext(mode);
	return [
		"# Focus Mode",
		`Current focus mode: ${context.mode}`,
		`Companion bias: ${context.companionBias}`,
		`Response biases: ${context.responseBiases.join(", ")}`,
		`Retrieval biases: ${context.retrievalBiases.join(", ")}`,
		`Journal biases: ${context.journalBiases.join(", ")}`,
		"Use as a soft behavioral signal. Do not override explicit user intent or hard safety/source-grounding rules.",
	].join("\n");
}
