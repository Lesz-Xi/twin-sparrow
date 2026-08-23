import { AuthStorage } from "../auth-storage.js";
import type { ExtensionAPI } from "../extensions/types.js";
import { formatMcpError, McpClientManager } from "./mcp-client.js";
import {
	loadMcpConfig,
	type McpConfigDiagnostic,
	type McpServerDefinition,
} from "./mcp-config.js";
import { McpLocalCallbackServer } from "./mcp-local-callback.js";
import { getMcpOAuthStorageKey } from "./mcp-oauth-provider.js";
import { createMcpToolDefinitions } from "./mcp-tool-adapter.js";

interface McpExtensionStatus {
	configPaths: string[];
	loadedConfigPaths: string[];
	servers: McpServerDefinition[];
	registeredToolCount: number;
	diagnostics: string[];
	authorizationUrls: Map<string, string>;
	lastLoadedAt: number | undefined;
}

interface McpAuthContext {
	modelRegistry?: { authStorage: AuthStorage };
}

function formatDiagnostic(diagnostic: McpConfigDiagnostic): string {
	const source = diagnostic.path ? ` (${diagnostic.path})` : "";
	return `${diagnostic.type}: ${diagnostic.message}${source}`;
}

function createEmptyStatus(): McpExtensionStatus {
	return {
		configPaths: [],
		loadedConfigPaths: [],
		servers: [],
		registeredToolCount: 0,
		diagnostics: [],
		authorizationUrls: new Map(),
		lastLoadedAt: undefined,
	};
}

function formatStatus(status: McpExtensionStatus): string {
	const lines = ["MCP status"];
	lines.push(`loaded configs: ${status.loadedConfigPaths.length}`);
	for (const configPath of status.loadedConfigPaths) {
		lines.push(`- ${configPath}`);
	}
	if (status.loadedConfigPaths.length === 0 && status.configPaths.length > 0) {
		lines.push("searched configs:");
		for (const configPath of status.configPaths) {
			lines.push(`- ${configPath}`);
		}
	}
	lines.push(`servers: ${status.servers.length}`);
	lines.push(`registered tools: ${status.registeredToolCount}`);
	if (status.servers.length > 0) {
		lines.push("configured servers:");
		for (const server of status.servers) {
			lines.push(`- ${server.name} (${server.type}) ${server.url}`);
		}
	}
	if (status.authorizationUrls.size > 0) {
		lines.push("authorization required:");
		for (const [serverName, authorizationUrl] of status.authorizationUrls) {
			lines.push(
				`- ${serverName}: open this URL. The localhost callback should finish auth automatically; if not, run /mcp auth ${serverName} <code-or-redirect-url>`,
			);
			lines.push(`  ${authorizationUrl}`);
		}
	}
	if (status.diagnostics.length > 0) {
		lines.push("diagnostics:");
		for (const diagnostic of status.diagnostics) {
			lines.push(`- ${diagnostic}`);
		}
	}
	if (status.lastLoadedAt !== undefined) {
		lines.push(
			`last loaded: ${new Date(status.lastLoadedAt).toLocaleString()}`,
		);
	}
	return lines.join("\n");
}

function findServer(
	status: McpExtensionStatus,
	name: string,
): McpServerDefinition | undefined {
	return status.servers.find((server) => server.name === name);
}

export default function mcpExtension(pi: ExtensionAPI): void {
	let status = createEmptyStatus();
	let authStorage: AuthStorage | undefined;
	let client: McpClientManager | undefined;
	let lastCwd: string | undefined;
	const callbackServer = new McpLocalCallbackServer();

	function getAuthStorage(ctx?: McpAuthContext): AuthStorage {
		authStorage ??= ctx?.modelRegistry?.authStorage ?? AuthStorage.create();
		return authStorage;
	}

	function getClient(ctx?: McpAuthContext): McpClientManager {
		client ??= new McpClientManager({
			authStorage: getAuthStorage(ctx),
			onAuthorizationUrl: (request) => {
				status.authorizationUrls.set(
					request.serverName,
					request.authorizationUrl,
				);
				const server = findServer(status, request.serverName);
				if (!server) {
					return;
				}
				void callbackServer
					.register({
						server,
						expectedState: request.state,
						onCode: async (code) => {
							const storage = getAuthStorage(ctx);
							const manager = getClient(ctx);
							await manager.finishAuth(server, code);
							status.authorizationUrls.delete(server.name);
							if (lastCwd) {
								await discover(lastCwd, storage, manager);
							} else {
								status.diagnostics.push(
									`MCP auth completed for ${server.name}. Run /mcp reload to load tools.`,
								);
							}
						},
					})
					.then((result) => {
						if (!result.listening && result.message) {
							status.diagnostics.push(
								`MCP localhost callback unavailable: ${result.message}. Use /mcp auth ${server.name} <code-or-redirect-url>.`,
							);
						}
					});
			},
		});
		return client;
	}

	function refreshAuthorizationUrlsFromStorage(
		nextStatus: McpExtensionStatus,
		storage: AuthStorage,
	): void {
		for (const server of nextStatus.servers) {
			const credential = storage.getMcpOAuth(
				getMcpOAuthStorageKey(server.name),
			);
			if (credential?.authorizationUrl) {
				nextStatus.authorizationUrls.set(
					server.name,
					credential.authorizationUrl,
				);
			}
		}
	}

	async function discover(
		cwd: string,
		storage: AuthStorage,
		manager: McpClientManager,
		signal?: AbortSignal,
	): Promise<McpExtensionStatus> {
		lastCwd = cwd;
		storage.reload();
		const config = loadMcpConfig(cwd);
		const nextStatus: McpExtensionStatus = {
			configPaths: config.paths,
			loadedConfigPaths: config.loadedPaths,
			servers: config.servers,
			registeredToolCount: 0,
			diagnostics: config.diagnostics.map(formatDiagnostic),
			authorizationUrls: new Map(),
			lastLoadedAt: Date.now(),
		};
		refreshAuthorizationUrlsFromStorage(nextStatus, storage);
		status = nextStatus;

		// Parallel discovery — sequential listTools was a major interactive startup stall
		// when multiple MCP servers were slow or unreachable.
		const serverResults = await Promise.all(
			config.servers.map(async (server) => {
				try {
					const remoteTools = await manager.listTools(server, signal);
					const { definitions, diagnostics } = createMcpToolDefinitions(
						server,
						remoteTools,
						manager,
					);
					return {
						server,
						ok: true as const,
						definitions,
						diagnostics,
					};
				} catch (error) {
					return {
						server,
						ok: false as const,
						error,
					};
				}
			}),
		);

		for (const result of serverResults) {
			if (result.ok) {
				for (const definition of result.definitions) {
					pi.registerTool(definition);
				}
				nextStatus.registeredToolCount += result.definitions.length;
				nextStatus.diagnostics.push(...result.diagnostics);
				nextStatus.authorizationUrls.delete(result.server.name);
				continue;
			}
			nextStatus.diagnostics.push(
				formatMcpError(result.error, result.server.name),
			);
			const credential = storage.getMcpOAuth(
				getMcpOAuthStorageKey(result.server.name),
			);
			if (credential?.authorizationUrl) {
				nextStatus.authorizationUrls.set(
					result.server.name,
					credential.authorizationUrl,
				);
			}
		}

		status = nextStatus;
		return nextStatus;
	}

	pi.registerCommand("mcp", {
		description:
			"Inspect, authenticate, or reload Model Context Protocol server tools",
		getArgumentCompletions: (argumentPrefix) => {
			const options = ["status", "reload", "auth", "logout"];
			return options
				.filter((option) =>
					option.startsWith(argumentPrefix.trim().toLowerCase()),
				)
				.map((option) => ({ value: option, label: option }));
		},
		handler: async (args, ctx) => {
			const [command = "status", serverName = "", ...rest] = args
				.trim()
				.split(/\s+/)
				.filter(Boolean);
			if (command === "status") {
				ctx.ui.notify(
					formatStatus(status),
					status.diagnostics.length > 0 ? "warning" : "info",
				);
				return;
			}
			if (command === "reload") {
				await ctx.waitForIdle();
				await ctx.reload();
				ctx.ui.notify(
					"MCP configuration reloaded. Run /mcp status to inspect registered tools.",
					"info",
				);
				return;
			}
			if (command === "auth") {
				const server = findServer(status, serverName);
				const codeOrUrl = rest.join(" ").trim();
				if (!server || !codeOrUrl) {
					ctx.ui.notify(
						"Usage: /mcp auth <server> <code-or-redirect-url>",
						"warning",
					);
					return;
				}
				await ctx.waitForIdle();
				try {
					await getClient(ctx).finishAuth(server, codeOrUrl);
					status.authorizationUrls.delete(server.name);
					await ctx.reload();
					ctx.ui.notify(
						`MCP auth completed for ${server.name}. Tools reloaded.`,
						"info",
					);
				} catch (error) {
					ctx.ui.notify(formatMcpError(error, server.name), "error");
				}
				return;
			}
			if (command === "logout") {
				const server = findServer(status, serverName);
				if (!server) {
					ctx.ui.notify("Usage: /mcp logout <server>", "warning");
					return;
				}
				getAuthStorage(ctx).remove(getMcpOAuthStorageKey(server.name));
				status.authorizationUrls.delete(server.name);
				await getClient(ctx).close();
				await ctx.reload();
				ctx.ui.notify(`MCP auth removed for ${server.name}.`, "info");
				return;
			}
			ctx.ui.notify(
				"Usage: /mcp status | /mcp reload | /mcp auth <server> <code-or-redirect-url> | /mcp logout <server>",
				"warning",
			);
		},
	});

	pi.on("session_start", (_event, ctx) => {
		// Non-blocking: MCP listTools/connect can take several seconds (or hang on
		// dead servers). Awaiting here gated bindExtensions → setupAutocomplete →
		// the interactive input loop, so `/` slash commands felt broken for 5–6s.
		// Tools still register via pi.registerTool → refreshTools when discovery finishes.
		const storage = getAuthStorage(ctx);
		const manager = getClient(ctx);
		void discover(ctx.cwd, storage, manager, ctx.signal).catch((error) => {
			status.diagnostics.push(formatMcpError(error, "startup"));
		});
	});

	pi.on("session_shutdown", async () => {
		await callbackServer.close();
		await client?.close();
	});
}
