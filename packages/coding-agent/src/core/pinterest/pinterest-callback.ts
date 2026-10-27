import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type Server } from "node:http";
import { PINTEREST_REDIRECT_URI } from "./pinterest-client.js";

export class PinterestCallback {
	private server?: Server;
	private timeout?: NodeJS.Timeout;
	constructor(private readonly port = 39394) {}

	async start(
		onCode: (code: string) => Promise<void>,
	): Promise<{ state: string; url: string }> {
		await this.close();
		const state = randomBytes(32).toString("hex");
		const expectedPath = new URL(PINTEREST_REDIRECT_URI).pathname;
		const server = createServer((request, response) => {
			const url = new URL(request.url ?? "/", `http://localhost:${this.port}`);
			response.setHeader("Content-Type", "text/plain; charset=utf-8");
			response.setHeader("Cache-Control", "no-store");
			response.setHeader("Referrer-Policy", "no-referrer");
			if (request.method !== "GET" || url.pathname !== expectedPath) {
				response.writeHead(404).end("Not found");
				return;
			}
			const supplied = url.searchParams.get("state") ?? "";
			const valid =
				/^[0-9a-f]{64}$/.test(supplied) &&
				timingSafeEqual(
					Buffer.from(supplied, "ascii"),
					Buffer.from(state, "ascii"),
				);
			if (!valid) {
				response.writeHead(400).end("Invalid authorization state");
				return;
			}
			const code = url.searchParams.get("code");
			if (!code || url.searchParams.has("error")) {
				response
					.writeHead(400)
					.end("Pinterest authorization was declined or no code was returned");
				return;
			}
			// Consume before exchange: never accept a second callback with the same state.
			if (!this.server || this.server !== server) {
				response.writeHead(410).end("Authorization no longer pending");
				return;
			}
			this.server = undefined;
			void onCode(code)
				.then(
					() =>
						response
							.writeHead(200)
							.end("Pinterest connected. Return to Twin-Sparrow."),
					() =>
						response
							.writeHead(502)
							.end(
								"Pinterest authorization failed. Return to Twin-Sparrow and retry.",
							),
				)
				.finally(() => {
					if (this.timeout) clearTimeout(this.timeout);
					this.timeout = undefined;
					server.close();
				});
		});
		try {
			await new Promise<void>((resolve, reject) => {
				server.once("error", reject);
				server.listen(this.port, "127.0.0.1", () => {
					server.off("error", reject);
					resolve();
				});
			});
		} catch {
			throw new Error(`Pinterest callback port ${this.port} is unavailable.`);
		}
		this.server = server;
		this.timeout = setTimeout(
			() => {
				void this.close();
			},
			10 * 60 * 1000,
		);
		this.timeout.unref();
		return { state, url: `http://localhost:${this.port}${expectedPath}` };
	}

	async close(): Promise<void> {
		if (this.timeout) clearTimeout(this.timeout);
		this.timeout = undefined;
		const server = this.server;
		this.server = undefined;
		if (server)
			await new Promise<void>((resolve) => server.close(() => resolve()));
	}
}
