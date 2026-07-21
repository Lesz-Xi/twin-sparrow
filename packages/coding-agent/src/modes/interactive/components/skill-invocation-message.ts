import { Box, Markdown, type MarkdownTheme, Text } from "@twin-sparrow/tui";
import type { ParsedSkillBlock } from "../../../core/agent-session.js";
import { getMarkdownTheme, theme } from "../theme/theme.js";
import { GLYPH_SKILLS } from "./help-instrument.js";
import { keyText } from "./keybinding-hints.js";

function getExpansionToggleText(): string {
	const keys = keyText("app.tools.expand");
	return keys
		? `${keys} toggles full context`
		: "toggle expanded output to show full context";
}

/**
 * Component that renders an expanded skill block as short route context by default.
 * The full payload stays available through the shared expansion toggle.
 */
export class SkillInvocationMessageComponent extends Box {
	private readonly skillBlock: ParsedSkillBlock;
	private readonly markdownTheme: MarkdownTheme;
	private expanded = false;

	constructor(
		skillBlock: ParsedSkillBlock,
		markdownTheme: MarkdownTheme = getMarkdownTheme(),
	) {
		super(1, 1, (t) => theme.bg("customMessageBg", t));
		this.skillBlock = skillBlock;
		this.markdownTheme = markdownTheme;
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

		// Align with skill-gate craft mark (✦) — instrument, not debug tag.
		const detail = this.expanded
			? "expanded"
			: `collapsed · ${getExpansionToggleText()}`;
		const line =
			theme.fg("muted", GLYPH_SKILLS) +
			"  " +
			theme.fg("text", this.skillBlock.name) +
			"  " +
			theme.fg("dim", "·") +
			" " +
			theme.fg("muted", detail);
		this.addChild(new Text(line, 0, 0));

		if (this.expanded) {
			this.addChild(
				new Text(
					theme.fg("dim", `location: ${this.skillBlock.location}`),
					0,
					0,
				),
			);
			this.addChild(
				new Markdown(this.skillBlock.content, 0, 0, this.markdownTheme, {
					color: (text: string) => theme.fg("customMessageText", text),
				}),
			);
		}
	}
}
