import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import type { AuthStorage } from "../auth-storage.js";
import type { McpServerDefinition } from "./mcp-config.js";
import {
	extractAuthorizationCode,
	type McpAuthorizationRequest,
	TwinSparrowMcpOAuthProvider,
} from "./mcp-oauth-provider.js";
import {
	callModernMcpTool,
	isModernMcpRequired,
	listModernMcpTools,
} from "./mcp-modern-http.js";

export interface McpToolClient {
	listTools(server: McpServerDefinition, signal?: AbortSignal): Promise<Tool[]>;
	callTool(
		server: McpServerDefinition,
		toolName: string,
		args: Record<string, unknown>,
		signal?: AbortSignal,
	): Promise<CallToolResult>;
	close(): Promise<void>;
}

export interface McpClientManagerOptions {
	authStorage?: AuthStorage;
	onAuthorizationUrl?: (request: McpAuthorizationRequest) => void;
}

interface McpConnection {
	client: Client;
	transport: Transport;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasMcpContent(value: unknown): value is CallToolResult {
	return isRecord(value) && Array.isArray(value.content);
}

export function formatMcpError(error: unknown, serverName: string): string {
	const message = error instanceof Error ? error.message : String(error);
	if (
		error instanceof UnauthorizedError ||
		message.toLowerCase().includes("unauthorized")
	) {
		// Signing in is the person's setting, not a task for the agent: say
		// where it is done, so an agent does not improvise an OAuth flow.
		return `MCP server "${serverName}" requires sign-in. Ask the user to sign in from 2041's Settings › Plugins & MCP, or to run \`twin-sparrow mcp login ${serverName}\` in a terminal; then /mcp reload. Do not try to complete the sign-in yourself.`;
	}
	if (error instanceof Error) {
		return `MCP server "${serverName}" failed: ${error.message}`;
	}
	return `MCP server "${serverName}" failed: ${String(error)}`;
}

export class McpClientManager implements McpToolClient {
	private readonly connections = new Map<string, Promise<McpConnection>>();
	private readonly modernServers = new Set<string>();
	private readonly authStorage: AuthStorage | undefined;
	private readonly onAuthorizationUrl: McpClientManagerOptions["onAuthorizationUrl"];

	constructor(options: McpClientManagerOptions = {}) {
		this.authStorage = options.authStorage;
		this.onAuthorizationUrl = options.onAuthorizationUrl;
	}

	private usesModernProtocol(server: McpServerDefinition): boolean {
		return (
			server.protocol === "modern" || this.modernServers.has(server.name)
		);
	}

	async listTools(
		server: McpServerDefinition,
		signal?: AbortSignal,
	): Promise<Tool[]> {
		if (this.usesModernProtocol(server)) {
			return listModernMcpTools(server, signal);
		}
		try {
			const connection = await this.getConnection(server, signal);
			const result = await connection.client.listTools(undefined, {
				signal,
				timeout: server.timeoutMs,
				maxTotalTimeout: server.timeoutMs,
			});
			return result.tools;
		} catch (error) {
			if (server.protocol === "legacy" || !isModernMcpRequired(error)) {
				throw error;
			}
			this.modernServers.add(server.name);
			this.connections.delete(server.name);
			return listModernMcpTools(server, signal);
		}
	}

	async callTool(
		server: McpServerDefinition,
		toolName: string,
		args: Record<string, unknown>,
		signal?: AbortSignal,
	): Promise<CallToolResult> {
		if (this.usesModernProtocol(server)) {
			return callModernMcpTool(server, toolName, args, signal);
		}
		let result: unknown;
		try {
			const connection = await this.getConnection(server, signal);
			result = await connection.client.callTool(
				{ name: toolName, arguments: args },
				undefined,
				{
					signal,
					timeout: server.timeoutMs,
					maxTotalTimeout: server.timeoutMs,
				},
			);
		} catch (error) {
			if (server.protocol === "legacy" || !isModernMcpRequired(error)) {
				throw error;
			}
			this.modernServers.add(server.name);
			this.connections.delete(server.name);
			return callModernMcpTool(server, toolName, args, signal);
		}
		if (hasMcpContent(result)) {
			return result;
		}
		const compatibilityResult = isRecord(result) ? result : {};
		return {
			content: [
				{
					type: "text",
					text: JSON.stringify(
						compatibilityResult.toolResult ?? compatibilityResult,
						null,
						2,
					),
				},
			],
			_meta: isRecord(compatibilityResult._meta)
				? compatibilityResult._meta
				: undefined,
		};
	}

	async finishAuth(server: McpServerDefinition, input: string): Promise<void> {
		const code = extractAuthorizationCode(input);
		if (!code) {
			throw new Error("Missing MCP OAuth authorization code");
		}
		const transport = this.createTransport(server);
		if (server.type === "sse") {
			await (transport as SSEClientTransport).finishAuth(code);
		} else {
			await (transport as StreamableHTTPClientTransport).finishAuth(code);
		}
		this.connections.delete(server.name);
		await transport.close();
	}

	async close(): Promise<void> {
		const connections = await Promise.allSettled(this.connections.values());
		this.connections.clear();
		await Promise.allSettled(
			connections.flatMap((result) =>
				result.status === "fulfilled" ? [result.value.transport.close()] : [],
			),
		);
	}

	private getConnection(
		server: McpServerDefinition,
		signal?: AbortSignal,
	): Promise<McpConnection> {
		const existing = this.connections.get(server.name);
		if (existing) {
			return existing;
		}

		const connectionPromise = this.connect(server, signal).catch(
			(error: unknown) => {
				this.connections.delete(server.name);
				throw error;
			},
		);
		this.connections.set(server.name, connectionPromise);
		return connectionPromise;
	}

	private async connect(
		server: McpServerDefinition,
		signal?: AbortSignal,
	): Promise<McpConnection> {
		const client = new Client({ name: "twin-sparrow", version: "0.65.0" });
		const transport = this.createTransport(server);
		await client.connect(transport, {
			signal,
			timeout: server.timeoutMs,
			maxTotalTimeout: server.timeoutMs,
		});
		return { client, transport };
	}

	private createTransport(server: McpServerDefinition): Transport {
		const requestInit = server.headers
			? { headers: server.headers }
			: undefined;
		const authProvider = this.authStorage
			? new TwinSparrowMcpOAuthProvider({
					server,
					authStorage: this.authStorage,
					onAuthorizationUrl: this.onAuthorizationUrl,
				})
			: undefined;
		if (server.type === "sse") {
			return new SSEClientTransport(new URL(server.url), {
				requestInit,
				authProvider,
			});
		}
		return new StreamableHTTPClientTransport(new URL(server.url), {
			requestInit,
			authProvider,
		});
	}
}
