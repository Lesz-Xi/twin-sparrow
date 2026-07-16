import {
	type Component,
	decodeKittyPrintable,
	matchesKey,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import { formatEvidenceLine, formatEvidenceMark } from "./evidence-grammar.js";
import { formatCardCrest } from "./help-instrument.js";

export type PlanApertureAction =
	| "approve"
	| "revise"
	| "comment"
	| "comment_submit"
	| "comment_cancel"
	| "close"
	| "edit_save"
	| "edit_cancel";

export interface PlanApertureOptions {
	ui: TUI;
	body: string;
	title?: string;
	onAction: (action: PlanApertureAction) => void;
	/** Called when Chief saves an edited plan body. */
	onBodyChange?: (body: string) => void;
	/** Called when Chief submits an in-card comment. */
	onComment?: (text: string) => void;
}

/** Document-with-lines — plan brief, not thought-hex */
const HEADER_GLYPH = "▤";
/** Minimal instrument glyphs */
const GLYPH_PHASE = "☰"; // Phase TODO list
const GLYPH_WAITING = "◌"; // idle / waiting
const GLYPH_APPROVAL = "◉"; // approval posture
/** Pencil — static writing mark for mid-write hints / edit / comment */
const GLYPH_WRITE = "✎";
/**
 * Writing icon orbit (fixed visual width):
 * top → top-right → bottom-right → bottom-left → loop
 * Corner marks read as a pen tracing the card of the page.
 */
const WRITE_ORBIT_RAW = ["⌜", "⌝", "⌟", "⌞"] as const;
/** Orbit cadence — readable loop, not thrash */
const WRITE_ORBIT_INTERVAL_MS = 200;

function padWriteOrbitFrame(frame: string, width: number): string {
	const w = visibleWidth(frame);
	if (w >= width) {
		return frame;
	}
	return frame + " ".repeat(width - w);
}

const WRITE_ORBIT_FRAMES: readonly string[] = (() => {
	const maxW = WRITE_ORBIT_RAW.reduce(
		(max, frame) => Math.max(max, visibleWidth(frame)),
		0,
	);
	return WRITE_ORBIT_RAW.map((frame) => padWriteOrbitFrame(frame, maxW));
})();
const ACTIONS_LINE_V =
	"a approve · e edit · s revise · c comment · q close · ↑↓ scroll";
const ACTIONS_LINE_VH =
	"a approve · e edit · s revise · c comment · q close · ↑↓←→ scroll";
/** While streaming: approve/edit/revise are armed only after write finishes */
const ACTIONS_LINE_WRITING_V = "q close · ↑↓ scroll · (approve after write)";
const ACTIONS_LINE_WRITING_VH = "q close · ↑↓←→ scroll · (approve after write)";
const ACTIONS_EDIT_LINE = "enter save · esc cancel · shift+enter newline";
const ACTIONS_COMMENT_LINE = "enter submit · esc cancel";
const DEFAULT_STATUS = `${GLYPH_WAITING}  waiting · ${GLYPH_APPROVAL} plan approval`;
const EDITED_STATUS = `${GLYPH_WAITING}  edited · waiting · ${GLYPH_APPROVAL} plan approval`;
const STILL_WRITING_APPROVE = `${GLYPH_WRITE}  still writing · approve when plan finishes`;
const STILL_WRITING_REVISE = `${GLYPH_WRITE}  still writing · revise when plan finishes`;
const MIN_BODY_ROWS = 6;
const ANSI_RESET = "\x1b[0m";
const CARD_WIDTH_RATIO = 0.84;
const VERTICAL_MARGIN_RATIO = 0.08;
/** Terminal width at or below this is "mobile" — h-pan + micro bar when content overflows. */
const MOBILE_MAX_COLS = 100;
const SCROLLBAR_GAP_COLS = 1;
const SCROLLBAR_TRACK_COLS = 1;
const SCROLLBAR_COLS = SCROLLBAR_GAP_COLS + SCROLLBAR_TRACK_COLS;
const SCROLLBAR_TRACK_CHAR = "│";
const SCROLLBAR_THUMB_CHAR = "▌";
const BORDER_H = "─";
/** Max phase rows shown in the footer TODO block (plus optional +N line). */
const PHASE_TODO_MAX = 5;
const CURSOR_CH = "▌";

type CardMode = "read" | "edit" | "comment";

export interface PlanPhaseItem {
	done: boolean;
	index?: number;
	label: string;
	status?: string;
}

/**
 * Plan Aperture — exclusive scrollable plan instrument.
 * Edit and comment are native in-card (exclusive frame masks external editor chrome).
 */
export class PlanApertureComponent implements Component {
	private bodyLines: string[] = [];
	private scrollOffset = 0;
	/** Horizontal pan (columns) for wide lines on mobile / narrow cards */
	private hScrollOffset = 0;
	private statusLine = DEFAULT_STATUS;
	private writing = false;
	private followTail = true;
	private lastBody = "";
	private title: string;
	private readonly ui: TUI;
	private readonly onAction: (action: PlanApertureAction) => void;
	private readonly onBodyChange?: (body: string) => void;
	private readonly onComment?: (text: string) => void;
	/** Writing-icon orbit frame index (top → TR → BR → BL) */
	private writeOrbitFrame = 0;
	private writeTimer: ReturnType<typeof setInterval> | null = null;
	private frameRows = 24;
	private lastBodyBudget = MIN_BODY_ROWS;
	/** Viewport text width of body column (last render) */
	private lastTextWidth = 40;
	/** Max visible width among body lines (last render) */
	private maxLineWidth = 0;
	/** True only on narrow viewport when content is wider than body (mobile pan). */
	private hPanEnabled = false;

	// Read-mode word-wrap cache — plan prose flows instead of ellipsizing to
	// one row per paragraph (the "stuck on one sentence" streaming symptom).
	private wrapCacheWidth = 0;
	private wrapCacheBody = "";
	private wrapCacheLines: string[] = [];

	private mode: CardMode = "read";

	// Native edit buffer
	private editLines: string[] = [];
	private editCursorLine = 0;
	private editCursorCol = 0;
	private editScroll = 0;
	private editSnapshot = "";

	// Native comment draft
	private commentDraft = "";

	/** Last body hit-box in terminal coords (0-based) for mouse click → cursor. */
	private hit = {
		bodyRow0: 0,
		bodyCol0: 0,
		bodyBudget: MIN_BODY_ROWS,
		textWidth: 40,
		viewOffset: 0,
	};

	constructor(options: PlanApertureOptions) {
		this.ui = options.ui;
		this.onAction = options.onAction;
		this.onBodyChange = options.onBodyChange;
		this.onComment = options.onComment;
		this.title = options.title?.trim() || "PLAN";
		if (options.body.trim().length > 0) {
			this.setBody(options.body);
		} else {
			this.bodyLines = ["…"];
			this.writing = false;
			this.statusLine = DEFAULT_STATUS;
		}
	}

	setBody(
		body: string,
		options?: { resetScroll?: boolean; status?: string },
	): void {
		this.forceReadMode();
		const normalized = body
			.replace(/\r\n/g, "\n")
			.replace(/\t/g, "  ")
			.trimEnd();
		this.bodyLines =
			normalized.length > 0 ? normalized.split("\n") : ["(empty plan)"];
		this.lastBody = normalized;
		this.writing = false;
		this.stopWriteAnim();
		this.statusLine = options?.status ?? DEFAULT_STATUS;

		const wasFollowing = this.followTail;
		if (options?.resetScroll === false) {
			this.clampScroll();
		} else if (!wasFollowing) {
			this.clampScroll();
		} else {
			this.scrollOffset = 0;
		}
		this.followTail = false;
	}

	updateStreamingBody(body: string): void {
		if (this.mode !== "read") {
			return;
		}
		const normalized = body
			.replace(/\r\n/g, "\n")
			.replace(/\t/g, "  ")
			.trimEnd();
		if (normalized === this.lastBody && this.writing) {
			return;
		}
		this.lastBody = normalized;
		this.bodyLines = normalized.length > 0 ? normalized.split("\n") : ["…"];
		this.writing = true;
		// Live writing status is composed at render time (animated glyph).
		this.statusLine = `${GLYPH_WRITE}  writing`;
		this.startWriteAnim();
		if (this.followTail) {
			this.scrollOffset = this.maxScrollOffset();
		} else {
			this.clampScroll();
		}
	}

	setStatus(status: string): void {
		// Status-only update. Do NOT clear `writing` — mid-stream hints
		// ("still writing · approve…") must not re-arm approve/revise.
		// Stream completion goes through setBody(), which ends writing.
		this.statusLine = status;
	}

	/** Stop write animation when the exclusive card is closed. */
	dispose(): void {
		this.stopWriteAnim();
		this.writing = false;
	}

	private startWriteAnim(): void {
		if (this.writeTimer !== null) {
			return;
		}
		this.writeOrbitFrame = 0;
		this.writeTimer = setInterval(() => {
			if (!this.writing) {
				this.stopWriteAnim();
				return;
			}
			this.writeOrbitFrame =
				(this.writeOrbitFrame + 1) % WRITE_ORBIT_FRAMES.length;
			// Soft redraw — TUI exclusive path rewrites the full frame from home
			// (no ED 2/3). Never force here: stream+orbit thrash was archiving
			// prior plan chrome into primary-screen scrollback (dual cards).
			this.ui.requestRender();
		}, WRITE_ORBIT_INTERVAL_MS);
	}

	private stopWriteAnim(): void {
		if (this.writeTimer !== null) {
			clearInterval(this.writeTimer);
			this.writeTimer = null;
		}
		this.writeOrbitFrame = 0;
	}

	/** True when statusLine is a temporary mid-write instructional hint. */
	private isStillWritingHint(): boolean {
		return this.statusLine.includes("still writing");
	}

	/**
	 * Status text for the footer.
	 * Live writing orbit: `⌜  writing` → `⌝` → `⌟` → `⌞` (loop).
	 */
	private footerStatusText(): string {
		if (this.writing && this.mode === "read" && !this.isStillWritingHint()) {
			return `${WRITE_ORBIT_FRAMES[this.writeOrbitFrame]}  writing`;
		}
		return this.statusLine;
	}

	getBody(): string {
		if (this.mode === "edit") {
			return this.editLines.join("\n");
		}
		return this.lastBody || this.bodyLines.join("\n");
	}

	/** @deprecated use setFrameRows */
	setMaxCardRows(rows: number): void {
		this.setFrameRows(rows);
	}

	setFrameRows(rows: number): void {
		this.frameRows = Math.max(16, rows);
	}

	wasFollowingTail(): boolean {
		return this.followTail;
	}

	scrollBy(delta: number): void {
		if (this.mode === "comment") {
			return;
		}
		if (this.mode === "edit") {
			const budget = Math.max(1, this.lastBodyBudget);
			const maxOffset = this.maxEditScroll();
			this.editScroll = Math.max(
				0,
				Math.min(maxOffset, this.editScroll + delta),
			);
			// Keep cursor inside the scrolled viewport
			if (this.editCursorLine < this.editScroll) {
				this.editCursorLine = this.editScroll;
			} else if (this.editCursorLine >= this.editScroll + budget) {
				this.editCursorLine = this.editScroll + budget - 1;
			}
			this.clampEditCursorCol();
			this.ui.requestRender();
			return;
		}
		const maxOffset = this.maxScrollOffset();
		this.scrollOffset = Math.max(
			0,
			Math.min(maxOffset, this.scrollOffset + delta),
		);
		this.syncFollowTailFromOffset();
		this.ui.requestRender();
	}

	/** Horizontal pan — trackpad side-scroll, Shift+wheel, ←→ (mobile only when needed). */
	scrollByHorizontal(delta: number): void {
		if (this.mode === "comment" || !this.hPanEnabled) {
			return;
		}
		const maxH = this.maxHScrollOffset();
		if (maxH <= 0) {
			return;
		}
		this.hScrollOffset = Math.max(
			0,
			Math.min(maxH, this.hScrollOffset + delta),
		);
		this.ui.requestRender();
	}

	private maxHScrollOffset(): number {
		if (!this.hPanEnabled) {
			return 0;
		}
		const textW = Math.max(1, this.lastTextWidth);
		return Math.max(0, this.maxLineWidth - textW);
	}

	private clampHScroll(): void {
		if (!this.hPanEnabled) {
			this.hScrollOffset = 0;
			return;
		}
		this.hScrollOffset = Math.max(
			0,
			Math.min(this.maxHScrollOffset(), this.hScrollOffset),
		);
	}

	private recomputeMaxLineWidth(lines: string[]): void {
		let max = 0;
		for (const line of lines) {
			const w = visibleWidth(line);
			if (w > max) max = w;
		}
		this.maxLineWidth = max;
		this.clampHScroll();
	}

	// ─── Read-mode word wrap ─────────────────────────────────────────────
	// Plan bodies arrive as logical markdown lines; a streaming intro
	// paragraph is ONE line that used to render as one ellipsized row — the
	// card looked frozen while text streamed past the "…". Wrapping lets the
	// write be watched live. Edit mode stays unwrapped (cursor math + pan own
	// full-fidelity lines there).

	/** Word-wrap one logical line, hanging continuations at its indent. */
	private wrapLogicalLine(line: string, width: number): string[] {
		const indentMatch = line.match(/^\s*(?:[-*›•]\s+|\d+[.)]\s+)?/);
		const hangWidth = Math.min(
			indentMatch?.[0]?.length ?? 0,
			Math.max(0, width - 12),
		);
		const hang = " ".repeat(hangWidth);
		const out: string[] = [];
		let remaining = line;
		let first = true;
		while (remaining.length > 0) {
			const avail = Math.max(1, first ? width : width - hangWidth);
			if (visibleWidth(remaining) <= avail) {
				out.push(first ? remaining : hang + remaining);
				break;
			}
			const slice = truncateToWidth(remaining, avail);
			const breakIndex = slice.lastIndexOf(" ");
			const cut = Math.max(
				1,
				breakIndex >= Math.floor(avail * 0.5) ? breakIndex : slice.length,
			);
			out.push((first ? "" : hang) + remaining.slice(0, cut).trimEnd());
			remaining = remaining.slice(cut).trimStart();
			first = false;
		}
		return out.length > 0 ? out : [line];
	}

	/** Wrapped body lines for read mode, cached per (width, body). */
	private wrapBodyLines(width: number): string[] {
		const cacheKey = this.bodyLines.join("\n");
		if (this.wrapCacheWidth === width && this.wrapCacheBody === cacheKey) {
			return this.wrapCacheLines;
		}
		const out: string[] = [];
		for (const line of this.bodyLines) {
			if (visibleWidth(line) <= width) {
				out.push(line);
				continue;
			}
			out.push(...this.wrapLogicalLine(line, width));
		}
		this.wrapCacheWidth = width;
		this.wrapCacheBody = cacheKey;
		this.wrapCacheLines = out;
		return out;
	}

	/** Display row count in read mode — wrapped when the cache is warm. */
	private readDisplayLineCount(): number {
		const cacheKey = this.bodyLines.join("\n");
		if (this.wrapCacheBody === cacheKey && this.wrapCacheLines.length > 0) {
			return this.wrapCacheLines.length;
		}
		return this.bodyLines.length;
	}

	private scrollTo(offset: number): void {
		const maxOffset = this.maxScrollOffset();
		this.scrollOffset = Math.max(0, Math.min(maxOffset, offset));
		this.syncFollowTailFromOffset();
		this.ui.requestRender();
	}

	private syncFollowTailFromOffset(): void {
		this.followTail =
			this.writing && this.scrollOffset >= this.maxScrollOffset();
	}

	private maxScrollOffset(): number {
		const budget = Math.max(1, this.lastBodyBudget);
		return Math.max(0, this.readDisplayLineCount() - budget);
	}

	private maxEditScroll(): number {
		const budget = Math.max(1, this.lastBodyBudget);
		return Math.max(0, this.editLines.length - budget);
	}

	private clampScroll(): void {
		this.scrollOffset = Math.max(
			0,
			Math.min(this.maxScrollOffset(), this.scrollOffset),
		);
	}

	private clampEditScroll(): void {
		this.editScroll = Math.max(
			0,
			Math.min(this.maxEditScroll(), this.editScroll),
		);
		// Keep cursor visible
		const budget = Math.max(1, this.lastBodyBudget);
		if (this.editCursorLine < this.editScroll) {
			this.editScroll = this.editCursorLine;
		} else if (this.editCursorLine >= this.editScroll + budget) {
			this.editScroll = this.editCursorLine - budget + 1;
		}
	}

	private forceReadMode(): void {
		this.mode = "read";
		this.editLines = [];
		this.editSnapshot = "";
		this.commentDraft = "";
	}

	invalidate(): void {
		// no cache
	}

	handleInput(data: string): void {
		if (this.mode === "edit") {
			this.handleEditInput(data);
			return;
		}
		if (this.mode === "comment") {
			this.handleCommentInput(data);
			return;
		}
		this.handleReadInput(data);
	}

	private handleReadInput(data: string): void {
		// Ignore residual SGR mouse (click handled only in edit; wheel handled by TUI)
		if (isSgrMouseEvent(data)) {
			return;
		}
		if (matchesKey(data, "escape") || data === "q" || data === "Q") {
			this.onAction("close");
			return;
		}
		if (data === "a" || data === "A") {
			// Accidental approve mid-stream must not abort generation or execute a truncated plan
			if (this.writing) {
				this.setStatus(STILL_WRITING_APPROVE);
				this.ui.requestRender();
				return;
			}
			this.onAction("approve");
			return;
		}
		if (data === "e" || data === "E") {
			this.beginEdit();
			return;
		}
		if (data === "s" || data === "S") {
			if (this.writing) {
				this.setStatus(STILL_WRITING_REVISE);
				this.ui.requestRender();
				return;
			}
			this.onAction("revise");
			return;
		}
		if (data === "c" || data === "C") {
			this.beginComment();
			return;
		}
		if (
			matchesKey(data, "up") ||
			matchesKey(data, "shift+pageUp") ||
			data === "k" ||
			data === "K"
		) {
			this.scrollBy(-1);
			return;
		}
		if (
			matchesKey(data, "down") ||
			matchesKey(data, "shift+pageDown") ||
			data === "j" ||
			data === "J"
		) {
			this.scrollBy(1);
			return;
		}
		// Horizontal pan for wide/truncated mobile lines
		if (
			matchesKey(data, "left") ||
			matchesKey(data, "shift+left") ||
			data === "h" ||
			data === "H"
		) {
			this.scrollByHorizontal(-Math.max(2, Math.floor(this.lastTextWidth / 4)));
			return;
		}
		if (
			matchesKey(data, "right") ||
			matchesKey(data, "shift+right") ||
			data === "l" ||
			data === "L"
		) {
			this.scrollByHorizontal(Math.max(2, Math.floor(this.lastTextWidth / 4)));
			return;
		}
		if (matchesKey(data, "pageUp")) {
			this.scrollBy(-Math.max(3, this.lastBodyBudget - 1));
			return;
		}
		if (matchesKey(data, "pageDown")) {
			this.scrollBy(Math.max(3, this.lastBodyBudget - 1));
			return;
		}
		if (matchesKey(data, "home")) {
			this.scrollTo(0);
			this.hScrollOffset = 0;
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "end")) {
			this.scrollTo(this.maxScrollOffset());
		}
	}

	// ─── Edit mode ───────────────────────────────────────────────────────

	private beginEdit(): void {
		if (this.writing) {
			this.setStatus(
				`${GLYPH_WRITE}  still writing · edit after plan finishes`,
			);
			this.ui.requestRender();
			return;
		}
		this.editSnapshot = this.getBody();
		this.editLines =
			this.editSnapshot.length > 0 ? this.editSnapshot.split("\n") : [""];
		this.editCursorLine = 0;
		this.editCursorCol = 0;
		this.editScroll = 0;
		this.mode = "edit";
		this.statusLine = `${GLYPH_WRITE}  editing`;
		this.ui.requestRender();
	}

	private commitEdit(): void {
		const normalized = this.editLines.join("\n").replace(/\t/g, "  ").trimEnd();
		this.mode = "read";
		this.bodyLines =
			normalized.length > 0 ? normalized.split("\n") : ["(empty plan)"];
		this.lastBody = normalized;
		this.writing = false;
		this.followTail = false;
		this.scrollOffset = 0;
		this.editSnapshot = "";
		this.editLines = [];
		this.statusLine = EDITED_STATUS;
		this.onBodyChange?.(normalized);
		this.onAction("edit_save");
		this.ui.requestRender();
	}

	private cancelEdit(): void {
		this.mode = "read";
		const normalized = this.editSnapshot;
		this.bodyLines =
			normalized.length > 0 ? normalized.split("\n") : ["(empty plan)"];
		this.lastBody = normalized;
		this.editLines = [];
		this.editSnapshot = "";
		this.statusLine = DEFAULT_STATUS;
		this.onAction("edit_cancel");
		this.ui.requestRender();
	}

	private handleEditInput(data: string): void {
		// Mouse click → jump cursor to section/line
		const click = parseSgrMouseClick(data);
		if (click) {
			this.handleBodyClick(click.col, click.row);
			return;
		}
		// Ignore mouse release / non-left button sequences so they don't type garbage
		if (isSgrMouseEvent(data)) {
			return;
		}
		if (matchesKey(data, "escape")) {
			this.cancelEdit();
			return;
		}
		// Newline before bare enter
		if (matchesKey(data, "shift+enter") || matchesKey(data, "ctrl+j")) {
			this.editInsertNewline();
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "enter") || data === "\r" || data === "\n") {
			this.commitEdit();
			return;
		}
		if (matchesKey(data, "backspace") || data === "\x7f" || data === "\b") {
			this.editBackspace();
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "delete")) {
			this.editDeleteForward();
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "left")) {
			this.editMoveLeft();
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "right")) {
			this.editMoveRight();
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "up")) {
			this.editMoveUp();
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "down")) {
			this.editMoveDown();
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "home")) {
			this.editCursorCol = 0;
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "end")) {
			const line = this.editLines[this.editCursorLine] ?? "";
			this.editCursorCol = line.length;
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "pageUp")) {
			this.editCursorLine = Math.max(
				0,
				this.editCursorLine - this.lastBodyBudget,
			);
			this.clampEditCursorCol();
			this.clampEditScroll();
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "pageDown")) {
			this.editCursorLine = Math.min(
				this.editLines.length - 1,
				this.editCursorLine + this.lastBodyBudget,
			);
			this.clampEditCursorCol();
			this.clampEditScroll();
			this.ui.requestRender();
			return;
		}
		// Pure viewport scroll (keep relative cursor row when possible)
		if (matchesKey(data, "ctrl+up")) {
			this.scrollBy(-1);
			return;
		}
		if (matchesKey(data, "ctrl+down")) {
			this.scrollBy(1);
			return;
		}

		const printable = extractPrintable(data);
		if (printable !== undefined) {
			this.editInsertText(printable);
			this.ui.requestRender();
		}
	}

	/** Map terminal click (1-based col/row) onto edit buffer cursor. */
	private handleBodyClick(termCol1: number, termRow1: number): void {
		const col0 = termCol1 - 1;
		const row0 = termRow1 - 1;
		const { bodyRow0, bodyCol0, bodyBudget, textWidth, viewOffset } = this.hit;
		if (row0 < bodyRow0 || row0 >= bodyRow0 + bodyBudget) {
			return;
		}
		if (col0 < bodyCol0) {
			return;
		}
		const relRow = row0 - bodyRow0;
		const relCol = Math.max(0, col0 - bodyCol0);
		const line = Math.max(
			0,
			Math.min(this.editLines.length - 1, viewOffset + relRow),
		);
		const lineText = this.editLines[line] ?? "";
		const col = Math.max(
			0,
			Math.min(lineText.length, Math.min(textWidth, relCol)),
		);
		this.editCursorLine = line;
		this.editCursorCol = col;
		this.clampEditScroll();
		this.ui.requestRender();
	}

	private clampEditCursorCol(): void {
		const line = this.editLines[this.editCursorLine] ?? "";
		this.editCursorCol = Math.max(0, Math.min(line.length, this.editCursorCol));
	}

	private editInsertText(text: string): void {
		const line = this.editLines[this.editCursorLine] ?? "";
		this.editLines[this.editCursorLine] =
			line.slice(0, this.editCursorCol) + text + line.slice(this.editCursorCol);
		this.editCursorCol += text.length;
		this.clampEditScroll();
	}

	private editInsertNewline(): void {
		const line = this.editLines[this.editCursorLine] ?? "";
		const left = line.slice(0, this.editCursorCol);
		const right = line.slice(this.editCursorCol);
		this.editLines[this.editCursorLine] = left;
		this.editLines.splice(this.editCursorLine + 1, 0, right);
		this.editCursorLine += 1;
		this.editCursorCol = 0;
		this.clampEditScroll();
	}

	private editBackspace(): void {
		if (this.editCursorCol > 0) {
			const line = this.editLines[this.editCursorLine] ?? "";
			this.editLines[this.editCursorLine] =
				line.slice(0, this.editCursorCol - 1) + line.slice(this.editCursorCol);
			this.editCursorCol -= 1;
			this.clampEditScroll();
			return;
		}
		if (this.editCursorLine > 0) {
			const prev = this.editLines[this.editCursorLine - 1] ?? "";
			const cur = this.editLines[this.editCursorLine] ?? "";
			this.editCursorCol = prev.length;
			this.editLines[this.editCursorLine - 1] = prev + cur;
			this.editLines.splice(this.editCursorLine, 1);
			this.editCursorLine -= 1;
			this.clampEditScroll();
		}
	}

	private editDeleteForward(): void {
		const line = this.editLines[this.editCursorLine] ?? "";
		if (this.editCursorCol < line.length) {
			this.editLines[this.editCursorLine] =
				line.slice(0, this.editCursorCol) + line.slice(this.editCursorCol + 1);
			return;
		}
		if (this.editCursorLine < this.editLines.length - 1) {
			const next = this.editLines[this.editCursorLine + 1] ?? "";
			this.editLines[this.editCursorLine] = line + next;
			this.editLines.splice(this.editCursorLine + 1, 1);
		}
	}

	private editMoveLeft(): void {
		if (this.editCursorCol > 0) {
			this.editCursorCol -= 1;
			return;
		}
		if (this.editCursorLine > 0) {
			this.editCursorLine -= 1;
			this.editCursorCol = (this.editLines[this.editCursorLine] ?? "").length;
			this.clampEditScroll();
		}
	}

	private editMoveRight(): void {
		const line = this.editLines[this.editCursorLine] ?? "";
		if (this.editCursorCol < line.length) {
			this.editCursorCol += 1;
			return;
		}
		if (this.editCursorLine < this.editLines.length - 1) {
			this.editCursorLine += 1;
			this.editCursorCol = 0;
			this.clampEditScroll();
		}
	}

	private editMoveUp(): void {
		if (this.editCursorLine > 0) {
			this.editCursorLine -= 1;
			this.clampEditCursorCol();
			this.clampEditScroll();
		}
	}

	private editMoveDown(): void {
		if (this.editCursorLine < this.editLines.length - 1) {
			this.editCursorLine += 1;
			this.clampEditCursorCol();
			this.clampEditScroll();
		}
	}

	// ─── Comment mode ────────────────────────────────────────────────────

	private beginComment(): void {
		if (this.writing) {
			this.setStatus(
				`${GLYPH_WRITE}  still writing · comment after plan finishes`,
			);
			this.ui.requestRender();
			return;
		}
		this.commentDraft = "";
		this.mode = "comment";
		this.statusLine = `${GLYPH_WRITE}  commenting`;
		this.ui.requestRender();
	}

	private submitComment(): void {
		const text = this.commentDraft.trim();
		this.mode = "read";
		this.commentDraft = "";
		if (!text) {
			this.statusLine = DEFAULT_STATUS;
			this.onAction("comment_cancel");
			this.ui.requestRender();
			return;
		}
		const preview = text.length > 48 ? `${text.slice(0, 48)}…` : text;
		this.statusLine = `${GLYPH_WAITING}  comment noted · ${preview}`;
		this.onComment?.(text);
		this.onAction("comment_submit");
		this.ui.requestRender();
	}

	private cancelComment(): void {
		this.mode = "read";
		this.commentDraft = "";
		this.statusLine = DEFAULT_STATUS;
		this.onAction("comment_cancel");
		this.ui.requestRender();
	}

	private handleCommentInput(data: string): void {
		if (matchesKey(data, "escape")) {
			this.cancelComment();
			return;
		}
		if (matchesKey(data, "enter") || data === "\r" || data === "\n") {
			this.submitComment();
			return;
		}
		if (matchesKey(data, "backspace") || data === "\x7f" || data === "\b") {
			this.commentDraft = this.commentDraft.slice(0, -1);
			this.ui.requestRender();
			return;
		}
		const printable = extractPrintable(data);
		if (printable !== undefined) {
			this.commentDraft += printable;
			this.ui.requestRender();
		}
	}

	// ─── Render ──────────────────────────────────────────────────────────

	render(width: number): string[] {
		// One exclusive frame = one terminal height (never taller — avoids visual double paint)
		const termRows = Math.max(16, this.ui.terminal.rows);
		const frameWidth = Math.max(1, width);
		const frameHeight = Math.max(16, Math.min(this.frameRows, termRows));

		const cardWidth = Math.max(40, Math.floor(frameWidth * CARD_WIDTH_RATIO));
		const sidePad = Math.max(1, Math.floor((frameWidth - cardWidth) / 2));
		const topMargin = Math.max(
			1,
			Math.floor(frameHeight * VERTICAL_MARGIN_RATIO),
		);
		const bottomMargin = Math.max(
			1,
			Math.floor(frameHeight * VERTICAL_MARGIN_RATIO),
		);

		const phases = parsePlanPhases(this.getBody());
		const phaseTodoLines = formatPhaseTodoLines(phases);
		// Read mode wraps prose to the card column so streaming text flows
		// visibly (edit mode keeps full-fidelity lines for cursor math + pan).
		const readWrapWidth = Math.max(1, cardWidth - 4 - SCROLLBAR_COLS);
		const displayLines =
			this.mode === "edit"
				? this.editLines
				: this.wrapBodyLines(readWrapWidth);
		this.recomputeMaxLineWidth(displayLines);

		const isMobileViewport = frameWidth <= MOBILE_MAX_COLS;
		// Provisional body width (assume vertical gutter may be needed)
		const provisionalTextW = Math.max(1, cardWidth - 4 - SCROLLBAR_COLS);
		const contentWider = this.maxLineWidth > provisionalTextW;
		// Intelligent h-bar: only mobile/narrow AND content actually overflows
		this.hPanEnabled = isMobileViewport && contentWider;
		if (!this.hPanEnabled) {
			this.hScrollOffset = 0;
		}

		// Chrome: top + crest + header + body + [h-bar?] + [gap][phase…][gap] + [comment] + actions + [gap] + status + bottom
		const commentExtra = this.mode === "comment" ? 1 : 0;
		// Ma above AND below the phase block — body, phases, letter commands,
		// and status each read as their own register.
		const phaseGap = phaseTodoLines.length > 0 ? 2 : 0;
		const statusGap = 1;
		const hBarExtra = this.hPanEnabled ? 1 : 0;
		const baseChrome = 6; // top, crest <>, header, actions, status, bottom
		const footerChrome =
			baseChrome +
			phaseTodoLines.length +
			phaseGap +
			statusGap +
			commentExtra +
			hBarExtra;
		const availableForCard = frameHeight - topMargin - bottomMargin;
		// Shrink body so footer always fits — never slice mid-footer (one intact card)
		const bodyBudget = Math.max(
			MIN_BODY_ROWS,
			Math.max(1, availableForCard - footerChrome),
		);
		this.lastBodyBudget = bodyBudget;

		if (this.mode === "edit") {
			this.clampEditScroll();
		} else if (this.writing && this.followTail) {
			// Follow-tail resolves here, where wrapped geometry is known — the
			// card tracks the write like a pen reaching the bottom of the page.
			this.scrollOffset = this.maxScrollOffset();
		} else {
			this.clampScroll();
		}

		const sourceLines = this.mode === "edit" ? this.editLines : displayLines;
		const viewOffset =
			this.mode === "edit" ? this.editScroll : this.scrollOffset;
		const totalLines = sourceLines.length;
		const overflow = totalLines > bodyBudget;
		const maxOffset =
			this.mode === "edit" ? this.maxEditScroll() : this.maxScrollOffset();

		const trackH = bodyBudget;
		const thumbH = overflow
			? Math.max(
					1,
					Math.min(trackH, Math.round((bodyBudget / totalLines) * trackH)),
				)
			: 0;
		const maxThumbTop = Math.max(0, trackH - thumbH);
		const thumbTop =
			!overflow || maxOffset === 0
				? 0
				: Math.max(
						0,
						Math.min(
							maxThumbTop,
							Math.round((viewOffset / maxOffset) * maxThumbTop),
						),
					);

		const bodyTextWidth = Math.max(
			1,
			cardWidth - 4 - (overflow ? SCROLLBAR_COLS : 0),
		);
		this.lastTextWidth = bodyTextWidth;
		// Re-evaluate pan with final body width
		this.hPanEnabled = isMobileViewport && this.maxLineWidth > bodyTextWidth;
		if (!this.hPanEnabled) {
			this.hScrollOffset = 0;
		}
		this.clampHScroll();
		const showHBar = this.hPanEnabled;
		const maxH = this.maxHScrollOffset();

		this.hit = {
			bodyRow0: topMargin + 2,
			bodyCol0: sidePad + 2,
			bodyBudget,
			textWidth: bodyTextWidth,
			viewOffset,
		};

		const modeLabel =
			this.mode === "edit"
				? theme.fg("dim", "  · edit")
				: this.mode === "comment"
					? theme.fg("dim", "  · comment")
					: "";

		const cardLines: string[] = [];
		cardLines.push(this.cardBorderLine(cardWidth, "top"));
		cardLines.push(
			this.cardContentLine(
				cardWidth,
				formatCardCrest(Math.max(1, cardWidth - 2)),
			),
		);
		cardLines.push(
			this.cardContentLine(
				cardWidth,
				`${theme.fg("muted", HEADER_GLYPH)}  ${theme.fg("muted", this.title)}${modeLabel}`,
			),
		);

		const visible = sourceLines.slice(viewOffset, viewOffset + bodyBudget);
		while (visible.length < bodyBudget) {
			visible.push("");
		}

		for (let i = 0; i < visible.length; i++) {
			const absoluteLine = viewOffset + i;
			const bodyLine = visible[i] ?? "";
			let display = bodyLine.length === 0 ? " " : bodyLine;

			let alreadyPanned = false;
			if (showHBar) {
				// Mobile pan path
				if (this.mode === "edit" && absoluteLine === this.editCursorLine) {
					const panned = sliceColumns(
						bodyLine,
						this.hScrollOffset,
						bodyTextWidth,
					);
					const cursorInView =
						this.editCursorCol >= this.hScrollOffset &&
						this.editCursorCol <= this.hScrollOffset + bodyTextWidth;
					display = cursorInView
						? renderLineWithCursor(
								panned,
								this.editCursorCol - this.hScrollOffset,
							)
						: panned.length === 0
							? " "
							: panned;
					alreadyPanned = true;
				} else {
					display = sliceColumns(display, this.hScrollOffset, bodyTextWidth);
					if (display.length === 0) display = " ";
					alreadyPanned = true;
				}
			} else if (this.mode === "edit" && absoluteLine === this.editCursorLine) {
				display = renderLineWithCursor(bodyLine, this.editCursorCol);
			}
			// Wide viewport: leave display full; cardBodyLine ellipsizes

			const bar =
				overflow && i >= thumbTop && i < thumbTop + thumbH
					? theme.fg("muted", SCROLLBAR_THUMB_CHAR)
					: overflow
						? theme.fg("dim", SCROLLBAR_TRACK_CHAR)
						: "";
			const useRaw =
				this.mode === "edit" && absoluteLine === this.editCursorLine;
			cardLines.push(
				this.cardBodyLine(
					cardWidth,
					display,
					bar,
					overflow,
					useRaw,
					this.mode === "comment",
					alreadyPanned,
				),
			);
		}

		// Micro horizontal bar — only when mobile viewport requires pan
		if (showHBar) {
			cardLines.push(
				this.cardHScrollBar(
					cardWidth,
					bodyTextWidth,
					this.hScrollOffset,
					maxH,
					this.maxLineWidth,
				),
			);
		}

		// Blank before Phase TODO (air between last body line and phases)
		if (phaseTodoLines.length > 0) {
			cardLines.push(this.cardContentLine(cardWidth, " "));
		}
		// Minimal Phase TODO at the last part of the card (before actions)
		for (const phaseLine of phaseTodoLines) {
			cardLines.push(this.cardContentLine(cardWidth, phaseLine));
		}
		// Breath between the phase register and the letter commands
		if (phaseTodoLines.length > 0) {
			cardLines.push(this.cardContentLine(cardWidth, " "));
		}

		if (this.mode === "comment") {
			const prompt = `› ${this.commentDraft}${CURSOR_CH}`;
			cardLines.push(this.cardContentLine(cardWidth, theme.fg("text", prompt)));
		}

		const actionsPlain =
			this.mode === "edit"
				? ACTIONS_EDIT_LINE
				: this.mode === "comment"
					? ACTIONS_COMMENT_LINE
					: this.writing
						? showHBar
							? ACTIONS_LINE_WRITING_VH
							: ACTIONS_LINE_WRITING_V
						: showHBar
							? ACTIONS_LINE_VH
							: ACTIONS_LINE_V;
		cardLines.push(
			this.cardContentLine(cardWidth, theme.fg("dim", actionsPlain)),
		);

		// Blank before status (air between approve actions and waiting line)
		cardLines.push(this.cardContentLine(cardWidth, " "));

		const rangeHint =
			overflow || this.mode === "edit"
				? `${viewOffset + 1}–${Math.min(viewOffset + bodyBudget, totalLines)}/${totalLines}`
				: "";
		const hHint = showHBar
			? ` · ↔${this.hScrollOffset + 1}–${Math.min(this.hScrollOffset + bodyTextWidth, this.maxLineWidth)}/${this.maxLineWidth}`
			: "";
		const scrollHint =
			this.mode === "read" && (rangeHint || hHint)
				? theme.fg("dim", `${rangeHint ? ` · ${rangeHint}` : ""}${hHint}`)
				: this.mode === "edit"
					? theme.fg(
							"dim",
							` · L${this.editCursorLine + 1}:${this.editCursorCol + 1}${rangeHint ? ` · ${rangeHint}` : ""}${hHint}`,
						)
					: "";
		const liveHint =
			this.writing && !this.followTail ? theme.fg("dim", " · paused") : "";
		cardLines.push(
			this.cardContentLine(
				cardWidth,
				`${theme.fg("muted", this.footerStatusText())}${liveHint}${scrollHint}`,
			),
		);
		cardLines.push(this.cardBorderLine(cardWidth, "bottom"));

		// Assemble exactly one frame of terminal height — single card, no ghost double
		const frame: string[] = [];
		for (let i = 0; i < topMargin; i++) {
			frame.push(this.frameBlank(frameWidth));
		}
		for (const line of cardLines) {
			if (frame.length >= frameHeight - bottomMargin) {
				break;
			}
			frame.push(this.centerInFrame(line, frameWidth, sidePad, cardWidth));
		}
		while (frame.length < frameHeight - bottomMargin) {
			frame.push(this.frameBlank(frameWidth));
		}
		while (frame.length < frameHeight) {
			frame.push(this.frameBlank(frameWidth));
		}
		return frame.slice(0, frameHeight);
	}

	private cardBorderLine(cardWidth: number, kind: "top" | "bottom"): string {
		const inner = Math.max(0, cardWidth - 2);
		if (kind === "top") {
			return this.solid(
				cardWidth,
				theme.fg("dim", `┌${BORDER_H.repeat(inner)}┐`),
			);
		}
		return this.solid(
			cardWidth,
			theme.fg("dim", `└${BORDER_H.repeat(inner)}┘`),
		);
	}

	private cardContentLine(cardWidth: number, content: string): string {
		const innerWidth = Math.max(1, cardWidth - 4);
		const clipped = truncateToWidth(content, innerWidth, "…", true);
		const pad = Math.max(0, innerWidth - visibleWidth(clipped));
		const inner = ` ${clipped}${" ".repeat(pad)} `;
		return this.solid(
			cardWidth,
			`${theme.fg("dim", "│")}${ANSI_RESET}${inner}${theme.fg("dim", "│")}`,
		);
	}

	private cardBodyLine(
		cardWidth: number,
		text: string,
		bar: string,
		showScrollbar: boolean,
		rawAnsi = false,
		dimmed = false,
		alreadyPanned = false,
	): string {
		const gutter = showScrollbar ? SCROLLBAR_COLS : 0;
		const textWidth = Math.max(1, cardWidth - 4 - gutter);
		const base = text.length === 0 ? " " : text;
		// When already panned, don't re-truncate with ellipsis — pad to width
		const colored = rawAnsi
			? base
			: dimmed
				? theme.fg("dim", base)
				: theme.fg("text", base);
		const clipped = alreadyPanned
			? padOrClip(colored, textWidth)
			: truncateToWidth(colored, textWidth, "…", true);
		const pad = Math.max(0, textWidth - visibleWidth(clipped));
		const gap = showScrollbar ? " ".repeat(SCROLLBAR_GAP_COLS) : "";
		const barCell = showScrollbar
			? bar || theme.fg("dim", SCROLLBAR_TRACK_CHAR)
			: "";
		const inner = ` ${clipped}${" ".repeat(pad)}${gap}${barCell} `;
		return this.solid(
			cardWidth,
			`${theme.fg("dim", "│")}${ANSI_RESET}${inner}${theme.fg("dim", "│")}`,
		);
	}

	/**
	 * Quiet horizontal thumb under body — not a full mid-border (avoids dual-card look).
	 * Only rendered when showHBar (mobile + overflow).
	 */
	private cardHScrollBar(
		cardWidth: number,
		textWidth: number,
		hOffset: number,
		maxH: number,
		contentWidth: number,
	): string {
		const trackW = Math.max(
			4,
			Math.min(textWidth, Math.floor(textWidth * 0.55)),
		);
		const thumbW = Math.max(
			1,
			Math.min(
				trackW,
				Math.round((textWidth / Math.max(textWidth, contentWidth)) * trackW),
			),
		);
		const maxThumbLeft = Math.max(0, trackW - thumbW);
		const thumbLeft =
			maxH === 0
				? 0
				: Math.max(
						0,
						Math.min(maxThumbLeft, Math.round((hOffset / maxH) * maxThumbLeft)),
					);
		let track = "";
		for (let i = 0; i < trackW; i++) {
			if (i >= thumbLeft && i < thumbLeft + thumbW) {
				track += theme.fg("muted", "━");
			} else {
				track += theme.fg("dim", "·");
			}
		}
		// Center the short track so it doesn't read as a second card rule
		return this.cardContentLine(cardWidth, track);
	}

	private centerInFrame(
		cardLine: string,
		frameWidth: number,
		sidePad: number,
		cardWidth: number,
	): string {
		const left = " ".repeat(sidePad);
		const used = sidePad + Math.min(cardWidth, visibleWidth(cardLine));
		const right = " ".repeat(Math.max(0, frameWidth - used));
		const line = `${ANSI_RESET}${left}${cardLine}${right}`;
		const w = visibleWidth(line);
		if (w > frameWidth) {
			return truncateToWidth(line, frameWidth, "…", true);
		}
		if (w < frameWidth) {
			return `${line}${" ".repeat(frameWidth - w)}`;
		}
		return line;
	}

	private frameBlank(width: number): string {
		return `${ANSI_RESET}${" ".repeat(width)}`;
	}

	private solid(width: number, content: string): string {
		const clipped = truncateToWidth(content, width, "…", true);
		const pad = Math.max(0, width - visibleWidth(clipped));
		return `${ANSI_RESET}${clipped}${" ".repeat(pad)}`;
	}
}

// ─── helpers ─────────────────────────────────────────────────────────────

function renderLineWithCursor(line: string, col: number): string {
	const safeCol = Math.max(0, Math.min(line.length, col));
	const before = line.slice(0, safeCol);
	const after = line.slice(safeCol);
	// Plain text + muted cursor — no nested surface backgrounds
	return `${theme.fg("text", before)}${theme.fg("muted", CURSOR_CH)}${theme.fg("text", after)}`;
}

/** Slice plain text by terminal columns (start inclusive, take maxWidth). */
function sliceColumns(
	text: string,
	startCol: number,
	maxWidth: number,
): string {
	if (maxWidth <= 0) return "";
	if (startCol <= 0 && visibleWidth(text) <= maxWidth) {
		return text;
	}
	const chars = [...text];
	let col = 0;
	let i = 0;
	// Skip until startCol
	while (i < chars.length && col < startCol) {
		col += Math.max(1, visibleWidth(chars[i]!));
		i++;
	}
	// If we overshot (wide char), still start here
	let out = "";
	let w = 0;
	while (i < chars.length) {
		const ch = chars[i]!;
		const cw = Math.max(1, visibleWidth(ch));
		if (w + cw > maxWidth) break;
		out += ch;
		w += cw;
		i++;
	}
	return out;
}

function padOrClip(text: string, width: number): string {
	const vw = visibleWidth(text);
	if (vw > width) {
		return truncateToWidth(text, width, "…", true);
	}
	return text;
}

function extractPrintable(data: string): string | undefined {
	const kitty = decodeKittyPrintable(data);
	if (kitty !== undefined && kitty.length > 0) {
		return kitty;
	}
	if (data.length === 1) {
		const code = data.charCodeAt(0);
		if (code >= 32 && code !== 127) {
			return data;
		}
		return undefined;
	}
	// Single grapheme unicode without ESC sequences
	if (!data.includes("\x1b") && [...data].length === 1) {
		return data;
	}
	return undefined;
}

/** Left-button press only (1-based terminal col/row). */
function parseSgrMouseClick(
	data: string,
): { col: number; row: number } | undefined {
	const m = data.match(/^\x1b\[<(\d+);(\d+);(\d+)([Mm])$/);
	if (!m || m[4] !== "M") {
		return undefined;
	}
	const buttonCode = Number.parseInt(m[1]!, 10);
	if (!Number.isFinite(buttonCode)) {
		return undefined;
	}
	const baseButton = buttonCode & ~0b11100;
	// 0 = left click; 64/65 = wheel (handled by TUI scrollBy)
	if (baseButton !== 0) {
		return undefined;
	}
	const col = Number.parseInt(m[2]!, 10);
	const row = Number.parseInt(m[3]!, 10);
	if (!Number.isFinite(col) || !Number.isFinite(row)) {
		return undefined;
	}
	return { col, row };
}

function isSgrMouseEvent(data: string): boolean {
	return /^\x1b\[<\d+;\d+;\d+[Mm]$/.test(data);
}

/**
 * Parse phases from plan body.
 * Priority: formal Phase TODO Ledger → phase checkboxes → ### N. / numbered bold steps.
 */
export function parsePlanPhases(body: string): PlanPhaseItem[] {
	const ledger = parsePlanPhaseLedger(body);
	if (ledger.length > 0) {
		return ledger;
	}
	return parseSectionPhases(body);
}

/** @deprecated alias — use parsePlanPhases */
export function parsePlanPhaseLedger(body: string): PlanPhaseItem[] {
	const lines = body.replace(/\r\n/g, "\n").split("\n");
	const items: PlanPhaseItem[] = [];
	let inLedger = false;

	const phaseLine =
		/^-\s*\[([ xX])\]\s*(?:Phase\s*)?(\d+)?\s*[—–-]?\s*(.+?)\s*$/i;
	const statusLine = /^\s+status:\s*(.+?)\s*$/i;
	const ledgerHeader = /^#{1,3}\s*Phase\s+TODO\s+Ledger\b/i;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		if (ledgerHeader.test(line)) {
			inLedger = true;
			continue;
		}
		if (inLedger && /^#{1,3}\s+\S/.test(line) && !ledgerHeader.test(line)) {
			inLedger = false;
		}

		const m = line.match(phaseLine);
		if (!m) {
			continue;
		}
		const label = (m[3] ?? "").trim();
		if (!inLedger && !/^phase\b/i.test(label) && m[2] === undefined) {
			continue;
		}
		const done = m[1] === "x" || m[1] === "X";
		const index = m[2] !== undefined ? Number.parseInt(m[2], 10) : undefined;
		let status: string | undefined;
		const next = lines[i + 1] ?? "";
		const sm = next.match(statusLine);
		if (sm) {
			status = sm[1]?.trim();
		}
		items.push({
			done,
			index: Number.isFinite(index) ? index : undefined,
			label: label.replace(/\s+status:.*$/i, "").trim(),
			status,
		});
	}
	return items;
}

/** Fallback: ### 1. Title, else top-level 1. **Title** as open phases. */
function parseSectionPhases(body: string): PlanPhaseItem[] {
	const lines = body.replace(/\r\n/g, "\n").split("\n");
	const heading = /^#{2,3}\s+(\d+)\.\s+(.+?)\s*$/;
	const boldStep = /^(\d+)\.\s+\*\*([^*]+)\*\*/;

	const fromHeadings: PlanPhaseItem[] = [];
	const fromBold: PlanPhaseItem[] = [];

	for (const line of lines) {
		const hm = line.match(heading);
		if (hm) {
			const index = Number.parseInt(hm[1]!, 10);
			const label = stripMd(hm[2] ?? "");
			if (label.length > 0) {
				fromHeadings.push({
					done: false,
					index: Number.isFinite(index) ? index : undefined,
					label,
					status: fromHeadings.length === 0 ? "current" : "next",
				});
			}
			continue;
		}
		const bm = line.match(boldStep);
		if (bm) {
			const index = Number.parseInt(bm[1]!, 10);
			const label = stripMd(bm[2] ?? "");
			if (label.length > 0) {
				fromBold.push({
					done: false,
					index: Number.isFinite(index) ? index : undefined,
					label,
					status: fromBold.length === 0 ? "current" : "next",
				});
			}
		}
	}

	// Prefer markdown section headings; fall back to bold numbered steps only if none.
	const items = fromHeadings.length > 0 ? fromHeadings : fromBold;
	if (items.length > 12) {
		return items.slice(0, 12);
	}
	return items;
}

function stripMd(s: string): string {
	return s
		.replace(/\*\*/g, "")
		.replace(/`/g, "")
		.replace(/^#+\s*/, "")
		.trim();
}

/**
 * @deprecated Prefer formatPhaseTodoLines — kept for export compatibility.
 */
export function formatPhaseStrip(phases: PlanPhaseItem[]): string {
	const lines = formatPhaseTodoLines(phases);
	return lines.join("  ");
}

/**
 * Minimal Phase TODO block for the card footer (last part of card, above actions).
 *
 *   ☰  Phase TODO
 *   [x] 0  Setup
 *   [ ] 1  Define contract
 *   [ ] 2  Split passes
 *   +3
 */
export function formatPhaseTodoLines(phases: PlanPhaseItem[]): string[] {
	if (phases.length === 0) {
		return [];
	}

	let currentIdx = phases.findIndex(
		(p) => (p.status ?? "").toLowerCase() === "current",
	);
	if (currentIdx < 0) {
		currentIdx = phases.findIndex((p) => !p.done);
	}
	if (currentIdx < 0) {
		currentIdx = 0;
	}

	// Prefer a window around the current phase so the footer stays short
	let start = 0;
	if (phases.length > PHASE_TODO_MAX) {
		start = Math.max(0, currentIdx - 1);
		if (start + PHASE_TODO_MAX > phases.length) {
			start = phases.length - PHASE_TODO_MAX;
		}
	}
	const shown = phases.slice(start, start + PHASE_TODO_MAX);
	const lines: string[] = [];
	lines.push(
		`${theme.fg("muted", GLYPH_PHASE)}  ${theme.fg("dim", "Phase TODO")}`,
	);

	for (let i = 0; i < shown.length; i++) {
		const p = shown[i]!;
		const absIdx = start + i;
		const n = p.index !== undefined ? String(p.index) : String(absIdx + 1);
		const label = truncatePlain(
			p.label.replace(/^phase\s*\d+\s*[—–-]?\s*/i, ""),
			36,
		);
		const isCurrent = absIdx === currentIdx && !p.done;
		// Shared evidence grammar: open / done (not a third checkbox dialect)
		const kind = p.done ? "done" : "open";
		const row = formatEvidenceLine(kind, n, label || "—");
		// formatEvidenceLine already styles; re-tint current slightly brighter
		if (isCurrent) {
			const plain = `${formatEvidenceMark("open")} ${n}  ${label || "—"}`;
			lines.push(theme.fg("muted", plain));
		} else {
			lines.push(row);
		}
	}

	const hidden = phases.length - shown.length;
	if (hidden > 0) {
		lines.push(theme.fg("dim", `+${hidden}`));
	}
	return lines;
}

function truncatePlain(s: string, max: number): string {
	const t = s.trim();
	if (t.length <= max) return t;
	return `${t.slice(0, Math.max(1, max - 1))}…`;
}

export { shouldCaptureAsPlan } from "../plan-intent.js";

export function formatPlanApertureChatMarker(): string {
	return `${theme.fg("muted", HEADER_GLYPH)}  ${theme.fg("muted", "plan")} ${theme.fg("dim", "· a approve · e edit · c comment · q close · o reopen")}`;
}

export function isPlanSkillResolution(resolution: {
	primaryCommand?: string;
	fusedAliases?: readonly string[];
}): boolean {
	if (resolution.primaryCommand === "plan") {
		return true;
	}
	return resolution.fusedAliases?.includes("plan") === true;
}
