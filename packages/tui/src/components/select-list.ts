import { getKeybindings } from "../keybindings.js";
import type { Component } from "../tui.js";
import { truncateToWidth, visibleWidth } from "../utils.js";

const DEFAULT_PRIMARY_COLUMN_WIDTH = 32;
const PRIMARY_COLUMN_GAP = 2;
const MIN_DESCRIPTION_WIDTH = 10;

const normalizeToSingleLine = (text: string): string =>
	text.replace(/[\r\n]+/g, " ").trim();
const clamp = (value: number, min: number, max: number): number =>
	Math.max(min, Math.min(value, max));

export interface SelectItem {
	value: string;
	label: string;
	description?: string;
	/** Right-aligned hint (e.g. the command's bound key); shown by ledger lists. */
	hint?: string;
}

export interface SelectListTheme {
	selectedPrefix: (text: string) => string;
	selectedText: (text: string) => string;
	description: (text: string) => string;
	scrollInfo: (text: string) => string;
	noMatch: (text: string) => string;
	/** Ledger lists: paints the whole selected row (a band across the list). */
	selectedRow?: (text: string) => string;
	/** Ledger lists: marker and name on the selected row (falls back to selectedText). */
	selectedPrimary?: (text: string) => string;
	/** Ledger lists: the primary text of an unselected row. */
	primary?: (text: string) => string;
	/** Ledger lists: the right-aligned hint column. */
	hint?: (text: string, selected: boolean) => string;
}

export interface SelectListTruncatePrimaryContext {
	text: string;
	maxWidth: number;
	columnWidth: number;
	item: SelectItem;
	isSelected: boolean;
}

export interface SelectListLayoutOptions {
	minPrimaryColumnWidth?: number;
	maxPrimaryColumnWidth?: number;
	truncatePrimary?: (context: SelectListTruncatePrimaryContext) => string;
	/**
	 * Opt-in ledger grammar: a head row with the position on the right
	 * ("… 1 / 61", optionally "TITLE · 61" on the left) replaces the trailing
	 * "(n/N)" line, and each row reads marker | name | description | hint,
	 * with the selected row painted edge to edge.
	 */
	ledger?: { title?: string };
}

const LEDGER_MARKER = "▸ ";
const LEDGER_HINT_GAP = 2;

export class SelectList implements Component {
	private items: SelectItem[] = [];
	private filteredItems: SelectItem[] = [];
	private selectedIndex: number = 0;
	private maxVisible: number = 5;
	private theme: SelectListTheme;
	private layout: SelectListLayoutOptions;

	/**
	 * Soft-diff is required. This list is often hosted under Editor autocomplete;
	 * structural force-clear re-emits the mascot plane (Aurelian CSI 3J/2J dirty).
	 * Soft differential rewrites the visible window and clears trailing rows.
	 */
	readonly requiresStructuralRender = false;

	public onSelect?: (item: SelectItem) => void;
	public onCancel?: () => void;
	public onSelectionChange?: (item: SelectItem) => void;

	constructor(
		items: SelectItem[],
		maxVisible: number,
		theme: SelectListTheme,
		layout: SelectListLayoutOptions = {},
	) {
		this.items = items;
		this.filteredItems = items;
		this.maxVisible = maxVisible;
		this.theme = theme;
		this.layout = layout;
	}

	setItems(items: SelectItem[]): void {
		this.items = items;
		this.filteredItems = items;
		this.selectedIndex = Math.max(
			0,
			Math.min(this.selectedIndex, this.filteredItems.length - 1),
		);
	}

	setFilter(filter: string): void {
		this.filteredItems = this.items.filter((item) =>
			item.value.toLowerCase().startsWith(filter.toLowerCase()),
		);
		// Reset selection when filter changes
		this.selectedIndex = 0;
	}

	setSelectedIndex(index: number): void {
		this.selectedIndex = Math.max(
			0,
			Math.min(index, this.filteredItems.length - 1),
		);
	}

	invalidate(): void {
		// No cached state to invalidate currently
	}

	render(width: number): string[] {
		if (this.layout.ledger) return this.renderLedger(width, this.layout.ledger);
		const lines: string[] = [];

		// If no items match filter, show message
		if (this.filteredItems.length === 0) {
			lines.push(this.theme.noMatch("  No matching commands"));
			return lines;
		}

		const primaryColumnWidth = this.getPrimaryColumnWidth();

		// Calculate visible range with scrolling
		const { start: startIndex, end: endIndex } = this.visibleRange();

		// Render visible items
		for (let i = startIndex; i < endIndex; i++) {
			const item = this.filteredItems[i];
			if (!item) continue;

			const isSelected = i === this.selectedIndex;
			const descriptionSingleLine = item.description
				? normalizeToSingleLine(item.description)
				: undefined;
			lines.push(
				this.renderItem(
					item,
					isSelected,
					width,
					descriptionSingleLine,
					primaryColumnWidth,
				),
			);
		}

		// Add scroll indicators if needed
		if (startIndex > 0 || endIndex < this.filteredItems.length) {
			const scrollText = `  (${this.selectedIndex + 1}/${this.filteredItems.length})`;
			// Truncate if too long for terminal
			lines.push(
				this.theme.scrollInfo(truncateToWidth(scrollText, width - 2, "")),
			);
		}

		return lines;
	}

	handleInput(keyData: string): void {
		const kb = getKeybindings();
		// Up arrow - wrap to bottom when at top
		if (kb.matches(keyData, "tui.select.up")) {
			this.selectedIndex =
				this.selectedIndex === 0
					? this.filteredItems.length - 1
					: this.selectedIndex - 1;
			this.notifySelectionChange();
		}
		// Down arrow - wrap to top when at bottom
		else if (kb.matches(keyData, "tui.select.down")) {
			this.selectedIndex =
				this.selectedIndex === this.filteredItems.length - 1
					? 0
					: this.selectedIndex + 1;
			this.notifySelectionChange();
		}
		// Enter
		else if (kb.matches(keyData, "tui.select.confirm")) {
			const selectedItem = this.filteredItems[this.selectedIndex];
			if (selectedItem && this.onSelect) {
				this.onSelect(selectedItem);
			}
		}
		// Escape or Ctrl+C
		else if (kb.matches(keyData, "tui.select.cancel")) {
			if (this.onCancel) {
				this.onCancel();
			}
		}
	}

	private visibleRange(): { start: number; end: number } {
		const start = Math.max(
			0,
			Math.min(
				this.selectedIndex - Math.floor(this.maxVisible / 2),
				this.filteredItems.length - this.maxVisible,
			),
		);
		return {
			start,
			end: Math.min(start + this.maxVisible, this.filteredItems.length),
		};
	}

	private renderLedger(width: number, ledger: { title?: string }): string[] {
		const columns = Math.max(1, Math.floor(width));
		const total = this.filteredItems.length;
		const position =
			total === 0 ? "0 / 0" : `${this.selectedIndex + 1} / ${total}`;
		// The position always sits on the right; a title, when given, on the left.
		const title = ledger.title ? `${ledger.title} · ${total}` : "";
		const headGap = columns - visibleWidth(title) - visibleWidth(position);
		const head =
			headGap >= (title ? 2 : 0)
				? `${title}${" ".repeat(headGap)}${position}`
				: truncateToWidth(title || position, columns, "");
		const lines = [this.theme.scrollInfo(head)];
		if (total === 0) {
			lines.push(
				this.theme.noMatch(
					truncateToWidth("  No matching commands", columns, ""),
				),
			);
			return lines;
		}
		const { start, end } = this.visibleRange();
		const shown = this.filteredItems.slice(start, end);
		const hintWidth = shown.reduce(
			(widest, item) => Math.max(widest, visibleWidth(item.hint ?? "")),
			0,
		);
		const markerWidth = visibleWidth(LEDGER_MARKER);
		const hintColumn = hintWidth > 0 ? hintWidth + LEDGER_HINT_GAP : 0;
		const primaryColumn = Math.max(
			1,
			Math.min(
				this.getPrimaryColumnWidth(),
				columns - markerWidth - hintColumn,
			),
		);
		for (let index = start; index < end; index++) {
			const item = this.filteredItems[index];
			if (!item) continue;
			lines.push(
				this.renderLedgerRow(item, index === this.selectedIndex, columns, {
					markerWidth,
					primaryColumn,
					hintColumn,
				}),
			);
		}
		return lines;
	}

	private renderLedgerRow(
		item: SelectItem,
		isSelected: boolean,
		columns: number,
		widths: { markerWidth: number; primaryColumn: number; hintColumn: number },
	): string {
		const { markerWidth, primaryColumn, hintColumn } = widths;
		const marker = isSelected ? LEDGER_MARKER : " ".repeat(markerWidth);
		const primary = this.truncatePrimary(
			item,
			isSelected,
			Math.max(1, primaryColumn - PRIMARY_COLUMN_GAP),
			primaryColumn,
		);
		const primaryPad = " ".repeat(
			Math.max(0, primaryColumn - visibleWidth(primary)),
		);
		const descriptionWidth = Math.max(
			0,
			columns - markerWidth - primaryColumn - hintColumn,
		);
		const description =
			item.description && descriptionWidth > MIN_DESCRIPTION_WIDTH
				? truncateToWidth(
						normalizeToSingleLine(item.description),
						descriptionWidth,
						"",
					)
				: "";
		const descriptionPad = " ".repeat(
			Math.max(0, descriptionWidth - visibleWidth(description)),
		);
		const hintText = hintColumn > 0 ? (item.hint ?? "") : "";
		const hintPad = " ".repeat(
			Math.max(0, hintColumn - visibleWidth(hintText)),
		);
		const hint = hintText
			? (this.theme.hint?.(hintText, isSelected) ?? hintText)
			: "";
		if (isSelected) {
			const strong = this.theme.selectedPrimary ?? this.theme.selectedText;
			const row =
				strong(marker) +
				strong(primary) +
				primaryPad +
				(this.theme.primary?.(description) ?? description) +
				descriptionPad +
				hintPad +
				hint;
			return truncateToWidth(this.theme.selectedRow?.(row) ?? row, columns, "");
		}
		return truncateToWidth(
			marker +
				(this.theme.primary?.(primary) ?? primary) +
				primaryPad +
				(description ? this.theme.description(description) : "") +
				descriptionPad +
				hintPad +
				hint,
			columns,
			"",
		);
	}

	private renderItem(
		item: SelectItem,
		isSelected: boolean,
		width: number,
		descriptionSingleLine: string | undefined,
		primaryColumnWidth: number,
	): string {
		const prefix = isSelected ? "→ " : "  ";
		const prefixWidth = visibleWidth(prefix);

		if (descriptionSingleLine && width > 40) {
			const effectivePrimaryColumnWidth = Math.max(
				1,
				Math.min(primaryColumnWidth, width - prefixWidth - 4),
			);
			const maxPrimaryWidth = Math.max(
				1,
				effectivePrimaryColumnWidth - PRIMARY_COLUMN_GAP,
			);
			const truncatedValue = this.truncatePrimary(
				item,
				isSelected,
				maxPrimaryWidth,
				effectivePrimaryColumnWidth,
			);
			const truncatedValueWidth = visibleWidth(truncatedValue);
			const spacing = " ".repeat(
				Math.max(1, effectivePrimaryColumnWidth - truncatedValueWidth),
			);
			const descriptionStart =
				prefixWidth + truncatedValueWidth + spacing.length;
			const remainingWidth = width - descriptionStart - 2; // -2 for safety

			if (remainingWidth > MIN_DESCRIPTION_WIDTH) {
				const truncatedDesc = truncateToWidth(
					descriptionSingleLine,
					remainingWidth,
					"",
				);
				if (isSelected) {
					return this.theme.selectedText(
						`${prefix}${truncatedValue}${spacing}${truncatedDesc}`,
					);
				}

				const descText = this.theme.description(spacing + truncatedDesc);
				return prefix + truncatedValue + descText;
			}
		}

		const maxWidth = width - prefixWidth - 2;
		const truncatedValue = this.truncatePrimary(
			item,
			isSelected,
			maxWidth,
			maxWidth,
		);
		if (isSelected) {
			return this.theme.selectedText(`${prefix}${truncatedValue}`);
		}

		return prefix + truncatedValue;
	}

	private getPrimaryColumnWidth(): number {
		const { min, max } = this.getPrimaryColumnBounds();
		const widestPrimary = this.filteredItems.reduce((widest, item) => {
			return Math.max(
				widest,
				visibleWidth(this.getDisplayValue(item)) + PRIMARY_COLUMN_GAP,
			);
		}, 0);

		return clamp(widestPrimary, min, max);
	}

	private getPrimaryColumnBounds(): { min: number; max: number } {
		const rawMin =
			this.layout.minPrimaryColumnWidth ??
			this.layout.maxPrimaryColumnWidth ??
			DEFAULT_PRIMARY_COLUMN_WIDTH;
		const rawMax =
			this.layout.maxPrimaryColumnWidth ??
			this.layout.minPrimaryColumnWidth ??
			DEFAULT_PRIMARY_COLUMN_WIDTH;

		return {
			min: Math.max(1, Math.min(rawMin, rawMax)),
			max: Math.max(1, Math.max(rawMin, rawMax)),
		};
	}

	private truncatePrimary(
		item: SelectItem,
		isSelected: boolean,
		maxWidth: number,
		columnWidth: number,
	): string {
		const displayValue = this.getDisplayValue(item);
		const truncatedValue = this.layout.truncatePrimary
			? this.layout.truncatePrimary({
					text: displayValue,
					maxWidth,
					columnWidth,
					item,
					isSelected,
				})
			: truncateToWidth(displayValue, maxWidth, "");

		return truncateToWidth(truncatedValue, maxWidth, "");
	}

	private getDisplayValue(item: SelectItem): string {
		return item.label || item.value;
	}

	private notifySelectionChange(): void {
		const selectedItem = this.filteredItems[this.selectedIndex];
		if (selectedItem && this.onSelectionChange) {
			this.onSelectionChange(selectedItem);
		}
	}

	getSelectedItem(): SelectItem | null {
		const item = this.filteredItems[this.selectedIndex];
		return item || null;
	}
}
