import { Editor, type EditorTheme, type TUI } from "@twin-sparrow/tui";
import { describe, expect, it } from "vitest";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";

describe("Editor slash command cursor positioning", () => {
	it("keeps cursor marker at the end of colored input text", () => {
		const theme: EditorTheme = {
			borderColor: (str) => str,
			selectList: {
				selectedPrefix: (str) => str,
				selectedText: (str) => str,
				description: (str) => str,
				scrollInfo: (str) => str,
				noMatch: (str) => str,
			},
			inputTextColor: (str) => `\x1b[37m${str}\x1b[0m`,
			slashCommandColor: (str) => `\x1b[36m${str}\x1b[0m`,
		};

		const tui = {
			terminal: { rows: 24, columns: 80 },
			requestRender: () => {},
		} as unknown as TUI;

		const editor = new Editor(tui, theme);
		const renderInputText = Reflect.get(
			Editor.prototype,
			"renderInputText",
		) as (
			this: Editor,
			text: string,
			cursorPos: number | undefined,
			marker: string,
			allowSlashCommandColor: boolean,
		) => string;

		const text = "/represent Chief, I want you t";
		const rendered = renderInputText.call(
			editor,
			text,
			text.length,
			"<CURSOR>",
			true,
		);

		// The marker must sit after the visible text, not inside escape sequences.
		expect(rendered.endsWith("\x1b[0m<CURSOR>")).toBe(true);
	});

	it("keeps cursor marker at the correct position inside colored input text", () => {
		const theme: EditorTheme = {
			borderColor: (str) => str,
			selectList: {
				selectedPrefix: (str) => str,
				selectedText: (str) => str,
				description: (str) => str,
				scrollInfo: (str) => str,
				noMatch: (str) => str,
			},
			inputTextColor: (str) => `\x1b[37m${str}\x1b[0m`,
			slashCommandColor: (str) => `\x1b[36m${str}\x1b[0m`,
		};

		const tui = {
			terminal: { rows: 24, columns: 80 },
			requestRender: () => {},
		} as unknown as TUI;

		const editor = new Editor(tui, theme);
		const renderInputText = Reflect.get(
			Editor.prototype,
			"renderInputText",
		) as (
			this: Editor,
			text: string,
			cursorPos: number | undefined,
			marker: string,
			allowSlashCommandColor: boolean,
		) => string;

		const text = "/represent Chief, I want you t";
		// Cursor between "want" and " you".
		const cursorPos = text.indexOf(" you");
		const rendered = renderInputText.call(
			editor,
			text,
			cursorPos,
			"<CURSOR>",
			true,
		);

		// The colored input text should be split around the cursor, with the
		// marker placed in the visible gap rather than inside escape sequences.
		const stripped = stripAnsiForHitTest(rendered);
		expect(stripped).toBe("/represent Chief, I want<CURSOR> you t");
	});

	it("colors slash commands on every logical line, not only the first", () => {
		const theme: EditorTheme = {
			borderColor: (str) => str,
			selectList: {
				selectedPrefix: (str) => str,
				selectedText: (str) => str,
				description: (str) => str,
				scrollInfo: (str) => str,
				noMatch: (str) => str,
			},
			inputTextColor: (str) => `\x1b[37m${str}\x1b[0m`,
			slashCommandColor: (str) => `\x1b[36m${str}\x1b[0m`,
		};

		const tui = {
			terminal: { rows: 24, columns: 80 },
			requestRender: () => {},
		} as unknown as TUI;

		const editor = new Editor(tui, theme);
		editor.setText("/represent first line\n/think-different second line");
		const rendered = editor.render(80).join("\n");

		expect(rendered).toContain("\x1b[36m/represent\x1b[0m");
		expect(rendered).toContain("\x1b[36m/think-different\x1b[0m");
	});

	it("recognizes slash-command context after whitespace anywhere in a line", () => {
		const theme: EditorTheme = {
			borderColor: (str) => str,
			selectList: {
				selectedPrefix: (str) => str,
				selectedText: (str) => str,
				description: (str) => str,
				scrollInfo: (str) => str,
				noMatch: (str) => str,
			},
		};

		const tui = {
			terminal: { rows: 24, columns: 80 },
			requestRender: () => {},
		} as unknown as TUI;

		const editor = new Editor(tui, theme);
		const isInSlashCommandContext = Reflect.get(
			Editor.prototype,
			"isInSlashCommandContext",
		) as (this: Editor, textBeforeCursor: string) => boolean;

		expect(isInSlashCommandContext.call(editor, "/thin")).toBe(true);
		expect(isInSlashCommandContext.call(editor, "hello /thin")).toBe(true);
		expect(isInSlashCommandContext.call(editor, "hello /")).toBe(true);
		expect(isInSlashCommandContext.call(editor, "hello")).toBe(false);
		expect(isInSlashCommandContext.call(editor, "hello /thin ")).toBe(false);
	});
});
