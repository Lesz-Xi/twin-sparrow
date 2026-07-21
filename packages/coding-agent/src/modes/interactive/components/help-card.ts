/**
 * Minimal exclusive /help card — Shortcuts pane + Skills pane via crest < >
 */
import {
	type Component,
	matchesKey,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import {
	formatCardCrest,
	formatHelpBodyLines,
	formatHelpTitle,
	formatSkillsBodyLines,
	formatSkillsTitle,
	type HelpPane,
	type HelpSection,
	type HelpSkillItem,
} from "./help-instrument.js";

const CARD_WIDTH_RATIO = 0.88;
const VERTICAL_MARGIN_RATIO = 0.06;
const BORDER_H = "─";
const MIN_BODY_ROWS = 6;
const SCROLLBAR_TRACK = "│";
const SCROLLBAR_THUMB = "▌";

export interface HelpCardOptions {
	ui: TUI;
	sections: HelpSection[];
	/** Skill use cases for the `>` pane */
	skills?: HelpSkillItem[];
	onClose: () => void;
}

/**
 * Exclusive inset card for /help.
 * Crest `< >` (spaced): `>` opens Skills use cases; `<` returns to Shortcuts.
 */
export class HelpCardComponent implements Component {
	private readonly ui: TUI;
	private readonly onClose: () => void;
	private readonly sections: HelpSection[];
	private readonly skills: HelpSkillItem[];
	private pane: HelpPane = "shortcuts";
	private scrollOffset = 0;
	private frameRows = 24;
	private bodyLines: string[] = [];
	private lastBodyBudget = MIN_BODY_ROWS;
	private lastInnerWidth = 40;
	/** Crest hit-box in terminal coords for mouse click on < or > */
	private crestHit = {
		row0: 0,
		col0: 0,
		innerWidth: 40,
		leftCol: 0,
		rightCol: 0,
	};

	constructor(options: HelpCardOptions) {
		this.ui = options.ui;
		this.onClose = options.onClose;
		this.sections = options.sections;
		this.skills = options.skills ?? [];
	}

	setFrameRows(rows: number): void {
		this.frameRows = Math.max(16, rows);
	}

	invalidate(): void {
		// no cache beyond scroll
	}

	handleInput(data: string): void {
		// Mouse click on crest < or >
		if (isSgrMouseEvent(data)) {
			this.handleMouse(data);
			return;
		}
		if (
			matchesKey(data, "escape") ||
			data === "q" ||
			data === "Q" ||
			data === "x" ||
			data === "X"
		) {
			this.onClose();
			return;
		}
		// Pane navigation — crest chevrons
		if (data === ">" || matchesKey(data, "right") || matchesKey(data, "tab")) {
			this.setPane("skills");
			return;
		}
		if (
			data === "<" ||
			matchesKey(data, "left") ||
			matchesKey(data, "shift+tab")
		) {
			this.setPane("shortcuts");
			return;
		}
		if (matchesKey(data, "up") || data === "k" || data === "K") {
			this.scrollBy(-1);
			return;
		}
		if (matchesKey(data, "down") || data === "j" || data === "J") {
			this.scrollBy(1);
			return;
		}
		if (matchesKey(data, "pageUp")) {
			this.scrollBy(-Math.max(1, this.lastBodyBudget - 1));
			return;
		}
		if (matchesKey(data, "pageDown")) {
			this.scrollBy(Math.max(1, this.lastBodyBudget - 1));
			return;
		}
		if (matchesKey(data, "home")) {
			this.scrollOffset = 0;
			this.ui.requestRender();
			return;
		}
		if (matchesKey(data, "end")) {
			this.scrollOffset = this.maxScroll();
			this.ui.requestRender();
		}
	}

	private setPane(pane: HelpPane): void {
		if (pane === this.pane) {
			return;
		}
		// Skills pane only if we have skills (still allow empty state view)
		this.pane = pane;
		this.scrollOffset = 0;
		this.ui.requestRender();
	}

	private handleMouse(data: string): void {
		// SGR: \x1b[<b;x;yM  (1-based x,y) press only
		const m = data.match(/^\x1b\[<(\d+);(\d+);(\d+)([Mm])/);
		if (!m) {
			return;
		}
		const btn = Number(m[1]);
		const col1 = Number(m[2]);
		const row1 = Number(m[3]);
		const isPress = m[4] === "M";
		if (!isPress || btn !== 0) {
			return; // left button press only
		}
		const row0 = row1 - 1;
		const col0 = col1 - 1;
		const { row0: crestRow, col0: crestCol, leftCol, rightCol } = this.crestHit;
		if (row0 !== crestRow) {
			return;
		}
		const localCol = col0 - crestCol;
		if (localCol === leftCol) {
			this.setPane("shortcuts");
			return;
		}
		if (localCol === rightCol) {
			this.setPane("skills");
		}
	}

	/** Mouse / trackpad wheel from TUI. */
	scrollBy(delta: number): void {
		const max = this.maxScroll();
		this.scrollOffset = Math.max(0, Math.min(max, this.scrollOffset + delta));
		this.ui.requestRender();
	}

	private maxScroll(): number {
		return Math.max(0, this.bodyLines.length - this.lastBodyBudget);
	}

	private actionsHint(): string {
		if (this.pane === "skills") {
			return "↑↓ scroll · < shortcuts · q / esc close";
		}
		return "↑↓ scroll · > commands · q / esc close";
	}

	private cardBorderLine(cardWidth: number, edge: "top" | "bottom"): string {
		const bar = BORDER_H.repeat(Math.max(0, cardWidth - 2));
		if (edge === "top") {
			return theme.fg("dim", `┌${bar}┐`);
		}
		return theme.fg("dim", `└${bar}┘`);
	}

	private cardContentLine(cardWidth: number, content: string): string {
		const inner = Math.max(1, cardWidth - 2);
		const clipped = truncateToWidth(content, inner, "…", true);
		const pad = Math.max(0, inner - visibleWidth(clipped));
		return `${theme.fg("dim", "│")}${clipped}${" ".repeat(pad)}${theme.fg("dim", "│")}`;
	}

	private headerLine(cardWidth: number): string {
		const title =
			this.pane === "skills" ? formatSkillsTitle() : formatHelpTitle();
		return this.cardContentLine(cardWidth, title);
	}

	private vScrollBar(
		bodyBudget: number,
		total: number,
		offset: number,
	): string[] {
		if (total <= bodyBudget) {
			return Array.from({ length: bodyBudget }, () => theme.fg("dim", " "));
		}
		const thumbSize = Math.max(
			1,
			Math.round((bodyBudget / total) * bodyBudget),
		);
		const maxThumbStart = bodyBudget - thumbSize;
		const maxOff = Math.max(1, total - bodyBudget);
		const thumbStart = Math.round((offset / maxOff) * maxThumbStart);
		const cells: string[] = [];
		for (let i = 0; i < bodyBudget; i++) {
			const onThumb = i >= thumbStart && i < thumbStart + thumbSize;
			cells.push(
				theme.fg(
					onThumb ? "muted" : "dim",
					onThumb ? SCROLLBAR_THUMB : SCROLLBAR_TRACK,
				),
			);
		}
		return cells;
	}

	private centerInFrame(
		line: string,
		frameWidth: number,
		sidePad: number,
		cardWidth: number,
	): string {
		const used = sidePad + Math.min(cardWidth, visibleWidth(line));
		const right = Math.max(0, frameWidth - used);
		return `${" ".repeat(sidePad)}${line}${" ".repeat(right)}`;
	}

	private frameBlank(frameWidth: number): string {
		return " ".repeat(Math.max(1, frameWidth));
	}

	render(width: number): string[] {
		const termRows = Math.max(16, this.ui.terminal.rows);
		const frameWidth = Math.max(1, width);
		const frameHeight = Math.max(16, Math.min(this.frameRows, termRows));

		const cardWidth = Math.max(44, Math.floor(frameWidth * CARD_WIDTH_RATIO));
		const sidePad = Math.max(1, Math.floor((frameWidth - cardWidth) / 2));
		const topMargin = Math.max(
			1,
			Math.floor(frameHeight * VERTICAL_MARGIN_RATIO),
		);
		const bottomMargin = Math.max(
			1,
			Math.floor(frameHeight * VERTICAL_MARGIN_RATIO),
		);

		// Chrome rows: top, crest, header, blank, body…, blank, actions, bottom
		const chromeFixed = 1 + 1 + 1 + 1 + 1 + 1 + 1;
		const bodyBudget = Math.max(
			MIN_BODY_ROWS,
			frameHeight - topMargin - bottomMargin - chromeFixed,
		);
		this.lastBodyBudget = bodyBudget;

		const innerTextW = Math.max(1, cardWidth - 4);
		this.lastInnerWidth = innerTextW;
		this.bodyLines =
			this.pane === "skills"
				? formatSkillsBodyLines(this.skills, innerTextW - 1)
				: formatHelpBodyLines(this.sections, innerTextW - 1);

		const maxOff = this.maxScroll();
		if (this.scrollOffset > maxOff) {
			this.scrollOffset = maxOff;
		}

		const overflow = this.bodyLines.length > bodyBudget;
		const view = this.bodyLines.slice(
			this.scrollOffset,
			this.scrollOffset + bodyBudget,
		);
		while (view.length < bodyBudget) {
			view.push("");
		}

		const scrollCells = overflow
			? this.vScrollBar(bodyBudget, this.bodyLines.length, this.scrollOffset)
			: null;

		const crestInner = Math.max(1, cardWidth - 2);
		const crestContent = formatCardCrest(crestInner, this.pane);
		// Crest mark positions within inner content (centered "< >")
		const markW = 3; // < space >
		const crestLeftPad = Math.floor((crestInner - markW) / 2);
		this.crestHit = {
			row0: topMargin + 1, // after top border
			col0: sidePad + 1, // after left border
			innerWidth: crestInner,
			leftCol: crestLeftPad,
			rightCol: crestLeftPad + 2,
		};

		const cardLines: string[] = [];
		cardLines.push(this.cardBorderLine(cardWidth, "top"));
		cardLines.push(this.cardContentLine(cardWidth, crestContent));
		cardLines.push(this.headerLine(cardWidth));
		cardLines.push(this.cardContentLine(cardWidth, " "));

		for (let i = 0; i < bodyBudget; i++) {
			const body = view[i] ?? "";
			if (scrollCells) {
				const textW = Math.max(1, cardWidth - 3);
				const clipped = truncateToWidth(body, textW, "…", true);
				const pad = Math.max(0, textW - visibleWidth(clipped));
				const row = `${theme.fg("dim", "│")}${clipped}${" ".repeat(pad)}${scrollCells[i]}${theme.fg("dim", "│")}`;
				cardLines.push(row);
			} else {
				cardLines.push(this.cardContentLine(cardWidth, body || " "));
			}
		}

		cardLines.push(this.cardContentLine(cardWidth, " "));
		const range =
			overflow && this.bodyLines.length > 0
				? ` · ${this.scrollOffset + 1}–${Math.min(this.scrollOffset + bodyBudget, this.bodyLines.length)}/${this.bodyLines.length}`
				: "";
		cardLines.push(
			this.cardContentLine(
				cardWidth,
				theme.fg("dim", `${this.actionsHint()}${range}`),
			),
		);
		cardLines.push(this.cardBorderLine(cardWidth, "bottom"));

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
		while (frame.length < frameHeight) {
			frame.push(this.frameBlank(frameWidth));
		}
		return frame.slice(0, frameHeight);
	}
}

function isSgrMouseEvent(data: string): boolean {
	return data.startsWith("\x1b[<") || data.startsWith("\x1b[M");
}
