import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import type { McpServerDefinition } from "./mcp-config.js";

export const MCP_MODERN_PROTOCOL_VERSION = "2026-07-28";

const CLIENT_INFO = {
	name: "twin-sparrow",
	version: "0.65.0",
} as const;

let nextRequestId = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function modernMeta(): Record<string, unknown> {
	return {
		"io.modelcontextprotocol/protocolVersion": MCP_MODERN_PROTOCOL_VERSION,
		"io.modelcontextprotocol/clientInfo": CLIENT_INFO,
		"io.modelcontextprotocol/clientCapabilities": {},
	};
}

function mergeSignals(
	timeoutMs: number,
	signal?: AbortSignal,
): AbortSignal {
	const timeout =
		typeof AbortSignal.timeout === "function"
			? AbortSignal.timeout(timeoutMs)
			: undefined;
	if (signal && timeout && typeof AbortSignal.any === "function") {
		return AbortSignal.any([signal, timeout]);
	}
	return signal ?? timeout ?? new AbortController().signal;
}

async function parseJsonRpcBody(response: Response): Promise<unknown> {
	const contentType = response.headers.get("content-type") ?? "";
	const text = await response.text();
	if (!text.trim()) {
		throw new Error(
			`Empty MCP response (${response.status} ${response.statusText})`,
		);
	}
	if (contentType.includes("text/event-stream")) {
		let lastPayload: unknown;
		for (const line of text.split(/\r?\n/)) {
			if (!line.startsWith("data:")) continue;
			const payload = line.slice(5).trim();
			if (!payload || payload === "[DONE]") continue;
			lastPayload = JSON.parse(payload);
		}
		if (lastPayload === undefined) {
			throw new Error("Empty MCP SSE response");
		}
		return lastPayload;
	}
	return JSON.parse(text);
}

export async function modernMcpRequest(
	server: McpServerDefinition,
	method: string,
	params: Record<string, unknown>,
	options?: {
		signal?: AbortSignal;
		toolName?: string;
	},
): Promise<unknown> {
	const headers: Record<string, string> = {
		"Content-Type": "application/json",
		Accept: "application/json, text/event-stream",
		"MCP-Protocol-Version": MCP_MODERN_PROTOCOL_VERSION,
		"Mcp-Method": method,
		...(server.headers ?? {}),
	};
	if (options?.toolName) {
		headers["Mcp-Name"] = options.toolName;
	}

	const body = {
		jsonrpc: "2.0",
		id: nextRequestId++,
		method,
		params: {
			...params,
			_meta: modernMeta(),
		},
	};

	const response = await fetch(server.url, {
		method: "POST",
		headers,
		body: JSON.stringify(body),
		signal: mergeSignals(server.timeoutMs, options?.signal),
	});

	let parsed: unknown;
	try {
		parsed = await parseJsonRpcBody(response);
	} catch (error) {
		throw new Error(
			`MCP server "${server.name}" returned an unreadable ${response.status} response: ${
				error instanceof Error ? error.message : String(error)
			}`,
		);
	}

	if (!isRecord(parsed)) {
		throw new Error(
			`MCP server "${server.name}" returned a non-object JSON-RPC payload`,
		);
	}

	if (isRecord(parsed.error)) {
		const message =
			typeof parsed.error.message === "string"
				? parsed.error.message
				: JSON.stringify(parsed.error);
		throw new Error(message);
	}

	if (!response.ok) {
		throw new Error(
			`MCP server "${server.name}" failed: HTTP ${response.status} ${response.statusText}`,
		);
	}

	return parsed.result;
}

export async function listModernMcpTools(
	server: McpServerDefinition,
	signal?: AbortSignal,
): Promise<Tool[]> {
	const result = await modernMcpRequest(server, "tools/list", {}, { signal });
	if (!isRecord(result) || !Array.isArray(result.tools)) {
		throw new Error(
			`MCP server "${server.name}" tools/list did not return a tools array`,
		);
	}
	return result.tools as Tool[];
}

export async function callModernMcpTool(
	server: McpServerDefinition,
	toolName: string,
	args: Record<string, unknown>,
	signal?: AbortSignal,
): Promise<CallToolResult> {
	const result = await modernMcpRequest(
		server,
		"tools/call",
		{ name: toolName, arguments: args },
		{ signal, toolName },
	);
	if (isRecord(result) && Array.isArray(result.content)) {
		return result as CallToolResult;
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
	};
}

export function isModernMcpRequired(error: unknown): boolean {
	const message = error instanceof Error ? error.message : String(error);
	return /unsupported protocol version/i.test(message);
}
