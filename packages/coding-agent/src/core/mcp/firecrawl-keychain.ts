import { execFileSync } from "node:child_process";

// Shared with 2041's native Firecrawl connection editor. Only the service and
// account names cross this boundary; the raw key never enters argv or a file.
export const FIRECRAWL_KEYCHAIN_SERVICE = "dev.twin-sparrow.mcp.firecrawl";
export const FIRECRAWL_KEYCHAIN_ACCOUNT = "default";

export type FirecrawlKeychainLookup =
	| { readonly kind: "found"; readonly rawKey: string }
	| { readonly kind: "missing" }
	| { readonly kind: "unavailable" };

export type FirecrawlCredentialStatus =
	| "keychain"
	| "manual"
	| "missing"
	| "unavailable"
	| "malformed";

function queryFirecrawlKeychain(): string {
	return execFileSync(
		"/usr/bin/security",
		[
			"find-generic-password",
			"-s",
			FIRECRAWL_KEYCHAIN_SERVICE,
			"-a",
			FIRECRAWL_KEYCHAIN_ACCOUNT,
			"-w",
		],
		{
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			timeout: 5000,
			maxBuffer: 4096,
		},
	);
}

export function readFirecrawlKeychain(
	query: () => string = queryFirecrawlKeychain,
	platform: NodeJS.Platform = process.platform,
): FirecrawlKeychainLookup {
	if (platform !== "darwin") return { kind: "missing" };
	try {
		return { kind: "found", rawKey: query().replace(/\r?\n$/, "") };
	} catch (error: unknown) {
		// `security` returns 44 for an absent generic-password item. Other
		// failures include locked/denied Keychain access and timeouts. Never
		// include the error object: it can contain captured process output.
		if (
			typeof error === "object" &&
			error !== null &&
			"status" in error &&
			error.status === 44
		) {
			return { kind: "missing" };
		}
		return { kind: "unavailable" };
	}
}

/** A saved key wins over a stale inherited export; absent keys preserve manual setup. */
export function applyFirecrawlKeychainCredential(
	env: NodeJS.ProcessEnv,
	lookup: () => FirecrawlKeychainLookup = readFirecrawlKeychain,
): FirecrawlCredentialStatus {
	const result = lookup();
	if (result.kind === "found") {
		if (
			!result.rawKey ||
			/\s/.test(result.rawKey) ||
			result.rawKey.startsWith("Bearer ")
		) {
			delete env.FIRECRAWL_AUTHORIZATION;
			return "malformed";
		}
		env.FIRECRAWL_AUTHORIZATION = `Bearer ${result.rawKey}`;
		return "keychain";
	}
	if (result.kind === "unavailable") {
		delete env.FIRECRAWL_AUTHORIZATION;
		return "unavailable";
	}
	return env.FIRECRAWL_AUTHORIZATION ? "manual" : "missing";
}
