import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	readdir,
	realpath,
	rm,
	writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NativeArtifactStore } from "../src/core/native-artifacts/store.js";
import { NATIVE_ARTIFACT_LIMITS } from "../src/core/native-artifacts/types.js";

let root: string;
let store: NativeArtifactStore;
const origin = { sessionId: null, entryId: null };
beforeEach(async () => {
	root = await realpath(
		await mkdtemp(path.join(os.tmpdir(), "native-safety-")),
	);
	store = new NativeArtifactStore(path.join(root, "agent"));
});
afterEach(async () => {
	vi.restoreAllMocks();
	await rm(root, { recursive: true, force: true });
});
it("serializes real OS processes rather than relying on an in-process queue", async () => {
	const first = await store.save({
		cwd: root,
		title: "Cross-process fixture",
		source: "<p>first</p>",
		origin,
	});
	const module = new URL(
		"../src/core/native-artifacts/store.ts",
		import.meta.url,
	).href;
	for (let round = 0; round < 6; round++) {
		const head = await store.manifest(first.artifact.id);
		const input = {
			cwd: root,
			artifactId: first.artifact.id,
			expectedRevision: head.head,
			source: `<p>round ${round}</p>`,
			origin,
		};
		const script = `import {NativeArtifactStore} from ${JSON.stringify(module)}; const store=new NativeArtifactStore(${JSON.stringify(path.join(root, "agent"))}); try {await store.save(${JSON.stringify(input)}); console.log('saved');} catch(e) {if(e instanceof Error && e.message.includes('conflict')) console.log('conflict'); else throw e;}`;
		const run = () =>
			promisify(execFile)(
				process.execPath,
				["--import", "tsx", "--input-type=module", "-e", script],
				{ timeout: 20_000 },
			);
		const outcomes = await Promise.allSettled([run(), run()]);
		const results = outcomes.map((outcome) => {
			if (outcome.status === "rejected") throw outcome.reason;
			return outcome.value.stdout.trim();
		});
		expect(results.sort()).toEqual(["conflict", "saved"]);
		expect((await store.read(first.artifact.id)).source).toBe(input.source);
		expect((await store.manifest(first.artifact.id)).revisions).toHaveLength(
			round + 2,
		);
	}
	expect(
		(await readdir(store.root)).filter(
			(name) => name === ".writer" || name.startsWith(".lease-"),
		),
	).toEqual([]);
}, 20_000);
it("recovers a dead writer by quarantining its nonempty lease without deleting it", async () => {
	await store.save({
		cwd: root,
		title: "Existing fixture",
		source: "<p>existing</p>",
		origin,
	});
	const nonce = randomUUID();
	await mkdir(path.join(store.root, ".writer"));
	await writeFile(
		path.join(store.root, ".writer", "owner.json"),
		JSON.stringify({ pid: 99_999_999, nonce }),
	);
	await expect(
		store.save({
			cwd: root,
			title: "Recovered fixture",
			source: "<p>recovered</p>",
			origin,
		}),
	).resolves.toBeDefined();
	expect(await readdir(path.join(store.root, `.interrupted-${nonce}`))).toEqual(
		["owner.json"],
	);
	expect((await store.list()).entries).toHaveLength(2);
});
it("cleans an interrupted revision before the atomic head commit and leaves the old revision exact", async () => {
	const first = await store.save({
		cwd: root,
		title: "Cancellation fixture",
		source: "<p>old</p>",
		origin,
	});
	const controller = new AbortController();
	let checkpoints = 0;
	vi.spyOn(controller.signal, "throwIfAborted").mockImplementation(() => {
		if (++checkpoints === 2) throw new Error("cancel before commit");
	});
	await expect(
		store.save(
			{
				cwd: root,
				artifactId: first.artifact.id,
				expectedRevision: first.revision.id,
				source: "<p>new</p>",
				origin,
			},
			controller.signal,
		),
	).rejects.toThrow("cancel before commit");
	expect((await store.read(first.artifact.id)).source).toBe("<p>old</p>");
	expect(
		await readdir(path.join(store.root, first.artifact.id, "revisions")),
	).toEqual([first.revision.id]);
});
it("refuses the source storage quota without eviction or a false new record", async () => {
	const first = await store.save({
		cwd: root,
		title: "Quota fixture",
		source: "<p>kept</p>",
		origin,
	});
	await writeFile(
		path.join(store.root, first.artifact.id, "manifest.json"),
		JSON.stringify({
			...first.artifact,
			totalBytes: NATIVE_ARTIFACT_LIMITS.storeBytes,
		}),
	);
	await expect(
		store.save({
			cwd: root,
			title: "Over quota",
			source: "<p>extra</p>",
			origin,
		}),
	).rejects.toThrow("quota");
	expect((await store.read(first.artifact.id)).source).toBe("<p>kept</p>");
	expect((await store.list()).entries).toHaveLength(1);
});
