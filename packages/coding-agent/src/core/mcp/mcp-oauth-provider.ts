import { randomUUID } from "node:crypto";
import type {
	OAuthClientProvider,
	OAuthDiscoveryState,
} from "@modelcontextprotocol/sdk/client/auth.js";
import type {
	OAuthClientInformationMixed,
	OAuthClientMetadata,
	OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type { AuthStorage } from "../auth-storage.js";
import type { McpServerDefinition } from "./mcp-config.js";

export const MCP_CALLBACK_HOST = "127.0.0.1";
export const MCP_CALLBACK_PORT = 39393;
export const MCP_CALLBACK_PATH = "/callback";
export const MCP_REDIRECT_URI = `http://${MCP_CALLBACK_HOST}:${MCP_CALLBACK_PORT}${MCP_CALLBACK_PATH}`;

export interface McpAuthorizationRequest {
	serverName: string;
	serverUrl: string;
	authorizationUrl: string;
	state: string;
	createdAt: number;
}

export interface McpOAuthProviderOptions {
	server: McpServerDefinition;
	authStorage: AuthStorage;
	onAuthorizationUrl?: (request: McpAuthorizationRequest) => void;
}

function storageKey(serverName: string): string {
	return `mcp:${serverName}`;
}

export function getMcpOAuthStorageKey(serverName: string): string {
	return storageKey(serverName);
}

export function extractAuthorizationCode(input: string): string {
	const trimmed = input.trim();
	try {
		const url = new URL(trimmed);
		return url.searchParams.get("code") ?? trimmed;
	} catch {
		return trimmed;
	}
}

export function createMcpOAuthState(serverName: string): string {
	return `mcp.${Buffer.from(serverName, "utf-8").toString("base64url")}.${randomUUID()}`;
}

export function getServerNameFromMcpOAuthState(
	state: string | null,
): string | undefined {
	if (!state?.startsWith("mcp.")) {
		return undefined;
	}
	const [, encodedServerName] = state.split(".");
	if (!encodedServerName) {
		return undefined;
	}
	try {
		return (
			Buffer.from(encodedServerName, "base64url").toString("utf-8") || undefined
		);
	} catch {
		return undefined;
	}
}

export class TwinSparrowMcpOAuthProvider implements OAuthClientProvider {
	readonly clientMetadataUrl: string | undefined;
	private readonly server: McpServerDefinition;
	private readonly authStorage: AuthStorage;
	private readonly onAuthorizationUrl: McpOAuthProviderOptions["onAuthorizationUrl"];

	constructor(options: McpOAuthProviderOptions) {
		this.server = options.server;
		this.authStorage = options.authStorage;
		this.onAuthorizationUrl = options.onAuthorizationUrl;
	}

	get redirectUrl(): string {
		return MCP_REDIRECT_URI;
	}

	get clientMetadata(): OAuthClientMetadata {
		return {
			client_name: "Twin-Sparrow MCP Client",
			redirect_uris: [MCP_REDIRECT_URI],
			grant_types: ["authorization_code", "refresh_token"],
			response_types: ["code"],
			token_endpoint_auth_method: "none",
		};
	}

	async state(): Promise<string> {
		const state = createMcpOAuthState(this.server.name);
		this.patch({ oauthState: state });
		return state;
	}

	clientInformation(): OAuthClientInformationMixed | undefined {
		return this.getCredential()?.clientInformation;
	}

	saveClientInformation(clientInformation: OAuthClientInformationMixed): void {
		this.patch({ clientInformation });
	}

	tokens(): OAuthTokens | undefined {
		return this.getCredential()?.tokens;
	}

	saveTokens(tokens: OAuthTokens): void {
		this.patch({ tokens, authorizationUrl: undefined });
	}

	redirectToAuthorization(authorizationUrl: URL): void {
		const authorizationUrlText = authorizationUrl.toString();
		const state = this.getCredential()?.oauthState;
		if (!state) {
			throw new Error(
				`Missing MCP OAuth state for server "${this.server.name}"`,
			);
		}
		this.patch({ authorizationUrl: authorizationUrlText });
		this.onAuthorizationUrl?.({
			serverName: this.server.name,
			serverUrl: this.server.url,
			authorizationUrl: authorizationUrlText,
			state,
			createdAt: Date.now(),
		});
	}

	saveCodeVerifier(codeVerifier: string): void {
		this.patch({ codeVerifier });
	}

	codeVerifier(): string {
		const verifier = this.getCredential()?.codeVerifier;
		if (!verifier) {
			throw new Error(
				`Missing MCP OAuth code verifier for server "${this.server.name}"`,
			);
		}
		return verifier;
	}

	saveDiscoveryState(discoveryState: OAuthDiscoveryState): void {
		this.patch({ discoveryState });
	}

	discoveryState(): OAuthDiscoveryState | undefined {
		return this.getCredential()?.discoveryState;
	}

	invalidateCredentials(
		scope: "all" | "client" | "tokens" | "verifier" | "discovery",
	): void {
		if (scope === "all") {
			this.authStorage.remove(storageKey(this.server.name));
			return;
		}
		const credential = this.getCredential();
		if (!credential) {
			return;
		}
		const patch = { ...credential };
		if (scope === "client") {
			delete patch.clientInformation;
		}
		if (scope === "tokens") {
			delete patch.tokens;
		}
		if (scope === "verifier") {
			delete patch.codeVerifier;
			delete patch.oauthState;
			delete patch.authorizationUrl;
		}
		if (scope === "discovery") {
			delete patch.discoveryState;
		}
		this.authStorage.setMcpOAuth(storageKey(this.server.name), {
			...patch,
			type: "mcp_oauth",
			serverUrl: this.server.url,
			updatedAt: Date.now(),
		});
	}

	private getCredential() {
		return this.authStorage.getMcpOAuth(storageKey(this.server.name));
	}

	private patch(patch: Parameters<AuthStorage["updateMcpOAuth"]>[2]): void {
		this.authStorage.updateMcpOAuth(
			storageKey(this.server.name),
			this.server.url,
			patch,
		);
	}
}
