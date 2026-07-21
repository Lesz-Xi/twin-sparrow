/**
 * Generic selector component for extensions.
 * Displays a list of string options with keyboard navigation.
 */

import {
	Container,
	getKeybindings,
	Spacer,
	Text,
	type TUI,
} from "@twin-sparrow/tui";
import { theme } from "../theme/theme.js";
import { CountdownTimer } from "./countdown-timer.js";

const APPROVE_OPTIONS = new Set(["yes", "allow"]);
const DENY_OPTIONS = new Set(["no", "deny"]);

type ExtensionOptionRole = "allow" | "deny" | "normal";

interface RenderableExtensionOption {
	readonly label: string;
	readonly role: ExtensionOptionRole;
}

export interface ExtensionSelectorOptions {
	tui?: TUI;
	timeout?: number;
}

function normalizeOption(option: string): string {
	return option.trim().toLowerCase();
}

function isPermissionOptionPair(options: readonly string[]): boolean {
	if (options.length !== 2) {
		return false;
	}

	const [first, second] = options.map(normalizeOption);
	return (
		first !== undefined &&
		second !== undefined &&
		APPROVE_OPTIONS.has(first) &&
		DENY_OPTIONS.has(second)
	);
}

function renderableOption(
	option: string,
	usePermissionLabels: boolean,
): RenderableExtensionOption {
	const normalized = normalizeOption(option);
	if (APPROVE_OPTIONS.has(normalized)) {
		return { label: usePermissionLabels ? "Allow" : option, role: "allow" };
	}
	if (DENY_OPTIONS.has(normalized)) {
		return { label: usePermissionLabels ? "Deny" : option, role: "deny" };
	}
	return { label: option, role: "normal" };
}

export class ExtensionSelectorComponent extends Container {
	private options: string[];
	private selectedIndex = 0;
	private listContainer: Container;
	private onSelectCallback: (option: string) => void;
	private onCancelCallback: () => void;
	private titleText: Text;
	private baseTitle: string;
	private countdown: CountdownTimer | undefined;
	private usePermissionLabels: boolean;

	constructor(
		title: string,
		options: string[],
		onSelect: (option: string) => void,
		onCancel: () => void,
		opts?: ExtensionSelectorOptions,
	) {
		super();

		this.options = options;
		this.onSelectCallback = onSelect;
		this.onCancelCallback = onCancel;
		this.baseTitle = title;
		this.usePermissionLabels = isPermissionOptionPair(options);

		this.addChild(new Spacer(1));

		const panel = new Container();
		this.addChild(panel);

		this.titleText = new Text(theme.fg("text", title), 2, 0);
		panel.addChild(this.titleText);
		panel.addChild(new Spacer(1));

		if (opts?.timeout && opts.timeout > 0 && opts.tui) {
			this.countdown = new CountdownTimer(
				opts.timeout,
				opts.tui,
				(s) =>
					this.titleText.setText(theme.fg("text", `${this.baseTitle} (${s}s)`)),
				() => this.onCancelCallback(),
			);
		}

		this.listContainer = new Container();
		panel.addChild(this.listContainer);

		this.addChild(new Spacer(1));

		this.updateList();
	}

	private updateList(): void {
		this.listContainer.clear();
		for (let i = 0; i < this.options.length; i++) {
			const option = this.options[i];
			if (option === undefined) {
				continue;
			}

			const isSelected = i === this.selectedIndex;
			const renderable = renderableOption(option, this.usePermissionLabels);
			const prefix = isSelected ? theme.fg("text", "▸ ") : "  ";
			const label = this.styleOptionLabel(renderable, isSelected);
			this.listContainer.addChild(new Text(prefix + label, 2, 0));
		}
	}

	private styleOptionLabel(
		option: RenderableExtensionOption,
		isSelected: boolean,
	): string {
		const color = option.role === "deny" && !isSelected ? "muted" : "text";
		const text = theme.fg(color, option.label);
		return isSelected ? theme.bold(text) : text;
	}

	handleInput(keyData: string): void {
		const kb = getKeybindings();
		if (kb.matches(keyData, "tui.select.up") || keyData === "k") {
			this.selectedIndex = Math.max(0, this.selectedIndex - 1);
			this.updateList();
		} else if (kb.matches(keyData, "tui.select.down") || keyData === "j") {
			this.selectedIndex = Math.min(
				this.options.length - 1,
				this.selectedIndex + 1,
			);
			this.updateList();
		} else if (kb.matches(keyData, "tui.select.confirm") || keyData === "\n") {
			const selected = this.options[this.selectedIndex];
			if (selected) this.onSelectCallback(selected);
		} else if (kb.matches(keyData, "tui.select.cancel")) {
			this.onCancelCallback();
		}
	}

	dispose(): void {
		this.countdown?.dispose();
	}
}
