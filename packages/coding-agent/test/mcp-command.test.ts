import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	describeUnreachable,
	type McpCommandDependencies,
	mcpStatus,
	parseMcpArgs,
	runMcpCommand,
} from "../src/cli/mcp-command.js";
import { AuthStorage } from "../src/core/auth-storage.js";
import type { McpClientManager } from "../src/core/mcp/mcp-client.js";
import { McpLocalCallbackServer } from "../src/core/mcp/mcp-local-callback.js";
import {
	createMcpOAuthState,
	getMcpOAuthStorageKey,
	type McpAuthorizationRequest,
} from "../src/core/mcp/mcp-oauth-provider.js";

function createTempDir(): string {
	return mkdtempSync(join(tmpdir(), "tws-mcp-command-"));
}

function configure(servers: Record<string, unknown>): {
	cwd: string;
	agentDir: string;
} {
	const cwd = createTempDir();
	const agentDir = createTempDir();
	writeFileSync(
		join(agentDir, ".mcp.json"),
		JSON.stringify({ mcpServers: servers }),
	);
	return { cwd, agentDir };
}

function storeTokens(storage: AuthStorage, name: string): void {
	storage.setMcpOAuth(getMcpOAuthStorageKey(name), {
		type: "mcp_oauth",
		serverUrl: `https://${name}.example/mcp`,
		updatedAt: Date.now(),
		tokens: { access_token: "secret-token-value", token_type: "bearer" },
	});
}

type Behaviour = "ask" | "open" | "fail";

/** A stand-in for McpClientManager: listTools asks for a sign-in, works or fails. */
function fakeClients(
	behaviour: (call: number) => Behaviour,
	state = createMcpOAuthState("cloud"),
) {
	let calls = 0;
	const codes: string[] = [];
	const create = (
		options: {
			onAuthorizationUrl?: (request: McpAuthorizationRequest) => void;
		} = {},
	) =>
		({
			async listTools() {
				const mode = behaviour(calls++);
				if (mode === "open") return [{ name: "one" }, { name: "two" }];
				if (mode === "ask") {
					options.onAuthorizationUrl?.({
						serverName: "cloud",
						serverUrl: "https://cloud.example/mcp",
						authorizationUrl: "https://cloud.example/oauth/authorize?state=x",
						state,
						createdAt: Date.now(),
					});
					throw new Error("Unauthorized");
				}
				throw new Error("connect ECONNREFUSED");
			},
			async finishAuth(_server: unknown, code: string) {
				codes.push(code);
			},
			async close() {},
		}) as unknown as McpClientManager;
	return { create, codes };
}

let callbackServer: McpLocalCallbackServer | undefined;
afterEach(async () => {
	await callbackServer?.close();
	callbackServer = undefined;
});

describe("tws mcp: arguments", () => {
	it("parses each verb and refuses the rest", () => {
		expect(parseMcpArgs([])).toEqual({
			verb: "status",
			probe: false,
			json: false,
		});
		expect(parseMcpArgs(["status", "--probe", "--json"])).toEqual({
			verb: "status",
			probe: true,
			json: true,
		});
		expect(parseMcpArgs(["login", "xi-lab-cloud", "--json"])).toEqual({
			verb: "login",
			server: "xi-lab-cloud",
			json: true,
		});
		expect(parseMcpArgs(["logout", "rindler"])).toEqual({
			verb: "logout",
			server: "rindler",
			json: false,
		});
		expect(parseMcpArgs(["login"])).toContain("one server name");
		expect(parseMcpArgs(["login", "a", "b"])).toContain("one server name");
		expect(parseMcpArgs(["login", "--probe"])).toContain("one server name");
		expect(parseMcpArgs(["status", "--all"])).toContain("does not take");
		expect(parseMcpArgs(["auth", "x"])).toContain("Unknown mcp command");
	});
});

describe("tws mcp status", () => {
	it("says what each server needs, without connecting", async () => {
		const { cwd, agentDir } = configure({
			keyed: {
				type: "http",
				url: "https://keyed.example/mcp",
				headers: { Authorization: "Bearer k" },
			},
			cloud: { type: "http", url: "https://cloud.example/mcp" },
			fresh: { type: "http", url: "https://fresh.example/mcp" },
		});
		const authStorage = AuthStorage.inMemory();
		storeTokens(authStorage, "cloud");
		const statuses = await mcpStatus(
			{ cwd, agentDir, authStorage },
			{ probe: false },
		);
		expect(Object.fromEntries(statuses.map((s) => [s.name, s.auth]))).toEqual({
			keyed: "key",
			cloud: "signed-in",
			fresh: "signed-out",
		});
	});

	it("with --probe, tells a server that needs a sign-in from one that doesn't, or is down", async () => {
		const { cwd, agentDir } = configure({
			asks: { type: "http", url: "https://asks.example/mcp" },
			opens: { type: "http", url: "https://opens.example/mcp" },
			down: { type: "http", url: "https://down.example/mcp" },
			signed: { type: "http", url: "https://signed.example/mcp" },
		});
		const authStorage = AuthStorage.inMemory();
		storeTokens(authStorage, "signed");
		const byUrl: Record<string, Behaviour> = {
			asks: "ask",
			opens: "open",
			down: "fail",
		};
		const order = ["asks", "opens", "down"];
		let probed = 0;
		const deps: McpCommandDependencies = {
			cwd,
			agentDir,
			authStorage,
			createClient: (options) => {
				const name = order[probed++] ?? "opens";
				return fakeClients(() => byUrl[name] ?? "open").create(options);
			},
		};
		const statuses = await mcpStatus(deps, { probe: true });
		expect(Object.fromEntries(statuses.map((s) => [s.name, s.auth]))).toEqual({
			asks: "needs-sign-in",
			opens: "open",
			down: "unreachable",
			signed: "signed-in",
		});
		expect(probed).toBe(3);
	});

	it("prints JSON, and never a token", async () => {
		const { cwd, agentDir } = configure({
			cloud: { type: "http", url: "https://cloud.example/mcp" },
		});
		const authStorage = AuthStorage.inMemory();
		storeTokens(authStorage, "cloud");
		const lines: string[] = [];
		const code = await runMcpCommand(
			{ verb: "status", probe: false, json: true },
			{ cwd, agentDir, authStorage, write: (l) => lines.push(l) },
		);
		expect(code).toBe(0);
		expect(JSON.parse(lines.join(""))).toEqual({
			servers: [{ name: "cloud", type: "http", auth: "signed-in" }],
		});
		expect(lines.join("")).not.toContain("secret-token-value");
	});
});

describe("tws mcp login", () => {
	it("prints the link, finishes on the browser's callback, and checks the server", async () => {
		const { cwd, agentDir } = configure({
			cloud: { type: "http", url: "https://cloud.example/mcp" },
		});
		const authStorage = AuthStorage.inMemory();
		// The first client asks for a sign-in; the one that checks afterwards gets in.
		const state = createMcpOAuthState("cloud");
		const clients = fakeClients((call) => (call === 0 ? "ask" : "open"), state);
		callbackServer = new McpLocalCallbackServer({ port: 0 });
		const events: Record<string, unknown>[] = [];
		const done = runMcpCommand(
			{ verb: "login", server: "cloud", json: true },
			{
				cwd,
				agentDir,
				authStorage,
				createClient: clients.create,
				createCallbackServer: () => callbackServer as McpLocalCallbackServer,
				write: (line) => events.push(JSON.parse(line)),
			},
		);
		// Wait for the link, then answer as the browser would.
		for (let i = 0; i < 100 && events.length === 0; i++)
			await new Promise((r) => setTimeout(r, 10));
		expect(events[0]).toMatchObject({
			event: "authorize",
			server: "cloud",
			url: "https://cloud.example/oauth/authorize?state=x",
		});
		// The listener the login started is on a free port; registering another
		// server on it returns its URL.
		const start = await callbackServer.register({
			server: {
				name: "other",
				type: "http",
				url: "https://other.example/mcp",
				timeoutMs: 1,
			},
			expectedState: createMcpOAuthState("other"),
			onCode: async () => {},
		});
		const response = await fetch(
			`${start.url}?code=the-code&state=${encodeURIComponent(state)}`,
		);
		expect(response.status).toBe(200);
		expect(await done).toBe(0);
		expect(clients.codes).toEqual(["the-code"]);
		expect(events.at(-1)).toEqual({
			event: "signed-in",
			server: "cloud",
			tools: 2,
		});
	});

	it("a server that lets it in at once is ready, with no link", async () => {
		const { cwd, agentDir } = configure({
			local: { type: "http", url: "http://127.0.0.1:8790/mcp" },
		});
		const events: Record<string, unknown>[] = [];
		const code = await runMcpCommand(
			{ verb: "login", server: "local", json: true },
			{
				cwd,
				agentDir,
				authStorage: AuthStorage.inMemory(),
				createClient: fakeClients(() => "open").create,
				write: (l) => events.push(JSON.parse(l)),
			},
		);
		expect(code).toBe(0);
		expect(events).toEqual([{ event: "ready", server: "local", tools: 2 }]);
	});

	it("gives up after its time, and says why when the server is down", async () => {
		const { cwd, agentDir } = configure({
			cloud: { type: "http", url: "https://cloud.example/mcp" },
		});
		callbackServer = new McpLocalCallbackServer({ port: 0 });
		const events: Record<string, unknown>[] = [];
		const timedOut = await runMcpCommand(
			{ verb: "login", server: "cloud", json: true },
			{
				cwd,
				agentDir,
				authStorage: AuthStorage.inMemory(),
				createClient: fakeClients(() => "ask").create,
				createCallbackServer: () => callbackServer as McpLocalCallbackServer,
				loginTimeoutMs: 50,
				write: (l) => events.push(JSON.parse(l)),
			},
		);
		expect(timedOut).toBe(3);
		expect(events.at(-1)).toEqual({ event: "timed-out", server: "cloud" });
		events.length = 0;
		const failed = await runMcpCommand(
			{ verb: "login", server: "cloud", json: true },
			{
				cwd,
				agentDir,
				authStorage: AuthStorage.inMemory(),
				createClient: fakeClients(() => "fail").create,
				write: (l) => events.push(JSON.parse(l)),
			},
		);
		expect(failed).toBe(1);
		expect(events.at(-1)).toMatchObject({ event: "failed", server: "cloud" });
	});

	it("needs no sign-in for a keyed server, and refuses an unknown one", async () => {
		const { cwd, agentDir } = configure({
			keyed: {
				type: "http",
				url: "https://keyed.example/mcp",
				headers: { Authorization: "Bearer k" },
			},
		});
		const events: Record<string, unknown>[] = [];
		const errors: string[] = [];
		const deps = {
			cwd,
			agentDir,
			authStorage: AuthStorage.inMemory(),
			write: (l: string) => events.push(JSON.parse(l)),
			report: (l: string) => errors.push(l),
		};
		expect(
			await runMcpCommand({ verb: "login", server: "keyed", json: true }, deps),
		).toBe(0);
		expect(events.map((e) => e.reason)).toEqual(["key"]);
		expect(
			await runMcpCommand({ verb: "login", server: "nope", json: true }, deps),
		).toBe(2);
		expect(errors[0]).toContain('No MCP server named "nope"');
	});
});

describe("tws mcp logout", () => {
	it("forgets the stored sign-in", async () => {
		const { cwd, agentDir } = configure({
			cloud: { type: "http", url: "https://cloud.example/mcp" },
		});
		const authStorage = AuthStorage.inMemory();
		storeTokens(authStorage, "cloud");
		const events: Record<string, unknown>[] = [];
		const deps = {
			cwd,
			agentDir,
			authStorage,
			write: (l: string) => events.push(JSON.parse(l)),
		};
		expect(
			await runMcpCommand(
				{ verb: "logout", server: "cloud", json: true },
				deps,
			),
		).toBe(0);
		expect(
			authStorage.getMcpOAuth(getMcpOAuthStorageKey("cloud")),
		).toBeUndefined();
		expect(events[0]).toEqual({
			event: "signed-out",
			server: "cloud",
			had: true,
		});
		const statuses = await mcpStatus(deps, { probe: false });
		expect(statuses[0]?.auth).toBe("signed-out");
	});
});

describe("the agent's message when a server needs a sign-in", () => {
	it("sends the person to Settings or the CLI, not the agent into an OAuth flow", async () => {
		const { formatMcpError } = await import("../src/core/mcp/mcp-client.js");
		const { UnauthorizedError } = await import(
			"@modelcontextprotocol/sdk/client/auth.js"
		);
		const message = formatMcpError(
			new UnauthorizedError("nope"),
			"xi-lab-cloud",
		);
		expect(message).toContain("Settings › Plugins & MCP");
		expect(message).toContain("twin-sparrow mcp login xi-lab-cloud");
		expect(message).toContain("Do not try to complete the sign-in yourself");
		expect(message).not.toContain("/mcp auth");
	});
});

describe("why a server is unreachable, in words", () => {
	const server = {
		name: "x",
		type: "http" as const,
		url: "http://127.0.0.1:8790/mcp",
		timeoutMs: 1000,
	};
	const failed = (code: string) =>
		Object.assign(new TypeError("fetch failed"), {
			cause: Object.assign(new Error(code), { code }),
		});
	it("says what the network error's code means, not 'fetch failed'", () => {
		expect(describeUnreachable(server, failed("ECONNREFUSED"))).toBe(
			"nothing is listening at 127.0.0.1:8790",
		);
		expect(
			describeUnreachable(
				{ ...server, url: "https://mcp.rindler.ai/mcp" },
				failed("ENOTFOUND"),
			),
		).toBe("mcp.rindler.ai could not be found");
		expect(describeUnreachable(server, failed("ECONNRESET"))).toBe(
			"127.0.0.1:8790 closed the connection",
		);
		expect(describeUnreachable(server, failed("CERT_HAS_EXPIRED"))).toBe(
			"127.0.0.1:8790's certificate was refused",
		);
		expect(
			describeUnreachable(
				server,
				Object.assign(new Error("The operation was aborted"), {
					name: "TimeoutError",
				}),
			),
		).toBe("127.0.0.1:8790 did not answer within 8 s");
		expect(describeUnreachable(server, new Error("HTTP 502\nbody"))).toBe(
			"HTTP 502",
		);
	});
});
