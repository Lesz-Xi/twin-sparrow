import {
	type Component,
	decodeKittyPrintable,
	getCapabilities,
	getCellDimensions,
	matchesKey,
	planningStripSuffix,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import type { PlanReviewPhase } from "../plan-review-lifecycle.js";
import { theme } from "../theme/theme.js";
import { formatEvidenceLine, formatEvidenceMark } from "./evidence-grammar.js";
import {
	PLANNING_CYCLING_SIZE,
	PLANNING_TICK_MS,
	PlanningMotion,
} from "./planning-field.js";

export type PlanApertureAction =
	| "approve"
	| "stop"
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
	/** Title when the plan has no H1 of its own. */
	title?: string;
	onAction: (action: PlanApertureAction) => void;
	/** Called when Chief saves an edited plan body. */
	onBodyChange?: (body: string) => void;
	/** Called when Chief submits an in-card comment. */
	onComment?: (text: string) => void;
	/** Clock for the writing state; tests inject one. */
	now?: () => number;
	/** Controller-owned run eligibility; message completion is not review readiness. */
	getReviewPhase?: () => PlanReviewPhase;
	reducedMotion?: () => boolean;
}

/** Document-with-lines — the plan's mark in chat */
const HEADER_GLYPH = "▤";
const GLYPH_PHASE = "☰";
/** Older callers still prefix statuses with glyphs; the card shows words. */
const LEGACY_STATUS_GLYPHS = /[◌◉✎▤⌜⌝⌟⌞]\s*/g;
const ACTIONS_EDIT_LINE = "enter save · esc cancel · shift+enter newline";
const ACTIONS_COMMENT_LINE = "enter submit · esc cancel";
const NAV_HINT = "↑↓ scroll · q close";
/** Preparation holds review keys; successful completion is not approval. */
const WRITING_HINT = "Approval opens after successful completion.";
const READY_KEYS: readonly (readonly [string, string])[] = [
	["a", "approve"],
	["e", "edit"],
	["s", "revise"],
	["c", "comment"],
];
/** A mid-write hint stays up at least this long before streamed text clears it. */
const NOTICE_MIN_MS = 2000;
/** The card asks for mouse reports again at most this often. */
const MOUSE_REASSERT_MS = 1000;
const MIN_BODY_ROWS = 6;
const ANSI_RESET = "\x1b[0m";
const CARD_WIDTH_RATIO = 0.84;
/** The page keeps a reading measure on wide terminals. */
const MAX_CONTENT_COLS = 104;
const VERTICAL_MARGIN_RATIO = 0.08;
/** Terminal width at or below this is "mobile": edit mode pans wide lines. */
const MOBILE_MAX_COLS = 100;
/** Below this content width the margin index steps aside and the page takes the row. */
const MIN_COLS_FOR_INDEX = 72;
const INDEX_GAP = 4;
/** "§12 " */
const INDEX_NUMBER_COLS = 4;
/** Max phase rows in formatPhaseTodoLines (plus an optional +N line). */
const PHASE_TODO_MAX = 5;
const CURSOR_CH = "▌";
const EN_DASH = "–";

// ─── Wet ink: the block being written is pale and dries when whole ─────
/** A finished block dries over this long, from the moment the next one begins. */
const SETTLE_MS = 320;
/** Drying moves in steps of this length (wet → … → ink in four). */
const SETTLE_STEP_MS = 80;
/** No streamed text for this long and the header says waiting, not writing. */
const STALL_MS = 1500;
/** How far past dim, away from ink, the wet tone sits. */
const WET_REACH = 0.35;
/** Wet must stand this far (RGB distance) from settled prose, or the caret stands in. */
const MIN_WET_CONTRAST = 24;
/** Where wet ink can't be shown (256 colours, low contrast): A's caret. */
const WRITING_CARET = "▍";

type CardMode = "read" | "edit" | "comment";

interface Rgb {
	r: number;
	g: number;
	b: number;
}

/** The theme's inks as RGB, plus the derived wet tone. */
interface InkPalette {
	wet: Rgb;
	text: Rgb;
	muted: Rgb;
	dim: Rgb;
}

/** How a page row is inked: headings in ink, prose in secondary, marks and code quiet. */
type InkRole = "heading" | "prose" | "quiet";

export interface PlanPhaseItem {
	done: boolean;
	index?: number;
	label: string;
	status?: string;
}

/** One logical markdown line, typeset: a hanging prefix (marks) and its text. */
interface TypesetLine {
	prefix: string;
	/** The line's text with inline emphasis as terminal styles (bold, italic, strike). */
	text: string;
	role: InkRole;
	/** Heading level (1–6) when the line is a heading. */
	level?: number;
	/** A heading's text with every inline mark removed (title, margin). */
	plain?: string;
	/** Inside a fenced code block: kept verbatim, its blank lines included. */
	code?: boolean;
	/** Code and tables wrap by columns; prose wraps by words. */
	wrap: "words" | "columns";
}

/** One wrapped row of the page, tied back to its logical line. */
interface PageRow {
	line: number;
	prefix: string;
	text: string;
	role: InkRole;
	code?: boolean;
}

/** A § entry in the margin: a heading at the plan's section level. */
interface PlanSection {
	line: number;
	title: string;
	/** § number; the phase ledger is not numbered. */
	number: number;
	phases: boolean;
}

/**
 * Plan Aperture — the plan as a typeset page with a margin index.
 * The header carries the plan's own title and state; the § margin shows the
 * plan's shape and lights the section being written (or, once whole, the
 * sections in view); the keys arrive only when the page is whole.
 * Edit and comment are native in-card (the exclusive frame masks external editor chrome).
 */
export class PlanApertureComponent implements Component {
	private bodyLines: string[] = [];
	private scrollOffset = 0;
	/** Horizontal pan (columns) for wide lines in edit mode on narrow terminals */
	private hScrollOffset = 0;
	private writing = false;
	private readonly phaseSource?: () => PlanReviewPhase;
	private readonly reducedMotion: () => boolean;
	private readonly motion = new PlanningMotion();
	private motionPhase: PlanReviewPhase | undefined;
	private motionEnabled = false;
	private draftOpen = false;
	private preparationField:
		| {
				frameWidth: number;
				row: number;
				rows: number;
				columns: number;
				column: number;
				widthPx: number;
				rowHeight: number;
		  }
		| undefined;
	private followTail = true;
	private lastBody = "";
	private readonly fallbackTitle: string | undefined;
	private readonly ui: TUI;
	private readonly onAction: (action: PlanApertureAction) => void;
	private readonly onBodyChange?: (body: string) => void;
	private readonly onComment?: (text: string) => void;
	private readonly now: () => number;
	/** Transient words in the header's state slot (hints, gate holds, comment noted). */
	private notice: string | undefined;
	private noticeAt = 0;
	/** When streamed text last arrived (a pause past STALL_MS reads as waiting). */
	private lastStreamAt = 0;
	/** Logical line → when it stopped being the line being written; it dries from then. */
	private readonly settleFrom = new Map<number, number>();
	/** Runs only while something is drying or the writing state can change. */
	private inkTimer: ReturnType<typeof setInterval> | null = null;
	private lastInkState = "";
	/** Sections as last painted (the margin's entries, for click and number keys). */
	private sections: PlanSection[] = [];
	/** Margin rows as last painted: body row → section, for click and hover. */
	private indexTargets: { row: number; section: number; width: number }[] = [];
	/** The margin entry under the pointer, painted in ink as the click affordance. */
	private hoverSection: number | undefined;
	/** When the card last asked the terminal for mouse reports. */
	private mouseReassertedAt = Number.NEGATIVE_INFINITY;
	private frameRows = 24;
	private lastBodyBudget = MIN_BODY_ROWS;
	/** Viewport text width of the page column (last render) */
	private lastTextWidth = 40;
	/** Max visible width among edit lines (last render) */
	private maxLineWidth = 0;
	/** True only in edit mode on a narrow viewport when a line is wider than the page. */
	private hPanEnabled = false;

	// Page cache — typeset lines per body; wrapped rows per (width, body).
	private typesetCacheBody = "";
	private typesetCacheLines: TypesetLine[] | undefined;
	private pageCacheWidth = 0;
	private pageCacheBody = "";
	private pageCacheRows: PageRow[] = [];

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
		this.now = options.now ?? Date.now;
		this.phaseSource = options.getReviewPhase;
		this.reducedMotion =
			options.reducedMotion ??
			(() => process.env.TWIN_SPARROW_REDUCED_MOTION === "1");
		const title = options.title?.trim();
		this.fallbackTitle =
			title && title.toUpperCase() !== "PLAN" ? title : undefined;
		if (options.body.trim().length > 0) {
			this.setBody(options.body);
		} else {
			this.bodyLines = [];
			this.writing = false;
		}
		this.keepMouseReporting(true);
	}

	/**
	 * The card is driven by the wheel and by clicks on its margin, and mouse
	 * reporting is shared terminal state. The terminal now re-arms it when
	 * motion is dropped (the cause Chief hit: iTerm2/2041 treat `?1003l` as
	 * "no mouse at all"); the card still asks at its own moments, since its
	 * quick frames never trigger the TUI's slow-paint re-assert: on open, when
	 * the plan becomes whole, and on input. `force` skips the throttle.
	 */
	private keepMouseReporting(force = false): void {
		const now = this.now();
		if (!force && now - this.mouseReassertedAt < MOUSE_REASSERT_MS) {
			return;
		}
		this.mouseReassertedAt = now;
		this.ui.reassertMouseReporting?.();
	}

	setBody(
		body: string,
		options?: { resetScroll?: boolean; status?: string },
	): void {
		this.forceReadMode();
		const normalized = normalizeBody(body);
		const previous = this.bodyLines;
		const wasWriting = this.writing;
		this.bodyLines = normalized.length > 0 ? normalized.split("\n") : [];
		this.lastBody = normalized;
		this.writing = false;
		// The stream's last block dries now; a plan opened whole is already dry.
		this.markDrying(previous, wasWriting, this.bodyLines.length);
		this.setNotice(options?.status);
		if (this.settleFrom.size > 0) {
			this.startInk();
		}
		if (wasWriting) {
			// The plan just became whole: the moment it must be scrollable and clickable.
			this.keepMouseReporting(true);
		}

		const wasFollowing = this.followTail;
		if (options?.resetScroll === false) {
			this.clampScroll();
		} else if (!wasFollowing) {
			this.clampScroll();
		} else {
			this.scrollOffset = 0;
		}
		this.followTail = false;
		this.refreshReviewPhase();
	}

	updateStreamingBody(body: string): void {
		if (this.mode !== "read") {
			return;
		}
		const normalized = normalizeBody(body);
		if (normalized === this.lastBody && this.writing) {
			return;
		}
		const previous = this.bodyLines;
		const wasWriting = this.writing;
		this.lastBody = normalized;
		this.bodyLines = normalized.length > 0 ? normalized.split("\n") : [];
		this.writing = true;
		this.refreshReviewPhase();
		// Every line before the last is whole: those not yet drying start now.
		this.markDrying(previous, wasWriting, this.bodyLines.length - 1);
		this.lastStreamAt = this.now();
		this.startInk();
		if (this.notice && this.now() - this.noticeAt >= NOTICE_MIN_MS) {
			this.notice = undefined;
		}
		if (this.followTail) {
			this.scrollOffset = this.maxScrollOffset();
		} else {
			this.clampScroll();
		}
	}

	/**
	 * Words for the header's state slot. Does NOT end `writing` — mid-stream
	 * hints must not re-arm approve/revise; completion goes through setBody().
	 */
	setStatus(status: string): void {
		this.setNotice(status);
	}

	private reviewPhase(): PlanReviewPhase {
		return this.phaseSource?.() ?? (this.writing ? "planning" : "ready");
	}

	/** Only controller-owned runs use the preparation composition; legacy standalone
	 * callers retain their existing writing/reading behavior. */
	private isPreparing(): boolean {
		const phase = this.reviewPhase();
		return (
			this.phaseSource !== undefined &&
			(phase === "planning" || phase === "settling")
		);
	}

	/** The controller calls this when run state changes without a text delta. */
	refreshReviewPhase(): void {
		const phase = this.reviewPhase();
		if (phase !== this.motionPhase) {
			if (phase === "planning" || phase === "settling") {
				this.forceReadMode();
				if (
					this.motionPhase !== "planning" &&
					this.motionPhase !== "settling"
				) {
					this.draftOpen = false;
					this.preparationField = undefined;
				}
				this.motion.start(this.now());
			} else if (phase === "ready")
				this.motion.complete(this.now(), this.reducedMotion());
			else this.motion.stop();
			this.motionPhase = phase;
		}
		if (this.motion.isVisible(this.now())) this.startInk();
	}

	/** Release timers when the exclusive card is closed. */
	dispose(): void {
		this.motion.stop();
		this.writing = false;
		this.settleFrom.clear();
		this.stopInk();
	}

	/**
	 * Lines below `wholeBefore` are whole; each starts drying the first time it
	 * is seen whole. A body that is not a continuation of the stream (a
	 * rewrite, or a plan opened whole) starts dry, with nothing mid-dry.
	 */
	private markDrying(
		previous: readonly string[],
		wasWriting: boolean,
		wholeBefore: number,
	): void {
		const continues =
			wasWriting &&
			previous.length <= this.bodyLines.length &&
			previous.slice(0, -1).every((line, i) => line === this.bodyLines[i]);
		if (!continues) {
			this.settleFrom.clear();
			// A whole page arrives dry; a fresh stream is all new ink.
			if (wholeBefore >= this.bodyLines.length) return;
		}
		const from = continues ? Math.max(0, previous.length - 1) : 0;
		const now = this.now();
		for (let line = from; line < wholeBefore; line++) {
			if (!this.settleFrom.has(line)) this.settleFrom.set(line, now);
		}
	}

	/** 0 = wet (being written), 1 = dry; stepped so drying reads as four frames. */
	private dryness(line: number, tailLine: number, now: number): number {
		if (this.writing && line === tailLine) {
			return 0;
		}
		const from = this.settleFrom.get(line);
		if (from === undefined) {
			return 1;
		}
		const steps = SETTLE_MS / SETTLE_STEP_MS;
		const stepped = Math.floor(((now - from) / SETTLE_MS) * steps) / steps;
		return Math.max(0, Math.min(1, stepped));
	}

	private isStalled(now: number): boolean {
		return this.writing && now - this.lastStreamAt >= STALL_MS;
	}

	private startInk(): void {
		if (this.inkTimer !== null) {
			return;
		}
		this.inkTimer = setInterval(() => this.inkTick(), PLANNING_TICK_MS);
		// Never keep the process alive for a drying line.
		(this.inkTimer as { unref?: () => void }).unref?.();
	}

	private stopInk(): void {
		if (this.inkTimer !== null) {
			clearInterval(this.inkTimer);
			this.inkTimer = null;
		}
	}

	/** Render only when something visible changed: a line dried a step, or writing ↔ waiting. */
	private inkTick(): void {
		const now = this.now();
		let drying = false;
		for (const [line, from] of this.settleFrom) {
			if (now - from >= SETTLE_MS + SETTLE_STEP_MS) {
				this.settleFrom.delete(line);
			} else {
				drying = true;
			}
		}
		const moving =
			this.motionEnabled && this.motion.isAnimating(now, this.reducedMotion());
		const state = `${this.writing}|${this.isStalled(now)}|${this.motion.isVisible(now)}`;
		const changed = state !== this.lastInkState;
		this.lastInkState = state;
		if (drying || changed || moving) {
			this.ui.requestRender();
		}
		if (!this.writing && !drying && !moving) {
			this.stopInk();
		}
	}

	private setNotice(text: string | undefined): void {
		const words = text
			?.replace(LEGACY_STATUS_GLYPHS, "")
			.replace(/\s{2,}/g, " ")
			.trim();
		this.notice = words ? words : undefined;
		this.noticeAt = this.now();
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
		if (this.isPreparing() && !this.draftOpen) return;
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

	/** Horizontal pan — trackpad side-scroll, Shift+wheel, ←→ (edit mode on narrow terminals, when needed). */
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

	// ─── The page ────────────────────────────────────────────────────────
	// Read mode typesets the markdown (headings, en-dash lists, boxes) and
	// wraps it to the page column, so prose flows while it is written. Edit
	// mode stays raw (cursor math + pan own full-fidelity lines there).

	/** The body typeset line by line, cached per body (pages and margin share it). */
	private typeset(): TypesetLine[] {
		const cacheKey = this.bodyLines.join("\n");
		if (this.typesetCacheBody !== cacheKey || !this.typesetCacheLines) {
			this.typesetCacheBody = cacheKey;
			this.typesetCacheLines = typesetPlanLines(this.bodyLines);
		}
		return this.typesetCacheLines;
	}

	/**
	 * Typeset, wrapped page rows, cached per (width, body). Space separates:
	 * blank lines and rules become one breath (never a run, never at the top
	 * or bottom), and every heading gets a breath above it. Code keeps its own
	 * blank lines.
	 */
	private pageRows(width: number): PageRow[] {
		const cacheKey = this.bodyLines.join("\n");
		if (this.pageCacheWidth === width && this.pageCacheBody === cacheKey) {
			return this.pageCacheRows;
		}
		const typeset = this.typeset();
		const titleLine = planTitle(this.bodyLines)?.line ?? -1;
		const rows: PageRow[] = [];
		const last = (): PageRow | undefined => rows[rows.length - 1];
		const breathe = (line: number): void => {
			const prev = last();
			if (prev && !isBreath(prev)) {
				rows.push({ line, prefix: "", text: "", role: "prose" });
			}
		};
		typeset.forEach((t, line) => {
			// The H1 is the card's title; it is shown once, in the header.
			if (line === titleLine) return;
			if (t.text.length === 0 && !t.code) {
				breathe(line);
				return;
			}
			// The breath belongs to the line above, so a jump lands on the heading.
			if (t.role === "heading" && last()?.role !== "heading") {
				breathe(line - 1);
			}
			const prefixWidth = visibleWidth(t.prefix);
			const avail = Math.max(8, width - prefixWidth);
			const chunks =
				t.wrap === "columns"
					? wrapColumns(t.text, avail)
					: carryInlineStyles(wrapWords(t.text, avail));
			const hang = " ".repeat(prefixWidth);
			chunks.forEach((text, k) => {
				rows.push({
					line,
					prefix: k === 0 ? t.prefix : hang,
					text,
					role: t.role,
					code: t.code,
				});
			});
		});
		while (rows.length > 0 && isBreath(rows[rows.length - 1])) {
			rows.pop();
		}
		this.pageCacheWidth = width;
		this.pageCacheBody = cacheKey;
		this.pageCacheRows = rows;
		return rows;
	}

	/** Display row count in read mode — wrapped when the cache is warm. */
	private readDisplayLineCount(): number {
		const cacheKey = this.bodyLines.join("\n");
		if (this.pageCacheBody === cacheKey && this.pageCacheWidth > 0) {
			return this.pageCacheRows.length;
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
		this.keepMouseReporting();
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

	/** A key pressed before the page is whole says so instead of acting. */
	private holdWhileWriting(verb: string): boolean {
		const phase = this.reviewPhase();
		if (
			phase === "ready" ||
			(verb === "revise" && (phase === "interrupted" || phase === "failed"))
		)
			return false;
		this.setNotice(
			phase === "planning" || phase === "settling"
				? `still writing · ${verb} when the page is whole`
				: `${phase} · revise the unfinished draft before review`,
		);
		this.ui.requestRender();
		return true;
	}

	/** Bring a section's heading to the top of the page (margin click, number key). */
	private jumpToSection(index: number): void {
		const section = this.sections[index];
		if (!section) {
			return;
		}
		const at = this.pageCacheRows.findIndex((row) => row.line >= section.line);
		if (at >= 0) {
			this.scrollTo(at);
		}
	}

	/** The margin entry at a terminal cell (1-based), if one is painted there. */
	private indexTargetAt(col: number, row: number): number | undefined {
		const bodyRow = row - 1 - this.hit.bodyRow0;
		const bodyCol = col - 1 - this.hit.bodyCol0;
		const target = this.indexTargets.find((t) => t.row === bodyRow);
		return target && bodyCol >= 0 && bodyCol < target.width
			? target.section
			: undefined;
	}

	/** Pointer over the margin: hover paints the entry in ink, a click opens it. */
	private handleReadPointer(pointer: SgrPointer): void {
		const section = this.indexTargetAt(pointer.col, pointer.row);
		if (pointer.kind === "move") {
			if (section !== this.hoverSection) {
				this.hoverSection = section;
				this.ui.requestRender();
			}
			return;
		}
		if (pointer.kind === "press" && section !== undefined) {
			this.jumpToSection(section);
		}
	}

	private handleReadInput(data: string): void {
		if (
			this.isPreparing() &&
			(data.toLowerCase() === "d" ||
				(this.draftOpen && matchesKey(data, "escape")))
		) {
			this.draftOpen = !this.draftOpen;
			this.motion.setSuspended(this.draftOpen, this.now());
			this.startInk();
			this.ui.requestRender();
			return;
		}
		if (this.isPreparing() && data.toLowerCase() === "x") {
			this.onAction("stop");
			return;
		}
		if (data.toLowerCase() === "m" && this.motionEnabled) {
			this.motion.togglePause(this.now());
			this.startInk();
			this.ui.requestRender();
			return;
		}
		// Wheel is handled by the TUI (scrollBy); clicks and hover land on the margin.
		const pointer = parseSgrPointer(data);
		if (pointer) {
			this.handleReadPointer(pointer);
			return;
		}
		if (isSgrMouseEvent(data)) {
			return;
		}
		// 1–9 open §1–§9, the keyboard path to the margin.
		if (/^[1-9]$/.test(data)) {
			const index = this.sections.findIndex(
				(s) => !s.phases && s.number === Number(data),
			);
			if (index >= 0) this.jumpToSection(index);
			return;
		}
		if (matchesKey(data, "escape") || data === "q" || data === "Q") {
			this.onAction("close");
			return;
		}
		if (data === "a" || data === "A") {
			// Accidental approve mid-stream must not abort generation or execute a truncated plan
			if (this.holdWhileWriting("approve")) return;
			this.onAction("approve");
			return;
		}
		if (data === "e" || data === "E") {
			this.beginEdit();
			return;
		}
		if (data === "s" || data === "S") {
			if (this.holdWhileWriting("revise")) return;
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
		// Horizontal pan for wide lines (no-op unless panning is live)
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
		if (this.holdWhileWriting("edit")) return;
		this.editSnapshot = this.getBody();
		this.editLines =
			this.editSnapshot.length > 0 ? this.editSnapshot.split("\n") : [""];
		this.editCursorLine = 0;
		this.editCursorCol = 0;
		this.editScroll = 0;
		this.mode = "edit";
		this.notice = undefined;
		this.ui.requestRender();
	}

	private commitEdit(): void {
		const normalized = this.editLines.join("\n").replace(/\t/g, "  ").trimEnd();
		this.mode = "read";
		this.bodyLines = normalized.length > 0 ? normalized.split("\n") : [];
		this.lastBody = normalized;
		this.writing = false;
		this.followTail = false;
		this.scrollOffset = 0;
		this.editSnapshot = "";
		this.editLines = [];
		this.setNotice("edited");
		this.onBodyChange?.(normalized);
		this.onAction("edit_save");
		this.ui.requestRender();
	}

	private cancelEdit(): void {
		this.mode = "read";
		const normalized = this.editSnapshot;
		this.bodyLines = normalized.length > 0 ? normalized.split("\n") : [];
		this.lastBody = normalized;
		this.editLines = [];
		this.editSnapshot = "";
		this.notice = undefined;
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
		const relCol = Math.max(0, col0 - bodyCol0) + this.hScrollOffset;
		const line = Math.max(
			0,
			Math.min(this.editLines.length - 1, viewOffset + relRow),
		);
		const lineText = this.editLines[line] ?? "";
		const col = Math.max(
			0,
			Math.min(
				lineText.length,
				Math.min(textWidth + this.hScrollOffset, relCol),
			),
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
		if (this.holdWhileWriting("comment")) return;
		this.commentDraft = "";
		this.mode = "comment";
		this.notice = undefined;
		this.ui.requestRender();
	}

	private submitComment(): void {
		const text = this.commentDraft.trim();
		this.mode = "read";
		this.commentDraft = "";
		if (!text) {
			this.notice = undefined;
			this.onAction("comment_cancel");
			this.ui.requestRender();
			return;
		}
		const preview = text.length > 48 ? `${text.slice(0, 48)}…` : text;
		this.setNotice(`comment noted · ${preview}`);
		this.onComment?.(text);
		this.onAction("comment_submit");
		this.ui.requestRender();
	}

	private cancelComment(): void {
		this.mode = "read";
		this.commentDraft = "";
		this.notice = undefined;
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
		this.refreshReviewPhase();
		const now = this.now();
		const termRows = Math.max(16, this.ui.terminal.rows);
		const frameWidth = Math.max(1, width);
		const frameHeight = Math.max(16, Math.min(this.frameRows, termRows));
		const contentWidth = Math.min(
			frameWidth,
			MAX_CONTENT_COLS,
			Math.max(
				Math.min(40, frameWidth),
				Math.floor(frameWidth * CARD_WIDTH_RATIO),
			),
		);
		const sidePad = Math.floor((frameWidth - contentWidth) / 2);
		const topMargin = Math.max(
			1,
			Math.floor(frameHeight * VERTICAL_MARGIN_RATIO),
		);
		const bottomMargin = Math.max(
			1,
			Math.floor(frameHeight * VERTICAL_MARGIN_RATIO),
		);
		const preparing = this.isPreparing();
		const scene = preparing && !this.draftOpen && this.mode === "read";
		const imageInk = ansiRgb(theme.getFgAnsi("text"));
		const cell = getCellDimensions();
		const imageCapable =
			getCapabilities().images === "iterm2" &&
			theme.getColorMode() === "truecolor" &&
			imageInk !== undefined &&
			Number.isFinite(cell.widthPx) &&
			Number.isFinite(cell.heightPx) &&
			cell.widthPx > 0 &&
			cell.heightPx > 0 &&
			cell.widthPx <= 64 &&
			cell.heightPx <= 64;
		if (
			!preparing &&
			(this.reducedMotion() ||
				!imageCapable ||
				this.preparationField?.frameWidth !== frameWidth)
		) {
			this.motion.stop();
			this.preparationField = undefined;
		}
		this.motionEnabled =
			imageCapable &&
			this.mode === "read" &&
			this.motion.isVisible(now) &&
			(preparing || this.preparationField !== undefined);
		const footerRows = preparing
			? this.preparationFooterRows(contentWidth)
			: [""];
		const commentRows = this.mode === "comment" ? 2 : 0;
		const bodyBudget = Math.max(
			1,
			frameHeight -
				topMargin -
				bottomMargin -
				3 -
				commentRows -
				footerRows.length,
		);
		this.lastBodyBudget = bodyBudget;
		this.indexTargets = [];
		let body: { rows: string[]; state: string };
		if (scene) {
			this.sections = [];
			this.hoverSection = undefined;
			this.lastTextWidth = contentWidth;
			this.hPanEnabled = false;
			const rows = Array.from({ length: bodyBudget }, () => "");
			const rowHeight = Math.max(1, Math.round(cell.heightPx));
			const imageRows = Math.max(
				0,
				Math.min(13, Math.floor(240 / rowHeight), bodyBudget - 1),
			);
			if (
				this.motionEnabled &&
				imageRows * rowHeight >= 64 &&
				contentWidth * cell.widthPx >= 64
			) {
				const columns = Math.max(
					1,
					Math.min(100, contentWidth, Math.floor(900 / cell.widthPx)),
				);
				const widthPx = Math.max(1, Math.round(columns * cell.widthPx));
				const offset = Math.max(
					0,
					Math.floor((bodyBudget - imageRows - 1) / 2),
				);
				this.preparationField = {
					frameWidth,
					row: topMargin + 2 + offset,
					rows: imageRows,
					columns,
					column: sidePad + Math.floor((contentWidth - columns) / 2) + 1,
					widthPx,
					rowHeight,
				};
				const index = this.motion.phaseIndex(now, this.reducedMotion());
				const active =
					index === 0 || index === 2
						? "Indexing"
						: index === 1
							? "Tilling"
							: "Weaving";
				const legend = ["Indexing", "Tilling", "Weaving"]
					.map((label) => theme.fg(label === active ? "text" : "dim", label))
					.join("   ");
				const legendRow = Math.min(bodyBudget - 1, offset + imageRows);
				rows[legendRow] =
					`${" ".repeat(Math.max(0, Math.floor((contentWidth - visibleWidth(legend)) / 2)))}${legend}`;
			} else {
				this.preparationField = undefined;
			}
			body = { rows, state: "Planning" };
		} else {
			if (preparing || this.reviewPhase() !== "ready")
				this.preparationField = undefined;
			body =
				this.mode === "edit"
					? this.renderEditBody(contentWidth, bodyBudget, frameWidth)
					: this.renderPage(contentWidth, bodyBudget);
		}
		this.hit = {
			bodyRow0: topMargin + 2,
			bodyCol0: sidePad,
			bodyBudget,
			textWidth: this.lastTextWidth,
			viewOffset: this.editScroll,
		};
		if (!preparing) footerRows[0] = this.footerLine(contentWidth);
		const cycleColumns =
			imageCapable && preparing && contentWidth >= 16
				? Math.max(1, Math.ceil(PLANNING_CYCLING_SIZE / cell.widthPx))
				: 0;
		const headerState = `${theme.fg("dim", body.state)}${cycleColumns > 0 ? " ".repeat(cycleColumns + 1) : ""}`;
		const headerTitle =
			preparing && contentWidth < 32
				? theme.fg("dim", "plan")
				: this.headerLeft();
		let header = composeEnds(headerTitle, headerState, contentWidth);
		if (this.phaseSource && visibleWidth(headerState) + 14 > contentWidth) {
			// Narrow hosts yield the title, never the lifecycle/error status.
			const reserved = cycleColumns > 0 ? cycleColumns + 1 : 0;
			const status = truncateToWidth(
				theme.fg("dim", body.state),
				Math.max(1, contentWidth - reserved),
				"…",
			);
			header = `${" ".repeat(Math.max(0, contentWidth - reserved - visibleWidth(status)))}${status}${" ".repeat(reserved)}`;
		}
		const lines = [header, "", ...body.rows, ""];
		if (this.mode === "comment")
			lines.push(theme.fg("text", `› ${this.commentDraft}${CURSOR_CH}`), "");
		lines.push(...footerRows);
		const frame: string[] = Array.from({ length: topMargin }, () =>
			frameBlank(frameWidth),
		);
		for (const line of lines) {
			if (frame.length >= frameHeight - bottomMargin) break;
			frame.push(placeInFrame(line, frameWidth, sidePad, contentWidth));
		}
		while (frame.length < frameHeight) frame.push(frameBlank(frameWidth));
		if (imageCapable && imageInk && this.motionEnabled) {
			const ink: readonly [number, number, number] = [
				imageInk.r,
				imageInk.g,
				imageInk.b,
			];
			if (cycleColumns > 0) {
				const cycle = this.motion.renderCycling(
					now,
					Math.max(1, Math.round(cycleColumns * cell.widthPx)),
					Math.max(1, Math.round(cell.heightPx)),
					ink,
					this.reducedMotion(),
				);
				if (cycle && topMargin < frame.length)
					frame[topMargin] += planningStripSuffix(
						{ base64: cycle, columns: cycleColumns },
						sidePad + contentWidth - cycleColumns + 1,
					);
			}
			const field = this.preparationField;
			if (field && field.row + field.rows <= frameHeight - bottomMargin) {
				const strips = this.motion.render(
					now,
					field.widthPx,
					field.rowHeight,
					field.rows,
					ink,
					this.reducedMotion(),
				);
				strips.forEach((base64, row) => {
					frame[field.row + row] += planningStripSuffix(
						{ base64, columns: field.columns },
						field.column,
					);
				});
			}
		}
		return frame.slice(0, frameHeight);
	}

	private preparationFooterRows(width: number): string[] {
		const groups = [
			`d ${this.draftOpen ? "back to preparation" : "view draft"}`,
			...(this.motionEnabled
				? [`m ${this.motion.isPaused ? "resume" : "pause"} motion`]
				: []),
			"x stop",
			"q close",
		];
		const rows: string[] = [];
		for (const group of groups) {
			const last = rows.length - 1;
			if (
				last >= 0 &&
				visibleWidth(rows[last]) + 3 + visibleWidth(group) <= width
			)
				rows[last] += ` · ${group}`;
			else rows.push(...wrapWords(group, width));
		}
		return [
			...rows.map((line) => theme.fg("dim", line)),
			...wrapWords(WRITING_HINT, width).map((line) => theme.fg("muted", line)),
		];
	}

	private headerLeft(): string {
		const title = planTitle(this.bodyLines)?.title ?? this.fallbackTitle;
		const mark = theme.fg("dim", "plan");
		return title ? `${mark}  ${theme.bold(theme.fg("text", title))}` : mark;
	}

	/** The typeset page with its margin index, plus the header's state words. */
	private renderPage(
		contentWidth: number,
		bodyBudget: number,
	): { rows: string[]; state: string } {
		const showIndex = contentWidth >= MIN_COLS_FOR_INDEX;
		// The margin takes up to 30 columns; the page keeps a ~70-column measure.
		const indexWidth = showIndex
			? Math.max(18, Math.min(30, Math.floor(contentWidth * 0.28)))
			: 0;
		const pageWidth = showIndex
			? contentWidth - indexWidth - INDEX_GAP
			: contentWidth;
		this.lastTextWidth = pageWidth;
		this.hPanEnabled = false;
		this.hScrollOffset = 0;

		const rows = this.pageRows(pageWidth);
		if (this.writing && this.followTail) {
			// Follow-tail resolves here, where wrapped geometry is known — the
			// page tracks the write like a pen reaching the bottom of the page.
			this.scrollOffset = this.maxScrollOffset();
		} else {
			this.clampScroll();
		}

		const tailLine = this.writing ? this.bodyLines.length - 1 : -1;
		const phaseCount = parsePlanPhaseLedger(this.getBody()).length;
		const sections = planSections(
			this.bodyLines,
			this.typeset(),
			tailLine,
			phaseCount > 0,
		);
		this.sections = sections;
		const lit = this.litSections(sections, rows, bodyBudget, tailLine);
		const index = showIndex
			? renderIndex(
					sections,
					lit,
					this.hoverSection,
					phaseCount,
					indexWidth,
					bodyBudget,
				)
			: { lines: [], targets: [] };
		this.indexTargets = index.targets.flatMap((section, row) =>
			section === undefined ? [] : [{ row, section, width: indexWidth }],
		);

		const visible = rows.slice(
			this.scrollOffset,
			this.scrollOffset + bodyBudget,
		);
		const palette = inkPalette();
		const now = this.now();
		const out: string[] = [];
		for (let i = 0; i < bodyBudget; i++) {
			const row = visible[i];
			// Without wet ink, the caret marks the end of the line being written.
			const caret =
				!palette &&
				row !== undefined &&
				row.line === tailLine &&
				rows[this.scrollOffset + i + 1]?.line !== tailLine;
			const page = row
				? this.inkRow(row, pageWidth, {
						palette,
						dryness: this.dryness(row.line, tailLine, now),
						caret,
					})
				: "";
			if (!showIndex) {
				out.push(page);
				continue;
			}
			const entry = index.lines[i] ?? "";
			const pad = Math.max(0, indexWidth - visibleWidth(entry));
			out.push(`${entry}${" ".repeat(pad + INDEX_GAP)}${page}`);
		}
		return { rows: out, state: this.stateWords(sections, lit, phaseCount) };
	}

	/**
	 * One page row in its ink: marks quiet, headings in ink, prose in
	 * secondary. A row still wet is drawn between the wet tone and that ink.
	 */
	private inkRow(
		row: PageRow,
		width: number,
		ink: { palette: InkPalette | undefined; dryness: number; caret: boolean },
	): string {
		const target =
			row.role === "heading" ? "text" : row.role === "prose" ? "muted" : "dim";
		let prefix: string;
		let text: string;
		if (ink.palette && ink.dryness < 1) {
			// Ease out: most of the drying happens in the first steps.
			const t = 1 - (1 - ink.dryness) ** 2;
			const wet = ink.palette.wet;
			prefix = row.prefix
				? paint(mix(wet, ink.palette.dim, t), row.prefix)
				: "";
			text = paint(mix(wet, ink.palette[target], t), row.text);
		} else {
			prefix = row.prefix ? theme.fg("dim", row.prefix) : "";
			text = theme.fg(target, row.text);
		}
		if (row.role === "heading") {
			text = theme.bold(text);
		}
		const caret = ink.caret ? theme.fg("text", WRITING_CARET) : "";
		return truncateToWidth(`${prefix}${text}${caret}`, width, "…", true);
	}

	/**
	 * Which § entries are lit. While writing: the section the pen is in, so the
	 * eye goes where the text is arriving. Once whole: the sections in view, so
	 * the margin says where you are.
	 */
	private litSections(
		sections: readonly PlanSection[],
		rows: readonly PageRow[],
		budget: number,
		tailLine: number,
	): Set<number> {
		const lit = new Set<number>();
		if (sections.length === 0) {
			return lit;
		}
		if (this.writing) {
			for (let i = sections.length - 1; i >= 0; i--) {
				if ((sections[i]?.line ?? Number.POSITIVE_INFINITY) <= tailLine) {
					lit.add(i);
					break;
				}
			}
			return lit;
		}
		const top = this.scrollOffset;
		const bottom = this.scrollOffset + budget;
		const starts = sections.map((s) => {
			const at = rows.findIndex((r) => r.line >= s.line);
			return at < 0 ? rows.length : at;
		});
		for (let i = 0; i < sections.length; i++) {
			const start = starts[i] ?? rows.length;
			const end = starts[i + 1] ?? rows.length;
			if (start < bottom && end > top) {
				lit.add(i);
			}
		}
		return lit;
	}

	/** The header's state slot: a notice, else writing §n, else the plan's counts. */
	private stateWords(
		sections: readonly PlanSection[],
		lit: ReadonlySet<number>,
		phaseCount: number,
	): string {
		if (this.mode === "comment") {
			return "commenting";
		}
		if (this.phaseSource) {
			const phase = this.reviewPhase();
			if (phase === "planning" || phase === "settling")
				return this.draftOpen ? "Planning · draft (read only)" : "Planning";
			if (phase === "interrupted")
				return this.notice ?? "Interrupted · draft retained";
			if (phase === "failed") return "Failed · draft retained";
			if (!this.notice) return "Ready for review";
		}
		if (this.notice) {
			return this.notice;
		}
		if (this.writing) {
			const pen = sections[[...lit][0] ?? -1];
			const where = pen ? (pen.phases ? " · phases" : ` §${pen.number}`) : "";
			// A pause is named; the ink never pretends to move.
			return `${this.isStalled(this.now()) ? "waiting" : "writing"}${where}`;
		}
		const numbered = sections.filter((s) => !s.phases).length;
		const counts: string[] = [];
		if (numbered > 0) counts.push(plural(numbered, "section"));
		if (phaseCount > 0) counts.push(plural(phaseCount, "phase"));
		return counts.join(" · ");
	}

	/** Raw edit lines with the cursor; pans wide lines on narrow terminals. */
	private renderEditBody(
		contentWidth: number,
		bodyBudget: number,
		frameWidth: number,
	): { rows: string[]; state: string } {
		this.recomputeMaxLineWidth(this.editLines);
		this.hPanEnabled =
			frameWidth <= MOBILE_MAX_COLS && this.maxLineWidth > contentWidth;
		this.lastTextWidth = contentWidth;
		this.clampHScroll();
		this.clampEditScroll();

		const rows: string[] = [];
		for (let i = 0; i < bodyBudget; i++) {
			const absoluteLine = this.editScroll + i;
			if (absoluteLine >= this.editLines.length) {
				rows.push("");
				continue;
			}
			const raw = this.editLines[absoluteLine] ?? "";
			const panned = this.hPanEnabled
				? sliceColumns(raw, this.hScrollOffset, contentWidth)
				: raw;
			if (absoluteLine === this.editCursorLine) {
				const col =
					this.editCursorCol - (this.hPanEnabled ? this.hScrollOffset : 0);
				const inView = col >= 0 && col <= contentWidth;
				rows.push(
					inView
						? truncateToWidth(
								renderLineWithCursor(panned, col),
								contentWidth,
								"…",
								true,
							)
						: truncateToWidth(
								theme.fg("text", panned),
								contentWidth,
								"…",
								true,
							),
				);
				continue;
			}
			rows.push(
				truncateToWidth(theme.fg("text", panned), contentWidth, "…", true),
			);
		}
		const pan = this.hPanEnabled
			? ` · ↔${this.hScrollOffset + 1}–${Math.min(this.hScrollOffset + contentWidth, this.maxLineWidth)}/${this.maxLineWidth}`
			: "";
		return {
			rows,
			state: `editing · L${this.editCursorLine + 1}:${this.editCursorCol + 1}${pan}`,
		};
	}

	/** The keys arrive only when the page is whole; until then the footer says so. */
	private footerLine(contentWidth: number): string {
		if (this.mode === "edit") {
			return theme.fg("dim", ACTIONS_EDIT_LINE);
		}
		if (this.mode === "comment") {
			return theme.fg("dim", ACTIONS_COMMENT_LINE);
		}
		const nav =
			this.navHint() +
			(this.motionEnabled && this.reviewPhase() !== "ready"
				? ` · m ${this.motion.isPaused ? "resume" : "pause"} motion`
				: "");
		const phase = this.reviewPhase();
		if (phase === "interrupted" || phase === "failed")
			return composeEnds(
				theme.fg("muted", "s revise unfinished draft"),
				theme.fg("dim", nav),
				contentWidth,
			);
		if (phase !== "ready") {
			const hint = WRITING_HINT;
			// Narrow: the hint that explains the absent keys outranks navigation.
			return visibleWidth(nav) + 2 + visibleWidth(hint) <= contentWidth
				? composeEnds(theme.fg("dim", nav), theme.fg("dim", hint), contentWidth)
				: theme.fg(
						"dim",
						this.motionEnabled
							? `m ${this.motion.isPaused ? "resume" : "pause"} · q close · planning`
							: hint,
					);
		}
		const keys = READY_KEYS.map(
			([key, label]) =>
				`${theme.bold(theme.fg("text", key))}${theme.fg("muted", ` ${label}`)}`,
		).join("   ");
		return composeEnds(keys, theme.fg("dim", nav), contentWidth, "right");
	}

	/** Navigation keys, naming the section keys only when there are sections to open. */
	private navHint(): string {
		const numbered = this.sections.filter((s) => !s.phases).length;
		return numbered >= 2
			? `1–${Math.min(9, numbered)} section · ${NAV_HINT}`
			: NAV_HINT;
	}
}

// ─── ink helpers ─────────────────────────────────────────────────────────

function ansiRgb(ansi: string): Rgb | undefined {
	const m = ansi.match(/38;2;(\d+);(\d+);(\d+)/);
	if (!m) return undefined;
	return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
	const at = (x: number, y: number) =>
		Math.max(0, Math.min(255, Math.round(x + (y - x) * t)));
	return { r: at(a.r, b.r), g: at(a.g, b.g), b: at(a.b, b.b) };
}

function rgbDistance(a: Rgb, b: Rgb): number {
	return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

function paint(color: Rgb, text: string): string {
	return `\x1b[38;2;${color.r};${color.g};${color.b}m${text}\x1b[39m`;
}

/**
 * The theme's inks as RGB and the wet tone derived from them: dim pushed
 * further from ink, i.e. toward the page. Truecolor only, and only when wet
 * stays distinct from settled prose; otherwise the caret stands in.
 */
function inkPalette(): InkPalette | undefined {
	if (theme.getColorMode() !== "truecolor") {
		return undefined;
	}
	const text = ansiRgb(theme.getFgAnsi("text"));
	const muted = ansiRgb(theme.getFgAnsi("muted"));
	const dim = ansiRgb(theme.getFgAnsi("dim"));
	if (!text || !muted || !dim) {
		return undefined;
	}
	const wet = mix(dim, text, -WET_REACH);
	if (rgbDistance(wet, muted) < MIN_WET_CONTRAST) {
		return undefined;
	}
	return { wet, text, muted, dim };
}

// ─── page helpers ────────────────────────────────────────────────────────

function normalizeBody(body: string): string {
	return body.replace(/\r\n/g, "\n").replace(/\t/g, "  ").trimEnd();
}

function plural(n: number, noun: string): string {
	return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/**
 * Left and right on one row. When both don't fit, `yields` says which gives
 * way: the header clips its title to keep the state; the footer keeps its
 * keys whole and drops the hint.
 */
function composeEnds(
	left: string,
	right: string,
	width: number,
	yields: "left" | "right" = "left",
): string {
	const rightWidth = visibleWidth(right);
	const leftWidth = visibleWidth(left);
	if (rightWidth === 0) {
		return truncateToWidth(left, width, "…", true);
	}
	if (leftWidth + 2 + rightWidth <= width) {
		return `${left}${" ".repeat(width - leftWidth - rightWidth)}${right}`;
	}
	const room = width - rightWidth - 2;
	if (yields === "left" && room >= 12) {
		const clipped = truncateToWidth(left, room, "…", true);
		const gap = width - visibleWidth(clipped) - rightWidth;
		return `${clipped}${" ".repeat(Math.max(2, gap))}${right}`;
	}
	return truncateToWidth(left, width, "…", true);
}

function frameBlank(width: number): string {
	return `${ANSI_RESET}${" ".repeat(width)}`;
}

function placeInFrame(
	line: string,
	frameWidth: number,
	sidePad: number,
	contentWidth: number,
): string {
	const clipped = truncateToWidth(line, contentWidth, "…", true);
	const used = sidePad + visibleWidth(clipped);
	const out = `${ANSI_RESET}${" ".repeat(sidePad)}${clipped}${ANSI_RESET}${" ".repeat(Math.max(0, frameWidth - used))}`;
	return visibleWidth(out) > frameWidth
		? truncateToWidth(out, frameWidth, "…", true)
		: out;
}

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const CHECKBOX_RE = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/;
const BULLET_RE = /^(\s*)[-*+•›]\s+(.*)$/;
const NUMBERED_RE = /^(\s*)(\d+[.)])\s+(.*)$/;
const QUOTE_RE = /^\s*>\s?(.*)$/;
const RULE_RE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const FENCE_RE = /^\s*(```|~~~)/;

// ─── inline markdown ─────────────────────────────────────────────────────
// The page renders emphasis as the terminal's own styles instead of showing
// its marks: **bold**, *italic* / _italic_, ***both***, ~~struck~~. Code
// spans and backslash escapes stay literal; links and images show their text.
// Delimiters follow CommonMark's flanking rule closely enough that globs
// (`*.ts`), arithmetic (`2 * 3`) and snake_case are left alone.

const ESC = "\x1b";
const INLINE_SGR = {
	bold: [`${ESC}[1m`, `${ESC}[22m`],
	italic: [`${ESC}[3m`, `${ESC}[23m`],
	strike: [`${ESC}[9m`, `${ESC}[29m`],
} as const;
type InlineStyle = keyof typeof INLINE_SGR;
/** Brackets for literal text held aside (escapes, code spans); private-use code points. */
const HOLD_OPEN = "";
const HOLD_CLOSE = "";
const HELD_RE = new RegExp(`${HOLD_OPEN}(\\d+)${HOLD_CLOSE}`, "g");

/**
 * - `plain`: every mark removed (title, margin).
 * - `styled`: emphasis as terminal styles (page text).
 * - `heading`: as styled, but bold is the heading's own, so inline bold only drops its marks.
 */
type InlineMode = "plain" | "styled" | "heading";

function renderInline(text: string, mode: InlineMode): string {
	const held: string[] = [];
	const hold = (literal: string): string =>
		`${HOLD_OPEN}${held.push(literal) - 1}${HOLD_CLOSE}`;
	const style = (name: InlineStyle, inner: string): string => {
		if (mode === "plain" || (mode === "heading" && name === "bold")) {
			return inner;
		}
		const [on, off] = INLINE_SGR[name];
		return `${on}${inner}${off}`;
	};
	const literal = text
		.replace(/\\([\\`*_{}[\]()#+\-.!~|<>])/g, (_m, c: string) => hold(c))
		.replace(/(`+) ?(.+?) ?\1/g, (_m, _ticks: string, code: string) =>
			hold(code),
		)
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
		.replace(/<((?:https?|mailto):[^>\s]+)>/g, "$1")
		.replace(/<br\s*\/?>/gi, " ");
	const styled = literal
		.replace(
			/(\*\*\*|___)(?=\S)(.+?)(?<=\S)\1/g,
			(_m, _d: string, inner: string) => style("bold", style("italic", inner)),
		)
		.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, (_m, inner: string) =>
			style("bold", inner),
		)
		.replace(
			/(^|[^\w])__(?=\S)(.+?)(?<=\S)__(?!\w)/g,
			(_m, pre: string, inner: string) => pre + style("bold", inner),
		)
		.replace(
			/(^|[^*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])/g,
			(_m, pre: string, inner: string) => pre + style("italic", inner),
		)
		.replace(
			/(^|[^\w])_(?=[^\s_])(.+?)(?<=[^\s_])_(?!\w)/g,
			(_m, pre: string, inner: string) => pre + style("italic", inner),
		)
		.replace(/~~(?=\S)(.+?)(?<=\S)~~/g, (_m, inner: string) =>
			style("strike", inner),
		);
	return styled
		.replace(HELD_RE, (_m, i: string) => held[Number(i)] ?? "")
		.trim();
}

/** Inline markdown with every mark removed. */
function stripInline(text: string): string {
	return renderInline(text, "plain");
}

/**
 * A style span that crosses a wrap is reopened on the next row and closed at
 * the end of each row, so it neither breaks off nor bleeds into the margin.
 */
function carryInlineStyles(chunks: string[]): string[] {
	if (!chunks.some((chunk) => chunk.includes(ESC))) {
		return chunks;
	}
	const open = new Set<InlineStyle>();
	return chunks.map((chunk) => {
		const reopened = [...open].map((name) => INLINE_SGR[name][0]).join("");
		const text = `${reopened}${chunk}`;
		for (const name of Object.keys(INLINE_SGR) as InlineStyle[]) {
			const [on, off] = INLINE_SGR[name];
			const lastOn = text.lastIndexOf(on);
			const lastOff = text.lastIndexOf(off);
			if (lastOn > lastOff) open.add(name);
			else if (lastOff > lastOn) open.delete(name);
		}
		const closing = [...open].map((name) => INLINE_SGR[name][1]).join("");
		return `${text}${closing}`;
	});
}

/** An empty prose row: the page's only separator. */
function isBreath(row: PageRow | undefined): boolean {
	return (
		row !== undefined &&
		!row.code &&
		row.text.length === 0 &&
		row.prefix.trim().length === 0
	);
}

/** Typeset each logical markdown line: marks become a hanging prefix. */
function typesetPlanLines(lines: readonly string[]): TypesetLine[] {
	const out: TypesetLine[] = [];
	let inCode = false;
	for (const raw of lines) {
		const line = raw.replace(/\s+$/, "");
		if (FENCE_RE.test(line)) {
			// The fence itself is a breath; what it holds is code.
			inCode = !inCode;
			out.push({ prefix: "", text: "", role: "prose", wrap: "words" });
			continue;
		}
		if (inCode) {
			out.push({
				prefix: "",
				text: line,
				role: "quiet",
				code: true,
				wrap: "columns",
			});
			continue;
		}
		if (line.trim().length === 0 || RULE_RE.test(line)) {
			out.push({ prefix: "", text: "", role: "prose", wrap: "words" });
			continue;
		}
		const heading = line.match(HEADING_RE);
		if (heading) {
			out.push({
				prefix: "",
				text: renderInline(heading[2] ?? "", "heading"),
				plain: stripInline(heading[2] ?? ""),
				role: "heading",
				level: heading[1]?.length ?? 1,
				wrap: "words",
			});
			continue;
		}
		const box = line.match(CHECKBOX_RE);
		if (box) {
			const done = box[2] !== " ";
			out.push({
				prefix: `${box[1] ?? ""}${done ? "[x]" : "[ ]"} `,
				text: renderInline(box[3] ?? "", "styled"),
				role: done ? "quiet" : "prose",
				wrap: "words",
			});
			continue;
		}
		const bullet = line.match(BULLET_RE);
		if (bullet) {
			out.push({
				prefix: `${bullet[1] ?? ""}${EN_DASH}  `,
				text: renderInline(bullet[2] ?? "", "styled"),
				role: "prose",
				wrap: "words",
			});
			continue;
		}
		const numbered = line.match(NUMBERED_RE);
		if (numbered) {
			out.push({
				prefix: `${numbered[1] ?? ""}${numbered[2] ?? ""} `,
				text: renderInline(numbered[3] ?? "", "styled"),
				role: "prose",
				wrap: "words",
			});
			continue;
		}
		const quote = line.match(QUOTE_RE);
		if (quote) {
			out.push({
				prefix: "  ",
				text: renderInline(quote[1] ?? "", "styled"),
				role: "quiet",
				wrap: "words",
			});
			continue;
		}
		if (line.trimStart().startsWith("|")) {
			out.push({ prefix: "", text: line, role: "quiet", wrap: "columns" });
			continue;
		}
		const indent = line.length - line.trimStart().length;
		out.push({
			prefix: " ".repeat(indent),
			text: renderInline(line, "styled"),
			role: "prose",
			wrap: "words",
		});
	}
	return out;
}

/** The plan's title: its first line when that line is an H1 (`# Plan: X` → `X`). */
function planTitle(
	lines: readonly string[],
): { line: number; title: string } | undefined {
	const line = lines.findIndex((l) => l.trim().length > 0);
	const match = line >= 0 ? (lines[line] ?? "").match(/^#\s+(.+?)\s*$/) : null;
	if (!match) {
		return undefined;
	}
	const text = stripInline(match[1] ?? "");
	const title = text.replace(/^plan\s*[:—–-]\s*/i, "").trim() || text;
	return title ? { line, title } : undefined;
}

/**
 * § entries: headings at the plan's section level (below the title). The
 * level is the shallowest with two or more headings, so one wrapping heading
 * does not hide the real sections. A heading still being written (the tail
 * while streaming) is not an entry yet.
 */
function planSections(
	lines: readonly string[],
	typeset: readonly TypesetLine[],
	tailLine: number,
	hasLedger: boolean,
): PlanSection[] {
	const titleLine = planTitle(lines)?.line ?? -1;
	const headings: { line: number; level: number; title: string }[] = [];
	typeset.forEach((t, line) => {
		if (t.role !== "heading" || line === titleLine || line === tailLine) return;
		const title = t.plain ?? "";
		if (title.length === 0) return;
		headings.push({ line, level: t.level ?? 1, title });
	});
	if (headings.length === 0) {
		return [];
	}
	const counts = new Map<number, number>();
	for (const h of headings) counts.set(h.level, (counts.get(h.level) ?? 0) + 1);
	const levels = [...counts.keys()].sort((a, b) => a - b);
	const level = levels.find((l) => (counts.get(l) ?? 0) >= 2) ?? levels[0] ?? 1;
	const sections: PlanSection[] = [];
	let number = 0;
	for (const h of headings) {
		if (h.level !== level) continue;
		// Only the ledger's own heading is the ☰ entry; "Phase 1: …" sections are numbered.
		const phases = hasLedger && LEDGER_HEADING_RE.test(h.title);
		if (!phases) number += 1;
		sections.push({
			line: h.line,
			title: phases ? h.title : withoutOwnNumber(h.title, number),
			number,
			phases,
		});
	}
	return sections;
}

/** The phase ledger's heading: "Phase TODO Ledger", "Phases", "Phase ledger". */
const LEDGER_HEADING_RE =
	/^(?:phase\s+todo(?:\s+ledger)?|phases?(?:\s+(?:ledger|todo))?)$/i;

/**
 * A heading's own number, as in "Phase 1: …", "Step 2 — …", "3. …" or "4) …".
 * Punctuation then a space must follow, so "1.5 Scope" and "2026 plan" are not numbers.
 */
const OWN_NUMBER_RE =
	/^(?:(?:phase|step|stage|part|section|chapter|milestone|week|day|sprint)\s+)?(\d+)(?:\s*[:—–-]|[.)])\s+(?=\S)/i;

/**
 * "Phase 1: Establish …" is §1 already, so the margin says the number once.
 * A heading whose own number differs from its § keeps it, so neither is lost.
 */
function withoutOwnNumber(title: string, number: number): string {
	const m = title.match(OWN_NUMBER_RE);
	return m && Number(m[1]) === number ? title.slice(m[0].length) : title;
}

/**
 * The margin: `§n  Title` per section, then `☰  N phases` after a breath.
 * Lit entries are ink and bold; the entry under the pointer is ink, which is
 * the only sign it can be clicked. `targets` says which section each painted
 * row opens.
 */
function renderIndex(
	sections: readonly PlanSection[],
	lit: ReadonlySet<number>,
	hover: number | undefined,
	phaseCount: number,
	width: number,
	budget: number,
): { lines: string[]; targets: (number | undefined)[] } {
	const labelWidth = Math.max(1, width - INDEX_NUMBER_COLS);
	type Entry = { text: string; lit: boolean; section?: number };
	const entries: Entry[] = [];
	let phaseEntry: Entry | undefined;
	const paint = (mark: string, label: string, i: number): string => {
		if (lit.has(i)) {
			return `${theme.fg("text", mark)}${theme.bold(theme.fg("text", label))}`;
		}
		if (hover === i) {
			return theme.fg("text", `${mark}${label}`);
		}
		return `${theme.fg("dim", mark)}${theme.fg("muted", label)}`;
	};
	sections.forEach((section, i) => {
		if (section.phases) {
			const label = truncateToWidth(
				plural(phaseCount, "phase"),
				labelWidth,
				"…",
			);
			phaseEntry = {
				lit: lit.has(i),
				section: i,
				text: paint(GLYPH_PHASE.padEnd(INDEX_NUMBER_COLS), label, i),
			};
			return;
		}
		const number = `§${section.number}`.padEnd(INDEX_NUMBER_COLS);
		const label = truncateToWidth(section.title, labelWidth, "…");
		entries.push({
			lit: lit.has(i),
			section: i,
			text: paint(number, label, i),
		});
	});
	if (phaseEntry) {
		if (entries.length > 0) entries.push({ text: "", lit: false });
		entries.push(phaseEntry);
	}
	let shown = entries;
	if (entries.length > budget) {
		// More entries than rows: keep the lit entry in view, one above it.
		const firstLit = Math.max(
			0,
			entries.findIndex((e) => e.lit),
		);
		const start = Math.max(0, Math.min(entries.length - budget, firstLit - 1));
		shown = entries.slice(start, start + budget);
	}
	return {
		lines: shown.map((e) => e.text),
		targets: shown.map((e) => e.section),
	};
}

/** Greedy word wrap by terminal columns; an over-long word is cut. */
function wrapWords(text: string, width: number): string[] {
	if (visibleWidth(text) <= width) {
		return [text];
	}
	const out: string[] = [];
	let current = "";
	for (const word of text.split(/ +/)) {
		const candidate = current.length === 0 ? word : `${current} ${word}`;
		if (visibleWidth(candidate) <= width) {
			current = candidate;
			continue;
		}
		if (current.length > 0) {
			out.push(current);
		}
		let rest = word;
		// A styled word is never cut mid-escape; if it's too long the row clips it.
		while (visibleWidth(rest) > width && !rest.includes(ESC)) {
			const piece = sliceColumns(rest, 0, width);
			if (piece.length === 0) break;
			out.push(piece);
			rest = rest.slice(piece.length);
		}
		current = rest;
	}
	if (current.length > 0 || out.length === 0) {
		out.push(current);
	}
	return out;
}

/** Wrap by columns, keeping spaces (code and tables). */
function wrapColumns(text: string, width: number): string[] {
	const out: string[] = [];
	let rest = text;
	while (visibleWidth(rest) > width) {
		const piece = sliceColumns(rest, 0, width);
		if (piece.length === 0) break;
		out.push(piece);
		rest = rest.slice(piece.length);
	}
	out.push(rest);
	return out;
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

const SGR_MOUSE_PREFIX = "\x1b[<";
const SGR_MOUSE_BODY = /^(\d+);(\d+);(\d+)([Mm])$/;

/** A primary-button press or release, or pointer motion (1-based col/row). */
interface SgrPointer {
	col: number;
	row: number;
	kind: "press" | "release" | "move";
}

/** Any complete SGR mouse report (wheel included). */
function isSgrMouseEvent(data: string): boolean {
	return (
		data.startsWith(SGR_MOUSE_PREFIX) &&
		SGR_MOUSE_BODY.test(data.slice(SGR_MOUSE_PREFIX.length))
	);
}

/**
 * Primary-button press/release and pointer motion. Wheel (64+) belongs to the
 * TUI's scrollBy; other buttons are ignored.
 */
function parseSgrPointer(data: string): SgrPointer | undefined {
	if (!data.startsWith(SGR_MOUSE_PREFIX)) return undefined;
	const m = data.slice(SGR_MOUSE_PREFIX.length).match(SGR_MOUSE_BODY);
	if (!m) return undefined;
	const code = Number.parseInt(m[1] ?? "", 10);
	const col = Number.parseInt(m[2] ?? "", 10);
	const row = Number.parseInt(m[3] ?? "", 10);
	if (![code, col, row].every(Number.isFinite) || (code & 64) !== 0) {
		return undefined;
	}
	if ((code & 32) !== 0) return { col, row, kind: "move" };
	// Modifier bits (4/8/16) don't change the button; only the primary one counts.
	if ((code & 3) !== 0) return undefined;
	return { col, row, kind: m[4] === "M" ? "press" : "release" };
}

/** Left-button press only (1-based terminal col/row). */
function parseSgrMouseClick(
	data: string,
): { col: number; row: number } | undefined {
	const pointer = parseSgrPointer(data);
	return pointer?.kind === "press"
		? { col: pointer.col, row: pointer.row }
		: undefined;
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
 * Minimal Phase TODO block (the plan card now shows phases on its page;
 * kept for export compatibility).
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
