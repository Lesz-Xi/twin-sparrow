import { fuzzyFilter } from "../fuzzy.js";
import { getKeybindings } from "../keybindings.js";
import type { Component } from "../tui.js";
import { truncateToWidth, visibleWidth, wrapTextWithAnsi } from "../utils.js";
import { Input } from "./input.js";

/**
 * How a calibration list draws a value: a switch (`■ on` / `□ off`), a level
 * on an ordered scale (`▮▮▮▯ high`), or a choice between named values
 * (`‹ value ›`). Without one the value is printed as it is.
 */
export type SettingDisplay =
	| { kind: "switch" }
	| { kind: "level"; scale: readonly string[] }
	| { kind: "choice" };

export interface SettingItem {
	/** Unique identifier for this setting */
	id: string;
	/** Calibration lists: the group heading this setting sits under. */
	section?: string;
	/** Calibration lists: how the value is drawn. */
	display?: SettingDisplay;
	/** Display label (left side) */
	label: string;
	/** Optional description shown when selected */
	description?: string;
	/** Current value to display (right side) */
	currentValue: string;
	/** If provided, Enter/Space cycles through these values */
	values?: string[];
	/** If provided, Enter opens this submenu. Receives current value and done callback. */
	submenu?: (
		currentValue: string,
		done: (selectedValue?: string) => void,
	) => Component;
}

export interface SettingsListTheme {
	label: (text: string, selected: boolean) => string;
	value: (text: string, selected: boolean) => string;
	description: (text: string) => string;
	cursor: string;
	hint: (text: string) => string;
	/** Calibration lists: paints the whole selected row. */
	selectedRow?: (text: string) => string;
	/** Calibration lists: the selected row's label. */
	selectedLabel?: (text: string) => string;
	/** Calibration lists: a section heading. */
	section?: (text: string) => string;
	/** Calibration lists: the title row. */
	title?: (text: string) => string;
}

export interface SettingsListOptions {
	enableSearch?: boolean;
	/**
	 * Opt-in calibration grammar: a title row with the keys, settings grouped
	 * under their section, a selected row painted edge to edge, and values
	 * drawn by their `display` (switch, level or choice).
	 */
	calibration?: { title: string };
}

const CALIBRATION_MARKER = "▸ ";

export class SettingsList implements Component {
	private items: SettingItem[];
	private filteredItems: SettingItem[];
	private theme: SettingsListTheme;
	private selectedIndex = 0;
	private maxVisible: number;
	private onChange: (id: string, newValue: string) => void;
	private onCancel: () => void;
	private searchInput?: Input;
	private searchEnabled: boolean;
	private calibration?: { title: string };

	// Submenu state
	private submenuComponent: Component | null = null;
	private submenuItemIndex: number | null = null;

	/** Up/down rewrites the visible window — TUI must force-clear, not soft-diff. */
	readonly requiresStructuralRender = true;

	constructor(
		items: SettingItem[],
		maxVisible: number,
		theme: SettingsListTheme,
		onChange: (id: string, newValue: string) => void,
		onCancel: () => void,
		options: SettingsListOptions = {},
	) {
		this.items = items;
		this.filteredItems = items;
		this.maxVisible = maxVisible;
		this.theme = theme;
		this.onChange = onChange;
		this.onCancel = onCancel;
		this.searchEnabled = options.enableSearch ?? false;
		this.calibration = options.calibration;
		if (this.searchEnabled) {
			this.searchInput = new Input();
		}
	}

	/** Update an item's currentValue */
	updateValue(id: string, newValue: string): void {
		const item = this.items.find((i) => i.id === id);
		if (item) {
			item.currentValue = newValue;
		}
	}

	invalidate(): void {
		this.submenuComponent?.invalidate?.();
	}

	render(width: number): string[] {
		// If submenu is active, render it instead
		if (this.submenuComponent) {
			return this.submenuComponent.render(width);
		}

		return this.renderMainList(width);
	}

	private renderMainList(width: number): string[] {
		if (this.calibration)
			return this.renderCalibration(width, this.calibration);
		const lines: string[] = [];

		if (this.searchEnabled && this.searchInput) {
			lines.push(...this.searchInput.render(width));
			lines.push("");
		}

		if (this.items.length === 0) {
			lines.push(this.theme.hint("  No settings available"));
			if (this.searchEnabled) {
				this.addHintLine(lines, width);
			}
			return lines;
		}

		const displayItems = this.searchEnabled ? this.filteredItems : this.items;
		if (displayItems.length === 0) {
			lines.push(
				truncateToWidth(this.theme.hint("  No matching settings"), width),
			);
			this.addHintLine(lines, width);
			return lines;
		}

		// Calculate visible range with scrolling
		const startIndex = Math.max(
			0,
			Math.min(
				this.selectedIndex - Math.floor(this.maxVisible / 2),
				displayItems.length - this.maxVisible,
			),
		);
		const endIndex = Math.min(
			startIndex + this.maxVisible,
			displayItems.length,
		);

		// Calculate max label width for alignment
		const maxLabelWidth = Math.min(
			30,
			Math.max(...this.items.map((item) => visibleWidth(item.label))),
		);

		// Render visible items
		for (let i = startIndex; i < endIndex; i++) {
			const item = displayItems[i];
			if (!item) continue;

			const isSelected = i === this.selectedIndex;
			const prefix = isSelected ? this.theme.cursor : " ";
			const prefixWidth = visibleWidth(prefix);

			// Pad label to align values
			const labelPadded =
				item.label +
				" ".repeat(Math.max(0, maxLabelWidth - visibleWidth(item.label)));
			const labelText = this.theme.label(labelPadded, isSelected);

			// Calculate space for value
			const separator = "  ";
			const usedWidth = prefixWidth + maxLabelWidth + visibleWidth(separator);
			const valueMaxWidth = width - usedWidth - 2;

			const valueText = this.theme.value(
				truncateToWidth(item.currentValue, valueMaxWidth, ""),
				isSelected,
			);

			lines.push(
				truncateToWidth(prefix + labelText + separator + valueText, width),
			);
		}

		// Add scroll indicator if needed
		if (startIndex > 0 || endIndex < displayItems.length) {
			const scrollText = `  (${this.selectedIndex + 1}/${displayItems.length})`;
			lines.push(this.theme.hint(truncateToWidth(scrollText, width - 2, "")));
		}

		// Add description for selected item
		const selectedItem = displayItems[this.selectedIndex];
		if (selectedItem?.description) {
			lines.push("");
			const wrappedDesc = wrapTextWithAnsi(selectedItem.description, width - 4);
			for (const line of wrappedDesc) {
				lines.push(this.theme.description(`  ${line}`));
			}
		}

		// Add hint
		this.addHintLine(lines, width);

		return lines;
	}

	private visibleRange(total: number): { start: number; end: number } {
		const start = Math.max(
			0,
			Math.min(
				this.selectedIndex - Math.floor(this.maxVisible / 2),
				total - this.maxVisible,
			),
		);
		return { start, end: Math.min(start + this.maxVisible, total) };
	}

	private renderCalibration(
		width: number,
		calibration: { title: string },
	): string[] {
		const columns = Math.max(1, Math.floor(width));
		const clip = (line: string) => truncateToWidth(line, columns, "");
		const title = this.theme.title?.(calibration.title) ?? calibration.title;
		const keys = this.theme.hint(
			this.searchEnabled ? "type to search · ↵ change · esc" : "↵ change · esc",
		);
		const gap = columns - visibleWidth(title) - visibleWidth(keys);
		const lines = [
			clip(gap >= 2 ? `${title}${" ".repeat(gap)}${keys}` : title),
		];
		const query = this.searchInput?.getValue() ?? "";
		if (this.searchEnabled && this.searchInput && query) {
			lines.push(...this.searchInput.render(columns).map(clip));
		}
		const displayItems = this.searchEnabled ? this.filteredItems : this.items;
		if (displayItems.length === 0) {
			lines.push(
				clip(
					this.theme.hint(
						this.items.length === 0
							? "  No settings available"
							: "  No matching settings",
					),
				),
			);
			return lines;
		}
		const { start, end } = this.visibleRange(displayItems.length);
		const markerWidth = visibleWidth(CALIBRATION_MARKER);
		const labelColumn = Math.min(
			30,
			Math.max(...this.items.map((item) => visibleWidth(item.label))),
		);
		let section: string | undefined;
		for (let index = start; index < end; index++) {
			const item = displayItems[index];
			if (!item) continue;
			if (item.section && item.section !== section) {
				if (section !== undefined) lines.push("");
				const heading = this.theme.section?.(item.section) ?? item.section;
				lines.push(clip(`${" ".repeat(markerWidth)}${heading}`));
			}
			section = item.section;
			lines.push(
				this.renderCalibrationRow(
					item,
					index === this.selectedIndex,
					columns,
					markerWidth,
					labelColumn,
				),
			);
		}
		if (start > 0 || end < displayItems.length) {
			lines.push(
				clip(
					this.theme.hint(
						`  ${this.selectedIndex + 1} / ${displayItems.length}`,
					),
				),
			);
		}
		const selectedItem = displayItems[this.selectedIndex];
		if (selectedItem?.description) {
			lines.push("");
			for (const line of wrapTextWithAnsi(
				selectedItem.description,
				Math.max(1, columns - markerWidth),
			)) {
				lines.push(
					clip(`${" ".repeat(markerWidth)}${this.theme.description(line)}`),
				);
			}
		}
		return lines;
	}

	private renderCalibrationRow(
		item: SettingItem,
		isSelected: boolean,
		columns: number,
		markerWidth: number,
		labelColumn: number,
	): string {
		const marker = isSelected ? CALIBRATION_MARKER : " ".repeat(markerWidth);
		const label = truncateToWidth(item.label, labelColumn, "…");
		const labelPad = " ".repeat(Math.max(0, labelColumn - visibleWidth(label)));
		const styledLabel = isSelected
			? (this.theme.selectedLabel?.(label) ?? this.theme.label(label, true))
			: this.theme.label(label, false);
		const valueWidth = Math.max(0, columns - markerWidth - labelColumn - 2);
		const value = this.formatCalibrationValue(item, valueWidth);
		const row = `${isSelected ? (this.theme.selectedLabel?.(marker) ?? marker) : marker}${styledLabel}${labelPad}  ${value}`;
		const fill = " ".repeat(Math.max(0, columns - visibleWidth(row)));
		if (!isSelected) return truncateToWidth(row, columns, "");
		return truncateToWidth(
			this.theme.selectedRow?.(row + fill) ?? row,
			columns,
			"",
		);
	}

	/** Draws a value by its display; strong parts in label ink, the rest quiet. */
	private formatCalibrationValue(item: SettingItem, width: number): string {
		const strong = (text: string) => this.theme.label(text, false);
		const quiet = (text: string) => this.theme.hint(text);
		const plain = () =>
			this.theme.value(truncateToWidth(item.currentValue, width, ""), false);
		const display = item.display;
		if (!display) return plain();
		if (display.kind === "switch") {
			return item.currentValue === "true" ? strong("■ on") : quiet("□ off");
		}
		if (display.kind === "choice") {
			const inner = Math.max(1, width - 4);
			return `${quiet("‹ ")}${strong(truncateToWidth(item.currentValue, inner, "…"))}${quiet(" ›")}`;
		}
		const position = display.scale.indexOf(item.currentValue);
		const steps = display.scale.length - 1;
		if (position < 0 || steps < 1 || width < steps + 2) return plain();
		return `${strong("▮".repeat(position))}${quiet("▮".repeat(steps - position))} ${strong(truncateToWidth(item.currentValue, width - steps - 1, "…"))}`;
	}

	handleInput(data: string): void {
		// If submenu is active, delegate all input to it
		// The submenu's onCancel (triggered by escape) will call done() which closes it
		if (this.submenuComponent) {
			this.submenuComponent.handleInput?.(data);
			return;
		}

		// Main list input handling
		const kb = getKeybindings();
		const displayItems = this.searchEnabled ? this.filteredItems : this.items;
		if (kb.matches(data, "tui.select.up")) {
			if (displayItems.length === 0) return;
			this.selectedIndex =
				this.selectedIndex === 0
					? displayItems.length - 1
					: this.selectedIndex - 1;
		} else if (kb.matches(data, "tui.select.down")) {
			if (displayItems.length === 0) return;
			this.selectedIndex =
				this.selectedIndex === displayItems.length - 1
					? 0
					: this.selectedIndex + 1;
		} else if (kb.matches(data, "tui.select.confirm") || data === " ") {
			this.activateItem();
		} else if (kb.matches(data, "tui.select.cancel")) {
			this.onCancel();
		} else if (this.searchEnabled && this.searchInput) {
			const sanitized = data.replace(/ /g, "");
			if (!sanitized) {
				return;
			}
			this.searchInput.handleInput(sanitized);
			this.applyFilter(this.searchInput.getValue());
		}
	}

	private activateItem(): void {
		const item = this.searchEnabled
			? this.filteredItems[this.selectedIndex]
			: this.items[this.selectedIndex];
		if (!item) return;

		if (item.submenu) {
			// Open submenu, passing current value so it can pre-select correctly
			this.submenuItemIndex = this.selectedIndex;
			this.submenuComponent = item.submenu(
				item.currentValue,
				(selectedValue?: string) => {
					if (selectedValue !== undefined) {
						item.currentValue = selectedValue;
						this.onChange(item.id, selectedValue);
					}
					this.closeSubmenu();
				},
			);
		} else if (item.values && item.values.length > 0) {
			// Cycle through values
			const currentIndex = item.values.indexOf(item.currentValue);
			const nextIndex = (currentIndex + 1) % item.values.length;
			const newValue = item.values[nextIndex];
			item.currentValue = newValue;
			this.onChange(item.id, newValue);
		}
	}

	private closeSubmenu(): void {
		this.submenuComponent = null;
		// Restore selection to the item that opened the submenu
		if (this.submenuItemIndex !== null) {
			this.selectedIndex = this.submenuItemIndex;
			this.submenuItemIndex = null;
		}
	}

	private applyFilter(query: string): void {
		this.filteredItems = fuzzyFilter(this.items, query, (item) => item.label);
		this.selectedIndex = 0;
	}

	private addHintLine(lines: string[], width: number): void {
		lines.push("");
		lines.push(
			truncateToWidth(
				this.theme.hint(
					this.searchEnabled
						? "  Type to search · Enter/Space to change · Esc to cancel"
						: "  Enter/Space to change · Esc to cancel",
				),
				width,
			),
		);
	}
}
