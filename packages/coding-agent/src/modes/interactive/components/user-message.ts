import { pathToFileURL } from "node:url";
import type { ImageContent, TextContent } from "@twin-sparrow/ai";
import {
	Container,
	getImageDimensions,
	Markdown,
	type MarkdownTheme,
} from "@twin-sparrow/tui";
import { getMarkdownTheme, tangerine, theme } from "../theme/theme.js";
import { keyText } from "./keybinding-hints.js";

const OSC133_ZONE_START = "\x1b]133;A\x07";
const OSC133_ZONE_END = "\x1b]133;B\x07";
const OSC133_ZONE_FINAL = "\x1b]133;C\x07";
const DISPLAY_HIDDEN_COMMAND_KINDS = new Set([
	"brainstorm",
	"spec",
	"handoff",
	"decide",
	"twin",
]);
const EXPANDED_SKILL_BLOCK =
	/<skill name="([^"]+)" location="([^"]+)">\n[\s\S]*?\n<\/skill>/g;
const AUTO_SKILL_EXECUTION_NOTE =
	/^\[Auto-skill route resolved locally]\nSelected skills: ([^\n]+)\nDo not spend visible reasoning re-evaluating the skill routing unless Chief explicitly asks\.\nProceed through the selected skill route and work the task directly\.\n*/;
// Chief's mark, in the warm-stone accent: the solid centre beside the
// companions' rings (◌ Solaris holds, ◉ Atoman moves), so a turn's three
// voices read as one family, and Chief's turns stand apart from tool rows'
// ▸ when scrolling back. Not the › caret, which marks a picker's selected row
// and every list bullet. "●" is East Asian Width A, where the rings are N: it
// is one column wherever ambiguous characters are narrow (every local
// Aurelian and iTerm2 profile, and the TUI's own width count), and Menlo,
// SF Mono and Andale Mono draw it a full cell wide. "⬤" (N) is in none of them.
const CHIEF_MARK = `${tangerine("●")} `;
const ATTACHED_FILES_MARKER = "[Attached files]";
const IMAGE_CHIP_PATTERN = /\[Image #(\d+)\]/g;
const ATTACHMENT_METADATA_PATTERN =
	/(?:^|\n)◫ \[Image #(\d+)\] · image · [^\n]*\n\s+readable_path:\s+([^\n]+)/g;

type CollapsedSkillContext = {
	readonly collapsedText: string;
	readonly skillNames: readonly string[];
};

function getExpansionToggleText(): string {
	const keys = keyText("app.tools.expand");
	return keys
		? `${keys} toggles full context`
		: "toggle expanded output to show full context";
}

function unique(values: readonly string[]): string[] {
	return Array.from(new Set(values));
}

function collapseAutoSkillExecutionNote(text: string): string {
	return text
		.trimStart()
		.replace(AUTO_SKILL_EXECUTION_NOTE, "Auto-skill route: $1\n\n");
}

export function collapseExpandedSkillContext(
	text: string,
): CollapsedSkillContext {
	const skillNames: string[] = [];
	const withoutSkillBlocks = text.replace(
		EXPANDED_SKILL_BLOCK,
		(_block, name: string) => {
			skillNames.push(name);
			return "";
		},
	);

	const uniqueSkillNames = unique(skillNames);
	if (uniqueSkillNames.length === 0) {
		return { collapsedText: text, skillNames: [] };
	}

	const visibleRemainder = collapseAutoSkillExecutionNote(withoutSkillBlocks)
		.replace(/\n{3,}/g, "\n\n")
		.trim();
	const summary = [
		`[skill context: ${uniqueSkillNames.join(", ")}]`,
		`(collapsed; ${getExpansionToggleText()})`,
	];

	return {
		collapsedText: visibleRemainder
			? `${summary.join("\n")}\n\n${visibleRemainder}`
			: summary.join("\n"),
		skillNames: uniqueSkillNames,
	};
}

export function collapseVisibleCommandEnvelope(text: string): string {
	const match = text.match(
		/^<command kind="([a-z-]+)">[\s\S]*?<\/command>\s*(?:\n+Mode:\s*([^\n]+))?\s*\n+Subject:\n([\s\S]*?)\s*$/,
	);
	if (!match) {
		return collapseExpandedSkillContext(text).collapsedText;
	}

	const [, kind, mode, subject] = match;
	if (!DISPLAY_HIDDEN_COMMAND_KINDS.has(kind) || !subject.trim()) {
		return collapseExpandedSkillContext(text).collapsedText;
	}

	if (kind === "twin") {
		const normalizedMode = mode?.trim().toLowerCase();
		const prefix =
			normalizedMode && normalizedMode !== "default"
				? `/twin:${normalizedMode}`
				: "/twin";
		return `${prefix} ${subject.trim()}`;
	}

	return `/${kind} ${subject.trim()}`;
}

function attachmentMetadataSuffixStart(text: string): number {
	const markerIndex = text.lastIndexOf(`\n\n${ATTACHED_FILES_MARKER}\n`);
	if (markerIndex < 0) {
		return -1;
	}
	const suffix = text.slice(markerIndex + 2);
	ATTACHMENT_METADATA_PATTERN.lastIndex = 0;
	return suffix.includes("readable_path:") &&
		ATTACHMENT_METADATA_PATTERN.test(suffix)
		? markerIndex
		: -1;
}

function attachmentReadablePathsByIndex(text: string): Map<number, string> {
	const pathsByIndex = new Map<number, string>();
	ATTACHMENT_METADATA_PATTERN.lastIndex = 0;
	let match = ATTACHMENT_METADATA_PATTERN.exec(text);
	while (match !== null) {
		const index = Number.parseInt(match[1] ?? "", 10);
		const readablePath = match[2]?.trim();
		if (Number.isSafeInteger(index) && index >= 1 && readablePath) {
			pathsByIndex.set(index, readablePath);
		}
		match = ATTACHMENT_METADATA_PATTERN.exec(text);
	}
	return pathsByIndex;
}

function terminalHyperlink(label: string, url: string): string {
	return `\x1b]8;;${url}\x07${label}\x1b]8;;\x07`;
}

export function formatImageChipLabel(
	index: number,
	_dimensions?: { widthPx: number; heightPx: number },
): string {
	// Keep the visible attachment label minimal even when dimensions are known.
	return `[Image #${index}]`;
}

function uniqueImageChipIndexes(text: string): number[] {
	const indexes: number[] = [];
	const seen = new Set<number>();
	IMAGE_CHIP_PATTERN.lastIndex = 0;
	for (const match of text.matchAll(IMAGE_CHIP_PATTERN)) {
		const index = Number.parseInt(match[1] ?? "", 10);
		if (!Number.isInteger(index) || index < 1 || seen.has(index)) continue;
		seen.add(index);
		indexes.push(index);
	}
	return indexes;
}

export function getUserMessageImageBlocks(
	content: string | (TextContent | ImageContent)[],
): ImageContent[] {
	if (typeof content === "string") return [];
	return content.filter(
		(block): block is ImageContent => block.type === "image",
	);
}

export function formatVisibleUserMessageText(
	text: string,
	expanded: boolean,
	dimensionsByChip?: ReadonlyMap<number, { widthPx: number; heightPx: number }>,
): string {
	const readablePathsByIndex = attachmentReadablePathsByIndex(text);
	const displaySource = expanded ? text : collapseVisibleCommandEnvelope(text);
	const suffixStart = attachmentMetadataSuffixStart(displaySource);
	const withoutAttachmentSuffix =
		suffixStart >= 0
			? displaySource.slice(0, suffixStart).trimEnd()
			: displaySource;

	return withoutAttachmentSuffix.replace(
		IMAGE_CHIP_PATTERN,
		(_label, indexText: string) => {
			const index = Number.parseInt(indexText, 10);
			const readablePath = readablePathsByIndex.get(index);
			const chip = formatImageChipLabel(index, dimensionsByChip?.get(index));
			return readablePath
				? terminalHyperlink(chip, pathToFileURL(readablePath).href)
				: chip;
		},
	);
}

/**
 * Component that renders a user message.
 * Skill command payloads are collapsed by default because the model needs the
 * full context, but the human transcript usually needs the short route summary.
 */
export interface UserMessageComponentOptions {
	/** Used for chip dimensions only; attachment bytes are never painted in the transcript. */
	images?: readonly ImageContent[];
}

export class UserMessageComponent extends Container {
	private readonly text: string;
	private readonly markdownTheme: MarkdownTheme;
	private readonly images: readonly ImageContent[];
	private expanded = false;

	constructor(
		text: string,
		markdownTheme: MarkdownTheme = getMarkdownTheme(),
		options: UserMessageComponentOptions = {},
	) {
		super();
		this.text = text;
		this.markdownTheme = markdownTheme;
		this.images = options.images ?? [];
		this.updateDisplay();
	}

	setExpanded(expanded: boolean): void {
		if (this.expanded === expanded) {
			return;
		}
		this.expanded = expanded;
		this.updateDisplay();
	}

	override invalidate(): void {
		super.invalidate();
		this.updateDisplay();
	}

	private updateDisplay(): void {
		this.clear();

		const chipIndexes = uniqueImageChipIndexes(this.text);
		const dimensionsByChip = new Map<
			number,
			{ widthPx: number; heightPx: number }
		>();
		for (const [index, image] of this.images.entries()) {
			const chipIndex = chipIndexes[index] ?? index + 1;
			const dimensions = getImageDimensions(image.data, image.mimeType);
			if (dimensions) {
				dimensionsByChip.set(chipIndex, dimensions);
			}
		}

		const displayText = formatVisibleUserMessageText(
			this.text,
			this.expanded,
			dimensionsByChip,
		);
		const markedText = `${CHIEF_MARK}${displayText}`;
		this.addChild(
			new Markdown(markedText, 1, 0, this.markdownTheme, {
				color: (text: string) => theme.fg("userMessageText", text),
			}),
		);

		// Keep user attachments as text chips/links, as in the pre-preview TUI.
		// Model delivery and persisted image data are independent of this view.
	}

	override render(width: number): string[] {
		const lines = super.render(width);
		if (lines.length === 0) {
			return lines;
		}

		// OSC 133 prompt marks make iTerm2-family hosts (Aurelian) paint a blue
		// gutter arrow at each user message. Because the TUI repaints the whole
		// transcript every frame, the 133;A marker is re-emitted on every redraw
		// and the host stamps a fresh mark each time — the blue "›" that streams
		// down the left edge. Suppress the markers inside the embedded terminal;
		// standalone terminals keep them for prompt-to-prompt navigation.
		if (process.env.AURELIAN_EMBEDDED_TERMINAL === "1") {
			return lines;
		}

		lines[0] = OSC133_ZONE_START + lines[0];
		lines[lines.length - 1] =
			lines[lines.length - 1] + OSC133_ZONE_END + OSC133_ZONE_FINAL;
		return lines;
	}
}
