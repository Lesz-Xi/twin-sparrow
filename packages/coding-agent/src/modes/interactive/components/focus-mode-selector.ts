import {
	Container,
	type SelectItem,
	SelectList,
	type SelectListLayoutOptions,
} from "@twin-sparrow/tui";
import type { FocusSelection } from "../../../core/focus-mode-context.js";
import { getSelectListTheme } from "../theme/theme.js";
import { DynamicBorder } from "./dynamic-border.js";

const FOCUS_SELECT_LIST_LAYOUT: SelectListLayoutOptions = {
	minPrimaryColumnWidth: 10,
	maxPrimaryColumnWidth: 16,
};

/**
 * The focus-mode picker the footer's focus item opens: each mode with its
 * description, the current one selected. Enter chooses, Esc keeps the mode.
 */
export class FocusModeSelectorComponent extends Container {
	private selectList: SelectList;

	constructor(
		currentMode: FocusSelection,
		modes: readonly {
			readonly mode: FocusSelection;
			readonly description: string;
		}[],
		onSelect: (mode: FocusSelection) => void,
		onCancel: () => void,
	) {
		super();
		const items: SelectItem[] = modes.map(({ mode, description }) => ({
			value: mode,
			label: mode,
			description,
		}));
		this.addChild(new DynamicBorder());
		this.selectList = new SelectList(
			items,
			items.length,
			getSelectListTheme(),
			FOCUS_SELECT_LIST_LAYOUT,
		);
		const current = items.findIndex((item) => item.value === currentMode);
		if (current !== -1) this.selectList.setSelectedIndex(current);
		this.selectList.onSelect = (item) => onSelect(item.value as FocusSelection);
		this.selectList.onCancel = onCancel;
		this.addChild(this.selectList);
		this.addChild(new DynamicBorder());
	}

	getSelectList(): SelectList {
		return this.selectList;
	}
}
