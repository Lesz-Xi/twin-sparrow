import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AgentMessage } from "@twin-sparrow/agent";
import { fauxAssistantMessage } from "@twin-sparrow/ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { frameText, stageMessages } from "../scripts/frame-proof.js";
import { NativeArtifactStore } from "../src/core/native-artifacts/store.js";
import type { NativeArtifact } from "../src/core/native-artifacts/types.js";
import { ArtifactShelfSelector } from "../src/modes/interactive/components/artifact-shelf-selector.js";
import { ContextAperture } from "../src/modes/interactive/components/context-aperture.js";

const project = "/workspace/Twin-Sparrow";
const id = "00000000-0000-4000-8000-000000000001";
const revision = "00000000-0000-4000-8000-000000000002";
const entry: NativeArtifact = {
	version: 1,
	id,
	title: "Binary Search Study",
	format: "html",
	project,
	origin: { sessionId: "binary-search-thread", entryId: "synthetic-turn" },
	createdAt: "2026-01-01T00:00:00Z",
	updatedAt: "2026-01-01T00:00:00Z",
	head: revision,
	revisions: [revision],
	totalBytes: 49,
};
const child: NativeArtifact = {
	...entry,
	id: "00000000-0000-4000-8000-000000000003",
	project: `${project}/packages/coding-agent`,
	title: "A child-folder study",
};
const messages: AgentMessage[] = [
	{
		role: "user",
		content: [{ type: "text", text: "Create a native binary search study." }],
		timestamp: 0,
	},
	fauxAssistantMessage(
		"The native source is saved. Opening it does not execute it; source inspection is available from the shelf.",
	),
];
let root: string;
beforeEach(async () => {
	vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "0");
	vi.stubEnv("AURELIAN_EVENT_BRIDGE", "0");
	root = await mkdtemp(path.join(os.tmpdir(), "native-frames-"));
});
afterEach(async () => {
	vi.unstubAllEnvs();
	await rm(root, { recursive: true, force: true });
});
async function retain(name: string, ansi: string): Promise<void> {
	const directory = path.join(
		path.dirname(fileURLToPath(import.meta.url)),
		"__frames__",
		"native-artifacts",
	);
	await mkdir(directory, { recursive: true });
	await writeFile(path.join(directory, `${name}.ansi`), ansi);
}
describe("native artifacts: real TUI painted frames", () => {
	for (const width of [60, 100, 160]) {
		it(`paints before, shelf and staged-source states at ${width} columns`, async () => {
			const before = await (await stageMessages(messages, { width })).paint();
			expect(before.overflow).toEqual([]);
			await retain(`before-w${width}`, before.ansi);
			const selector = new ArtifactShelfSelector({
				cwd: project,
				entries: [entry, child],
				invalidate: vi.fn(),
				close: vi.fn(),
				open: vi.fn(),
				attach: vi.fn(),
				copy: vi.fn(),
				projectExists: () => true,
				now: () => Date.parse("2026-01-03T00:00:00Z"),
			});
			const shelf = await (
				await stageMessages(messages, { width, composer: selector })
			).paint();
			expect(shelf.overflow).toEqual([]);
			expect(frameText(shelf)).toContain("Artifacts");
			expect(frameText(shelf)).toContain("Binary Search Study");
			await expect(frameText(shelf)).toMatchFileSnapshot(
				`./__frames__/native-artifacts/shelf-w${width}.txt`,
			);
			await retain(`shelf-w${width}`, shelf.ansi);
			const store = new NativeArtifactStore(path.join(root, "agent"));
			const saved = await store.save({
				cwd: root,
				title: entry.title,
				source: "<!doctype html><h1>Binary Search Study</h1>",
				origin: entry.origin,
			});
			const context = new ContextAperture({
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
			await context.stageArtifact({
				artifactId: saved.artifact.id,
				revisionId: saved.revision.id,
				digest: saved.revision.digest,
			});
			const attached = await (
				await stageMessages(messages, { width, contextAperture: context })
			).paint();
			expect(attached.overflow).toEqual([]);
			expect(frameText(attached)).toContain("Not sent");
			await expect(frameText(attached)).toMatchFileSnapshot(
				`./__frames__/native-artifacts/attached-w${width}.txt`,
			);
			await retain(`attached-w${width}`, attached.ansi);
		});
	}
});
