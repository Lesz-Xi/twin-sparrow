import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it } from "vitest";
import type { McpToolClient } from "../src/core/mcp/mcp-client.js";
import type { McpServerDefinition } from "../src/core/mcp/mcp-config.js";
import {
	createMcpToolDefinitions,
	createMcpToolName,
} from "../src/core/mcp/mcp-tool-adapter.js";

const server: McpServerDefinition = {
	name: "rindler",
	type: "http",
	url: "https://example.com/mcp",
	timeoutMs: 1000,
};

const remoteTool: Tool = {
	name: "search-things",
	description: "Search things",
	inputSchema: {
		type: "object",
		properties: { query: { type: "string" } },
		required: ["query"],
	},
};

class FakeMcpClient implements McpToolClient {
	calls: Array<{
		server: McpServerDefinition;
		toolName: string;
		args: Record<string, unknown>;
	}> = [];
	result: CallToolResult = { content: [{ type: "text", text: "ok" }] };

	async listTools(): Promise<Tool[]> {
		return [remoteTool];
	}

	async callTool(
		callServer: McpServerDefinition,
		toolName: string,
		args: Record<string, unknown>,
	): Promise<CallToolResult> {
		this.calls.push({ server: callServer, toolName, args });
		return this.result;
	}

	async close(): Promise<void> {}
}

describe("MCP tool adapter", () => {
	it("namespaces remote MCP tool names", () => {
		expect(createMcpToolName("Rindler AI", "search-things")).toBe(
			"mcp__rindler_ai__search_things",
		);
	});

	it("wraps MCP tools as Twin-Sparrow tool definitions", async () => {
		const client = new FakeMcpClient();
		const { definitions, diagnostics } = createMcpToolDefinitions(
			server,
			[remoteTool],
			client,
		);

		expect(diagnostics).toEqual([]);
		expect(definitions).toHaveLength(1);
		const definition = definitions[0];
		if (!definition) {
			throw new Error("expected MCP tool definition");
		}
		expect(definition.name).toBe("mcp__rindler__search_things");
		expect(definition.promptSnippet).toContain("remote MCP tool from rindler");

		const result = await definition.execute(
			"tool-1",
			{ query: "pearl" },
			undefined,
			undefined,
			undefined as never,
		);

		expect(client.calls).toEqual([
			{ server, toolName: "search-things", args: { query: "pearl" } },
		]);
		expect(result.content).toEqual([{ type: "text", text: "ok" }]);
		expect(result.details).toMatchObject({
			serverName: "rindler",
			remoteToolName: "search-things",
			remoteIsError: false,
			contentTypes: ["text"],
		});
	});
});
