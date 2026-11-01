import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, open, realpath, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { promisify } from "node:util";
import type { NativeArtifactStore } from "./store.js";
import type { SavedArtifact } from "./types.js";

const HTML_ESCAPES: Readonly<Record<string, string>> = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	'"': "&quot;",
	"'": "&#39;",
};
const escapeHtml = (text: string): string =>
	text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
export function sourceInspectionPage(saved: SavedArtifact): string {
	const revision = saved.artifact.revisions.indexOf(saved.revision.id) + 1;
	return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(saved.artifact.title)} · source</title></head><body><h1>${escapeHtml(saved.artifact.title)}</h1><p>Source inspection only · r${revision} · ${escapeHtml(String(saved.revision.bytes))} bytes · Active HTML/JavaScript rendering is blocked.</p><p>Revision ${escapeHtml(saved.revision.id)} · SHA-256 ${escapeHtml(saved.revision.digest)}</p><pre>${escapeHtml(saved.source)}</pre></body></html>`;
}
async function launch(url: string): Promise<void> {
	const command =
		process.platform === "darwin"
			? "open"
			: process.platform === "win32"
				? "cmd"
				: "xdg-open";
	const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
	await promisify(execFile)(command, args, { timeout: 5000 });
}

/** Inert source inspection, deliberately NOT an HTML/JavaScript execution sandbox. */
export class ArtifactPreviewHost {
	private server?: Server;
	private starting?: Promise<void>;
	private port = 0;
	private closed = false;
	private readonly pages = new Map<
		string,
		{ readonly page: string; readonly expires: number }
	>();
	constructor(
		private readonly launchBrowser: (url: string) => Promise<void> = launch,
	) {}
	private async start(): Promise<void> {
		if (this.server?.listening) return;
		if (this.starting) return this.starting;
		this.starting = (async () => {
			const server = createServer((req, res) => {
				res.setHeader("Cache-Control", "no-store");
				res.setHeader("Referrer-Policy", "no-referrer");
				res.setHeader("X-Content-Type-Options", "nosniff");
				res.setHeader(
					"Content-Security-Policy",
					"default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox",
				);
				const host = `127.0.0.1:${this.port}`;
				if (req.headers.host !== host || req.headers.origin) {
					res.writeHead(403);
					res.end("Forbidden");
					return;
				}
				if (req.method !== "GET") {
					res.writeHead(405);
					res.end("Read-only inspection");
					return;
				}
				const value = this.pages.get(req.url ?? "");
				if (!value || value.expires < Date.now()) {
					res.writeHead(404);
					res.end("Inspection expired or unavailable");
					return;
				}
				res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
				res.end(value.page);
			});
			this.server = server;
			server.requestTimeout = 5000;
			server.headersTimeout = 5000;
			await new Promise<void>((resolve, reject) => {
				server.once("error", reject);
				server.listen(0, "127.0.0.1", resolve);
			});
			const address = server.address();
			if (!address || typeof address === "string")
				throw new Error("No local preview port.");
			this.port = address.port;
			server.unref();
		})();
		try {
			await this.starting;
		} finally {
			this.starting = undefined;
		}
	}
	async open(saved: SavedArtifact): Promise<void> {
		if (this.closed) throw new Error("Source inspection host is closed.");
		await this.start();
		if (this.closed) throw new Error("Source inspection host is closed.");
		for (const [key, value] of this.pages)
			if (value.expires < Date.now()) this.pages.delete(key);
		if (this.pages.size >= 8)
			this.pages.delete(this.pages.keys().next().value ?? "");
		const key = `/p/${randomUUID()}`;
		this.pages.set(key, {
			page: sourceInspectionPage(saved),
			expires: Date.now() + 15 * 60 * 1000,
		});
		try {
			await this.launchBrowser(`http://127.0.0.1:${this.port}${key}`);
		} catch (error) {
			this.pages.delete(key);
			throw error;
		}
	}
	async close(): Promise<void> {
		// Revoke capabilities synchronously, including while the listener is starting.
		this.closed = true;
		this.pages.clear();
		await this.starting?.catch(() => {});
		const server = this.server;
		this.server = undefined;
		if (!server?.listening) return;
		server.closeAllConnections();
		await new Promise<void>((resolve, reject) =>
			server.close((error) => (error ? reject(error) : resolve())),
		);
	}
}

/** Explicit export only. Never overwrite or create a directory on the user's behalf. */
export async function exportArtifactSource(
	store: NativeArtifactStore,
	id: string,
	revision: string,
	destination: string,
): Promise<string> {
	if (path.extname(destination).toLowerCase() !== ".html")
		throw new Error("Choose an explicit .html export destination.");
	const parent = await realpath(path.dirname(path.resolve(destination)));
	const target = path.join(parent, path.basename(destination));
	if (
		target
			.split(path.sep)
			.some((part) =>
				/^(?:\.git|\.twin-sparrow|\.aurelian|personal|\.ssh|\.aws)$/i.test(
					part,
				),
			)
	)
		throw new Error("Sensitive export destination is not admitted.");
	const saved = await store.read(id, revision);
	const temporary = path.join(parent, `.native-export-${randomUUID()}.tmp`);
	const handle = await open(
		temporary,
		constants.O_CREAT |
			constants.O_EXCL |
			constants.O_WRONLY |
			constants.O_NOFOLLOW,
		0o600,
	);
	try {
		await handle.writeFile(saved.source, "utf8");
		await handle.sync();
		// A same-directory hard link publishes the complete source atomically, never overwriting a destination.
		await link(temporary, target);
	} finally {
		await handle.close();
		await rm(temporary, { force: true });
	}
	return target;
}
