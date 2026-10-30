import { writeFileSync } from "node:fs";
import {
	chmod,
	mkdir,
	mkdtemp,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
	CURSOR_MARKER,
	setKeybindings,
	type TUI,
	visibleWidth,
} from "@twin-sparrow/tui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentSession } from "../src/core/agent-session.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { bandInset } from "../src/modes/interactive/components/composer-card.js";
import {
	ContextAperture,
	type ContextApertureOptions,
} from "../src/modes/interactive/components/context-aperture.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import {
	APERTURE_LIMITS,
	type ApertureFile,
	admitApertureFiles,
	previewAperturePath,
} from "../src/modes/interactive/context-aperture-files.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import {
	getEditorTheme,
	initTheme,
} from "../src/modes/interactive/theme/theme.js";

let root: string;
beforeEach(async () => {
	root = await mkdtemp(path.join(os.tmpdir(), "aperture-"));
	await writeFile(path.join(root, "a.txt"), "A measured observation.\n");
	await writeFile(path.join(root, "b.txt"), "An independent observation.\n");
	initTheme("dark", true);
});
afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});
async function file(name = "a.txt"): Promise<ApertureFile> {
	const preview = await previewAperturePath(root, name);
	if (preview.kind !== "file") throw new Error("Expected file fixture");
	return preview.file;
}
function fixture(choosePath?: ContextApertureOptions["choosePath"]) {
	const state = { working: false, compacting: false };
	const model = vi.fn();
	const reasoning = vi.fn();
	const send = vi.fn();
	const kb = new KeybindingsManager();
	setKeybindings(kb);
	const tui = {
		terminal: { rows: 40, columns: 80 },
		requestRender: vi.fn(),
	} as unknown as TUI;
	const editor = new CustomEditor(tui, getEditorTheme(), kb);
	const aperture = new ContextAperture({
		cwd: () => root,
		choosePath,
		invalidate: () => tui.requestRender(),
		shortcut: () => "F6",
		working: () => state.working,
		compacting: () => state.compacting,
		model,
		reasoning,
		send,
	});
	editor.contextAperture = aperture;
	editor.focused = true;
	const session = {
		state: {
			model: { id: "test-model", reasoning: true },
			thinkingLevel: "high",
		},
		get isStreaming() {
			return state.working;
		},
		get isCompacting() {
			return state.compacting;
		},
		getContextUsage: () => ({ percent: 0 }),
	} as unknown as AgentSession;
	const footer = new FooterComponent(session, {} as ReadonlyFooterDataProvider);
	footer.setComposerSurface(true);
	return { state, aperture, editor, footer, model, reasoning, send };
}
async function attach(aperture: ContextAperture, name = "a.txt") {
	await aperture.previewPath(name);
	aperture.handleInput("\r");
	await aperture.confirmAdmission();
}
const plain = (lines: readonly string[]) =>
	lines
		.map((line) => stripAnsiForHitTest(line.replaceAll(CURSOR_MARKER, "")))
		.join("\n");

describe("bounded local source admission", () => {
	it("previews metadata and snapshots only the explicitly confirmed file", async () => {
		const metadata = await file();
		expect(metadata.locality).toBe("workspace");
		expect(metadata).not.toHaveProperty("text");
		const sources = await admitApertureFiles([metadata], []);
		const source = sources[0];
		if (!source || source.kind !== "text")
			throw new Error("Expected admitted text source");
		expect(source.text).toContain("measured observation");
		expect(source.digest).toMatch(/^[a-f0-9]{64}$/);
		expect(source.scope).toBe("current-turn");
	});
	it("does not recurse or preselect a folder; blocks symlinks and sensitive children", async () => {
		await mkdir(path.join(root, "nested"));
		await writeFile(path.join(root, "nested", "never-read.txt"), "deeper");
		await writeFile(path.join(root, ".env"), "NOT_FOR_ADMISSION");
		await symlink(path.join(root, "a.txt"), path.join(root, "linked.txt"));
		const preview = await previewAperturePath(root, root);
		expect(preview.kind).toBe("folder");
		if (preview.kind !== "folder") return;
		expect(preview.entries).toHaveLength(5);
		for (const name of ["nested", ".env", "linked.txt"])
			expect(
				preview.entries.find((entry) => entry.name === name)?.file,
			).toBeUndefined();
		expect(JSON.stringify(preview)).not.toContain("NOT_FOR_ADMISSION");
		expect(JSON.stringify(preview)).not.toContain("deeper");
	});
	it("labels outside-workspace sources and deduplicates explicitly re-admitted snapshots", async () => {
		await mkdir(path.join(root, "workspace"));
		const preview = await previewAperturePath(
			path.join(root, "workspace"),
			path.join(root, "a.txt"),
		);
		if (preview.kind !== "file") throw new Error("Expected file");
		expect(preview.file.locality).toBe("outside workspace");
		const first = await admitApertureFiles([preview.file], []);
		const second = await admitApertureFiles([preview.file], first);
		expect(second).toHaveLength(1);
		expect(second[0].digest).toBe(first[0].digest);
	});

	it("bounds large directory listings without implying completeness", async () => {
		await Promise.all(
			Array.from({ length: 70 }, (_, i) =>
				writeFile(path.join(root, `entry-${i}.txt`), "x"),
			),
		);
		const preview = await previewAperturePath(root, root);
		if (preview.kind !== "folder") throw new Error("Expected folder");
		expect(preview.limited).toBe(true);
		expect(preview.entries).toHaveLength(APERTURE_LIMITS.directoryEntries);
	});
	it("blocks invalid, unreadable, oversized, sensitive and control-bearing paths", async () => {
		await writeFile(
			path.join(root, "large.txt"),
			"x".repeat(APERTURE_LIMITS.fileBytes + 1),
		);
		await writeFile(path.join(root, "unreadable.txt"), "x");
		await chmod(path.join(root, "unreadable.txt"), 0);
		for (const name of [
			"missing",
			"unreadable.txt",
			"large.txt",
			".env",
			"bad\x1bpath",
		])
			expect((await previewAperturePath(root, name)).kind).toBe("blocked");
	});
	it("refuses changed files, binary bytes and likely credentials at confirmation", async () => {
		const metadata = await file();
		await writeFile(metadata.path, "Changed content.");
		await expect(admitApertureFiles([metadata], [])).rejects.toThrow("changed");
		await writeFile(path.join(root, "binary.dat"), Buffer.from([0xff, 0x00]));
		await expect(
			admitApertureFiles([await file("binary.dat")], []),
		).rejects.toThrow("UTF-8");
		await writeFile(
			path.join(root, "private.txt"),
			"-----BEGIN PRIVATE KEY-----\nexample\n",
		);
		await expect(
			admitApertureFiles([await file("private.txt")], []),
		).rejects.toThrow("credential");
	});
	it("rejects combined size and source-count overflow atomically", async () => {
		const files: ApertureFile[] = [];
		for (let i = 0; i < 9; i++) {
			await writeFile(path.join(root, `f${i}.txt`), "x");
			files.push(await file(`f${i}.txt`));
		}
		await expect(admitApertureFiles(files, [])).rejects.toThrow("At most");
		for (let i = 0; i < 3; i++)
			await writeFile(
				path.join(root, `big${i}.txt`),
				"x".repeat(APERTURE_LIMITS.fileBytes),
			);
		await expect(
			admitApertureFiles(
				await Promise.all([0, 1, 2].map((i) => file(`big${i}.txt`))),
				[],
			),
		).rejects.toThrow("Combined");
	});
});

describe("Context Aperture interaction", () => {
	it("opens the injected native chooser on plus and previews before admission", async () => {
		const choose = vi.fn(async () => ({
			kind: "selected" as const,
			path: path.join(root, "a.txt"),
		}));
		const { aperture, editor } = fixture(choose);
		editor.setText("Keep this draft");
		await aperture.openReference();
		expect(choose).toHaveBeenCalledOnce();
		expect(aperture.sourceCount).toBe(0);
		expect(plain(aperture.render(120, true))).toContain("Preview only");
		aperture.handleInput("\r");
		await aperture.confirmAdmission();
		expect(aperture.sourceCount).toBe(1);
		expect(editor.getText()).toBe("Keep this draft");
	});
	it("native cancel preserves existing sources and the draft; failures expose manual entry", async () => {
		const choose = vi.fn<NonNullable<ContextApertureOptions["choosePath"]>>();
		choose.mockResolvedValueOnce({ kind: "cancelled" });
		const { aperture, editor } = fixture(choose);
		await attach(aperture);
		editor.setText("Keep draft");
		await aperture.openReference();
		expect(aperture.active).toBe(false);
		expect(aperture.sourceCount).toBe(1);
		expect(editor.getText()).toBe("Keep draft");
		choose.mockResolvedValueOnce({
			kind: "unavailable",
			reason: "Use manual path",
		});
		await aperture.openReference();
		expect(plain(aperture.render(100, true))).toContain("Local path");
		expect(aperture.sourceCount).toBe(1);
	});
	it("cancels the native process and ignores a late selected path", async () => {
		let resolve!: (value: { kind: "selected"; path: string }) => void;
		let signal: AbortSignal | undefined;
		const choose: NonNullable<ContextApertureOptions["choosePath"]> = (
			_cwd,
			received,
		) => {
			signal = received;
			return new Promise((done) => {
				resolve = done;
			});
		};
		const { aperture } = fixture(choose);
		const pending = aperture.openReference();
		aperture.close();
		expect(signal?.aborted).toBe(true);
		resolve({ kind: "selected", path: path.join(root, "a.txt") });
		await pending;
		expect(aperture.active).toBe(false);
		expect(aperture.sourceCount).toBe(0);
	});
	it("requires preview then confirmation; supports two explicit folder selections", async () => {
		const { aperture } = fixture();
		await aperture.previewPath(root);
		aperture.handleInput("\r");
		expect(aperture.sourceCount).toBe(0);
		expect(plain(aperture.render(100, true))).toContain(
			"Nothing is preselected",
		);
		aperture.handleInput(" ");
		aperture.handleInput("\x1b[B");
		aperture.handleInput(" ");
		aperture.handleInput("\r");
		expect(plain(aperture.render(120, true))).toContain("saved history");
		expect(aperture.sourceCount).toBe(0);
		await aperture.confirmAdmission();
		expect(aperture.sourceCount).toBe(2);
		expect(aperture.active).toBe(false);
	});
	it("retains draft, history, and native editing while picker owns the caret", async () => {
		const { editor, aperture } = fixture();
		editor.setText("Unchanged draft\nsecond line");
		editor.handleInput("\x1b[17~");
		expect(aperture.active).toBe(true);
		editor.handleInput("\r"); // path input
		const lines = editor.render(80);
		expect(lines.join("").split(CURSOR_MARKER)).toHaveLength(2);
		editor.handleInput("\x1b[200~a.txt\x1b[201~");
		expect(editor.getText()).toBe("Unchanged draft\nsecond line");
		editor.handleInput("\x1b");
		expect(aperture.active).toBe(false);
		expect(editor.getText()).toBe("Unchanged draft\nsecond line");
		await attach(aperture);
		editor.handleInput("\x1b[17~");
		editor.handleInput("\x1b[B");
		editor.handleInput("\r");
		expect(plain(editor.render(100))).toContain("SHA-256");
		editor.handleInput("\x1b[3~");
		expect(aperture.sourceCount).toBe(0);
	});
	it("blocks before the native editor clears a command or compaction-held draft", async () => {
		const { editor, aperture, state } = fixture();
		await attach(aperture);
		const submitted = vi.fn();
		editor.onSubmit = submitted;
		for (const draft of ["/model", "!echo not a source turn"]) {
			editor.setText(draft);
			editor.handleInput("\r");
			expect(editor.getText()).toBe(draft);
		}
		state.compacting = true;
		editor.setText("Read these sources");
		editor.handleInput("\r");
		expect(editor.getText()).toBe("Read these sources");
		expect(submitted).not.toHaveBeenCalled();
		expect(aperture.sourceCount).toBe(1);
		state.compacting = false;
		editor.handleInput("\r");
		expect(submitted).toHaveBeenCalledWith("Read these sources");
	});
	it("cancels in-flight previews and protects a reserved submission", async () => {
		const { aperture } = fixture();
		const previewing = aperture.previewPath("a.txt");
		aperture.close();
		await previewing;
		expect(aperture.active).toBe(false);
		expect(aperture.sourceCount).toBe(0);
		await attach(aperture);
		const ticket = aperture.beginSubmission("Use source");
		aperture.toggle();
		expect(aperture.active).toBe(false);
		aperture.cancelSubmission(ticket);
		expect(aperture.sourceCount).toBe(1);
		const next = aperture.beginSubmission("Use source");
		aperture.clear();
		expect(() => aperture.finishSubmission(next)).toThrow("changed");
	});
	it("keeps full provenance and scope reachable through narrow-width paging", async () => {
		const { aperture, footer, state } = fixture();
		await aperture.previewPath("a.txt");
		aperture.handleInput("\r");
		const pages: string[] = [];
		for (let i = 0; i < 10; i++) {
			pages.push(plain(aperture.render(32, true)));
			aperture.handleInput("\x1b[6~");
		}
		const all = pages.join(" ").replace(/\s+/g, " ");
		expect(all).toContain("Indexed: unavailable here.");
		expect(all).toContain("Memory-eligible: unavailable");
		state.working = true;
		footer.setAutonomyPosture("always-approve");
		expect(plain(footer.render(32))).toContain("always-approve");
		expect(plain(footer.render(32))).toContain("0% ctx");
	});

	it("supports model/reasoning disclosure and send without duplicate footer controls", () => {
		const { aperture, model, reasoning, send } = fixture();
		aperture.toggle();
		aperture.handleInput("\x1b[B");
		aperture.handleInput("\r");
		aperture.handleInput("\r");
		expect(model).toHaveBeenCalledOnce();
		aperture.toggle();
		aperture.handleInput("\x1b[B");
		aperture.handleInput("\r");
		aperture.handleInput("\x1b[B");
		aperture.handleInput("\r");
		expect(reasoning).toHaveBeenCalledOnce();
		aperture.sendDraft();
		expect(send).toHaveBeenCalledOnce();
	});
	it("paints no aperture row at rest; with a source attached it routes only the painted composer", async () => {
		const { editor, aperture } = fixture();
		editor.setText("Draft");
		const idle = editor.render(80);
		expect(plain(idle)).not.toContain("Add reference");
		expect(idle).toHaveLength(3);
		expect(editor.handleContextClick(["Transcript", ...idle], 2, 3, true)).toBe(
			false,
		);
		await attach(aperture);
		const painted = editor.render(80);
		expect(plain(painted)).toContain("+ Add reference");
		const frame = ["Transcript", "+ context · F6", ...painted];
		expect(editor.handleContextClick(frame, 1, 3, true)).toBe(false);
		expect(editor.handleContextClick(frame, 3, 3, true)).toBe(true);
		expect(aperture.active).toBe(true);
		expect(editor.handleContextClick(frame, 3, 3, false)).toBe(true);
		expect(aperture.active).toBe(true);
	});
	it("routes mouse precisely through the prompt band's inset", async () => {
		const { editor, aperture, send } = fixture();
		editor.setText("Draft");
		await attach(aperture);
		const painted = editor.render(80);
		const inset = bandInset(80);
		const frame = ["Transcript", ...painted];
		// The band's quiet top row is not an action row.
		expect(editor.handleContextClick(frame, 1, inset, true)).toBe(false);
		// Header row, left action column: opens the aperture.
		expect(editor.handleContextClick(frame, 2, inset, true)).toBe(true);
		expect(aperture.active).toBe(true);
		aperture.close();
		// Header row, right action column: sends the draft.
		const sendCol = 80 - inset - 1;
		expect(editor.handleContextClick(frame, 2, sendCol, true)).toBe(true);
		expect(send).toHaveBeenCalledOnce();
	});
	it("attaches once through the real immediate preparation path; preparation errors retain sources", async () => {
		const { aperture } = fixture();
		await attach(aperture);
		const prepare = vi.fn(async (text: string) => ({ text }));
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			contextAperture: aperture,
			prepareSubmittedInput: prepare,
		}) as {
			prepareComposerSubmittedInput(text: string): Promise<{
				text: string;
				contextMessages?: readonly {
					customType: string;
					content: readonly { text: string }[];
				}[];
			}>;
		};
		prepare.mockRejectedValueOnce(new Error("preparation failed"));
		await expect(
			mode.prepareComposerSubmittedInput("Use source"),
		).rejects.toThrow("preparation failed");
		expect(aperture.sourceCount).toBe(1);
		const submitted = await mode.prepareComposerSubmittedInput("Use source");
		expect(submitted.contextMessages?.[0].customType).toBe(
			"composer.context_sources",
		);
		expect(submitted.contextMessages?.[0].content[0].text).toContain(
			"measured observation",
		);
		expect(aperture.sourceCount).toBe(0);
		expect(
			(await mode.prepareComposerSubmittedInput("Next turn")).contextMessages,
		).toBeUndefined();
	});
});

it("renders the requested state matrix in both themes at narrow and normal widths", async () => {
	const captures: Array<{
		theme: string;
		state: string;
		width: number;
		lines: string[];
	}> = [];
	for (const name of ["dark", "light"] as const) {
		initTheme(name, true);
		const { aperture, editor, footer, state } = fixture();
		const capture = (label: string) => {
			for (const width of [32, 80, 120]) {
				const lines = [...editor.render(width), ...footer.render(width)];
				for (const line of lines)
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
				expect(plain(footer.render(width))).toContain("0% ctx");
				captures.push({ theme: name, state: label, width, lines });
			}
		};
		editor.focused = false;
		capture("empty");
		editor.focused = true;
		capture("focused");
		aperture.toggle();
		aperture.handleInput("\r");
		capture("attachment picker");
		aperture.close();
		await attach(aperture);
		capture("one source");
		await attach(aperture, "b.txt");
		capture("multiple sources");
		await aperture.previewPath(root);
		capture("folder preview");
		aperture.close();
		for (const [label, input] of [
			["invalid path", "missing"],
			["sensitive path", ".env"],
		]) {
			await aperture.previewPath(input);
			capture(label);
			aperture.close();
		}
		await writeFile(
			path.join(root, "oversized.txt"),
			"x".repeat(APERTURE_LIMITS.fileBytes + 1),
		);
		await aperture.previewPath("oversized.txt");
		capture("oversized path");
		aperture.close();
		await writeFile(path.join(root, "unreadable.txt"), "x");
		await chmod(path.join(root, "unreadable.txt"), 0);
		await aperture.previewPath("unreadable.txt");
		capture("unreadable path");
		aperture.close();
		await chmod(path.join(root, "unreadable.txt"), 0o600);
		await aperture.previewPath("a.txt");
		aperture.handleInput("\r");
		capture("admission confirmation");
		aperture.close();
		state.working = true;
		capture("working");
		state.compacting = true;
		aperture.canSubmit("Use sources");
		capture("blocked");
		await rm(path.join(root, "oversized.txt"));
		await rm(path.join(root, "unreadable.txt"));
	}
	if (process.env.APERTURE_CAPTURE)
		writeFileSync(process.env.APERTURE_CAPTURE, JSON.stringify(captures));
});
