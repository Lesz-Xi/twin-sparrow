import {
	mkdir,
	mkdtemp,
	realpath,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	artifactShelf,
	NativeArtifactStore,
} from "../src/core/native-artifacts/store.js";
import { NATIVE_ARTIFACT_LIMITS } from "../src/core/native-artifacts/types.js";
import { createArtifactTool } from "../src/core/tools/artifact.js";

let root: string;
let store: NativeArtifactStore;
const origin = { sessionId: "synthetic-session", entryId: "synthetic-entry" };
beforeEach(async () => {
	root = await realpath(
		await mkdtemp(path.join(os.tmpdir(), "native-artifacts-")),
	);
	store = new NativeArtifactStore(path.join(root, "agent"));
});
afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});
const source =
	"<!doctype html><h1>A measured idea</h1><script>throw new Error('must not run')</script>";
async function create(cwd = root) {
	return store.save({ cwd, title: "Measured idea", source, origin });
}

describe("native source authority", () => {
	it("creates, revises by identity and reloads both exact sources with runtime provenance", async () => {
		const first = await create();
		const second = await store.save({
			cwd: root,
			artifactId: first.artifact.id,
			expectedRevision: first.revision.id,
			source: "<h1>Revised idea</h1>",
			origin: { sessionId: "second-session", entryId: null },
		});
		const restarted = new NativeArtifactStore(path.join(root, "agent"));
		expect(
			(await restarted.read(first.artifact.id, first.revision.id)).source,
		).toBe(source);
		expect((await restarted.read(first.artifact.id)).source).toBe(
			"<h1>Revised idea</h1>",
		);
		expect(second.artifact.id).toBe(first.artifact.id);
		expect(second.artifact.origin).toEqual(origin);
		expect(second.revision.origin.sessionId).toBe("second-session");
		expect(second.revision.parent).toBe(first.revision.id);
	});
	it("arbitrates two independent writers and rejects a stale expected revision", async () => {
		const first = await create();
		const other = new NativeArtifactStore(path.join(root, "agent"));
		const update = {
			cwd: root,
			artifactId: first.artifact.id,
			expectedRevision: first.revision.id,
			source: "<p>Second</p>",
			origin,
		};
		const results = await Promise.allSettled([
			store.save(update),
			other.save(update),
		]);
		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		const rejected = results.find((r) => r.status === "rejected");
		expect(
			rejected?.status === "rejected" && String(rejected.reason),
		).toContain("conflict");
		expect((await store.manifest(first.artifact.id)).revisions).toHaveLength(2);
	});
	it("never accepts a revision in another project or a foreign revision ID", async () => {
		const first = await create();
		const second = await create();
		await mkdir(path.join(root, "other"));
		await expect(
			store.save({
				cwd: path.join(root, "other"),
				artifactId: first.artifact.id,
				expectedRevision: first.revision.id,
				source,
				origin,
			}),
		).rejects.toThrow("another project");
		await expect(
			store.read(first.artifact.id, second.revision.id),
		).rejects.toThrow("does not belong");
	});
	it("checks traversal, symlinks and content identity on every read", async () => {
		await expect(store.read("../credentials")).rejects.toThrow(
			"Invalid native",
		);
		const first = await create();
		const file = path.join(
			store.root,
			first.artifact.id,
			"revisions",
			first.revision.id,
			"source.html",
		);
		await writeFile(file, "<h1>tampered</h1>");
		await expect(store.read(first.artifact.id)).rejects.toThrow(
			"digest mismatch",
		);
		await rm(file);
		await writeFile(path.join(root, "outside.html"), source);
		await symlink(path.join(root, "outside.html"), file);
		await expect(store.read(first.artifact.id)).rejects.toThrow(
			"symbolic links",
		);
	});
	it("rejects empty, oversized, credential-like and control-bearing content", async () => {
		for (const bad of [
			"",
			"a".repeat(NATIVE_ARTIFACT_LIMITS.sourceBytes + 1),
			"api_key='synthetic-credential-value'",
			"\x1b[2J",
			"\ud800",
		])
			await expect(
				store.save({ cwd: root, title: "test", source: bad, origin }),
			).rejects.toThrow();
		expect((await store.list()).entries).toHaveLength(0);
	});
	it("keeps old data on precommit cancellation and rejects mismatched manifests", async () => {
		const first = await create();
		const controller = new AbortController();
		controller.abort();
		await expect(
			store.save(
				{
					cwd: root,
					artifactId: first.artifact.id,
					expectedRevision: first.revision.id,
					source,
					origin,
				},
				controller.signal,
			),
		).rejects.toThrow();
		expect((await store.read(first.artifact.id)).source).toBe(source);
		const manifest = path.join(store.root, first.artifact.id, "manifest.json");
		const data = await store.manifest(first.artifact.id);
		await writeFile(manifest, JSON.stringify({ ...data, id: "bad" }));
		expect((await store.list()).issues).toHaveLength(1);
		await expect(create()).rejects.toThrow("incomplete records");
	});
	it("round trips a UTF-8 BOM and CRLF source without changing its bytes", async () => {
		const exact = "\ufeff<!doctype html>\r\n<p>Unicode 界</p>\r\n";
		const saved = await store.save({
			cwd: root,
			title: "Exact UTF-8 source",
			source: exact,
			origin,
		});
		expect((await store.read(saved.artifact.id)).source).toBe(exact);
		expect(saved.revision.bytes).toBe(Buffer.byteLength(exact));
	});
	it("scopes descendants by path components rather than prefixes or ancestors", async () => {
		const first = await create();
		const project = path.join(root, "project");
		const child = path.join(project, "child");
		const sibling = path.join(root, "project-other");
		await mkdir(child, { recursive: true });
		await mkdir(sibling);
		await create(project);
		await create(child);
		await create(sibling);
		const shelf = artifactShelf(project, (await store.list()).entries);
		expect(shelf.own).toHaveLength(1);
		expect(shelf.groups).toEqual([
			{ project: child, label: "child", count: 1 },
		]);
		expect(shelf.own.map((a) => a.id)).not.toContain(first.artifact.id);
	});
	it("runs the native capability through the AgentTool adapter without a real provider", async () => {
		const tool = createArtifactTool(root, { store, origin: () => origin });
		const created = await tool.execute("create", {
			action: "create",
			title: "Native study",
			source,
		});
		const receipt: unknown = JSON.parse(
			created.content[0].type === "text" ? created.content[0].text : "{}",
		);
		expect(receipt).toMatchObject({ state: "saved", artifact: { origin } });
		expect(receipt).not.toHaveProperty("source");
		const saved = (await store.list()).entries[0];
		const read = await tool.execute("read", {
			action: "read",
			artifactId: saved.id,
		});
		expect(read.content[0].type === "text" && read.content[0].text).toContain(
			"A measured idea",
		);
		const readonly = createArtifactTool(root, { store, readOnly: true });
		await expect(
			readonly.execute("blocked", { action: "create", title: "No", source }),
		).rejects.toThrow("read-only");
		expect(
			(await readonly.execute("list", { action: "list" })).content,
		).toHaveLength(1);
	});
});
