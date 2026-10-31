import {
	DEFAULT_FOCUS_MODE,
	type FocusMode,
} from "../../../core/focus-mode-context.js";

export type TranscriptSurfaceKind =
	| "userPrompt"
	| "assistantVisible"
	| "assistantToolOnly"
	| "companionHeader"
	| "assistantContent"
	| "messageSection"
	| "toolTraceCard"
	| "toolTraceSummary"
	| "toolTraceSection"
	| "toolExecution"
	| "toolOutput"
	| "checkpointNote"
	| "checkpointSection"
	| "footerRail"
	| "footerSignal";

export type TranscriptFocusMode = FocusMode;

export type MessageRhythm = Readonly<{
	userPrompt: Readonly<{
		leadingRows: number;
	}>;
	assistant: Readonly<{
		visibleLeadingRows: number;
		toolOnlyLeadingRows: number;
		headerToContentRows: number;
		blockGapRows: number;
		/** Blank rows after visible assistant content before the next transcript/status/input surface */
		trailingRows: number;
	}>;
	section: Readonly<{
		betweenRows: number;
	}>;
	toolTrace: Readonly<{
		cardPaddingX: number;
		summaryPaddingX: number;
		sectionLabelPaddingX: number;
		summaryToToolsRows: number;
		expandedToolPaddingX: number;
		compactToolPaddingX: number;
		outputPaddingX: number;
		imageGapRows: number;
	}>;
	checkpoint: Readonly<{
		noteLeadingRows: number;
		notePaddingX: number;
		sectionGapRows: number;
		itemPaddingX: number;
		nestedItemPaddingX: number;
	}>;
	footer: Readonly<{
		signalSeparator: string;
		extensionStatusSeparator: string;
		truncationMarker: string;
	}>;
}>;

// Absence Law A5: one breath after delivery (see absence-law.ts ABSENCE.assistantTrailingRows)
const ASSISTANT_TRAILING_ROWS = 1;

const SHIP_MESSAGE_RHYTHM: MessageRhythm = {
	userPrompt: {
		leadingRows: 1,
	},
	assistant: {
		// Tight instrument rhythm — one breath, not stacked voids
		visibleLeadingRows: 1,
		toolOnlyLeadingRows: 0,
		headerToContentRows: 0,
		blockGapRows: 0,
		// Single blank after assistant content before tools / Working / prompt
		trailingRows: ASSISTANT_TRAILING_ROWS,
	},
	section: {
		betweenRows: 0,
	},
	toolTrace: {
		cardPaddingX: 0,
		// The thought row's lead sits in the tool rows' ▸ column (and Chief's ●).
		summaryPaddingX: 1,
		sectionLabelPaddingX: 2,
		summaryToToolsRows: 0,
		expandedToolPaddingX: 1,
		compactToolPaddingX: 2,
		outputPaddingX: 2,
		imageGapRows: 1,
	},
	checkpoint: {
		noteLeadingRows: 1,
		notePaddingX: 1,
		sectionGapRows: 1,
		itemPaddingX: 2,
		nestedItemPaddingX: 4,
	},
	footer: {
		signalSeparator: " · ",
		extensionStatusSeparator: " ",
		truncationMarker: "...",
	},
};

export const TRANSCRIPT_SURFACE_RHYTHMS: Readonly<
	Record<TranscriptFocusMode, MessageRhythm>
> = {
	craft: {
		...SHIP_MESSAGE_RHYTHM,
		assistant: {
			...SHIP_MESSAGE_RHYTHM.assistant,
			headerToContentRows: 0,
			blockGapRows: 0,
			trailingRows: 1,
		},
		section: {
			betweenRows: 0,
		},
		toolTrace: {
			...SHIP_MESSAGE_RHYTHM.toolTrace,
			summaryToToolsRows: 0,
			imageGapRows: 1,
		},
	},
	ship: SHIP_MESSAGE_RHYTHM,
	review: {
		...SHIP_MESSAGE_RHYTHM,
		assistant: {
			...SHIP_MESSAGE_RHYTHM.assistant,
			headerToContentRows: 0,
			blockGapRows: 0,
			trailingRows: 1,
		},
		section: {
			betweenRows: 0,
		},
		toolTrace: {
			...SHIP_MESSAGE_RHYTHM.toolTrace,
			sectionLabelPaddingX: 1,
			summaryToToolsRows: 0,
			compactToolPaddingX: 1,
		},
		checkpoint: {
			...SHIP_MESSAGE_RHYTHM.checkpoint,
			sectionGapRows: 0,
			nestedItemPaddingX: 3,
		},
	},
	reading: {
		...SHIP_MESSAGE_RHYTHM,
		assistant: {
			...SHIP_MESSAGE_RHYTHM.assistant,
			headerToContentRows: 0,
			blockGapRows: 0,
			trailingRows: 1,
		},
		section: {
			betweenRows: 0,
		},
		toolTrace: {
			...SHIP_MESSAGE_RHYTHM.toolTrace,
			summaryToToolsRows: 0,
			outputPaddingX: 3,
		},
		checkpoint: {
			...SHIP_MESSAGE_RHYTHM.checkpoint,
			itemPaddingX: 3,
			nestedItemPaddingX: 5,
		},
	},
	curious: {
		...SHIP_MESSAGE_RHYTHM,
		assistant: {
			...SHIP_MESSAGE_RHYTHM.assistant,
			headerToContentRows: 0,
			blockGapRows: 1,
			trailingRows: 1,
		},
		section: {
			betweenRows: 0,
		},
		toolTrace: {
			...SHIP_MESSAGE_RHYTHM.toolTrace,
			summaryToToolsRows: 0,
			outputPaddingX: 3,
			imageGapRows: 2,
		},
		checkpoint: {
			...SHIP_MESSAGE_RHYTHM.checkpoint,
			itemPaddingX: 3,
			nestedItemPaddingX: 5,
		},
	},
};

export const DEFAULT_TRANSCRIPT_FOCUS_MODE: TranscriptFocusMode =
	DEFAULT_FOCUS_MODE;

let currentTranscriptFocusMode: TranscriptFocusMode =
	DEFAULT_TRANSCRIPT_FOCUS_MODE;

export function resolveMessageRhythm(
	mode: TranscriptFocusMode = DEFAULT_TRANSCRIPT_FOCUS_MODE,
): MessageRhythm {
	return TRANSCRIPT_SURFACE_RHYTHMS[mode];
}

export let MESSAGE_RHYTHM: MessageRhythm = resolveMessageRhythm(
	currentTranscriptFocusMode,
);

export function getTranscriptFocusMode(): TranscriptFocusMode {
	return currentTranscriptFocusMode;
}

export function setTranscriptFocusMode(
	mode: TranscriptFocusMode,
): MessageRhythm {
	currentTranscriptFocusMode = mode;
	MESSAGE_RHYTHM = resolveMessageRhythm(mode);
	return MESSAGE_RHYTHM;
}

export function formatTranscriptFocusModeStatus(
	mode: TranscriptFocusMode = currentTranscriptFocusMode,
): string {
	return `focus: ${mode}`;
}

export function assistantLeadingRows(hasVisibleContent: boolean): number {
	return hasVisibleContent
		? MESSAGE_RHYTHM.assistant.visibleLeadingRows
		: MESSAGE_RHYTHM.assistant.toolOnlyLeadingRows;
}

export function toolTraceSummaryToToolsRows(
	hasTraceSummary: boolean,
	toolCount: number,
): number {
	return hasTraceSummary && toolCount > 0
		? MESSAGE_RHYTHM.toolTrace.summaryToToolsRows
		: 0;
}

export function blankRhythmRows(count: number): string[] {
	return Array.from({ length: Math.max(0, count) }, () => "");
}

export function checkpointSectionBreakRows(): string[] {
	return blankRhythmRows(MESSAGE_RHYTHM.checkpoint.sectionGapRows);
}

export function footerSignalSeparator(): string {
	return MESSAGE_RHYTHM.footer.signalSeparator;
}

export function appendRhythmSectionBreak(lines: string[]): void {
	if (
		MESSAGE_RHYTHM.section.betweenRows === 0 ||
		lines.length === 0 ||
		lines[lines.length - 1] === ""
	) {
		return;
	}

	for (let index = 0; index < MESSAGE_RHYTHM.section.betweenRows; index += 1) {
		lines.push("");
	}
}
