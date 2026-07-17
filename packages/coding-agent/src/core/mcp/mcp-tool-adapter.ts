import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import type { TSchema } from "@sinclair/typebox";
import type {
	AgentToolResult,
	AgentToolUpdateCallback,
} from "@twin-sparrow/agent";
import type { ImageContent, TextContent } from "@twin-sparrow/ai";
import type { ToolDefinition } from "../extensions/types.js";
import { formatMcpError, type McpToolClient } from "./mcp-client.js";
import type { McpServerDefinition } from "./mcp-config.js";

export interface McpToolDetails {
	serverName: string;
	serverUrl: string;
	remoteToolName: string;
	remoteIsError: boolean;
	structuredContent?: Record<string, unknown>;
	meta?: Record<string, unknown>;
	contentTypes: string[];
}

export interface McpToolDefinitionResult {
	definitions: ToolDefinition<TSchema, McpToolDetails>[];
	diagnostics: string[];
}

function sanitizeToolNamePart(value: string): string {
	const sanitized = value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_]+/g, "_")
		.replace(/^_+|_+$/g, "");
	return sanitized || "unnamed";
}

export function createMcpToolName(
	serverName: string,
	remoteToolName: string,
): string {
	return `mcp__${sanitizeToolNamePart(serverName)}__${sanitizeToolNamePart(remoteToolName)}`;
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;
}

function mcpContentToText(content: CallToolResult["content"][number]): string {
	switch (content.type) {
		case "text":
			return content.text;
		case "audio":
			return `[MCP audio result: ${content.mimeType}, ${content.data.length} base64 chars]`;
		case "resource": {
			const resource = content.resource;
			if ("text" in resource) {
				return `Resource ${resource.uri}:\n${resource.text}`;
			}
			return `Resource ${resource.uri}: [${resource.mimeType ?? "binary"}, ${resource.blob.length} base64 chars]`;
		}
		case "resource_link":
			return `Resource link ${content.name}: ${content.uri}${content.description ? `\n${content.description}` : ""}`;
		case "image":
			return `[MCP image result: ${content.mimeType}, ${content.data.length} base64 chars]`;
	}
}

function normalizeMcpContent(
	result: CallToolResult,
): Array<TextContent | ImageContent> {
	const normalized: Array<TextContent | ImageContent> = [];
	for (const content of result.content) {
		if (content.type === "image") {
			normalized.push({
				type: "image",
				mimeType: content.mimeType,
				data: content.data,
			});
			continue;
		}
		normalized.push({ type: "text", text: mcpContentToText(content) });
	}
	if (
		result.structuredContent &&
		Object.keys(result.structuredContent).length > 0
	) {
		normalized.push({
			type: "text",
			text: `Structured content:\n${JSON.stringify(result.structuredContent, null, 2)}`,
		});
	}
	return normalized.length > 0
		? normalized
		: [{ type: "text", text: "MCP tool returned no content." }];
}

function createDetails(
	server: McpServerDefinition,
	tool: Tool,
	result: CallToolResult,
): McpToolDetails {
	return {
		serverName: server.name,
		serverUrl: server.url,
		remoteToolName: tool.name,
		remoteIsError: result.isError === true,
		...(result.structuredContent
			? { structuredContent: result.structuredContent }
			: {}),
		...(readRecord(result._meta) ? { meta: readRecord(result._meta) } : {}),
		contentTypes: result.content.map((content) => content.type),
	};
}

function buildPromptSnippet(
	toolName: string,
	server: McpServerDefinition,
	remoteTool: Tool,
): string {
	const description = remoteTool.description?.trim();
	const suffix = description ? ` — ${description}` : "";
	return `- ${toolName}: remote MCP tool from ${server.name}${suffix}`;
}

export function createMcpToolDefinitions(
	server: McpServerDefinition,
	remoteTools: Tool[],
	client: McpToolClient,
): McpToolDefinitionResult {
	const diagnostics: string[] = [];
	const definitions: ToolDefinition<TSchema, McpToolDetails>[] = [];
	const usedNames = new Set<string>();

	for (const remoteTool of remoteTools) {
		const toolName = createMcpToolName(server.name, remoteTool.name);
		if (usedNames.has(toolName)) {
			diagnostics.push(
				`Skipping MCP tool "${remoteTool.name}" from "${server.name}": generated duplicate name "${toolName}"`,
			);
			continue;
		}
		usedNames.add(toolName);

		definitions.push({
			name: toolName,
			label: `MCP ${server.name}/${remoteTool.name}`,
			description:
				remoteTool.description ??
				`Remote MCP tool ${remoteTool.name} from ${server.name}`,
			promptSnippet: buildPromptSnippet(toolName, server, remoteTool),
			promptGuidelines: [
				`Use ${toolName} only when the task needs the remote MCP server "${server.name}".`,
				`If ${toolName} reports an authentication failure, tell the user to sign in and run /mcp reload.`,
			],
			parameters: remoteTool.inputSchema as unknown as TSchema,
			execute: async (
				_toolCallId: string,
				params: unknown,
				signal: AbortSignal | undefined,
				onUpdate: AgentToolUpdateCallback<McpToolDetails> | undefined,
			): Promise<AgentToolResult<McpToolDetails>> => {
				onUpdate?.({
					content: [
						{
							type: "text",
							text: `Calling MCP tool ${server.name}/${remoteTool.name}...`,
						},
					],
					details: {
						serverName: server.name,
						serverUrl: server.url,
						remoteToolName: remoteTool.name,
						remoteIsError: false,
						contentTypes: [],
					},
				});
				try {
					const args = readRecord(params) ?? {};
					const result = await client.callTool(
						server,
						remoteTool.name,
						args,
						signal,
					);
					const details = createDetails(server, remoteTool, result);
					const content = normalizeMcpContent(result);
					if (result.isError === true) {
						throw new Error(
							content
								.map((part) =>
									part.type === "text"
										? part.text
										: `[image: ${part.mimeType}]`,
								)
								.join("\n"),
						);
					}
					return { content, details };
				} catch (error) {
					throw new Error(formatMcpError(error, server.name));
				}
			},
		});
	}

	return { definitions, diagnostics };
}
