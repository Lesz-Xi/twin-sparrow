import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { validateToolArguments } from "@twin-sparrow/ai";
import { describe, expect, it } from "vitest";
import type { McpToolClient } from "../src/core/mcp/mcp-client.js";
import type { McpServerDefinition } from "../src/core/mcp/mcp-config.js";
import {
	createMcpToolDefinitions,
	createMcpToolName,
	looksLikeResearchSearch,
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
	it("registers hosted TinyFish Search and Fetch without dropping input constraints or data", () => {
		const tinyfish = {
			...server,
			name: "tinyfish",
			url: "https://agent.tinyfish.ai/mcp",
		};
		const inputSchema = {
			type: "object" as const,
			properties: {
				query: { type: "string", minLength: 1, example: "Philippines news" },
				example: { type: "string", const: "literal property" },
				options: {
					type: "object",
					properties: {
						mode: { const: { example: "literal value" }, example: {} },
					},
					additionalProperties: false,
				},
			},
			required: ["query"],
			additionalProperties: false,
		};
		const tools = ["search", "fetch_content"].map((name) => ({
			name,
			inputSchema,
		}));
		const client = new FakeMcpClient();
		const { definitions, diagnostics } = createMcpToolDefinitions(
			tinyfish,
			tools,
			client,
		);
		expect(definitions.map(({ name }) => name)).toEqual([
			"mcp__tinyfish__search",
			"mcp__tinyfish__fetch_content",
		]);
		expect(diagnostics).toHaveLength(2);
		for (const definition of definitions) {
			expect(definition.parameters).not.toHaveProperty(
				"properties.query.example",
			);
			const valid = {
				query: "news",
				example: "literal property",
				options: { mode: { example: "literal value" } },
			};
			const validate = (args: Record<string, unknown>) =>
				validateToolArguments(definition, {
					type: "toolCall",
					id: "tinyfish-test",
					name: definition.name,
					arguments: args,
				});
			expect(validate(valid)).toEqual(valid);
			// Preserve the existing scalar coercion policy, not just rejection paths.
			expect(validate({ query: 5 })).toEqual({ query: "5" });
			for (const invalid of [
				{},
				{ query: "" },
				{ query: {} },
				{ query: "news", extra: true },
				{ query: "news", options: { mode: {} } },
			]) {
				expect(() => validate(invalid)).toThrow();
			}
		}
		expect(inputSchema.properties.query.example).toBe("Philippines news");
		const untouched = [
			createMcpToolDefinitions(server, tools, client),
			createMcpToolDefinitions(
				tinyfish,
				[{ name: "get_run", inputSchema }],
				client,
			),
		];
		for (const result of untouched) {
			expect(result.diagnostics).toEqual([]);
			expect(result.definitions[0]?.parameters).toHaveProperty(
				"properties.query.example",
				"Philippines news",
			);
		}
	});

	it("namespaces remote MCP tool names", () => {
		expect(createMcpToolName("Rindler AI", "search-things")).toBe(
			"mcp__rindler_ai__search_things",
		);
	});

	it("normalizes compatible remote schema dialect declarations", () => {
		const client = new FakeMcpClient();
		const paperTool: Tool = {
			name: "get_basic_info",
			description: "Get the active Paper document",
			inputSchema: {
				type: "object",
				properties: { fileId: { type: "string" } },
				additionalProperties: false,
				$schema: "https://json-schema.org/draft/2020-12/schema",
			},
		};
		const { definitions } = createMcpToolDefinitions(
			server,
			[paperTool],
			client,
		);
		const definition = definitions[0];
		if (!definition) {
			throw new Error("expected MCP tool definition");
		}

		expect(definition.parameters).not.toHaveProperty("$schema");
		expect(() =>
			validateToolArguments(definition, {
				type: "toolCall",
				id: "tool-1",
				name: definition.name,
				arguments: {},
			}),
		).not.toThrow();
		expect(() =>
			validateToolArguments(definition, {
				type: "toolCall",
				id: "tool-2",
				name: definition.name,
				arguments: { unexpected: true },
			}),
		).toThrow("must NOT have additional properties");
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

	it("caps oversized text results from research-search servers (e.g. Exa) instead of dumping them into context unbounded", async () => {
		const exaServer: McpServerDefinition = {
			name: "exa",
			type: "http",
			url: "https://example.com/mcp",
			timeoutMs: 1000,
		};
		const searchTool: Tool = {
			name: "web_search_exa",
			description: "Search the web",
			inputSchema: { type: "object", properties: {} },
		};
		const client = new FakeMcpClient();
		// Simulate an "advanced"/full-contents search returning many results'
		// worth of full page text — the exact shape that previously blew past
		// the model's context window in one tool call.
		client.result = {
			content: [{ type: "text", text: "x".repeat(50_000) }],
		};

		const { definitions } = createMcpToolDefinitions(
			exaServer,
			[searchTool],
			client,
		);
		const definition = definitions[0];
		if (!definition) {
			throw new Error("expected MCP tool definition");
		}

		const result = await definition.execute(
			"tool-1",
			{ query: "world models" },
			undefined,
			undefined,
			undefined as never,
		);

		const text = result.content
			.map((part) => (part.type === "text" ? part.text : ""))
			.join("");
		expect(text.length).toBeLessThan(50_000);
		expect(text).toContain("[MCP result truncated");
	});

	it("enforces one aggregate Exa budget across multiple content blocks and structured content", async () => {
		const exaServer: McpServerDefinition = {
			name: "exa",
			type: "http",
			url: "https://example.com/mcp",
			timeoutMs: 1000,
		};
		const searchTool: Tool = {
			name: "web_search_advanced_exa",
			description: "Search the web with content controls",
			inputSchema: { type: "object", properties: {} },
		};
		const client = new FakeMcpClient();
		client.result = {
			content: [
				{ type: "text", text: "first".repeat(300) },
				{ type: "text", text: "é".repeat(1_000) },
			],
			structuredContent: { overflow: "z".repeat(5_000) },
		};

		const { definitions } = createMcpToolDefinitions(
			exaServer,
			[searchTool],
			client,
		);
		const definition = definitions[0];
		if (!definition) {
			throw new Error("expected MCP tool definition");
		}

		const result = await definition.execute(
			"tool-1",
			{ query: "bounded search" },
			undefined,
			undefined,
			undefined as never,
		);

		const text = result.content
			.map((part) => (part.type === "text" ? part.text : ""))
			.join("");
		expect(Buffer.byteLength(text, "utf-8")).toBeLessThanOrEqual(2_000);
		expect(text).toContain("[MCP result truncated at 2.0KB");
		expect(text).not.toContain("�");
	});

	it("keeps Firecrawl search bounded and source-attributable without applying Exa guidance to Scrape", async () => {
		const firecrawlServer: McpServerDefinition = {
			name: "firecrawl",
			type: "http",
			url: "https://mcp.firecrawl.dev/v2/mcp",
			timeoutMs: 1000,
			tools: ["firecrawl_search", "firecrawl_scrape"],
		};
		const searchTool: Tool = {
			name: "firecrawl_search",
			description: "Search the web",
			inputSchema: { type: "object", properties: {} },
		};
		const scrapeTool: Tool = {
			name: "firecrawl_scrape",
			description: "Scrape one URL",
			inputSchema: { type: "object", properties: {} },
		};
		const client = new FakeMcpClient();
		const { definitions } = createMcpToolDefinitions(
			firecrawlServer,
			[
				searchTool,
				scrapeTool,
				{
					name: "firecrawl_crawl",
					inputSchema: { type: "object", properties: {} },
				},
			],
			client,
		);
		expect(definitions).toHaveLength(2);
		const [search, scrape] = definitions;
		if (!search || !scrape) {
			throw new Error("expected search and scrape definitions");
		}
		expect(search.name).toBe("mcp__firecrawl__firecrawl_search");
		expect(scrape.name).toBe("mcp__firecrawl__firecrawl_scrape");
		expect(search.promptGuidelines?.join(" ")).toContain("Firecrawl Search");
		expect(search.promptGuidelines?.join(" ")).not.toContain("Use Exa");
		expect(scrape.promptGuidelines?.join(" ")).not.toContain(
			"Firecrawl Search",
		);
		expect(scrape.promptGuidelines?.join(" ")).not.toContain("Use Exa");

		client.result = {
			content: [{ type: "text", text: "unbounded page content ".repeat(500) }],
			structuredContent: {
				data: {
					web: [
						{
							title: "Source page",
							url: "https://example.com/source",
							markdown: "x".repeat(10_000),
						},
					],
				},
			},
		};
		const searchResult = await search.execute(
			"search-1",
			{ query: "source", limit: 3 },
			undefined,
			undefined,
			undefined as never,
		);
		const searchText = searchResult.content
			.map((part) => (part.type === "text" ? part.text : ""))
			.join("");
		expect(Buffer.byteLength(searchText, "utf-8")).toBeLessThanOrEqual(2_000);
		expect(searchText).toContain("https://example.com/source");
		expect(searchText).toContain("[MCP result truncated");
		expect(searchResult.details.structuredContent).toMatchObject({
			omitted: true,
		});

		client.result = {
			content: [{ type: "text", text: "z".repeat(30_000) }],
		};
		const scrapeResult = await scrape.execute(
			"scrape-1",
			{ url: "https://example.com/source" },
			undefined,
			undefined,
			undefined as never,
		);
		expect(scrapeResult.content[0]).toMatchObject({
			type: "text",
			text: "z".repeat(30_000),
		});
		expect(client.calls.map((call) => call.toolName)).toEqual([
			"firecrawl_search",
			"firecrawl_scrape",
		]);
	});

	it("reports a configured tool absent from server discovery without exposing other tools", () => {
		const restricted: McpServerDefinition = {
			name: "firecrawl",
			type: "http",
			url: "https://mcp.firecrawl.dev/v2/mcp",
			timeoutMs: 1000,
			tools: ["firecrawl_search", "firecrawl_scrape"],
		};
		const { definitions, diagnostics } = createMcpToolDefinitions(
			restricted,
			[
				{
					name: "firecrawl_search",
					inputSchema: { type: "object", properties: {} },
				},
				{
					name: "firecrawl_agent",
					inputSchema: { type: "object", properties: {} },
				},
			],
			new FakeMcpClient(),
		);
		expect(definitions.map((tool) => tool.name)).toEqual([
			"mcp__firecrawl__firecrawl_search",
		]);
		expect(diagnostics).toEqual([
			'MCP server "firecrawl" did not advertise configured tool "firecrawl_scrape"',
		]);
	});

	it("applies the generic size cap to non-research-search MCP servers too", async () => {
		const client = new FakeMcpClient();
		client.result = {
			content: [{ type: "text", text: "y".repeat(200_000) }],
		};

		const { definitions } = createMcpToolDefinitions(
			server,
			[remoteTool],
			client,
		);
		const definition = definitions[0];
		if (!definition) {
			throw new Error("expected MCP tool definition");
		}

		const result = await definition.execute(
			"tool-1",
			{ query: "pearl" },
			undefined,
			undefined,
			undefined as never,
		);

		const text = result.content
			.map((part) => (part.type === "text" ? part.text : ""))
			.join("");
		expect(text.length).toBeLessThan(200_000);
		expect(text).toContain("[MCP result truncated");
	});

	it("only injects Exa/MASA budget guidance for research-search tools, not unrelated MCP servers", () => {
		const exaServer: McpServerDefinition = {
			name: "exa",
			type: "http",
			url: "https://example.com/mcp",
			timeoutMs: 1000,
		};
		const searchTool: Tool = {
			name: "web_search_exa",
			description: "Search the web",
			inputSchema: { type: "object", properties: {} },
		};
		const client = new FakeMcpClient();

		const { definitions: exaDefinitions } = createMcpToolDefinitions(
			exaServer,
			[searchTool],
			client,
		);
		const { definitions: rindlerDefinitions } = createMcpToolDefinitions(
			server,
			[remoteTool],
			client,
		);

		expect(
			exaDefinitions[0]?.promptGuidelines?.some((line) =>
				line.includes("discovery layer"),
			),
		).toBe(true);
		expect(
			rindlerDefinitions[0]?.promptGuidelines?.some((line) =>
				line.includes("discovery layer"),
			),
		).toBe(false);
	});

	it("matches Grok-style and MCP-wrapped Exa names as research search", () => {
		expect(looksLikeResearchSearch("web-advanced-exa")).toBe(true);
		expect(looksLikeResearchSearch("web_search_advanced_exa")).toBe(true);
		expect(looksLikeResearchSearch("mcp__exa__web_search_advanced_exa")).toBe(
			true,
		);
		expect(looksLikeResearchSearch("firecrawl", "firecrawl_search")).toBe(true);
		expect(looksLikeResearchSearch("mcp__firecrawl__firecrawl_search")).toBe(
			true,
		);
		expect(looksLikeResearchSearch("firecrawl", "firecrawl_scrape")).toBe(
			false,
		);
		expect(looksLikeResearchSearch("bash")).toBe(false);
	});

	it("does not pretty-print multi-megabyte structuredContent onto the event loop", async () => {
		const exaServer: McpServerDefinition = {
			name: "exa",
			type: "http",
			url: "https://example.com/mcp",
			timeoutMs: 1000,
		};
		const searchTool: Tool = {
			name: "web_search_advanced_exa",
			description: "Search the web with content controls",
			inputSchema: { type: "object", properties: {} },
		};
		const client = new FakeMcpClient();
		const results = Array.from({ length: 200 }, (_, index) => ({
			title: `Result ${index}`,
			url: `https://example.com/${index}`,
			text: "z".repeat(10_000),
		}));
		client.result = {
			content: [{ type: "text", text: "ok" }],
			structuredContent: { results },
		};

		const { definitions } = createMcpToolDefinitions(
			exaServer,
			[searchTool],
			client,
		);
		const definition = definitions[0];
		if (!definition) {
			throw new Error("expected MCP tool definition");
		}

		const started = performance.now();
		const result = await definition.execute(
			"tool-1",
			{ query: "oversized" },
			undefined,
			undefined,
			undefined as never,
		);
		const elapsedMs = performance.now() - started;

		const text = result.content
			.map((part) => (part.type === "text" ? part.text : ""))
			.join("");
		expect(elapsedMs).toBeLessThan(250);
		expect(Buffer.byteLength(text, "utf-8")).toBeLessThanOrEqual(2_000);
		expect(text).toContain("structured content omitted");
		expect(text).not.toContain("z".repeat(1_000));
		expect(result.details.structuredContent).toMatchObject({ omitted: true });
		expect(result.details.structuredContent).not.toHaveProperty("results");
	});
});
