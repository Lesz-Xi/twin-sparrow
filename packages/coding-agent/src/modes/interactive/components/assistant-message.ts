import type { AssistantMessage } from "@twin-sparrow/ai";
import {
	Container,
	Markdown,
	type MarkdownTheme,
	Spacer,
	Text,
} from "@twin-sparrow/tui";
import { marked } from "marked";
import { extractNextMode } from "../../../core/focus-mode-proposal.js";
import { extractWitnessLine } from "../../../core/witness-line.js";
import { getMarkdownTheme, theme } from "../theme/theme.js";
import { assistantLeadingRows, MESSAGE_RHYTHM } from "./message-rhythm.js";
import { extractSkillGateFromText } from "./skill-gate-display.js";
import { ThinkingShimmerText } from "./thinking-shimmer.js";
import {
	compressThoughtPhrase,
	formatThoughtAperture,
} from "./thought-aperture.js";
import { ThoughtRowComponent } from "./thought-row.js";

type AssistantCompanionVoice = NonNullable<AssistantMessage["companion"]>;
const EMBEDDED_HIDDEN_THINKING_STATUS = "Working...";
const ASSISTANT_CONTENT_PADDING_X = 1;

type DeliveryNoteSectionKind =
	| "result"
	| "changed"
	| "verified"
	| "next"
	| "note"
	| "why"
	| "debt";
type ContinuityNoteSectionKind =
	| "restored"
	| "roots"
	| "state"
	| "note"
	| "next";

type DeliveryNoteSection = {
	kind: DeliveryNoteSectionKind;
	title: string;
};

type ContinuityNoteSection = {
	kind: ContinuityNoteSectionKind;
	title: string;
};

const DELIVERY_NOTE_SECTION_TITLES: Readonly<
	Record<string, DeliveryNoteSection>
> = {
	result: { kind: "result", title: "Result" },
	results: { kind: "result", title: "Results" },
	summary: { kind: "result", title: "Result" },
	done: { kind: "result", title: "Result" },
	changed: { kind: "changed", title: "Changed" },
	changes: { kind: "changed", title: "Changed" },
	"what changed": { kind: "changed", title: "Changed" },
	verified: { kind: "verified", title: "Verified" },
	verification: { kind: "verified", title: "Verified" },
	"verification passed": { kind: "verified", title: "Verified" },
	"verification passes": { kind: "verified", title: "Verified" },
	next: { kind: "next", title: "Next" },
	"next step": { kind: "next", title: "Next" },
	"next move": { kind: "next", title: "Next" },
	"next reasonable move": { kind: "next", title: "Next" },
	note: { kind: "note", title: "Note" },
	"one note": { kind: "note", title: "Note" },
	caveat: { kind: "note", title: "Note" },
	"known caveat": { kind: "note", title: "Note" },
	why: { kind: "why", title: "Why" },
	"why it happened": { kind: "why", title: "Why" },
	debt: { kind: "debt", title: "Remaining" },
	"remaining debt": { kind: "debt", title: "Remaining" },
	"remaining tension": { kind: "debt", title: "Remaining" },
};

const CONTINUITY_NOTE_SECTION_TITLES: Readonly<
	Record<string, ContinuityNoteSection>
> = {
	"i read the required roots": { kind: "roots", title: "Roots" },
	"required roots": { kind: "roots", title: "Roots" },
	"current authoritative state": { kind: "state", title: "State" },
	state: { kind: "state", title: "State" },
	"small note": { kind: "note", title: "Note" },
	note: { kind: "note", title: "Note" },
	"likely next move, if you authorize execution": {
		kind: "next",
		title: "Next",
	},
	"likely next move": { kind: "next", title: "Next" },
	next: { kind: "next", title: "Next" },
};

const SOLARIS_SELF_IDENTIFICATION =
	/\b(?:(?:you(?:['’]re| are)|i(?:['’]m| am)|this is)\s+(?:(?:here\s+as|speaking\s+to|as)\s+)?(?:sola|solaris)|(?:sola|solaris)\s+here)\b/i;
const ATOMAN_SELF_IDENTIFICATION =
	/\b(?:(?:you(?:['’]re| are)|i(?:['’]m| am)|this is)\s+(?:(?:here\s+as|speaking\s+to|as)\s+)?(?:ato|atoman)|(?:ato|atoman)\s+here)\b/i;

function extractAssistantMessageText(message: AssistantMessage): string {
	return message.content
		.flatMap((content) => {
			switch (content.type) {
				case "text":
					return [content.text];
				case "thinking":
					return [content.thinking];
				default:
					return [];
			}
		})
		.join("\n")
		.trim();
}

function inferSelfIdentifiedCompanion(
	text: string,
): AssistantCompanionVoice | undefined {
	const identifiesSolaris = SOLARIS_SELF_IDENTIFICATION.test(text);
	const identifiesAtoman = ATOMAN_SELF_IDENTIFICATION.test(text);
	if (identifiesSolaris && !identifiesAtoman) return "solaris";
	if (identifiesAtoman && !identifiesSolaris) return "atoman";
	return undefined;
}

/**
 * Resolve the companion chrome for one assistant message turn.
 *
 * Turn identity is stamped by session routing from the *user* prompt (`message.companion`).
 * Never re-score the assistant body for the label — streaming prose often gains execution
 * vocabulary mid-reply and would flip Solaris → Atoman (or the reverse) on the chrome.
 */
function resolveTurnCompanion(
	message: AssistantMessage,
	locked?: AssistantCompanionVoice,
): AssistantCompanionVoice {
	// Session-stamped pole for this turn is authoritative.
	if (message.companion && message.companion !== "blended") {
		return message.companion;
	}
	if (message.companion === "blended") {
		return "blended";
	}

	// Streaming stability: once this component resolved a pole, keep it.
	if (locked && locked !== "blended") {
		return locked;
	}

	// Rare explicit self-id in the reply ("I am Solaris") — only when no stamp yet.
	const assistantText = extractAssistantMessageText(message);
	const selfIdentified = assistantText
		? inferSelfIdentifiedCompanion(assistantText)
		: undefined;
	if (selfIdentified) {
		return selfIdentified;
	}

	// No stamp, no lock, no self-id: the whole companion speaks (◌◭ Twin-Sparrow),
	// rather than re-routing body text to guess a pole.
	return "blended";
}

function assistantCompanionVoice(
	message: AssistantMessage,
	locked?: AssistantCompanionVoice,
): AssistantCompanionVoice {
	return resolveTurnCompanion(message, locked);
}

function shouldRenderWitnessLine(): boolean {
	return process.env.TWIN_TUI_SHOW_WITNESS_LINE !== "0";
}

/** One dim line under the reply, marked with the witness's mark (the companion that did not lead). */
function formatWitnessLine(
	witness: string,
	companion: AssistantCompanionVoice,
): string {
	const mark =
		companion === "solaris" ? "◭" : companion === "atoman" ? "◌" : "◌◭";
	return theme.fg("dim", `${mark} ${witness}`);
}

function shouldRenderCompanionDescriptor(): boolean {
	return process.env.TWIN_TUI_SHOW_COMPANION_LABELS !== "0";
}

function formatCompanionDescriptor(
	companion: AssistantCompanionVoice,
): string | undefined {
	if (!shouldRenderCompanionDescriptor()) {
		return undefined;
	}

	// Quiet companion instrument — breath / edge (no tangerine costume).
	// ◌ Solaris (open ring — hold) · ◭ Atoman (pyramid, one face lit — move) ·
	// ◌◭ Twin-Sparrow (both marks — a turn the two share, as /twin asks).
	// Every mark single-width in every terminal (East Asian Width N — not
	// ▲/△, which are Ambiguous and go double-width in CJK locales), so the
	// names line up. Name uses body text so it reads; mark stays
	// softer so chrome stays thin. A turn always shows who leads it.
	switch (companion) {
		case "solaris":
			return `${theme.fg("dim", "◌")}  ${theme.fg("text", "Solaris")}`;
		case "atoman":
			return `${theme.fg("dim", "◭")}  ${theme.fg("text", "Atoman")}`;
		case "blended":
			return `${theme.fg("dim", "◌◭")} ${theme.fg("text", "Twin-Sparrow")}`;
	}
}

function replaceChiefReferences(text: string): string {
	return text
		.replace(/\bthe user\b/gi, "Chief")
		.replace(/\bthis user\b/gi, "Chief")
		.replace(/\brespond to user\b/gi, "respond to Chief")
		.replace(/\brespond to Chief's\b/gi, "respond to Chief's")
		.replace(/\buser requested\b/gi, "Chief requested")
		.replace(/\buser requests\b/gi, "Chief requests")
		.replace(/\buser wants\b/gi, "Chief wants")
		.replace(/\buser asked\b/gi, "Chief asked")
		.replace(/\buser says\b/gi, "Chief says")
		.replace(/\buser said\b/gi, "Chief said");
}

function normalizeBlendedVoice(text: string): string {
	return text
		.replace(/\bI’m\b/g, "We’re")
		.replace(/\bI'm\b/g, "We're")
		.replace(/\bI’ll\b/g, "We’ll")
		.replace(/\bI'll\b/g, "We'll")
		.replace(/\bI’ve\b/g, "We’ve")
		.replace(/\bI've\b/g, "We've")
		.replace(/\bI’d\b/g, "We’d")
		.replace(/\bI'd\b/g, "We'd")
		.replace(/\bI am\b/gi, "we are")
		.replace(/\bI was\b/gi, "we were")
		.replace(/\bI\b/g, "we")
		.replace(/\bme\b/gi, "us")
		.replace(/\bmy\b/gi, "our")
		.replace(/\bmine\b/gi, "ours")
		.replace(/\bmyself\b/gi, "ourselves");
}

function isSyntheticThinkingSeparator(line: string): boolean {
	return /^<!--\s*-->$/.test(line.trim());
}

function sanitizeThinkingSentence(
	sentence: string,
	companion: AssistantCompanionVoice = "blended",
): string {
	if (isSyntheticThinkingSeparator(sentence)) {
		return "";
	}

	const normalized = replaceChiefReferences(sentence)
		.trim()
		.replace(/^#+\s+/, "")
		.replace(/^\*\*(.+?)\*\*$/g, "$1")
		.replace(/^[-*]\s+/, "")
		.replace(/\bI think I need to\b/gi, "Need to")
		.replace(/\bI need to\b/gi, "Need to")
		.replace(/\bI'm thinking about\b/gi, "Considering")
		.replace(/\bI am thinking about\b/gi, "Considering")
		.replace(/\bI should\b/gi, "Should")
		.replace(/\bI want to\b/gi, "Want to")
		.replace(/\bI’ll\b/gi, "Will")
		.replace(/\bI'll\b/gi, "Will")
		.replace(/\bLet'?s\b/gi, "")
		.replace(/\bIt seems like\b/gi, "")
		.replace(/\bMaybe\b/gi, "")
		.replace(/\bjust to\b/gi, "to")
		.replace(/\bWe think (?:that )?/gi, "")
		.replace(/\bThere's a possibility of\b/gi, "")
		.replace(/\bShould consider (?:utilizing|using)?\b/gi, "")
		.replace(/\s{2,}/g, " ")
		.trim();

	const voiced =
		companion === "blended" ? normalizeBlendedVoice(normalized) : normalized;
	const cased = voiced
		.replace(/^we\b/, "We")
		.replace(/^we're\b/i, "We're")
		.replace(/^we’ve\b/i, "We’ve")
		.replace(/^we've\b/i, "We've")
		.replace(/^we’ll\b/i, "We’ll")
		.replace(/^we'll\b/i, "We'll")
		.replace(/^we’d\b/i, "We’d")
		.replace(/^we'd\b/i, "We'd")
		.replace(/^we are\b/i, "We are")
		.replace(/^we were\b/i, "We were")
		.trim();

	// Prefer short concept phrases for aperture density on long turns
	return compressThoughtPhrase(cased) || cased;
}

function formatStructuredThinkingLine(
	line: string,
	companion: AssistantCompanionVoice,
): string | null {
	const trimmed = line.trim();
	if (!trimmed) return null;

	const numberedWithContent = trimmed.match(/^[-*]?\s*(\d+)\.\s+(.+)$/);
	if (numberedWithContent) {
		const content = sanitizeThinkingSentence(
			numberedWithContent[2] ?? "",
			companion,
		);
		return content ? `- ${content}` : null;
	}

	const unordered = trimmed.match(/^[-*]\s+(.+)$/);
	if (unordered) {
		const content = sanitizeThinkingSentence(unordered[1] ?? "", companion);
		return content ? `- ${content}` : null;
	}

	const orderedMarkerOnly = trimmed.match(/^[-*]?\s*(\d+)\.$/);
	if (orderedMarkerOnly) {
		return `-`;
	}

	const content = sanitizeThinkingSentence(trimmed, companion);
	return content ? `- ${content}` : null;
}

function extractThinkingRationaleItems(
	paragraph: string,
	companion: AssistantCompanionVoice,
): string[] {
	const hadLineBreak = paragraph.includes("\n");
	const lines = paragraph
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0 && !isSyntheticThinkingSeparator(line));

	if (lines.length > 1 || (hadLineBreak && lines.length > 0)) {
		const structuredItems: string[] = [];
		for (let index = 0; index < lines.length; index += 1) {
			const currentLine = lines[index] ?? "";
			const orderedMarkerOnly = currentLine.match(/^[-*]?\s*(\d+)\.$/);
			if (orderedMarkerOnly) {
				const nextLine = lines[index + 1] ?? "";
				const nextContent = nextLine.replace(/^[-*]\s+/, "").trim();
				const sanitized = sanitizeThinkingSentence(nextContent, companion);
				if (sanitized) {
					structuredItems.push(`- ${sanitized}`);
					index += 1;
					continue;
				}
			}

			const formatted = formatStructuredThinkingLine(currentLine, companion);
			if (formatted) {
				structuredItems.push(formatted);
			}
		}
		if (structuredItems.length > 0) {
			return structuredItems;
		}
	}

	return paragraph
		.split(/(?<=[.!?])\s+/)
		.map((sentence) => sanitizeThinkingSentence(sentence, companion))
		.filter(Boolean)
		.map((sentence) => `- ${sentence}`);
}

function isExplicitThinkingTitle(paragraph: string): boolean {
	const trimmed = paragraph.trim();
	return (
		/^#+\s+/.test(trimmed) ||
		/^\*\*.+\*\*:?$/.test(trimmed) ||
		/:$/.test(trimmed)
	);
}

function formatThinkingTrace(summary: string): string {
	const lines = summary
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0 && !isSyntheticThinkingSeparator(line));
	if (lines.length === 0) {
		return "";
	}
	// One narration line: title · branch concepts (shared stream grammar)
	return formatThoughtAperture(lines.join("\n"));
}

export function formatThinkingForDisplay(
	thinking: string,
	companion: AssistantCompanionVoice = "blended",
): string {
	const normalized = thinking
		.trim()
		.replace(/\r\n/g, "\n")
		.replace(/^\*\*(.+?)\*\*$/gm, "$1")
		.replace(/\n{3,}/g, "\n\n");

	const paragraphs = normalized
		.split(/\n\s*\n/)
		.map((paragraph) => paragraph.trim())
		.filter(
			(paragraph) =>
				paragraph.length > 0 && !isSyntheticThinkingSeparator(paragraph),
		);

	if (paragraphs.length === 0) {
		return "";
	}

	let title: string | undefined;
	const bodyParagraphs: string[] = [];

	for (const paragraph of paragraphs) {
		if (!title && isExplicitThinkingTitle(paragraph)) {
			title = sanitizeThinkingSentence(paragraph, companion).replace(/:$/, "");
			continue;
		}
		bodyParagraphs.push(paragraph);
	}

	const rationaleItems = bodyParagraphs
		.flatMap((paragraph) => extractThinkingRationaleItems(paragraph, companion))
		// Prefer density; thought-aperture further caps branches
		.slice(0, 6);

	if (rationaleItems.length === 0) {
		return title ? title : sanitizeThinkingSentence(normalized, companion);
	}

	const rationale = rationaleItems.join("\n");
	return title ? `${title}\n\n${rationale}` : rationale;
}

export function formatAssistantThinkingTraceForDisplay(
	message: AssistantMessage,
): string | undefined {
	const ownThinking = message.content
		.flatMap((content) => {
			if (content.type !== "thinking") {
				return [];
			}
			const trimmed = content.thinking.trim();
			return trimmed ? [trimmed] : [];
		})
		.join("\n\n");
	// Fallback: a tool batch whose thinking-bearing message was compacted away
	// carries the run's reasoning on `traceAperture` (stamped at persist time),
	// so the aperture still rebuilds. Live messages keep their own thinking, so
	// this only fires on post-compaction rebuild.
	const thinking = ownThinking || (message.traceAperture?.trim() ?? "");
	if (!thinking) {
		return undefined;
	}
	const formatted = formatThinkingForDisplay(
		thinking,
		assistantCompanionVoice(message),
	);
	return formatted.trim() ? formatted : undefined;
}

function stripMarkdownEmphasis(text: string): string {
	return text
		.replace(/`([^`]+)`/g, "$1")
		.replace(/\*\*([^*]+)\*\*/g, "$1")
		.replace(/__([^_]+)__/g, "$1")
		.replace(/\*([^*]+)\*/g, "$1")
		.replace(/_([^_]+)_/g, "$1")
		.trim();
}

function normalizeDeliverySectionKey(line: string): string {
	return stripMarkdownEmphasis(line)
		.replace(/^#{1,6}\s+/, "")
		.replace(/:$/, "")
		.trim()
		.toLowerCase();
}

function parseDeliverySection(line: string): DeliveryNoteSection | undefined {
	return DELIVERY_NOTE_SECTION_TITLES[normalizeDeliverySectionKey(line)];
}

function parseContinuitySection(
	line: string,
): ContinuityNoteSection | undefined {
	return CONTINUITY_NOTE_SECTION_TITLES[normalizeDeliverySectionKey(line)];
}

function isContinuityNoteCandidate(text: string): boolean {
	if (text.includes("```")) {
		return false;
	}
	const normalized = text.toLowerCase();
	return (
		/(?:wake-up chain restored|continuity restored|wake-up context restored)/.test(
			normalized,
		) &&
		/(?:required roots|current authoritative state|active workspace|canonical next step)/.test(
			normalized,
		)
	);
}

export function formatContinuityNoteForDisplay(
	text: string,
): string | undefined {
	const normalized = text
		.trim()
		.replace(/\r\n/g, "\n")
		.replace(/\n{3,}/g, "\n\n");
	if (!isContinuityNoteCandidate(normalized)) {
		return undefined;
	}

	const lines = normalized.split("\n");
	let activeSection: ContinuityNoteSection = {
		kind: "restored",
		title: "Continuity Restored",
	};
	let rootCount = 0;
	let companion: string | undefined;
	let workspace: string | undefined;

	for (const line of lines) {
		const section = parseContinuitySection(line);
		if (section) {
			activeSection = section;
			continue;
		}

		const trimmed = stripMarkdownEmphasis(line);
		if (!trimmed) {
			continue;
		}
		if (activeSection.kind === "roots" && /^\d+[.)]\s+/.test(line.trim())) {
			rootCount += 1;
		}
		const companionMatch = trimmed.match(
			/(?:active companion|companion continuity):\s*([^,.]+)/i,
		);
		if (companionMatch?.[1]) {
			companion = companionMatch[1].trim();
		}
		const workspaceMatch = trimmed.match(
			/(?:workspace|active workspace):\s*(.+)$/i,
		);
		if (workspaceMatch?.[1]) {
			workspace = workspaceMatch[1].trim();
		}
	}

	const details = [];
	if (rootCount > 0) {
		details.push(`${rootCount} root${rootCount === 1 ? "" : "s"}`);
	}
	if (companion) {
		details.push(companion);
	}
	if (workspace) {
		details.push(workspace.replace(/^\/Users\/[^/]+/, "~"));
	}
	const suffix =
		details.length > 0 ? theme.fg("muted", ` · ${details.join(" · ")}`) : "";
	return `${theme.fg("success", "◌")} ${theme.fg("text", theme.bold("Wake-up restored"))}${suffix}`;
}

/**
 * Normalize only recognized top-level report labels. Keep body Markdown and
 * source gaps (including reference-link definitions) intact. Lexer boundaries
 * prevent labels inside code, lists, quotes and HTML from becoming sections.
 */
export function formatDeliveryNoteForDisplay(text: string): string | undefined {
	const source = text.trim().replace(/\r\n/g, "\n");
	const sections: {
		start: number;
		end: number;
		replacement: string;
		kind: DeliveryNoteSectionKind;
	}[] = [];
	let cursor = 0;
	for (const token of marked.lexer(source)) {
		const start = source.indexOf(token.raw, cursor);
		if (start < 0) return undefined;
		cursor = start + token.raw.length;
		if (token.type !== "heading" && token.type !== "paragraph") continue;
		const firstLine = token.raw.split("\n")[0] ?? "";
		const label = token.type === "heading" ? token.text : firstLine;
		const section = parseDeliverySection(label);
		if (!section) continue;
		// Sentence-case the authored label, not the alias's canonical title.
		const key = normalizeDeliverySectionKey(label);
		const title = key.charAt(0).toUpperCase() + key.slice(1);
		const depth = token.type === "heading" ? token.depth : 2;
		let end = token.type === "heading" ? cursor : start + firstLine.length;
		while (source[end] === "\n") end += 1;
		sections.push({
			start,
			end,
			replacement: `${"#".repeat(depth)} ${title}\n\n`,
			kind: section.kind,
		});
	}
	const kinds = new Set(sections.map((section) => section.kind));
	const implementationOpening =
		/^\s*(?:implemented|done|patched|fixed|updated|landed|verified)\b/i.test(
			source,
		);
	if (
		kinds.size < 2 &&
		!(implementationOpening && (kinds.has("changed") || kinds.has("verified")))
	) {
		return undefined;
	}
	let output = "";
	cursor = 0;
	for (const section of sections) {
		output += source.slice(cursor, section.start) + section.replacement;
		cursor = section.end;
	}
	return output + source.slice(cursor);
}

/**
 * Component that renders a complete assistant message
 */
export class AssistantMessageComponent extends Container {
	private leadingSpacer: Spacer;
	private contentContainer: Container;
	private trailingSpacer: Spacer;
	private hideThinkingBlock: boolean;
	private markdownTheme: MarkdownTheme;
	private hiddenThinkingLabel: string;
	private suppressCompactHiddenThinkingStatus: boolean;
	private renderToolCallThinking: boolean;
	private lastMessage?: AssistantMessage;
	/** Locked pole for this component instance so streaming updates never flip the chrome. */
	private lockedCompanion?: AssistantCompanionVoice;
	private preservedCompactHiddenThinkingStatus?: {
		companion: AssistantCompanionVoice;
		status: string;
	};
	/** Persistent clickable ⬡ aperture — expansion state survives stream deltas. */
	private thoughtRow?: ThoughtRowComponent;
	/** Persistent "Thinking..." status — shimmer sweeps only while live. */
	private thinkingShimmer?: ThinkingShimmerText;
	private thinkingShimmerActive = false;

	constructor(
		message?: AssistantMessage,
		hideThinkingBlock = false,
		markdownTheme: MarkdownTheme = getMarkdownTheme(),
		hiddenThinkingLabel = "Thinking...",
		suppressCompactHiddenThinkingStatus = false,
		renderToolCallThinking = true,
	) {
		super();

		this.hideThinkingBlock = hideThinkingBlock;
		this.markdownTheme = markdownTheme;
		this.hiddenThinkingLabel = hiddenThinkingLabel;
		this.suppressCompactHiddenThinkingStatus =
			suppressCompactHiddenThinkingStatus;
		this.renderToolCallThinking = renderToolCallThinking;

		// Quiet surface for text/thinking content. No border, no title chrome, no card fill.
		// Keep the leading spacer conditional so tool-call-only assistant turns do not
		// leave blank rows that break compact tool trace rails.
		this.leadingSpacer = new Spacer(0);
		this.addChild(this.leadingSpacer);
		this.contentContainer = new Container();
		this.addChild(this.contentContainer);
		// Ma after the last response sentence before wake-up / tools / status / prompt
		this.trailingSpacer = new Spacer(0);
		this.addChild(this.trailingSpacer);

		if (message) {
			this.updateContent(message);
		}
	}

	override invalidate(): void {
		super.invalidate();
		if (this.lastMessage) {
			this.updateContent(this.lastMessage);
		}
	}

	/** One persistent thought row per message: it opens on the full thinking when there is more. */
	private getThoughtRow(
		aperture: string,
		fullThinking: string,
	): ThoughtRowComponent {
		this.thoughtRow ??= new ThoughtRowComponent(ASSISTANT_CONTENT_PADDING_X);
		this.thoughtRow.setContent(aperture, fullThinking);
		return this.thoughtRow;
	}

	/**
	 * Shimmer lifecycle: on while this message's thinking is streaming, off at
	 * finalize/abort — the label freezes back to the static italic form.
	 */
	setThinkingShimmerActive(active: boolean): void {
		this.thinkingShimmerActive = active;
		this.thinkingShimmer?.setActive(active);
	}

	setHideThinkingBlock(hide: boolean): void {
		this.hideThinkingBlock = hide;
		if (this.lastMessage) {
			this.updateContent(this.lastMessage);
		}
	}

	setHiddenThinkingLabel(label: string): void {
		this.hiddenThinkingLabel = label;
		if (this.lastMessage) {
			this.updateContent(this.lastMessage);
		}
	}

	updateContent(message: AssistantMessage): void {
		this.lastMessage = message;

		// Clear content container
		this.contentContainer.clear();

		const hasTextContent = message.content.some(
			(c) => c.type === "text" && c.text.trim(),
		);
		const hasThinkingContent = message.content.some(
			(c) => c.type === "thinking" && c.thinking.trim(),
		);
		const hasToolCalls = message.content.some((c) => c.type === "toolCall");
		// Tool turns: aperture lives only on the tool-trace ledger (one instrument).
		// Never paint the same ⬡ block in the assistant message — dual "Reviewing…" chrome.
		const shouldRenderThinkingInMessage = !hasToolCalls;
		const hasRenderableThinkingContent =
			hasThinkingContent && shouldRenderThinkingInMessage;
		const compactHiddenThinkingStatus =
			this.hideThinkingBlock &&
			!this.suppressCompactHiddenThinkingStatus &&
			hasRenderableThinkingContent &&
			!hasTextContent &&
			!this.hiddenThinkingLabel.trim()
				? EMBEDDED_HIDDEN_THINKING_STATUS
				: "";
		const companion = assistantCompanionVoice(message, this.lockedCompanion);
		if (companion && companion !== "blended") {
			this.lockedCompanion = companion;
		}
		if (compactHiddenThinkingStatus) {
			this.preservedCompactHiddenThinkingStatus = {
				companion,
				status: compactHiddenThinkingStatus,
			};
		}
		const shouldRenderPreservedCompactStatus =
			!hasTextContent &&
			!hasThinkingContent &&
			hasToolCalls &&
			this.hideThinkingBlock &&
			!this.hiddenThinkingLabel.trim() &&
			this.preservedCompactHiddenThinkingStatus !== undefined;
		const hasVisibleContent =
			hasTextContent ||
			hasRenderableThinkingContent ||
			shouldRenderPreservedCompactStatus;
		const companionDescriptor = formatCompanionDescriptor(companion);
		const hasMessageChrome = hasVisibleContent;
		// Visible assistant prose always keeps one breath from the preceding prompt,
		// even when the same message later gains tool calls while streaming.
		// Tool-only turns remain compact through assistantLeadingRows(false).
		this.leadingSpacer.setLines(assistantLeadingRows(hasMessageChrome));

		if (hasMessageChrome) {
			if (companionDescriptor) {
				this.contentContainer.addChild(new Text(companionDescriptor, 0, 0));
				if (hasVisibleContent) {
					this.contentContainer.addChild(
						new Spacer(MESSAGE_RHYTHM.assistant.headerToContentRows),
					);
				}
			}
			if (shouldRenderPreservedCompactStatus) {
				this.contentContainer.addChild(
					new Text(
						theme.italic(
							theme.fg(
								"thinkingText",
								this.preservedCompactHiddenThinkingStatus!.status,
							),
						),
						1,
						0,
					),
				);
			}
		}

		// One thought aperture per turn (merge all thinking blocks) — long tool loops
		// must not stack "Reasoning" diaries between every prose island.
		const mergedThinking = message.content
			.flatMap((content) =>
				content.type === "thinking" && content.thinking.trim()
					? [content.thinking.trim()]
					: [],
			)
			.join("\n\n");
		const shouldShowThinking =
			shouldRenderThinkingInMessage && mergedThinking.length > 0;
		let renderedCompactHiddenThinkingStatus = false;
		let renderedVisibleAperture = false;

		if (shouldShowThinking && this.hideThinkingBlock) {
			const hiddenLabel =
				this.hiddenThinkingLabel.trim() || compactHiddenThinkingStatus;
			const isCompactStatus =
				hiddenLabel === compactHiddenThinkingStatus &&
				compactHiddenThinkingStatus !== "";
			if (
				hiddenLabel &&
				(!isCompactStatus || !renderedCompactHiddenThinkingStatus)
			) {
				// Flush to the content column top (paddingX 0) — quiet status, not inset prose.
				// Shimmer sweeps T→g→T while thinking streams; static when done.
				this.thinkingShimmer ??= new ThinkingShimmerText(hiddenLabel, 0, 0);
				this.thinkingShimmer.setLabel(hiddenLabel);
				this.thinkingShimmer.setActive(this.thinkingShimmerActive);
				this.contentContainer.addChild(this.thinkingShimmer);
				// Same breath as visible aperture: Thinking… then first output sentence.
				if (hasTextContent) {
					this.contentContainer.addChild(new Spacer(1));
				}
				if (isCompactStatus) {
					renderedCompactHiddenThinkingStatus = true;
				}
			}
		}

		// Render content in order — thinking is not re-emitted per block when visible.
		for (let i = 0; i < message.content.length; i++) {
			const content = message.content[i];
			if (content.type === "text" && content.text.trim()) {
				// Peel protocol/role acknowledgment lines out of prose (skill reads already
				// prove load — gate chrome is redundant costume, so do not re-render it).
				const { remainder } = extractSkillGateFromText(content.text);
				const { remainder: withoutWitness, witness } =
					extractWitnessLine(remainder);
				// A next-mode proposal is offered on the ribbon, never shown in prose.
				const { remainder: prose } = extractNextMode(withoutWitness);
				const bodyText = prose.trim();
				const witnessLine =
					witness && shouldRenderWitnessLine()
						? new Text(
								formatWitnessLine(witness, companion),
								ASSISTANT_CONTENT_PADDING_X,
								0,
							)
						: undefined;
				if (!bodyText) {
					if (witnessLine) this.contentContainer.addChild(witnessLine);
					// Gate-only chunk: still surface thinking aperture if needed.
					if (
						shouldShowThinking &&
						!this.hideThinkingBlock &&
						!renderedVisibleAperture
					) {
						const rationaleSummary = formatThinkingForDisplay(
							mergedThinking,
							companion,
						);
						const aperture = rationaleSummary
							? formatThinkingTrace(rationaleSummary)
							: "";
						if (aperture) {
							this.contentContainer.addChild(
								this.getThoughtRow(aperture, mergedThinking),
							);
							renderedVisibleAperture = true;
						}
					}
					continue;
				}

				if (
					shouldShowThinking &&
					!this.hideThinkingBlock &&
					!renderedVisibleAperture
				) {
					const rationaleSummary = formatThinkingForDisplay(
						mergedThinking,
						companion,
					);
					const aperture = rationaleSummary
						? formatThinkingTrace(rationaleSummary)
						: "";
					if (aperture) {
						this.contentContainer.addChild(
							this.getThoughtRow(aperture, mergedThinking),
						);
						// One breath between thinking instrument and first output sentence.
						this.contentContainer.addChild(new Spacer(1));
						renderedVisibleAperture = true;
					}
				}

				// Set paddingY=0 to avoid extra spacing before tool executions.
				const continuityNote = formatContinuityNoteForDisplay(bodyText);
				const deliveryNote = continuityNote
					? undefined
					: formatDeliveryNoteForDisplay(bodyText);
				this.contentContainer.addChild(
					continuityNote
						? new Text(continuityNote, ASSISTANT_CONTENT_PADDING_X, 0)
						: new Markdown(
								deliveryNote ?? bodyText,
								ASSISTANT_CONTENT_PADDING_X,
								0,
								deliveryNote
									? {
											...this.markdownTheme,
											headingStyle: "plain",
											heading: (text: string) => theme.fg("text", text),
										}
									: this.markdownTheme,
								{
									color: (text: string) => theme.fg("userMessageText", text),
								},
							),
				);
				if (witnessLine) {
					this.contentContainer.addChild(new Spacer(1));
					this.contentContainer.addChild(witnessLine);
				}
			} else if (content.type === "thinking") {
			}
		}

		// Tool-only / thinking-only turns: still surface one aperture when visible.
		if (
			shouldShowThinking &&
			!this.hideThinkingBlock &&
			!renderedVisibleAperture
		) {
			const rationaleSummary = formatThinkingForDisplay(
				mergedThinking,
				companion,
			);
			const aperture = rationaleSummary
				? formatThinkingTrace(rationaleSummary)
				: "";
			if (aperture) {
				this.contentContainer.addChild(
					this.getThoughtRow(aperture, mergedThinking),
				);
			}
		}

		// Check if aborted - show after partial content
		// But only if there are no tool calls (tool execution components will show the error)
		if (!hasToolCalls) {
			if (message.stopReason === "aborted") {
				const abortMessage =
					message.errorMessage && message.errorMessage !== "Request was aborted"
						? message.errorMessage
						: "Operation aborted";
				if (hasVisibleContent) {
					this.contentContainer.addChild(new Spacer(1));
				} else {
					this.contentContainer.addChild(new Spacer(1));
				}
				this.contentContainer.addChild(
					new Text(theme.fg("error", abortMessage), 0, 0),
				);
			} else if (message.stopReason === "error") {
				const errorMsg = message.errorMessage || "Unknown error";
				this.contentContainer.addChild(new Spacer(1));
				this.contentContainer.addChild(
					new Text(theme.fg("error", `Error: ${errorMsg}`), 0, 0),
				);
			}
		}

		// Breath after the last response sentence before the next surface (wake-up, tools, Working, prompt)
		const hasAbortOrErrorChrome =
			!hasToolCalls &&
			(message.stopReason === "aborted" || message.stopReason === "error");
		const shouldTrail =
			hasVisibleContent ||
			hasAbortOrErrorChrome ||
			Boolean(this.preservedCompactHiddenThinkingStatus);
		// Keep one blank row between authored prose and the following tool group.
		// Tool-only/thinking-only batches retain their existing compact rhythm.
		const trailingRows =
			hasToolCalls && !hasTextContent
				? 0
				: MESSAGE_RHYTHM.assistant.trailingRows;
		this.trailingSpacer.setLines(shouldTrail ? trailingRows : 0);
	}
}
