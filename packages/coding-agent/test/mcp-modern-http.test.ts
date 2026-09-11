import { afterEach, describe, expect, it, vi } from "vitest";
import type { McpServerDefinition } from "../src/core/mcp/mcp-config.js";
import {
	callModernMcpTool,
	isModernMcpRequired,
	listModernMcpTools,
	MCP_MODERN_PROTOCOL_VERSION,
} from "../src/core/mcp/mcp-modern-http.js";

const server: McpServerDefinition = {
	name: "vgpu",
	type: "http",
	url: "https://vgpu.sh/api/mcp",
	timeoutMs: 30000,
	protocol: "modern",
};

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("modern MCP HTTP", () => {
	it("lists tools with 2026-07-28 headers and _meta envelope", async () => {
		const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
			expect(String(input)).toBe(server.url);
			const headers = new Headers(init?.headers);
			expect(headers.get("MCP-Protocol-Version")).toBe(
				MCP_MODERN_PROTOCOL_VERSION,
			);
			expect(headers.get("Mcp-Method")).toBe("tools/list");
			const body = JSON.parse(String(init?.body));
			expect(body.method).toBe("tools/list");
			expect(
				body.params._meta["io.modelcontextprotocol/protocolVersion"],
			).toBe(MCP_MODERN_PROTOCOL_VERSION);
			return new Response(
				JSON.stringify({
					jsonrpc: "2.0",
					id: body.id,
					result: {
						tools: [
							{
								name: "docs",
								description: "Search VGPU docs",
								inputSchema: { type: "object" },
							},
						],
					},
				}),
				{ status: 200, headers: { "content-type": "application/json" } },
			);
		});
		vi.stubGlobal("fetch", fetchMock);

		const tools = await listModernMcpTools(server);
		expect(tools.map((tool) => tool.name)).toEqual(["docs"]);
		expect(fetchMock).toHaveBeenCalledOnce();
	});

	it("calls a tool with the Mcp-Name header", async () => {
		const fetchMock = vi.fn(async (_input: string | URL, init?: RequestInit) => {
			const headers = new Headers(init?.headers);
			expect(headers.get("Mcp-Method")).toBe("tools/call");
			expect(headers.get("Mcp-Name")).toBe("docs");
			const body = JSON.parse(String(init?.body));
			expect(body.params.name).toBe("docs");
			expect(body.params.arguments).toEqual({
				operation: "search",
				query: "render pipeline",
			});
			return new Response(
				JSON.stringify({
					jsonrpc: "2.0",
					id: body.id,
					result: {
						content: [{ type: "text", text: "found" }],
					},
				}),
				{ status: 200, headers: { "content-type": "application/json" } },
			);
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await callModernMcpTool(server, "docs", {
			operation: "search",
			query: "render pipeline",
		});
		expect(result.content).toEqual([{ type: "text", text: "found" }]);
	});

	it("surfaces JSON-RPC errors from the server", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				return new Response(
					JSON.stringify({
						jsonrpc: "2.0",
						id: 1,
						error: {
							code: -32022,
							message: "Unsupported protocol version: 2025-11-25",
						},
					}),
					{ status: 400, headers: { "content-type": "application/json" } },
				);
			}),
		);

		await expect(listModernMcpTools(server)).rejects.toThrow(
			"Unsupported protocol version: 2025-11-25",
		);
	});

	it("detects a modern-only server from a protocol-version error", () => {
		expect(
			isModernMcpRequired(
				new Error("Unsupported protocol version: 2025-11-25"),
			),
		).toBe(true);
		expect(isModernMcpRequired(new Error("unauthorized"))).toBe(false);
	});
});
