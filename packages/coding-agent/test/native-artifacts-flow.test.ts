import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { get } from "node:http";
import os from "node:os";
import path from "node:path";
import { Container, Text, visibleWidth } from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	ArtifactPreviewHost,
	exportArtifactSource,
	sourceInspectionPage,
} from "../src/core/native-artifacts/preview.js";
import { NativeArtifactStore } from "../src/core/native-artifacts/store.js";
import type { SavedArtifact } from "../src/core/native-artifacts/types.js";
import { ArtifactShelfSelector } from "../src/modes/interactive/components/artifact-shelf-selector.js";
import { ContextAperture } from "../src/modes/interactive/components/context-aperture.js";
import { previewAperturePath } from "../src/modes/interactive/context-aperture-files.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

let root: string;
let store: NativeArtifactStore;
let first: SavedArtifact;
const origin = { sessionId: "synthetic-thread", entryId: "synthetic-entry" };
const hosts: ArtifactPreviewHost[] = [];
beforeEach(async () => {
	root = await realpath(await mkdtemp(path.join(os.tmpdir(), "native-flow-")));
	store = new NativeArtifactStore(path.join(root, ".twin-sparrow", "agent"));
	first = await store.save({
		cwd: root,
		title: "Measured native study",
		source:
			'<h1>Measured idea</h1><script>fetch("https://invalid.test")</script>',
		origin,
	});
	initTheme("dark", true);
});
afterEach(async () => {
	await Promise.all(hosts.splice(0).map((host) => host.close()));
	vi.restoreAllMocks();
	await rm(root, { recursive: true, force: true });
});
const reference = (saved: SavedArtifact) => ({
	artifactId: saved.artifact.id,
	revisionId: saved.revision.id,
	digest: saved.revision.digest,
});
function aperture() {
	return new ContextAperture({
		cwd: () => root,
		nativeArtifactStore: store,
		invalidate: vi.fn(),
		shortcut: () => "F6",
		working: () => false,
		compacting: () => false,
		model: vi.fn(),
		reasoning: vi.fn(),
		send: vi.fn(),
	});
}
type Prepared = {
	text: string;
	contextMessages: Array<{ content: Array<{ type: string; text: string }> }>;
	contextSubmission?: { accept(): void; reject(): void };
};
function modeFor(
	context: ContextAperture,
	prompt: (text: string, options: { onAccepted?: () => void }) => Promise<void>,
) {
	let editor = "";
	return Object.assign(Object.create(InteractiveMode.prototype), {
		contextAperture: context,
		prepareSubmittedInput: async (text: string) => ({ text }),
		runtimeHost: { session: { prompt } },
		editor: {
			getText: () => editor,
			setText: (value: string) => {
				editor = value;
			},
		},
	}) as {
		prepareComposerSubmittedInput(text: string): Promise<Prepared>;
		submitPreparedInput(
			input: Prepared,
			behavior?: "steer" | "followUp",
		): Promise<void>;
		editor: { getText(): string };
	};
}

describe("native artifact → existing context submission", () => {
	it("does not stage a source when its selector is cancelled during admission", async () => {
		const context = aperture();
		const controller = new AbortController();
		const staging = context.stageArtifact(reference(first), controller.signal);
		controller.abort();
		await expect(staging).rejects.toThrow();
		expect(context.sourceCount).toBe(0);
	});
	it("pins exact source despite a newer saved revision and consumes only after acceptance", async () => {
		const context = aperture();
		await context.stageArtifact(reference(first));
		const second = await store.save({
			cwd: root,
			artifactId: first.artifact.id,
			expectedRevision: first.revision.id,
			source: "<h1>New version</h1>",
			origin,
		});
		await context.refreshNativeArtifacts();
		expect(stripAnsi(context.render(160, true).join("\n"))).toContain(
			"newer available; pinned",
		);
		expect(context.admittedSources[0].digest).toBe(first.revision.digest);
		const prompt = vi.fn(
			async (_text: string, options: { onAccepted?: () => void }) => {
				options.onAccepted?.();
			},
		);
		const mode = modeFor(context, prompt);
		const prepared = await mode.prepareComposerSubmittedInput(
			"Compare this revision",
		);
		expect(context.sourceCount).toBe(1);
		const body = prepared.contextMessages[0].content[0].text;
		const admitted: unknown = JSON.parse(body.split("\n").at(-1) ?? "[]");
		expect(admitted).toEqual([
			expect.objectContaining({ content: first.source }),
		]);
		expect(body).toContain(first.revision.id);
		expect(body).toContain('"sourceType":"native-artifact"');
		expect(body).not.toContain(second.source);
		await mode.submitPreparedInput(prepared);
		expect(context.sourceCount).toBe(0);
		expect(prompt).toHaveBeenCalledOnce();
	});
	it("retains staged bytes/draft on rejection or interception before acceptance", async () => {
		for (const reject of [true, false]) {
			const context = aperture();
			await context.stageArtifact(reference(first));
			const mode = modeFor(context, async () => {
				if (reject) throw new Error("missing model auth");
			});
			const prepared =
				await mode.prepareComposerSubmittedInput("Use saved source");
			await expect(mode.submitPreparedInput(prepared)).rejects.toThrow();
			expect(context.sourceCount).toBe(1);
			expect(mode.editor.getText()).toBe("Use saved source");
			expect(context.canSubmit("Try again")).toBe(true);
		}
	});
	it("does not duplicate accepted source after a provider failure", async () => {
		const context = aperture();
		await context.stageArtifact(reference(first));
		const mode = modeFor(context, async (_text, options) => {
			options.onAccepted?.();
			throw new Error("provider failed after acceptance");
		});
		const prepared =
			await mode.prepareComposerSubmittedInput("Use saved source");
		await expect(mode.submitPreparedInput(prepared)).rejects.toThrow(
			"provider failed",
		);
		expect(context.sourceCount).toBe(0);
		expect(mode.editor.getText()).toBe("");
		expect(prepared.contextMessages[0].content[0].text).toContain(
			first.revision.digest,
		);
	});
	it("blocks corrupted sources at send, deduplicates staging and preserves the private-path denylist", async () => {
		const context = aperture();
		await context.stageArtifact(reference(first));
		await context.stageArtifact(reference(first));
		expect(context.sourceCount).toBe(1);
		expect(context.canSubmit("/artifact create a new one")).toBe(false);
		expect(context.canSubmit("/artifacts")).toBe(true);
		const file = path.join(
			store.root,
			first.artifact.id,
			"revisions",
			first.revision.id,
			"source.html",
		);
		expect((await previewAperturePath(root, file)).kind).toBe("blocked");
		await writeFile(file, "<p>tampered</p>");
		const mode = modeFor(context, vi.fn());
		await expect(
			mode.prepareComposerSubmittedInput("Use source"),
		).rejects.toThrow("mismatch");
		expect(context.sourceCount).toBe(1);
	});
});

describe("inert, lifecycle-owned source inspection", () => {
	it("escapes all untrusted markup instead of executing it", () => {
		const page = sourceInspectionPage(first);
		expect(page).toContain("Active HTML/JavaScript rendering is blocked");
		expect(page).toContain("&lt;script&gt;");
		expect(page).not.toContain("<script>");
		expect(page).toContain(first.revision.digest);
	});
	it("serves only a capability-bound exact revision and denies other methods/origins/hosts/paths", async () => {
		let url = "";
		const host = new ArtifactPreviewHost(async (value) => {
			url = value;
		});
		hosts.push(host);
		await host.open(first);
		const response = await fetch(url);
		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Security-Policy")).toContain(
			"default-src 'none'",
		);
		expect(await response.text()).toContain("&lt;script&gt;");
		expect((await fetch(url, { method: "POST", body: "mutate" })).status).toBe(
			405,
		);
		expect(
			(await fetch(url, { headers: { Origin: "https://invalid.test" } }))
				.status,
		).toBe(403);
		const wrongHost = await new Promise<number | undefined>(
			(resolve, reject) => {
				get(url, { headers: { host: "invalid.test" } }, (res) => {
					res.resume();
					resolve(res.statusCode);
				}).on("error", reject);
			},
		);
		expect(wrongHost).toBe(403);
		expect((await fetch(new URL("/../settings.json", url))).status).toBe(404);
		await host.close();
		hosts.pop();
		await expect(fetch(url)).rejects.toThrow();
	});
	it("does not reopen a closed source host, including a concurrent startup", async () => {
		const launch = vi.fn(async () => {});
		const host = new ArtifactPreviewHost(launch);
		hosts.push(host);
		const opening = host.open(first);
		const rejection = expect(opening).rejects.toThrow("closed");
		await host.close();
		await rejection;
		expect(launch).not.toHaveBeenCalled();
		await expect(host.open(first)).rejects.toThrow("closed");
	});
	it("revokes source inspection through the public InteractiveMode stop path", async () => {
		let url = "";
		const host = new ArtifactPreviewHost(async (value) => {
			url = value;
		});
		hosts.push(host);
		await host.open(first);
		const close = vi.spyOn(host, "close");
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			artifactPreview: host,
			aurelianTabStatus: { clear: vi.fn() },
			libraryLink: { releaseSync: vi.fn() },
			clearOperationRail: vi.fn(),
			clearDeferredViewportUpdates: vi.fn(),
			clearExtensionTerminalInputListeners: vi.fn(),
			footer: { dispose: vi.fn() },
			footerDataProvider: { dispose: vi.fn() },
			isInitialized: false,
		}) as { stop(): void; artifactPreview?: ArtifactPreviewHost };
		mode.stop();
		expect(close).toHaveBeenCalledOnce();
		expect(mode.artifactPreview).toBeUndefined();
		await vi.waitFor(async () => {
			await expect(fetch(url)).rejects.toThrow();
		});
		await expect(host.open(first)).rejects.toThrow("closed");
	});
	it("leaves saved data intact after an opener failure and exports without overwriting", async () => {
		const host = new ArtifactPreviewHost(async () => {
			throw new Error("opener failed");
		});
		hosts.push(host);
		await expect(host.open(first)).rejects.toThrow("opener failed");
		expect((await store.read(first.artifact.id)).source).toBe(first.source);
		const target = path.join(root, "chosen.html");
		expect(
			await exportArtifactSource(
				store,
				first.artifact.id,
				first.revision.id,
				target,
			),
		).toBe(target);
		await expect(
			exportArtifactSource(store, first.artifact.id, first.revision.id, target),
		).rejects.toThrow();
		await expect(
			exportArtifactSource(
				store,
				first.artifact.id,
				first.revision.id,
				path.join(root, ".twin-sparrow", "x.html"),
			),
		).rejects.toThrow("Sensitive");
	});
});

describe("Folio-quiet native shelf", () => {
	it.each([20, 59, 60, 100, 160])(
		"keeps painted rows within %i columns with keys only on the selection",
		async (width) => {
			const child = path.join(root, "packages", "child");
			await mkdir(child, { recursive: true });
			await store.save({
				cwd: child,
				title: "Wide 界界 title",
				source: "<p>child</p>",
				origin,
			});
			const listing = await store.list();
			const close = vi.fn();
			const opened = vi.fn();
			const selector = new ArtifactShelfSelector({
				cwd: root,
				...listing,
				invalidate: vi.fn(),
				close,
				open: opened,
				attach: vi.fn(),
				copy: vi.fn(),
				projectExists: () => true,
			});
			const lines = selector.render(width);
			for (const line of lines)
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
			const text = stripAnsi(lines.join("\n"));
			expect(text).not.toContain("Mine");
			expect(text).not.toContain("Shared");
			if (width >= 60)
				expect(
					text.split("\n").filter((line) => line.includes("o source")),
				).toHaveLength(1);
			selector.handleInput("/");
			selector.handleInput("no match");
			expect(stripAnsi(selector.render(width).join("\n"))).toContain(
				"No matching",
			);
			selector.handleInput("\x1b");
			selector.handleInput("\x1b");
			expect(close).toHaveBeenCalledOnce();
		},
	);
	it("opens/stages the chosen version and does not paint another project's pages by default", async () => {
		const other = path.join(root, "other");
		await mkdir(other);
		const foreign = await store.save({
			cwd: other,
			title: "Foreign page",
			source: "<p>other</p>",
			origin,
		});
		const listing = await store.list();
		const open = vi.fn();
		const attach = vi.fn();
		const close = vi.fn();
		const selector = new ArtifactShelfSelector({
			cwd: root,
			entries: listing.entries,
			invalidate: vi.fn(),
			close,
			open,
			attach,
			copy: vi.fn(),
			projectExists: () => true,
		});
		expect(stripAnsi(selector.render(160).join("\n"))).not.toContain(
			"Foreign page",
		);
		selector.handleInput("o");
		await vi.waitFor(() => expect(open).toHaveBeenCalledOnce());
		expect(open.mock.calls[0][0].id).toBe(first.artifact.id);
		selector.handleInput("\r");
		await vi.waitFor(() => expect(attach).toHaveBeenCalledOnce());
		expect(attach.mock.calls[0][0].head).toBe(first.revision.id);
		expect(close).toHaveBeenCalledOnce();
		expect(foreign.artifact.project).toBe(other);
	});
	it("does not start a late inspector after public stop while its source read is pending", async () => {
		const editor = new Text("Unsent draft", 0, 0);
		const editorContainer = new Container();
		editorContainer.addChild(editor);
		let release = () => {};
		const barrier = new Promise<void>((resolve) => {
			release = resolve;
		});
		vi.spyOn(store, "read").mockImplementation(async () => {
			await barrier;
			return first;
		});
		const open = vi
			.spyOn(ArtifactPreviewHost.prototype, "open")
			.mockResolvedValue(undefined);
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			runtimeHost: {
				session: {
					nativeArtifacts: store,
					sessionManager: { getCwd: () => root },
				},
			},
			editor,
			editorContainer,
			contextAperture: aperture(),
			isInitialized: true,
			ui: { setFocus: vi.fn(), requestRender: vi.fn(), stop: vi.fn() },
			aurelianTabStatus: { clear: vi.fn() },
			libraryLink: { releaseSync: vi.fn() },
			clearOperationRail: vi.fn(),
			clearDeferredViewportUpdates: vi.fn(),
			clearExtensionTerminalInputListeners: vi.fn(),
			footer: { dispose: vi.fn() },
			footerDataProvider: { dispose: vi.fn() },
		}) as { showArtifactShelf(): void; stop(): void };
		mode.showArtifactShelf();
		await vi.waitFor(() =>
			expect(stripAnsi(editorContainer.render(160).join("\n"))).toContain(
				first.artifact.title,
			),
		);
		editorContainer.children[0].handleInput?.("o");
		mode.stop();
		release();
		await vi.waitFor(() =>
			expect(stripAnsi(editorContainer.render(160).join("\n"))).toContain(
				"Source inspection stopped",
			),
		);
		expect(open).not.toHaveBeenCalled();
	});
	it("mounts through InteractiveMode's real selector path and restores the same draft and focus", async () => {
		const editor = new Text("Unsent draft remains here", 0, 0);
		const editorContainer = new Container();
		editorContainer.addChild(editor);
		const context = aperture();
		const ui = { setFocus: vi.fn(), requestRender: vi.fn() };
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			runtimeHost: {
				session: {
					nativeArtifacts: store,
					sessionManager: { getCwd: () => root },
				},
			},
			editor,
			editorContainer,
			contextAperture: context,
			ui,
		}) as { showArtifactShelf(): void };
		mode.showArtifactShelf();
		await vi.waitFor(() =>
			expect(stripAnsi(editorContainer.render(160).join("\n"))).toContain(
				first.artifact.title,
			),
		);
		const selected = editorContainer.children[0];
		selected.handleInput?.("\r");
		await vi.waitFor(() => expect(context.sourceCount).toBe(1));
		await vi.waitFor(() => expect(editorContainer.children[0]).toBe(editor));
		expect(ui.setFocus).toHaveBeenLastCalledWith(editor);
		expect(stripAnsi(editorContainer.render(160).join("\n"))).toContain(
			"Unsent draft remains here",
		);
	});
});
