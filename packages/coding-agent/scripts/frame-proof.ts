/**
 * Frame proof (plan 12): see what Chief sees before a visual change is
 * called done.
 *
 * 1. See — replay a session through the real transcript components, the real
 *    composer and footer, into a real TUI painting a headless xterm terminal.
 * 2. Click — feed real SGR mouse input to that TUI; the real click handler
 *    resolves it against the painted frame, and the next frame is painted.
 * 3. Compare — diff two frames (before and after a change); the golden
 *    frames of synthetic sessions live in test/frame-proof.test.ts.
 * 4. Real look — every frame is also written as `.ansi`; `cat` it in
 *    Aurelian to see it in Chief's own font (docs/frame-proof.md).
 *
 * Frames of real sessions hold Chief's words. They are written under
 * ~/.twin-sparrow/agent/frame-proof by default and never belong in git.
 *
 *   npx tsx scripts/frame-proof.ts see <session.jsonl> [options]
 *   npx tsx scripts/frame-proof.ts click <session.jsonl> --on "<text>" [--nth N] [options]
 *   npx tsx scripts/frame-proof.ts diff <a.txt> <b.txt>
 *   npx tsx scripts/frame-proof.ts diff --label before --label after [--out dir]
 *
 * Options: --width N (default: this terminal, else 160), --rows N (default:
 * the whole transcript), --thinking shown|hidden, --theme NAME, --focus MODE,
 * --label NAME, --out DIR, --tail N (lines printed, default 30). Display
 * settings default to Chief's settings.json.
 */

import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AgentMessage } from "@twin-sparrow/agent";
import {
	type Component,
	Container,
	setKeybindings,
	type Terminal,
	TUI,
	visibleWidth,
} from "@twin-sparrow/tui";
import xterm from "@xterm/headless";
import * as Diff from "diff";
import type { AgentSession } from "../src/core/agent-session.js";
import type { AutonomyPosture } from "../src/core/autonomy-posture.js";
import { type FocusMode, isFocusMode } from "../src/core/focus-mode-context.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import {
	buildSessionContext,
	loadEntriesFromFile,
	type SessionContext,
	type SessionEntry,
} from "../src/core/session-manager.js";
import { ContextAperture } from "../src/modes/interactive/components/context-aperture.js";
import type { ContinuitySnapshot } from "../src/modes/interactive/components/continuity-ribbon.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import { setTranscriptFocusMode } from "../src/modes/interactive/components/message-rhythm.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import {
	getEditorTheme,
	getMarkdownTheme,
	initTheme,
} from "../src/modes/interactive/theme/theme.js";

/** A headless physical terminal: the TUI writes escape sequences, xterm paints them. */
class ScreenTerminal implements Terminal {
	readonly screen: InstanceType<typeof xterm.Terminal>;
	constructor(
		public columns: number,
		public rows: number,
	) {
		this.screen = new xterm.Terminal({
			cols: columns,
			rows,
			allowProposedApi: true,
		});
	}
	start(): void {}
	stop(): void {}
	async drainInput(): Promise<void> {}
	write(data: string): void {
		this.screen.write(data);
	}
	get kittyProtocolActive(): boolean {
		return false;
	}
	moveBy(): void {}
	hideCursor(): void {}
	showCursor(): void {}
	clearLine(): void {}
	clearFromCursor(): void {}
	clearScreen(): void {}
	setTitle(): void {}
	resize(columns: number, rows: number): void {
		this.columns = columns;
		this.rows = rows;
		this.screen.resize(columns, rows);
	}
	async flush(): Promise<void> {
		await new Promise<void>((done) => setImmediate(done));
		await new Promise<void>((done) => this.screen.write("", done));
	}
	/** The rows as the terminal shows them, trailing blanks trimmed. */
	lines(): string[] {
		const buffer = this.screen.buffer.active;
		return Array.from(
			{ length: this.rows },
			(_, i) =>
				buffer.getLine(buffer.viewportY + i)?.translateToString(true) ?? "",
		);
	}
}

export interface StageOptions {
	/** Stage an actual selector in the composer's place; otherwise the real editor is painted. */
	readonly composer?: Component;
	/** The ⌃O dock (operations index or plan todo), where InteractiveMode mounts it: above the composer. */
	readonly dock?: Component;
	readonly contextAperture?: ContextAperture;
	readonly width: number;
	/** Terminal rows; by default the whole transcript fits, so every line is clickable. */
	readonly rows?: number;
	readonly theme?: string;
	readonly hideThinking?: boolean;
	readonly focusMode?: FocusMode;
	readonly posture?: AutonomyPosture;
	/** The footer's continuity state (focus item, change mark, proposal). */
	readonly continuity?: Partial<ContinuitySnapshot>;
	readonly model?: string;
	readonly thinkingLevel?: string;
}

export interface Frame {
	readonly width: number;
	/** What the terminal shows, row by row (plain text). */
	readonly rows: readonly string[];
	/** The painted content lines with their colours, as the TUI wrote them. */
	readonly ansi: string;
	/** Painted content lines wider than the terminal (each would wrap). */
	readonly overflow: readonly number[];
}

export interface Stage {
	readonly ui: TUI;
	/** Paints the current state and returns the frame. */
	paint(): Promise<Frame>;
	/**
	 * Clicks the first painted line containing `text` (its nth occurrence),
	 * at the text's first column, as a press and a release, through the TUI's
	 * real input path; returns the next frame.
	 */
	click(text: string, nth?: number): Promise<Frame>;
}

/** InteractiveMode's state for replay and clicks: the real methods, only these fields. */
type ModeStandIn = {
	renderSessionContext(
		context: SessionContext,
		options: { skipRender?: boolean },
	): void;
	setupToolRowClickHandler(): void;
	lastToolRowClickAt: number;
};

const FIT_PADDING_ROWS = 8;
const MAX_ROWS = 5000;

export async function stageMessages(
	messages: readonly AgentMessage[],
	options: StageOptions,
): Promise<Stage> {
	initTheme(options.theme ?? "dark");
	setTranscriptFocusMode(options.focusMode ?? "ship");
	const terminal = new ScreenTerminal(options.width, options.rows ?? 24);
	const ui = new TUI(terminal, true);
	const chat = new Container();
	const editor = new CustomEditor(
		ui,
		getEditorTheme(),
		new KeybindingsManager(),
	);
	editor.contextAperture =
		options.contextAperture ??
		new ContextAperture({
			cwd: () => "/tmp",
			invalidate: () => ui.requestRender(),
			shortcut: () => "F6",
			working: () => false,
			compacting: () => false,
			model: () => {},
			reasoning: () => {},
			send: () => {},
		});
	const session = {
		state: {
			model: { id: options.model ?? "test-model", reasoning: true },
			thinkingLevel: options.thinkingLevel ?? "high",
		},
		getContextUsage: () => ({ percent: 0 }),
		isStreaming: false,
		getToolDefinition: () => undefined,
		extensionRunner: undefined,
		settingsManager: {
			getShowImages: () => false,
			getCodeBlockIndent: () => 2,
		},
		sessionManager: { getCwd: () => "/tmp" },
	} as unknown as AgentSession;
	const footer = new FooterComponent(session, {} as ReadonlyFooterDataProvider);
	footer.setComposerSurface(true);
	setKeybindings(new KeybindingsManager());
	footer.setContinuity({
		pole: "none",
		posture: options.posture ?? "default",
		liveness: "idle",
		focus: options.focusMode ?? "ship",
		...options.continuity,
	});

	const mode = Object.assign(Object.create(InteractiveMode.prototype), {
		ui,
		chatContainer: chat,
		editor,
		defaultEditor: editor,
		footer,
		// session, settingsManager and sessionManager are getters over runtimeHost.
		runtimeHost: { session },
		pendingTools: new Map(),
		activeToolTraceTail: undefined,
		activeToolTraceCard: undefined,
		previousTurnToolTraceTail: undefined,
		previousTurnToolTraceCard: undefined,
		lastAssistantMessageHadVisibleContent: true,
		turnHadToolTraceCard: false,
		turnThinkingSurfaceUsed: false,
		hideThinkingBlock: options.hideThinking ?? false,
		hiddenThinkingLabel: "",
		transcriptOutlined: false,
		toolOutputViewMode: "compact",
		transcriptStateRidge: {
			record: () => {},
			recordPrompt: () => {},
			recordRoot: () => {},
		},
		suppressEmbeddedTerminalInternals: false,
		streamingMessage: undefined,
		loadingAnimation: undefined,
		pendingToolClickGesture: undefined,
		lastToolRowClickAt: 0,
		lastToolRowClickId: undefined,
		getMarkdownThemeWithSettings: () => ({
			...getMarkdownTheme(),
			codeBlockIndent: 2,
		}),
		syncOperationRail: () => {},
		updateEditorBorderColor: () => {},
		getRegisteredToolDefinition: () => undefined,
	}) as ModeStandIn;

	mode.renderSessionContext({ messages: [...messages] } as SessionContext, {
		skipRender: true,
	});
	ui.addChild(chat);
	if (options.dock) ui.addChild(options.dock, { fullWidth: true });
	ui.addChild(options.composer ?? editor);
	ui.addChild(footer);
	ui.setFocus(options.composer ?? editor);
	mode.setupToolRowClickHandler();

	// Unless rows are fixed, the terminal grows to the whole transcript before
	// each paint, so every line stays on screen (clickable) and a diff after a
	// click shows only what the click changed.
	const fitRows = () => {
		if (options.rows !== undefined) return;
		const fit = Math.min(
			MAX_ROWS,
			chat.render(options.width).length +
				FIT_PADDING_ROWS +
				(options.dock?.render(options.width).length ?? 0) +
				(options.composer?.render(options.width).length ?? 0),
		);
		if (fit > terminal.rows) terminal.resize(options.width, fit);
	};
	terminal.resize(options.width, options.rows ?? 24);
	fitRows();

	const paint = async (): Promise<Frame> => {
		fitRows();
		ui.requestRender(true);
		await terminal.flush();
		const painted = ui.getPaintedContentFrame();
		const content = painted?.lines ?? [];
		const overflow = content.flatMap((line, index) =>
			visibleWidth(line) > options.width ? [index] : [],
		);
		return {
			width: options.width,
			rows: terminal.lines().map((row) => row.trimEnd()),
			ansi: `${content.join("\x1b[0m\n")}\x1b[0m\n`,
			overflow,
		};
	};

	const click = async (text: string, nth = 1): Promise<Frame> => {
		const painted = ui.getPaintedContentFrame();
		const lines = painted?.lines ?? [];
		let seen = 0;
		let line = -1;
		for (let i = 0; i < lines.length; i++) {
			if (stripAnsiForHitTest(lines[i] ?? "").includes(text)) {
				seen += 1;
				if (seen === nth) {
					line = i;
					break;
				}
			}
		}
		if (line < 0)
			throw new Error(`no painted line contains ${JSON.stringify(text)}`);
		const top = ui.getViewportMetrics().top;
		const row = line - top + 1;
		if (row < 1 || row > terminal.rows) {
			throw new Error(`line ${line} is outside the viewport; pass more --rows`);
		}
		const col = stripAnsiForHitTest(lines[line] ?? "").indexOf(text) + 1;
		// A person's second click comes later than the handler's double-click guard.
		mode.lastToolRowClickAt = 0;
		const input = ui as unknown as { handleInput(data: string): void };
		input.handleInput(`\x1b[<0;${col};${row}M`);
		input.handleInput(`\x1b[<0;${col};${row}m`);
		return paint();
	};

	return { ui, paint, click };
}

/** A session file's resolved messages, read without opening it for writing. */
export function loadSessionMessages(path: string): AgentMessage[] {
	const entries = loadEntriesFromFile(path).filter(
		(entry): entry is SessionEntry => entry.type !== "session",
	);
	return buildSessionContext(entries).messages;
}

/** A unified diff of two plain frames; empty when they are the same. */
export function diffFrames(
	before: string,
	after: string,
	labels: readonly [string, string] = ["before", "after"],
): string {
	if (before === after) return "";
	return Diff.createTwoFilesPatch(labels[0], labels[1], before, after, "", "", {
		context: 2,
	});
}

export function frameText(frame: Frame): string {
	return `${frame.rows.join("\n").trimEnd()}\n`;
}

// --- command line -----------------------------------------------------------

interface ChiefDisplay {
	theme?: string;
	hideThinking?: boolean;
	focusMode?: FocusMode;
}

function readChiefDisplay(): ChiefDisplay {
	try {
		const raw = JSON.parse(
			readFileSync(
				join(homedir(), ".twin-sparrow/agent/settings.json"),
				"utf8",
			),
		) as Record<string, unknown>;
		const display: ChiefDisplay = {};
		if (typeof raw.theme === "string") display.theme = raw.theme;
		if (typeof raw.hideThinkingBlock === "boolean")
			display.hideThinking = raw.hideThinkingBlock;
		if (isFocusMode(raw.focusMode)) display.focusMode = raw.focusMode;
		return display;
	} catch {
		return {};
	}
}

function parseArgs(argv: readonly string[]): {
	positional: string[];
	flags: Map<string, string[]>;
} {
	const positional: string[] = [];
	const flags = new Map<string, string[]>();
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] ?? "";
		if (arg.startsWith("--")) {
			const value = argv[i + 1] ?? "";
			flags.set(arg.slice(2), [...(flags.get(arg.slice(2)) ?? []), value]);
			i += 1;
		} else positional.push(arg);
	}
	return { positional, flags };
}

function defaultOutDir(sessionPath: string): string {
	const id = basename(sessionPath, ".jsonl").slice(-12);
	return join(homedir(), ".twin-sparrow/agent/frame-proof", id);
}

function writeFrame(dir: string, name: string, frame: Frame): string {
	mkdirSync(dir, { recursive: true });
	const base = join(dir, name);
	writeFileSync(`${base}.txt`, frameText(frame));
	writeFileSync(`${base}.ansi`, frame.ansi);
	return base;
}

function printTail(frame: Frame, tail: number): void {
	const rows = frame.rows.slice();
	while (rows.length > 0 && rows.at(-1) === "") rows.pop();
	for (const row of rows.slice(-tail)) console.log(`  │ ${row}`);
}

async function main(argv: readonly string[]): Promise<number> {
	const { positional, flags } = parseArgs(argv);
	const one = (key: string) => flags.get(key)?.at(-1);
	const [command, target, other] = positional;

	if (command === "diff") {
		const labels = flags.get("label") ?? [];
		if (labels.length === 2) {
			const dir = resolve(one("out") ?? ".");
			const pairs = readdirSync(dir)
				.filter((f) => f.startsWith(`${labels[0]}-`) && f.endsWith(".txt"))
				.map(
					(f) => [f, `${labels[1]}${f.slice(labels[0]?.length ?? 0)}`] as const,
				)
				.filter(([, b]) => existsSync(join(dir, b)));
			let changed = 0;
			for (const [a, b] of pairs) {
				const patch = diffFrames(
					readFileSync(join(dir, a), "utf8"),
					readFileSync(join(dir, b), "utf8"),
					[a, b],
				);
				if (patch) {
					changed += 1;
					console.log(patch);
				}
			}
			console.log(`${pairs.length} frame pairs, ${changed} changed.`);
			return 0;
		}
		if (!target || !other)
			throw new Error("diff needs two frame files, or --label a --label b");
		const patch = diffFrames(
			readFileSync(target, "utf8"),
			readFileSync(other, "utf8"),
			[target, other],
		);
		console.log(patch || "The frames are the same.");
		return 0;
	}

	if ((command !== "see" && command !== "click") || !target) {
		console.error(
			"usage: frame-proof see|click <session.jsonl> [options] | diff <a> <b>",
		);
		return 2;
	}
	const chief = readChiefDisplay();
	const width = Number(one("width") ?? process.stdout.columns ?? 160) || 160;
	const thinking = one("thinking");
	const focus = one("focus");
	const messages = loadSessionMessages(target);
	const lastModel = [...messages]
		.reverse()
		.find((m) => m.role === "assistant" && "model" in m && m.model);
	const stage = await stageMessages(messages, {
		width,
		...(lastModel && "model" in lastModel
			? { model: String(lastModel.model) }
			: {}),
		...(one("rows") ? { rows: Number(one("rows")) } : {}),
		...((one("theme") ?? chief.theme)
			? { theme: one("theme") ?? chief.theme }
			: {}),
		hideThinking: thinking
			? thinking === "hidden"
			: (chief.hideThinking ?? false),
		focusMode: isFocusMode(focus) ? focus : (chief.focusMode ?? "ship"),
	});
	const outDir = resolve(one("out") ?? defaultOutDir(target));
	const label = one("label") ?? "frame";
	const tail = Number(one("tail") ?? 30) || 30;
	const before = await stage.paint();
	const name = `${label}-w${width}`;
	const written = writeFrame(outDir, name, before);
	console.log(
		`${written}.txt  (${before.rows.length} rows; ${before.overflow.length} lines wider than ${width})`,
	);
	if (command === "see") {
		printTail(before, tail);
		return before.overflow.length > 0 ? 1 : 0;
	}
	const on = one("on");
	if (!on) throw new Error('click needs --on "<text on the line>"');
	const after = await stage.click(on, Number(one("nth") ?? 1) || 1);
	const clicked = writeFrame(outDir, `${name}-after-click`, after);
	console.log(`${clicked}.txt`);
	console.log(
		diffFrames(frameText(before), frameText(after), [
			"before click",
			"after click",
		]) || "The click changed nothing.",
	);
	return 0;
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	main(process.argv.slice(2))
		.then((code) => process.exit(code))
		.catch((error: unknown) => {
			console.error(error instanceof Error ? error.message : error);
			process.exit(2);
		});
}
