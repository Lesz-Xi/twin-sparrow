/**
 * `twin-sparrow mcp <verb>`: MCP sign-in from the command line, so it is a
 * setting, not something an agent improvises mid-conversation. 2041's
 * Settings › Plugins & MCP spawns it and reads `--json`; Chief can run it too.
 *
 *   status [--probe]   each configured server and its sign-in state
 *   login <server>     sign in: prints the link, waits for the browser's
 *                      callback on 127.0.0.1, stores the token
 *   logout <server>    forget the stored sign-in
 *
 * Twin-Sparrow stays the only reader and writer of its tokens (auth.json):
 * nothing here prints one. Results on stdout, progress and failures on stderr.
 * Exit codes: 0 done, 1 failed, 2 usage, 3 the sign-in timed out.
 */

import chalk from "chalk";
import { APP_NAME } from "../config.js";
import { AuthStorage } from "../core/auth-storage.js";
import { McpClientManager } from "../core/mcp/mcp-client.js";
import {
	loadMcpConfig,
	type McpServerDefinition,
} from "../core/mcp/mcp-config.js";
import { McpLocalCallbackServer } from "../core/mcp/mcp-local-callback.js";
import { getMcpOAuthStorageKey } from "../core/mcp/mcp-oauth-provider.js";

export type McpCommand =
	| { verb: "help" }
	| { verb: "status"; probe: boolean; json: boolean }
	| { verb: "login" | "logout"; server: string; json: boolean };

/**
 * key: a configured header key. signed-in: tokens stored. signed-out: neither.
 * With --probe, a signed-out server is connected to and becomes
 * needs-sign-in, open (no sign-in needed) or unreachable.
 */
export type McpAuthState =
	| "key"
	| "signed-in"
	| "signed-out"
	| "needs-sign-in"
	| "open"
	| "unreachable";

export interface McpServerStatus {
	name: string;
	type: McpServerDefinition["type"];
	auth: McpAuthState;
	/** Why a probe found it unreachable; never a token. */
	detail?: string;
}

export const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;
const PROBE_TIMEOUT_MS = 8000;

export function mcpUsage(): string {
	return `${chalk.bold("Usage:")}
  ${APP_NAME} mcp status [--probe] [--json]
  ${APP_NAME} mcp login <server> [--json]
  ${APP_NAME} mcp logout <server> [--json]

MCP servers come from the user-wide .mcp.json and this folder's.

  status   Each server and its sign-in state. --probe connects to servers
           with no stored sign-in, to tell which need one.
  login    Sign in: open the printed link, approve, and the browser's
           callback to 127.0.0.1 finishes it. Waits up to 10 minutes.
  logout   Forget the stored sign-in.`;
}

export function parseMcpArgs(args: string[]): McpCommand | string {
	const json = args.includes("--json");
	const words = args.filter((arg) => arg !== "--json");
	const [verb = "status", ...rest] = words;
	switch (verb) {
		case "help":
		case "--help":
		case "-h":
			return { verb: "help" };
		case "status": {
			const probe = rest.includes("--probe");
			const unknown = rest.filter((arg) => arg !== "--probe");
			if (unknown.length > 0)
				return `status does not take ${unknown.join(" ")}`;
			return { verb: "status", probe, json };
		}
		case "login":
		case "logout": {
			const [server, ...extra] = rest;
			if (server === undefined || extra.length > 0 || server.startsWith("-")) {
				return `${verb} takes one server name`;
			}
			return { verb, server, json };
		}
		default:
			return `Unknown mcp command: ${verb}`;
	}
}

export interface McpCommandDependencies {
	cwd: string;
	agentDir?: string;
	authStorage: AuthStorage;
	createClient?: (
		options: ConstructorParameters<typeof McpClientManager>[0],
	) => McpClientManager;
	createCallbackServer?: () => McpLocalCallbackServer;
	loginTimeoutMs?: number;
	/** Lines for stdout; each JSON line is one event. */
	write?: (line: string) => void;
	/** Lines for stderr. */
	report?: (line: string) => void;
}

function hasStoredSignIn(
	storage: AuthStorage,
	server: McpServerDefinition,
): boolean {
	const credential = storage.getMcpOAuth(getMcpOAuthStorageKey(server.name));
	return Boolean(credential?.tokens?.access_token);
}

/** What is known without connecting. */
export function staticAuthState(
	storage: AuthStorage,
	server: McpServerDefinition,
): McpAuthState {
	if (server.headers && Object.keys(server.headers).length > 0) return "key";
	return hasStoredSignIn(storage, server) ? "signed-in" : "signed-out";
}

async function probe(
	server: McpServerDefinition,
	deps: McpCommandDependencies,
): Promise<McpServerStatus> {
	let needsSignIn = false;
	const client = (deps.createClient ?? ((o) => new McpClientManager(o)))({
		authStorage: deps.authStorage,
		onAuthorizationUrl: () => {
			needsSignIn = true;
		},
	});
	try {
		await client.listTools(server, AbortSignal.timeout(PROBE_TIMEOUT_MS));
		return { name: server.name, type: server.type, auth: "open" };
	} catch (error) {
		if (needsSignIn) {
			return { name: server.name, type: server.type, auth: "needs-sign-in" };
		}
		return {
			name: server.name,
			type: server.type,
			auth: "unreachable",
			detail: describeUnreachable(server, error),
		};
	} finally {
		await client.close();
	}
}

/**
 * Why a server could not be reached, in words: fetch's own message is only
 * "fetch failed", and the reason is the network error's code, in its cause.
 */
export function describeUnreachable(
	server: McpServerDefinition,
	error: unknown,
): string {
	const codes = new Set<string>();
	let names = "";
	let current: unknown = error;
	for (
		let depth = 0;
		current && typeof current === "object" && depth < 5;
		depth++
	) {
		const { code, name, cause } = current as {
			code?: unknown;
			name?: unknown;
			cause?: unknown;
		};
		if (typeof code === "string") codes.add(code);
		if (typeof name === "string") names += ` ${name}`;
		current = cause;
	}
	let host = server.url;
	let hostname = server.url;
	try {
		const url = new URL(server.url);
		host = url.host;
		hostname = url.hostname;
	} catch {
		// Keep the configured text.
	}
	if (codes.has("ECONNREFUSED")) return `nothing is listening at ${host}`;
	if (codes.has("ENOTFOUND") || codes.has("EAI_AGAIN"))
		return `${hostname} could not be found`;
	if (codes.has("ETIMEDOUT") || /TimeoutError|AbortError/.test(names)) {
		return `${host} did not answer within ${PROBE_TIMEOUT_MS / 1000} s`;
	}
	if (codes.has("ECONNRESET")) return `${host} closed the connection`;
	if (
		[...codes].some(
			(code) =>
				code.startsWith("CERT_") ||
				code.includes("SSL") ||
				code.includes("TLS"),
		)
	) {
		return `${host}'s certificate was refused`;
	}
	const message = error instanceof Error ? error.message : String(error);
	return message.split("\n")[0]?.slice(0, 200) ?? "";
}

export async function mcpStatus(
	deps: McpCommandDependencies,
	options: { probe: boolean },
): Promise<McpServerStatus[]> {
	const { servers } = loadMcpConfig(deps.cwd, deps.agentDir);
	return Promise.all(
		servers.map(async (server): Promise<McpServerStatus> => {
			const auth = staticAuthState(deps.authStorage, server);
			if (options.probe && auth === "signed-out") {
				return probe(server, deps);
			}
			return { name: server.name, type: server.type, auth };
		}),
	);
}

export type LoginOutcome =
	| { outcome: "signed-in"; tools: number }
	| { outcome: "ready"; tools: number }
	| { outcome: "timed-out" }
	| { outcome: "failed"; message: string };

/**
 * Signs in to one server. `onAuthorize` gets the link to open; it is called
 * only when the server asks for a sign-in. Resolves once the browser's
 * callback has been exchanged for a token and the server lists its tools.
 */
export async function mcpLogin(
	server: McpServerDefinition,
	deps: McpCommandDependencies,
	onAuthorize: (url: string) => void,
): Promise<LoginOutcome> {
	const callbackServer = (
		deps.createCallbackServer ?? (() => new McpLocalCallbackServer())
	)();
	const makeClient = deps.createClient ?? ((o) => new McpClientManager(o));
	let settle: (outcome: LoginOutcome) => void = () => {};
	const signedIn = new Promise<LoginOutcome>((resolve) => {
		settle = resolve;
	});
	let asked = false;
	const client = makeClient({
		authStorage: deps.authStorage,
		onAuthorizationUrl: (request) => {
			asked = true;
			onAuthorize(request.authorizationUrl);
			void callbackServer
				.register({
					server,
					expectedState: request.state,
					onCode: async (code) => {
						await client.finishAuth(server, code);
						const verify = makeClient({ authStorage: deps.authStorage });
						try {
							const tools = await verify.listTools(server);
							settle({ outcome: "signed-in", tools: tools.length });
						} catch (error) {
							settle({
								outcome: "failed",
								message: `Signed in, but ${server.name} still refused: ${error instanceof Error ? error.message : String(error)}`,
							});
						} finally {
							await verify.close();
						}
					},
				})
				.then((result) => {
					if (!result.listening) {
						settle({
							outcome: "failed",
							message: `The sign-in callback could not listen on 127.0.0.1: ${result.message ?? "unknown"}. In a Twin-Sparrow session, /mcp auth ${server.name} <code-or-redirect-url> finishes it.`,
						});
					}
				});
		},
	});
	const timer = setTimeout(
		() => settle({ outcome: "timed-out" }),
		deps.loginTimeoutMs ?? LOGIN_TIMEOUT_MS,
	);
	try {
		try {
			const tools = await client.listTools(server);
			return { outcome: "ready", tools: tools.length };
		} catch (error) {
			if (!asked) {
				return {
					outcome: "failed",
					message: error instanceof Error ? error.message : String(error),
				};
			}
		}
		return await signedIn;
	} finally {
		clearTimeout(timer);
		await client.close();
		await callbackServer.close();
	}
}

export function mcpLogout(
	server: McpServerDefinition,
	deps: McpCommandDependencies,
): boolean {
	const key = getMcpOAuthStorageKey(server.name);
	const had = deps.authStorage.getMcpOAuth(key) !== undefined;
	deps.authStorage.remove(key);
	return had;
}

function findServer(
	name: string,
	deps: McpCommandDependencies,
): McpServerDefinition | undefined {
	return loadMcpConfig(deps.cwd, deps.agentDir).servers.find(
		(server) => server.name === name,
	);
}

export async function runMcpCommand(
	command: McpCommand,
	deps: McpCommandDependencies,
): Promise<number> {
	const write =
		deps.write ?? ((line: string) => process.stdout.write(`${line}\n`));
	const report = deps.report ?? ((line: string) => console.error(line));
	const emit = (json: boolean, event: Record<string, unknown>, text: string) =>
		write(json ? JSON.stringify(event) : text);

	if (command.verb === "help") {
		write(mcpUsage());
		return 0;
	}
	if (command.verb === "status") {
		const statuses = await mcpStatus(deps, { probe: command.probe });
		if (command.json) {
			write(JSON.stringify({ servers: statuses }));
		} else if (statuses.length === 0) {
			write("No MCP servers are configured.");
		} else {
			for (const status of statuses) {
				write(
					`${status.name}  ${status.auth}${status.detail ? `  (${status.detail})` : ""}`,
				);
			}
		}
		return 0;
	}

	const server = findServer(command.server, deps);
	if (!server) {
		report(
			`No MCP server named "${command.server}" here. ${APP_NAME} mcp status lists them.`,
		);
		return 2;
	}
	if (command.verb === "logout") {
		const had = mcpLogout(server, deps);
		emit(
			command.json,
			{ event: "signed-out", server: server.name, had },
			had
				? `Signed out of ${server.name}.`
				: `${server.name} had no stored sign-in.`,
		);
		return 0;
	}
	if (server.headers && Object.keys(server.headers).length > 0) {
		emit(
			command.json,
			{ event: "ready", server: server.name, reason: "key" },
			`${server.name} uses a configured key, not a sign-in.`,
		);
		return 0;
	}
	const outcome = await mcpLogin(server, deps, (url) =>
		emit(
			command.json,
			{ event: "authorize", server: server.name, url },
			`Open this link to sign in to ${server.name}:\n${url}\nWaiting for the browser…`,
		),
	);
	switch (outcome.outcome) {
		case "signed-in":
			emit(
				command.json,
				{ event: "signed-in", server: server.name, tools: outcome.tools },
				`Signed in to ${server.name}: ${outcome.tools} tools. Running sessions pick it up on /mcp reload.`,
			);
			return 0;
		case "ready":
			emit(
				command.json,
				{ event: "ready", server: server.name, tools: outcome.tools },
				`${server.name} is ready (${outcome.tools} tools); no sign-in was needed.`,
			);
			return 0;
		case "timed-out":
			emit(
				command.json,
				{ event: "timed-out", server: server.name },
				`No sign-in for ${server.name} arrived within 10 minutes.`,
			);
			return 3;
		case "failed":
			emit(
				command.json,
				{ event: "failed", server: server.name, message: outcome.message },
				`Could not sign in to ${server.name}: ${outcome.message}`,
			);
			return 1;
	}
}

/** Handles `mcp …`; false for any other command line. */
export async function handleMcpCommand(args: string[]): Promise<boolean> {
	if (args[0] !== "mcp") return false;
	const command = parseMcpArgs(args.slice(1));
	if (typeof command === "string") {
		console.error(chalk.red(command));
		console.error(mcpUsage());
		process.exitCode = 2;
		return true;
	}
	process.exitCode = await runMcpCommand(command, {
		cwd: process.cwd(),
		authStorage: AuthStorage.create(),
	});
	return true;
}
