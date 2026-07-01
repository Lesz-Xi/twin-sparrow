import type { Component, TUI } from "../tui.js";
import { type SelectItem, SelectList } from "./select-list.js";

export type SliceType = "command" | "prompt";

export interface Slice {
	id: string;
	label: string;
	command: string;
	type?: SliceType;
	timestamp: number;
}

export class SliceInspector implements Component {
	private list: SelectList;
	private slices: Slice[] = [];
	public getContext?: () => Record<string, string>;

	constructor(
		private tui: TUI,
		private onFork: (command: string) => void,
	) {
		this.list = new SelectList([], 10, {
			selectedPrefix: (t) => `→ ${t}`,
			selectedText: (t) => `\x1b[1;36m${t}\x1b[0m`, // Cyan bold
			description: (t) => `\x1b[90m${t}\x1b[0m`, // Gray
			scrollInfo: (t) => `\x1b[90m${t}\x1b[0m`, // Gray
			noMatch: (t) => `\x1b[31m${t}\x1b[0m`, // Red
		});

		this.list.onSelect = (item: SelectItem) => {
			const slice = this.slices.find((s) => s.id === item.value);
			if (slice) {
				const resolved = this.resolve(slice.command);
				this.onFork(resolved);
			}
		};
	}

	private resolve(command: string): string {
		if (!this.getContext) return command;
		const context = this.getContext();
		return command.replace(/\${(\w+)}/g, (match, key) => {
			return context[key] ?? match;
		});
	}

	addSlice(slice: Slice) {
		this.slices.unshift(slice); // Newest on top
		if (this.slices.length > 20) this.slices.pop();
		this.updateItems();
	}

	private updateItems() {
		this.list.setItems(
			this.slices.map((s) => {
				const prefix = s.type === "prompt" ? "[P] " : "";
				return {
					value: s.id,
					label: prefix + s.label,
					description: s.command,
				};
			}),
		);
	}

	render(width: number): string[] {
		return this.list.render(width);
	}

	handleInput(data: string): void {
		this.list.handleInput(data);
	}

	invalidate(): void {
		this.list.invalidate();
	}
}
