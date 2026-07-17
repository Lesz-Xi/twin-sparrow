import { describe, expect, it } from "vitest";
import { AuthStorage } from "../src/core/auth-storage.js";
import type { McpServerDefinition } from "../src/core/mcp/mcp-config.js";
import {
	createMcpOAuthState,
	extractAuthorizationCode,
	getMcpOAuthStorageKey,
	getServerNameFromMcpOAuthState,
	type McpAuthorizationRequest,
	TwinSparrowMcpOAuthProvider,
} from "../src/core/mcp/mcp-oauth-provider.js";

const server: McpServerDefinition = {
	name: "rindler",
	type: "http",
	url: "https://example.com/mcp",
	timeoutMs: 1000,
};

describe("MCP OAuth provider", () => {
	it("extracts authorization code from either code or redirect URL", () => {
		expect(extractAuthorizationCode("abc123")).toBe("abc123");
		expect(
			extractAuthorizationCode(
				"http://127.0.0.1:39393/callback?code=xyz&state=1",
			),
		).toBe("xyz");
	});

	it("encodes the MCP server name in OAuth state for localhost callback routing", () => {
		const state = createMcpOAuthState("rindler");
		expect(getServerNameFromMcpOAuthState(state)).toBe("rindler");
		expect(getServerNameFromMcpOAuthState("other-state")).toBeUndefined();
	});

	it("persists SDK OAuth state in AuthStorage without storing secrets in transcript state", async () => {
		const authStorage = AuthStorage.inMemory();
		const authorizationRequests: McpAuthorizationRequest[] = [];
		const provider = new TwinSparrowMcpOAuthProvider({
			server,
			authStorage,
			onAuthorizationUrl: (request) => authorizationRequests.push(request),
		});

		provider.saveCodeVerifier("verifier");
		const state = await provider.state();
		provider.redirectToAuthorization(
			new URL("https://auth.example.com/authorize?code_challenge=challenge"),
		);
		provider.saveTokens({
			access_token: "access",
			token_type: "Bearer",
			refresh_token: "refresh",
		});

		const credential = authStorage.getMcpOAuth(
			getMcpOAuthStorageKey("rindler"),
		);
		expect(provider.codeVerifier()).toBe("verifier");
		expect(getServerNameFromMcpOAuthState(state)).toBe("rindler");
		expect(provider.tokens()).toEqual({
			access_token: "access",
			token_type: "Bearer",
			refresh_token: "refresh",
		});
		expect(authorizationRequests).toHaveLength(1);
		expect(authorizationRequests[0]).toMatchObject({
			serverName: "rindler",
			serverUrl: "https://example.com/mcp",
			authorizationUrl:
				"https://auth.example.com/authorize?code_challenge=challenge",
			state,
		});
		expect(credential).toMatchObject({
			type: "mcp_oauth",
			serverUrl: "https://example.com/mcp",
			codeVerifier: "verifier",
			oauthState: state,
			tokens: {
				access_token: "access",
				token_type: "Bearer",
				refresh_token: "refresh",
			},
		});
		expect(credential?.authorizationUrl).toBeUndefined();
	});
});
