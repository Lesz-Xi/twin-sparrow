import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import {
	createServer,
	type IncomingMessage,
	type Server,
	type ServerResponse,
} from "node:http";
import * as path from "node:path";
import { getAgentDir, getPackageDir } from "../../config.js";
import type { ExtensionAPI, ExtensionContext } from "../extensions/types.js";
import { decodeInventoryHeader, formatInventoryBlock } from "./inventory.js";

const HOST = "127.0.0.1";
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const DRAW_ASSET_DIR = path.join(
	getPackageDir(),
	"dist",
	"core",
	"draw",
	"assets",
);

class DrawHttpError extends Error {
	constructor(
		readonly statusCode: number,
		message: string,
	) {
		super(message);
	}
}

export interface DrawingAttachment {
	readonly readablePath: string;
	readonly size: number;
	readonly capturedAt: string;
	readonly label: string;
	/**
	 * Optional preformatted `components: …` line describing the semantic UI
	 * elements on the canvas. Appended verbatim after `readable_path:`; the
	 * resolver leaves it untouched, so it reaches the model as readable text.
	 */
	readonly componentsBlock?: string;
}

export function appendDrawingAttachmentToEditor(
	text: string,
	attachment: DrawingAttachment,
): string {
	const separator = text.length === 0 || /\s$/.test(text) ? "" : "\n";
	const components = attachment.componentsBlock
		? `\n  ${attachment.componentsBlock}`
		: "";
	return `${text}${separator}[${attachment.label}]\n\n[Attached files]\n◫ ${attachment.label} · drawing · ${attachment.size} B\n  source: drawing\n  captured_at: ${attachment.capturedAt}\n  readable_path: ${attachment.readablePath}${components}`;
}

function isPng(buffer: Buffer): boolean {
	return (
		buffer.length >= 8 &&
		buffer
			.subarray(0, 8)
			.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
	);
}

async function readRequestBody(req: IncomingMessage): Promise<Buffer> {
	const chunks: Buffer[] = [];
	let total = 0;
	for await (const chunk of req) {
		const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		total += buffer.length;
		if (total > MAX_UPLOAD_BYTES) {
			throw new DrawHttpError(413, "Drawing exceeds the 50 MB upload limit.");
		}
		chunks.push(buffer);
	}
	return Buffer.concat(chunks);
}

function send(
	res: ServerResponse,
	status: number,
	value: string,
	contentType = "text/plain; charset=utf-8",
): void {
	res.writeHead(status, {
		"Content-Type": contentType,
		"Cache-Control": "no-store",
	});
	res.end(value);
}

function openBrowser(url: string): Promise<void> {
	const command =
		process.platform === "darwin"
			? "open"
			: process.platform === "win32"
				? "cmd"
				: "xdg-open";
	const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, { detached: true, stdio: "ignore" });
		child.once("error", reject);
		child.once("spawn", () => {
			child.unref();
			resolve();
		});
	});
}

export class DrawingServer {
	private server: Server | undefined;
	private token = randomUUID();
	private baseUrl: string | undefined;
	private context: ExtensionContext | undefined;

	/**
	 * @param launchBrowser injectable browser opener; defaults to the real
	 *   `open`/`xdg-open` spawn. Tests inject a no-op to start the server without
	 *   opening a browser (and to capture the served URL).
	 */
	constructor(
		private readonly launchBrowser: (url: string) => Promise<void> = openBrowser,
	) {}

	async open(ctx: ExtensionContext): Promise<void> {
		this.context = ctx;
		const baseUrl = await this.ensureServer();
		ctx.ui.setStatus("draw", "Sketch open");
		try {
			await this.launchBrowser(
				`${baseUrl}/draw?token=${encodeURIComponent(this.token)}`,
			);
			ctx.ui.notify(
				"Sketch canvas opened. Submit it to attach the drawing to this prompt.",
				"info",
			);
		} catch (error) {
			ctx.ui.setStatus("draw", undefined);
			const message = error instanceof Error ? error.message : String(error);
			ctx.ui.notify(`Could not open the sketch canvas: ${message}`, "error");
		}
	}

	async close(): Promise<void> {
		this.context?.ui.setStatus("draw", undefined);
		this.context = undefined;
		if (!this.server) return;
		const server = this.server;
		this.server = undefined;
		this.baseUrl = undefined;
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}

	private async ensureServer(): Promise<string> {
		if (this.baseUrl) return this.baseUrl;
		this.token = randomUUID();
		this.server = createServer((req, res) => void this.handle(req, res));
		await new Promise<void>((resolve, reject) => {
			this.server?.once("error", reject);
			this.server?.listen(0, HOST, resolve);
		});
		const address = this.server.address();
		if (!address || typeof address === "string")
			throw new Error("Could not allocate a local sketch server.");
		this.baseUrl = `http://${HOST}:${address.port}`;
		return this.baseUrl;
	}

	private authorized(req: IncomingMessage): boolean {
		const url = new URL(req.url ?? "/", `http://${HOST}`);
		return url.searchParams.get("token") === this.token;
	}

	private async handle(
		req: IncomingMessage,
		res: ServerResponse,
	): Promise<void> {
		try {
			const url = new URL(req.url ?? "/", `http://${HOST}`);
			if (req.method === "GET" && url.pathname === "/favicon.ico") {
				return send(res, 204, "");
			}
			if (!this.authorized(req)) return send(res, 403, "Forbidden");
			if (
				req.method === "GET" &&
				(url.pathname === "/" || url.pathname === "/draw")
			)
				return send(
					res,
					200,
					renderPage(this.token),
					"text/html; charset=utf-8",
				);
			if (req.method === "GET" && url.pathname === "/assets/draw.js")
				return this.sendAsset(res, "draw.js", "text/javascript; charset=utf-8");
			if (req.method === "GET" && url.pathname === "/assets/draw.css")
				return this.sendAsset(res, "draw.css", "text/css; charset=utf-8");
			if (req.method === "POST" && url.pathname === "/submit")
				return this.submit(req, res);
			return send(res, 404, "Not found");
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			const status = error instanceof DrawHttpError ? error.statusCode : 500;
			send(
				res,
				status,
				JSON.stringify({ ok: false, error: message }),
				"application/json",
			);
		}
	}

	private async sendAsset(
		res: ServerResponse,
		name: string,
		type: string,
	): Promise<void> {
		try {
			send(
				res,
				200,
				await fs.readFile(path.join(DRAW_ASSET_DIR, name), "utf8"),
				type,
			);
		} catch {
			send(
				res,
				503,
				"Sketch assets are unavailable. Rebuild Twin-Sparrow before using /draw.",
			);
		}
	}

	private async submit(
		req: IncomingMessage,
		res: ServerResponse,
	): Promise<void> {
		const body = await readRequestBody(req);
		if (body.length === 0)
			return send(
				res,
				400,
				JSON.stringify({ ok: false, error: "Empty drawing upload." }),
				"application/json",
			);
		if (!isPng(body))
			return send(
				res,
				415,
				JSON.stringify({ ok: false, error: "Expected a PNG drawing." }),
				"application/json",
			);
		const ctx = this.context;
		if (!ctx?.hasUI)
			return send(
				res,
				409,
				JSON.stringify({
					ok: false,
					error: "No interactive Twin-Sparrow session is available.",
				}),
				"application/json",
			);
		const capturedAt = new Date().toISOString();
		const attachmentDir = path.join(
			getAgentDir(),
			"attachments",
			ctx.sessionManager.getSessionId(),
			`${Date.now()}-${randomUUID().slice(0, 8)}`,
		);
		await fs.mkdir(attachmentDir, { recursive: true });
		const readablePath = path.join(attachmentDir, "sketch.png");
		await fs.writeFile(readablePath, body, { mode: 0o600 });
		const label = `Sketch — ${capturedAt.slice(11, 16)}`;
		// Best-effort: a malformed or oversized inventory header must never drop
		// the drawing, so decode defensively and fall back to no components.
		const inventoryHeader = req.headers["x-twin-draw-inventory"];
		const inventory = decodeInventoryHeader(
			Array.isArray(inventoryHeader) ? inventoryHeader[0] : inventoryHeader,
		);
		const componentsBlock = inventory
			? formatInventoryBlock(inventory) || undefined
			: undefined;
		ctx.ui.setEditorText(
			appendDrawingAttachmentToEditor(ctx.ui.getEditorText(), {
				readablePath,
				size: body.length,
				capturedAt,
				label,
				componentsBlock,
			}),
		);
		ctx.ui.setStatus("draw", "Sketch attached");
		ctx.ui.notify(`Attached ${label} to the current prompt.`, "info");
		send(res, 200, JSON.stringify({ ok: true, label }), "application/json");
	}
}

function renderPage(token: string): string {
	return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/draw.css?token=${encodeURIComponent(token)}"></head><body><div id="root"></div><button id="theme-toggle" type="button" aria-label="Toggle dark mode" title="Toggle dark mode">☾</button><button id="submit" type="button">Attach sketch</button><script>window.__TWIN_DRAW_TOKEN__=${JSON.stringify(token)}</script><script type="module" src="/assets/draw.js?token=${encodeURIComponent(token)}"></script></body></html>`;
}

export default function drawExtension(pi: ExtensionAPI): void {
	const drawingServer = new DrawingServer();
	const open = async (ctx: ExtensionContext) => drawingServer.open(ctx);
	pi.registerCommand("draw", {
		description:
			"Open a local sketch canvas and attach its PNG to the current prompt",
		handler: async (_args, ctx) => open(ctx),
	});
	pi.registerShortcut("ctrl+alt+d", {
		description: "Open the sketch canvas",
		handler: open,
	});
	pi.on("session_shutdown", async () => drawingServer.close());
}
