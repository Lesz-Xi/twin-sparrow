import { describe, expect, it } from "vitest";
import {
	applyFirecrawlKeychainCredential,
	FIRECRAWL_KEYCHAIN_ACCOUNT,
	FIRECRAWL_KEYCHAIN_SERVICE,
	readFirecrawlKeychain,
} from "../src/core/mcp/firecrawl-keychain.js";

describe("Firecrawl Keychain launch boundary", () => {
	it("replaces a stale inherited header with a saved raw key", () => {
		const env: NodeJS.ProcessEnv = {
			FIRECRAWL_AUTHORIZATION: "Bearer stale",
		};
		const status = applyFirecrawlKeychainCredential(env, () => ({
			kind: "found",
			rawKey: "harmless-test-key",
		}));
		expect(status).toBe("keychain");
		expect(env.FIRECRAWL_AUTHORIZATION).toBe("Bearer harmless-test-key");
		expect(env.FIRECRAWL_API_KEY).toBeUndefined();
	});

	it("preserves an inherited manual header only when no saved item exists", () => {
		const env: NodeJS.ProcessEnv = { FIRECRAWL_AUTHORIZATION: "Bearer manual" };
		expect(
			applyFirecrawlKeychainCredential(env, () => ({ kind: "missing" })),
		).toBe("manual");
		expect(env.FIRECRAWL_AUTHORIZATION).toBe("Bearer manual");
		expect(
			applyFirecrawlKeychainCredential({}, () => ({ kind: "missing" })),
		).toBe("missing");
	});

	it("fails closed on locked or denied Keychain access", () => {
		const env: NodeJS.ProcessEnv = { FIRECRAWL_AUTHORIZATION: "Bearer stale" };
		expect(
			applyFirecrawlKeychainCredential(env, () => ({ kind: "unavailable" })),
		).toBe("unavailable");
		expect(env.FIRECRAWL_AUTHORIZATION).toBeUndefined();
	});

	it.each(["", "Bearer already-prefixed", "key with spaces", "line\nbreak"])(
		"rejects malformed stored input without falling back to a stale export: %j",
		(rawKey) => {
			const env: NodeJS.ProcessEnv = {
				FIRECRAWL_AUTHORIZATION: "Bearer stale",
			};
			expect(
				applyFirecrawlKeychainCredential(env, () => ({
					kind: "found",
					rawKey,
				})),
			).toBe("malformed");
			expect(env.FIRECRAWL_AUTHORIZATION).toBeUndefined();
		},
	);

	it("classifies a successful Keychain read without retaining a trailing line break", () => {
		expect(
			readFirecrawlKeychain(() => "harmless-test-key\n", "darwin"),
		).toEqual({
			kind: "found",
			rawKey: "harmless-test-key",
		});
	});

	it("distinguishes missing from denied or timed-out Keychain reads", () => {
		expect(
			readFirecrawlKeychain(() => {
				throw { status: 44 };
			}, "darwin"),
		).toEqual({ kind: "missing" });
		expect(
			readFirecrawlKeychain(() => {
				throw { status: 36 };
			}, "darwin"),
		).toEqual({ kind: "unavailable" });
		expect(
			readFirecrawlKeychain(() => {
				throw new Error("timeout");
			}, "darwin"),
		).toEqual({ kind: "unavailable" });
	});

	it("does not invoke macOS security outside macOS", () => {
		expect(
			readFirecrawlKeychain(() => {
				throw new Error("should not run");
			}, "linux"),
		).toEqual({ kind: "missing" });
	});

	it("uses the same fixed Keychain identity as the native connection editor", () => {
		expect(FIRECRAWL_KEYCHAIN_SERVICE).toBe("dev.twin-sparrow.mcp.firecrawl");
		expect(FIRECRAWL_KEYCHAIN_ACCOUNT).toBe("default");
	});
});
