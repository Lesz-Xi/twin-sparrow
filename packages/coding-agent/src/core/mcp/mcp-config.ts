import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { getAgentDir } from "../../config.js";

export type McpServerTransport = "http" | "sse";
export type McpProtocol = "legacy" | "modern";

export interface McpServerDefinition {
	name: string;
	type: McpServerTransport;
	url: string;
	timeoutMs: number;
	headers?: Record<string, string>;
	/** Remote tool names allowed into the agent; omitted means all advertised tools. */
	tools?: readonly string[];
	/**
	 * `modern` is MCP 2026-07-28: stateless Streamable HTTP, no initialize.
	 * Hosted VGPU (`https://vgpu.sh/api/mcp`) requires this.
	 */
	protocol?: McpProtocol;
}

export interface McpConfigDiagnostic {
	type: "warning" | "error";
	message: string;
	path?: string;
}

export interface McpConfigLoadResult {
	/** Config locations considered, ordered from lowest to highest precedence. */
	paths: string[];
	/** Config files that existed and contained a valid mcpServers object. */
	loadedPaths: string[];
	servers: McpServerDefinition[];
	diagnostics: McpConfigDiagnostic[];
}

const DEFAULT_MCP_TIMEOUT_MS = 15_000;
const MCP_CONFIG_FILE = ".mcp.json";
const ENV_REFERENCE_PATTERN = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStringRecord(value: unknown): Record<string, string> | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const headers: Record<string, string> = {};
	for (const [key, rawValue] of Object.entries(value)) {
		if (typeof rawValue !== "string") {
			return undefined;
		}
		headers[key] = rawValue;
	}
	return headers;
}

function readToolAllowlist(value: unknown): readonly string[] | undefined {
	if (
		!Array.isArray(value) ||
		value.length === 0 ||
		!value.every(
			(name): name is string =>
				typeof name === "string" && name.trim() === name && name.length > 0,
		)
	) {
		return undefined;
	}
	return [...new Set(value)];
}

function resolveHeaderEnvironmentReferences(
	headers: Record<string, string> | undefined,
): { headers: Record<string, string> | undefined; missingVariables: string[] } {
	if (!headers) {
		return { headers: undefined, missingVariables: [] };
	}
	const resolved: Record<string, string> = {};
	const missingVariables: string[] = [];
	for (const [key, rawValue] of Object.entries(headers)) {
		const match = ENV_REFERENCE_PATTERN.exec(rawValue);
		if (!match) {
			resolved[key] = rawValue;
			continue;
		}
		const variableName = match[1];
		if (!variableName) {
			resolved[key] = rawValue;
			continue;
		}
		const environmentValue = process.env[variableName];
		if (!environmentValue) {
			missingVariables.push(variableName);
			continue;
		}
		resolved[key] = environmentValue;
	}
	return {
		headers: Object.keys(resolved).length > 0 ? resolved : undefined,
		missingVariables,
	};
}

function normalizeTimeoutMs(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
		return DEFAULT_MCP_TIMEOUT_MS;
	}
	return Math.floor(value);
}

function normalizeTransport(value: unknown): McpServerTransport | undefined {
	if (value === "http" || value === "streamable-http") {
		return "http";
	}
	if (value === "sse") {
		return "sse";
	}
	return undefined;
}

function normalizeProtocol(value: unknown): McpProtocol | undefined {
	if (value === "modern" || value === "2026-07-28") {
		return "modern";
	}
	if (value === "legacy") {
		return "legacy";
	}
	return undefined;
}

function isValidUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return url.protocol === "http:" || url.protocol === "https:";
	} catch {
		return false;
	}
}

export function getMcpConfigPath(cwd: string): string {
	return join(resolve(cwd), MCP_CONFIG_FILE);
}

/**
 * Resolve MCP config from a user-wide baseline and an optional project overlay.
 * Project entries replace user entries by server name. A project entry with
 * `disabled: true` therefore acts as an explicit tombstone for a global server.
 */
export function getMcpConfigPaths(
	cwd: string,
	agentDir: string = getAgentDir(),
): string[] {
	const globalPath = join(resolve(agentDir), MCP_CONFIG_FILE);
	const projectPath = getMcpConfigPath(cwd);
	return globalPath === projectPath ? [globalPath] : [globalPath, projectPath];
}

interface RawMcpServerEntry {
	path: string;
	value: unknown;
}

export function loadMcpConfig(
	cwd: string,
	agentDir: string = getAgentDir(),
): McpConfigLoadResult {
	const paths = getMcpConfigPaths(cwd, agentDir);
	const loadedPaths: string[] = [];
	const diagnostics: McpConfigDiagnostic[] = [];
	const mergedServers = new Map<string, RawMcpServerEntry>();

	for (const configPath of paths) {
		if (!existsSync(configPath)) {
			continue;
		}

		let parsed: unknown;
		try {
			parsed = JSON.parse(readFileSync(configPath, "utf-8"));
		} catch (error) {
			diagnostics.push({
				type: "error",
				path: configPath,
				message: `Could not parse ${MCP_CONFIG_FILE}: ${error instanceof Error ? error.message : String(error)}`,
			});
			continue;
		}

		if (!isRecord(parsed) || !isRecord(parsed.mcpServers)) {
			diagnostics.push({
				type: "error",
				path: configPath,
				message: `${MCP_CONFIG_FILE} must contain an object field named "mcpServers"`,
			});
			continue;
		}

		loadedPaths.push(configPath);
		for (const [name, value] of Object.entries(parsed.mcpServers)) {
			mergedServers.set(name, { path: configPath, value });
		}
	}

	const servers: McpServerDefinition[] = [];
	for (const [name, entry] of mergedServers) {
		const rawServer = entry.value;
		if (!isRecord(rawServer)) {
			diagnostics.push({
				type: "warning",
				path: entry.path,
				message: `Skipping MCP server "${name}": entry must be an object`,
			});
			continue;
		}
		if (rawServer.disabled === true) {
			continue;
		}

		const type = normalizeTransport(rawServer.type);
		if (!type) {
			diagnostics.push({
				type: "warning",
				path: entry.path,
				message: `Skipping MCP server "${name}": only "http" and "sse" transports are supported`,
			});
			continue;
		}

		if (typeof rawServer.url !== "string" || !isValidUrl(rawServer.url)) {
			diagnostics.push({
				type: "warning",
				path: entry.path,
				message: `Skipping MCP server "${name}": missing or invalid url`,
			});
			continue;
		}

		const headers = readStringRecord(rawServer.headers);
		if (rawServer.headers !== undefined && !headers) {
			diagnostics.push({
				type: "warning",
				path: entry.path,
				message: `Skipping MCP server "${name}": headers must be string values`,
			});
			continue;
		}
		const { headers: resolvedHeaders, missingVariables } =
			resolveHeaderEnvironmentReferences(headers);
		if (missingVariables.length > 0) {
			diagnostics.push({
				type: "warning",
				path: entry.path,
				message: `Skipping MCP server "${name}": missing environment ${missingVariables.length === 1 ? "variable" : "variables"} ${missingVariables.join(", ")}`,
			});
			continue;
		}

		const tools = readToolAllowlist(rawServer.tools);
		if (rawServer.tools !== undefined && !tools) {
			diagnostics.push({
				type: "warning",
				path: entry.path,
				message: `Skipping MCP server "${name}": tools must be a nonempty array of remote tool names`,
			});
			continue;
		}

		const protocol = normalizeProtocol(rawServer.protocol);
		servers.push({
			name,
			type,
			url: rawServer.url,
			timeoutMs: normalizeTimeoutMs(rawServer.timeoutMs),
			...(resolvedHeaders ? { headers: resolvedHeaders } : {}),
			...(tools ? { tools } : {}),
			...(protocol ? { protocol } : {}),
		});
	}

	return { paths, loadedPaths, servers, diagnostics };
}
