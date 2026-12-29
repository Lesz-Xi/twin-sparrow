import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import type { TSchema } from "@sinclair/typebox";
import type {
	AgentToolResult,
	AgentToolUpdateCallback,
} from "@twin-sparrow/agent";
import type { ImageContent, TextContent } from "@twin-sparrow/ai";
import type { ToolDefinition } from "../extensions/types.js";
import {
	isFirecrawlSearchTool,
	LARGE_TOOL_RESULT_YIELD_BYTES,
	looksLikeResearchSearch,
	yieldToEventLoop,
} from "../tools/research-search.js";
import {
	formatFirecrawlSearchGuidelines,
	formatMcpBudgetGuidelines,
	resolveMcpBudgetPolicy,
} from "../tools/runtime-budget-policy.js";
import { DEFAULT_MAX_BYTES, formatSize } from "../tools/truncate.js";
import { formatMcpError, type McpToolClient } from "./mcp-client.js";
import type { McpServerDefinition } from "./mcp-config.js";
import { correctTinyFishInputSchema } from "./tinyfish-schema-compat.js";

export { looksLikeResearchSearch } from "../tools/research-search.js";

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

/**
 * Twin-Sparrow's shared tool validator currently uses AJV's default JSON Schema
 * dialect. Remote MCP servers may declare a newer dialect even when the schema
 * itself only uses compatible keywords. Remove the annotation at this boundary
 * so validation preserves the constraints instead of failing during compilation.
 */
function normalizeMcpInputSchema(inputSchema: Tool["inputSchema"]): TSchema {
	const schema: Record<string, unknown> = { ...inputSchema };
	delete schema.$schema;
	return schema as TSchema;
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

/**
 * Walk a JSON value and abort once `limit` bytes are accounted for.
 * Never pretty-prints. Used so oversized Exa `structuredContent` cannot
 * stall the TUI event loop on `JSON.stringify`.
 */
function estimateJsonBytes(value: unknown, limit: number): number {
	let total = 0;
	const seen = new WeakSet<object>();
	const visit = (node: unknown): boolean => {
		if (total >= limit) {
			return false;
		}
		if (node === null) {
			total += 4;
			return total < limit;
		}
		switch (typeof node) {
			case "string":
				total += 2 + Buffer.byteLength(node, "utf-8");
				return total < limit;
			case "number":
				total += String(node).length;
				return total < limit;
			case "boolean":
				total += node ? 4 : 5;
				return total < limit;
			case "undefined":
				total += 4;
				return total < limit;
			case "object": {
				if (seen.has(node as object)) {
					total += 2;
					return total < limit;
				}
				seen.add(node as object);
				if (Array.isArray(node)) {
					total += 2;
					for (const item of node) {
						if (!visit(item)) {
							return false;
						}
						total += 1;
						if (total >= limit) {
							return false;
						}
					}
					return true;
				}
				total += 2;
				for (const [key, val] of Object.entries(
					node as Record<string, unknown>,
				)) {
					total += 3 + Buffer.byteLength(key, "utf-8");
					if (!visit(val) || total >= limit) {
						return false;
					}
					total += 1;
				}
				return true;
			}
			default:
				total += 4;
				return total < limit;
		}
	};
	visit(value);
	return total;
}

function collectSlimResearchPreview(
	value: unknown,
	maxItems: number,
): string[] {
	const lines: string[] = [];
	const visit = (node: unknown): void => {
		if (lines.length >= maxItems || !node || typeof node !== "object") {
			return;
		}
		if (Array.isArray(node)) {
			for (const item of node) {
				visit(item);
				if (lines.length >= maxItems) {
					return;
				}
			}
			return;
		}
		const record = node as Record<string, unknown>;
		const title =
			typeof record.title === "string"
				? record.title
				: typeof record.name === "string"
					? record.name
					: undefined;
		const url =
			typeof record.url === "string"
				? record.url
				: typeof record.link === "string"
					? record.link
					: undefined;
		if (title || url) {
			const label = (title ?? "untitled").replace(/\s+/g, " ").slice(0, 80);
			const locator = (url ?? "").slice(0, 96);
			lines.push(locator ? `- ${label} (${locator})` : `- ${label}`);
			return;
		}
		for (const key of [
			"results",
			"items",
			"data",
			"web",
			"news",
			"searchResults",
		]) {
			if (key in record) {
				visit(record[key]);
			}
			if (lines.length >= maxItems) {
				return;
			}
		}
	};
	visit(value);
	return lines;
}

function formatStructuredContent(
	value: unknown,
	maxBytes: number,
): { text: string; omitted: boolean; estimatedBytes: number } {
	const estimatedBytes = estimateJsonBytes(value, maxBytes + 1);
	if (estimatedBytes <= maxBytes) {
		return {
			text: `Structured content:\n${JSON.stringify(value, null, 2)}`,
			omitted: false,
			estimatedBytes,
		};
	}
	const preview = collectSlimResearchPreview(value, 5);
	const notice = `[structured content omitted: exceeds ${formatSize(maxBytes)}]`;
	return {
		text: preview.length > 0 ? `${notice}\n${preview.join("\n")}` : notice,
		omitted: true,
		estimatedBytes,
	};
}

function estimateIncomingResultBytes(result: CallToolResult): number {
	let total = 0;
	for (const content of result.content) {
		if (content.type === "text") {
			total += Buffer.byteLength(content.text, "utf-8");
		} else if (content.type === "image" || content.type === "audio") {
			total += content.data.length;
		} else if (content.type === "resource" && "text" in content.resource) {
			total += Buffer.byteLength(content.resource.text, "utf-8");
		}
		if (total >= LARGE_TOOL_RESULT_YIELD_BYTES) {
			return total;
		}
	}
	if (result.structuredContent) {
		total += estimateJsonBytes(
			result.structuredContent,
			LARGE_TOOL_RESULT_YIELD_BYTES + 1,
		);
	}
	return total;
}

function normalizeMcpContent(
	result: CallToolResult,
	maxBytes: number,
	structuredText?: string,
	prioritizeStructuredPreview = false,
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
	if (structuredText) {
		if (prioritizeStructuredPreview) {
			textParts.unshift(structuredText);
		} else {
			textParts.push(structuredText);
		}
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
	structuredContent?: Record<string, unknown>,
): McpToolDetails {
	return {
		serverName: server.name,
		serverUrl: server.url,
		remoteToolName: tool.name,
		remoteIsError: result.isError === true,
		...(structuredContent ? { structuredContent } : {}),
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
	const advertisedNames = new Set(remoteTools.map((tool) => tool.name));
	for (const allowedName of server.tools ?? []) {
		if (!advertisedNames.has(allowedName)) {
			diagnostics.push(
				`MCP server "${server.name}" did not advertise configured tool "${allowedName}"`,
			);
		}
	}

	for (const remoteTool of remoteTools) {
		if (server.tools && !server.tools.includes(remoteTool.name)) {
			continue;
		}
		const toolName = createMcpToolName(server.name, remoteTool.name);
		if (usedNames.has(toolName)) {
			diagnostics.push(
				`Skipping MCP tool "${remoteTool.name}" from "${server.name}": generated duplicate name "${toolName}"`,
			);
			continue;
		}
		usedNames.add(toolName);

		const isFirecrawlSearch = isFirecrawlSearchTool(remoteTool.name);
		const isResearchSearch = looksLikeResearchSearch(
			server.name,
			remoteTool.name,
		);
		const maxBytes = isFirecrawlSearch
			? budgetPolicy.firecrawlSearchTextMaxBytes
			: isResearchSearch
				? budgetPolicy.exaTextMaxChars
				: DEFAULT_MAX_BYTES;

		const { inputSchema, corrected } = correctTinyFishInputSchema(
			server,
			remoteTool,
		);
		if (corrected) {
			diagnostics.push(
				`MCP server "${server.name}" tool "${remoteTool.name}": removed nonstandard TinyFish example annotations; input constraints are unchanged.`,
			);
		}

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
				...(isFirecrawlSearch
					? formatFirecrawlSearchGuidelines(budgetPolicy)
					: isResearchSearch
						? formatMcpBudgetGuidelines(budgetPolicy)
						: []),
			],
			parameters: normalizeMcpInputSchema(inputSchema),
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
					if (
						estimateIncomingResultBytes(result) >= LARGE_TOOL_RESULT_YIELD_BYTES
					) {
						await yieldToEventLoop();
					}
					const structured =
						result.structuredContent &&
						Object.keys(result.structuredContent).length > 0
							? formatStructuredContent(result.structuredContent, maxBytes)
							: undefined;
					const details = createDetails(
						server,
						remoteTool,
						result,
						structured
							? structured.omitted
								? {
										omitted: true,
										estimatedBytes: structured.estimatedBytes,
									}
								: result.structuredContent
							: undefined,
					);
					const content = normalizeMcpContent(
						result,
						maxBytes,
						structured?.text,
						isFirecrawlSearch && structured?.omitted === true,
					);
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
