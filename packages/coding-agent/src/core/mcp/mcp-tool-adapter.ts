import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import type { TSchema } from "@sinclair/typebox";
import type {
	AgentToolResult,
	AgentToolUpdateCallback,
} from "@twin-sparrow/agent";
import type { ImageContent, TextContent } from "@twin-sparrow/ai";
import type { ToolDefinition } from "../extensions/types.js";
import {
	formatMcpBudgetGuidelines,
	resolveMcpBudgetPolicy,
} from "../tools/runtime-budget-policy.js";
import { DEFAULT_MAX_BYTES, formatSize } from "../tools/truncate.js";
import { formatMcpError, type McpToolClient } from "./mcp-client.js";
import type { McpServerDefinition } from "./mcp-config.js";

/**
 * Research-search MCP servers/tools (Exa and similar) can return full page
 * or paper text for many results in one call ("advanced"/full-contents
 * search). Unlike every native tool (bash/read/grep/find/ls), MCP results
 * had no enforced size cap, so a single oversized call could blow past the
 * model's context window in one shot — compaction cannot rescue this
 * because it never trims inside the newest tool result. Give MCP results
 * the same enforced cap native tools already get, tuned tighter for
 * research-search servers via the existing (previously unused) McpBudgetPolicy.
 */
function looksLikeResearchSearch(...names: string[]): boolean {
	return names.some((name) => /exa|masa|semantic.?scholar/i.test(name));
}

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

function truncateUtf8Prefix(text: string, maxBytes: number): string {
	if (maxBytes <= 0) return "";
	const bytes = Buffer.from(text, "utf-8");
	if (bytes.length <= maxBytes) return text;

	let end = maxBytes;
	while (end > 0 && (bytes[end] & 0xc0) === 0x80) {
		end -= 1;
	}
	return bytes.subarray(0, end).toString("utf-8");
}

function truncateForContext(text: string, maxBytes: number): string {
	const totalBytes = Buffer.byteLength(text, "utf-8");
	if (totalBytes <= maxBytes) return text;

	const notice = `\n\n[MCP result truncated at ${formatSize(maxBytes)} from ${formatSize(
		totalBytes,
	)}. Request fewer results, highlights instead of full text/contents, or a narrower query.]`;
	const contentBudget = Math.max(
		0,
		maxBytes - Buffer.byteLength(notice, "utf-8"),
	);
	return `${truncateUtf8Prefix(text, contentBudget)}${notice}`;
}

function normalizeMcpContent(
	result: CallToolResult,
	maxBytes: number,
): Array<TextContent | ImageContent> {
	const textParts: string[] = [];
	const images: ImageContent[] = [];

	for (const content of result.content) {
		if (content.type === "image") {
			images.push({
				type: "image",
				mimeType: content.mimeType,
				data: content.data,
			});
			continue;
		}
		textParts.push(mcpContentToText(content));
	}
	if (
		result.structuredContent &&
		Object.keys(result.structuredContent).length > 0
	) {
		textParts.push(
			`Structured content:\n${JSON.stringify(result.structuredContent, null, 2)}`,
		);
	}

	const normalized: Array<TextContent | ImageContent> = [];
	if (textParts.length > 0) {
		normalized.push({
			type: "text",
			text: truncateForContext(textParts.join("\n\n"), maxBytes),
		});
	}
	normalized.push(...images);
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
	const budgetPolicy = resolveMcpBudgetPolicy();

	for (const remoteTool of remoteTools) {
		const toolName = createMcpToolName(server.name, remoteTool.name);
		if (usedNames.has(toolName)) {
			diagnostics.push(
				`Skipping MCP tool "${remoteTool.name}" from "${server.name}": generated duplicate name "${toolName}"`,
			);
			continue;
		}
		usedNames.add(toolName);

		const isResearchSearch = looksLikeResearchSearch(
			server.name,
			remoteTool.name,
		);
		const maxBytes = isResearchSearch
			? budgetPolicy.exaTextMaxChars
			: DEFAULT_MAX_BYTES;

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
				...(isResearchSearch ? formatMcpBudgetGuidelines(budgetPolicy) : []),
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
					const content = normalizeMcpContent(result, maxBytes);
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
