import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type McpServerTransport = "http" | "sse";

export interface McpServerDefinition {
	name: string;
	type: McpServerTransport;
	url: string;
	timeoutMs: number;
	headers?: Record<string, string>;
}

export interface McpConfigDiagnostic {
	type: "warning" | "error";
	message: string;
	path?: string;
}

export interface McpConfigLoadResult {
	path: string;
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

function isValidUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return url.protocol === "http:" || url.protocol === "https:";
	} catch {
		return false;
	}
}

export function getMcpConfigPath(cwd: string): string {
	return join(cwd, MCP_CONFIG_FILE);
}

export function loadMcpConfig(cwd: string): McpConfigLoadResult {
	const configPath = getMcpConfigPath(cwd);
	const diagnostics: McpConfigDiagnostic[] = [];

	if (!existsSync(configPath)) {
		return { path: configPath, servers: [], diagnostics };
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
		return { path: configPath, servers: [], diagnostics };
	}

	if (!isRecord(parsed) || !isRecord(parsed.mcpServers)) {
		diagnostics.push({
			type: "error",
			path: configPath,
			message: `${MCP_CONFIG_FILE} must contain an object field named "mcpServers"`,
		});
		return { path: configPath, servers: [], diagnostics };
	}

	const servers: McpServerDefinition[] = [];
	for (const [name, rawServer] of Object.entries(parsed.mcpServers)) {
		if (!isRecord(rawServer)) {
			diagnostics.push({
				type: "warning",
				path: configPath,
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
				path: configPath,
				message: `Skipping MCP server "${name}": only "http" and "sse" transports are supported`,
			});
			continue;
		}

		if (typeof rawServer.url !== "string" || !isValidUrl(rawServer.url)) {
			diagnostics.push({
				type: "warning",
				path: configPath,
				message: `Skipping MCP server "${name}": missing or invalid url`,
			});
			continue;
		}

		const headers = readStringRecord(rawServer.headers);
		if (rawServer.headers !== undefined && !headers) {
			diagnostics.push({
				type: "warning",
				path: configPath,
				message: `Skipping MCP server "${name}": headers must be string values`,
			});
			continue;
		}
		const { headers: resolvedHeaders, missingVariables } =
			resolveHeaderEnvironmentReferences(headers);
		if (missingVariables.length > 0) {
			diagnostics.push({
				type: "warning",
				path: configPath,
				message: `Skipping MCP server "${name}": missing environment ${missingVariables.length === 1 ? "variable" : "variables"} ${missingVariables.join(", ")}`,
			});
			continue;
		}

		servers.push({
			name,
			type,
			url: rawServer.url,
			timeoutMs: normalizeTimeoutMs(rawServer.timeoutMs),
			...(resolvedHeaders ? { headers: resolvedHeaders } : {}),
		});
	}

	return { path: configPath, servers, diagnostics };
}
