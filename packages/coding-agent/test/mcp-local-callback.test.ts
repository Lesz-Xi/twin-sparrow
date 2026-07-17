import { afterEach, describe, expect, it } from "vitest";
import type { McpServerDefinition } from "../src/core/mcp/mcp-config.js";
import { McpLocalCallbackServer } from "../src/core/mcp/mcp-local-callback.js";
import { createMcpOAuthState } from "../src/core/mcp/mcp-oauth-provider.js";

const server: McpServerDefinition = {
	name: "rindler",
	type: "http",
	url: "https://example.com/mcp",
	timeoutMs: 1000,
};

function createCallbackServer(): McpLocalCallbackServer {
	return new McpLocalCallbackServer({ port: 0 });
}

describe("MCP local OAuth callback", () => {
	let callbackServer: McpLocalCallbackServer | undefined;

	afterEach(async () => {
		await callbackServer?.close();
		callbackServer = undefined;
	});

	it("routes a callback code only when its state matches the pending authorization", async () => {
		const codes: string[] = [];
		const state = createMcpOAuthState("rindler");
		callbackServer = createCallbackServer();
		const start = await callbackServer.register({
			server,
			expectedState: state,
			onCode: async (code) => {
				codes.push(code);
			},
		});

		expect(start.listening).toBe(true);
		const response = await fetch(
			`${start.url}?code=abc123&state=${encodeURIComponent(state)}`,
		);

		expect(response.status).toBe(200);
		expect(await response.text()).toContain("MCP authorization complete");
		expect(codes).toEqual(["abc123"]);
	});

	it("rejects a callback with no state", async () => {
		const codes: string[] = [];
		callbackServer = createCallbackServer();
		const start = await callbackServer.register({
			server,
			expectedState: createMcpOAuthState("rindler"),
			onCode: async (code) => {
				codes.push(code);
			},
		});

		const response = await fetch(`${start.url}?code=abc123`);

		expect(response.status).toBe(400);
		expect(await response.text()).toContain("Missing authorization state");
		expect(codes).toEqual([]);
	});

	it("rejects a callback with a state that does not match the pending authorization", async () => {
		const codes: string[] = [];
		callbackServer = createCallbackServer();
		const start = await callbackServer.register({
			server,
			expectedState: createMcpOAuthState("rindler"),
			onCode: async (code) => {
				codes.push(code);
			},
		});
		const mismatchedState = createMcpOAuthState("rindler");

		const response = await fetch(
			`${start.url}?code=abc123&state=${encodeURIComponent(mismatchedState)}`,
		);

		expect(response.status).toBe(400);
		expect(await response.text()).toContain(
			"No pending MCP authorization matched this callback",
		);
		expect(codes).toEqual([]);
	});
});
