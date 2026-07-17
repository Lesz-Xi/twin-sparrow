import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { McpServerDefinition } from "./mcp-config.js";
import {
	getServerNameFromMcpOAuthState,
	MCP_CALLBACK_HOST,
	MCP_CALLBACK_PATH,
	MCP_CALLBACK_PORT,
} from "./mcp-oauth-provider.js";

export interface McpLocalCallbackRegistration {
	server: McpServerDefinition;
	expectedState: string;
	onCode: (code: string) => Promise<void>;
}

export interface McpLocalCallbackServerOptions {
	port?: number;
}

export interface McpLocalCallbackStartResult {
	listening: boolean;
	url: string;
	message?: string;
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

export class McpLocalCallbackServer {
	private server: Server | undefined;
	private readonly registrations = new Map<
		string,
		McpLocalCallbackRegistration
	>();
	private startPromise: Promise<McpLocalCallbackStartResult> | undefined;
	private readonly configuredPort: number;
	private activePort: number;

	constructor(options: McpLocalCallbackServerOptions = {}) {
		this.configuredPort = options.port ?? MCP_CALLBACK_PORT;
		this.activePort = this.configuredPort;
	}

	register(
		registration: McpLocalCallbackRegistration,
	): Promise<McpLocalCallbackStartResult> {
		this.registrations.set(registration.server.name, registration);
		return this.start();
	}

	async close(): Promise<void> {
		this.registrations.clear();
		const activeServer = this.server;
		this.server = undefined;
		this.startPromise = undefined;
		this.activePort = this.configuredPort;
		if (!activeServer) {
			return;
		}
		await new Promise<void>((resolve, reject) => {
			activeServer.close((error) => {
				if (error) {
					reject(error);
					return;
				}
				resolve();
			});
		});
	}

	private callbackUrl(): string {
		return `http://${MCP_CALLBACK_HOST}:${this.activePort}${MCP_CALLBACK_PATH}`;
	}

	private start(): Promise<McpLocalCallbackStartResult> {
		if (this.server?.listening) {
			return Promise.resolve({ listening: true, url: this.callbackUrl() });
		}
		this.startPromise ??= new Promise<McpLocalCallbackStartResult>(
			(resolve) => {
				const server = createServer((request, response) => {
					void this.handleRequest(request.url ?? "", response);
				});
				server.once("error", (error: NodeJS.ErrnoException) => {
					this.server = undefined;
					this.startPromise = undefined;
					resolve({
						listening: false,
						url: this.callbackUrl(),
						message:
							error.code === "EADDRINUSE"
								? `${this.callbackUrl()} is already in use`
								: error.message,
					});
				});
				server.listen(this.configuredPort, MCP_CALLBACK_HOST, () => {
					this.server = server;
					const address = server.address() as AddressInfo | null;
					if (address) {
						this.activePort = address.port;
					}
					resolve({ listening: true, url: this.callbackUrl() });
				});
			},
		);
		return this.startPromise;
	}

	private async handleRequest(
		requestUrl: string,
		response: ServerResponse,
	): Promise<void> {
		const url = new URL(requestUrl, this.callbackUrl());
		if (url.pathname !== MCP_CALLBACK_PATH) {
			response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
			response.end("Not found");
			return;
		}

		const error = url.searchParams.get("error");
		if (error) {
			const description = url.searchParams.get("error_description") ?? error;
			response.writeHead(400, { "content-type": "text/html; charset=utf-8" });
			response.end(
				`<h1>MCP authorization failed</h1><p>${escapeHtml(description)}</p>`,
			);
			return;
		}

		const code = url.searchParams.get("code");
		const state = url.searchParams.get("state");
		if (!code || !state) {
			response.writeHead(400, { "content-type": "text/html; charset=utf-8" });
			response.end(
				`<h1>MCP authorization failed</h1><p>Missing authorization ${code ? "state" : "code"}.</p>`,
			);
			return;
		}

		const serverNameFromState = getServerNameFromMcpOAuthState(state);
		const registration = serverNameFromState
			? this.registrations.get(serverNameFromState)
			: undefined;
		if (!registration || registration.expectedState !== state) {
			response.writeHead(400, { "content-type": "text/html; charset=utf-8" });
			response.end(
				"<h1>MCP authorization failed</h1><p>No pending MCP authorization matched this callback.</p>",
			);
			return;
		}

		try {
			await registration.onCode(code);
			this.registrations.delete(registration.server.name);
			response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
			response.end(
				`<h1>MCP authorization complete</h1><p>${escapeHtml(registration.server.name)} is connected. You can close this window and return to Twin-Sparrow.</p><script>setTimeout(() => window.close(), 1500);</script>`,
			);
		} catch (caught) {
			const message = caught instanceof Error ? caught.message : String(caught);
			response.writeHead(500, { "content-type": "text/html; charset=utf-8" });
			response.end(
				`<h1>MCP authorization failed</h1><p>${escapeHtml(message)}</p>`,
			);
		}
	}
}
