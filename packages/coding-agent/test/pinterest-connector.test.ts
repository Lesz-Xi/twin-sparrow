import { createServer } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthStorage } from "../src/core/auth-storage.js";
import { PinterestCallback } from "../src/core/pinterest/pinterest-callback.js";
import {
	PINTEREST_AUTH_KEY,
	PINTEREST_REDIRECT_URI,
	PinterestClient,
} from "../src/core/pinterest/pinterest-client.js";

const app = { appId: "app-id", appSecret: "secret" };
const token = {
	access_token: "pina-test",
	refresh_token: "pinr-test",
	expires_in: 3600,
	scope: "boards:read pins:read",
};
const credential = {
	type: "pinterest_oauth" as const,
	accessToken: "pina-test",
	refreshToken: "pinr-test",
	expiresAt: Date.now() + 3600000,
	scope: "boards:read pins:read",
};
function json(value: unknown, status = 200): Response {
	return new Response(JSON.stringify(value), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}
function emptyStorage(): AuthStorage {
	return AuthStorage.inMemory();
}

function freePort(): Promise<number> {
	return new Promise((resolve) => {
		const server = createServer();
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = address && typeof address !== "string" ? address.port : 0;
			server.close(() => resolve(port));
		});
	});
}

describe("Pinterest read-only connector", () => {
	it("constructs a minimal authorization URL with exact redirect and state", () => {
		const url = new URL(
			new PinterestClient(emptyStorage(), app).authorizationUrl("random-state"),
		);
		expect(url.origin).toBe("https://www.pinterest.com");
		expect(url.searchParams.get("redirect_uri")).toBe(PINTEREST_REDIRECT_URI);
		expect(url.searchParams.get("scope")).toBe("boards:read,pins:read");
		expect(url.searchParams.get("state")).toBe("random-state");
		expect(url.searchParams.has("client_secret")).toBe(false);
	});

	it("exchanges a code using Basic auth, persists token only and rejects missing scopes", async () => {
		const storage = emptyStorage();
		const request = vi.fn<typeof fetch>().mockResolvedValue(json(token));
		const client = new PinterestClient(storage, app, request);
		await client.exchangeCode("code-123");
		expect(storage.get(PINTEREST_AUTH_KEY)).toMatchObject({
			type: "pinterest_oauth",
			accessToken: "pina-test",
			scope: token.scope,
		});
		const call = request.mock.calls[0];
		if (!call) throw new Error("Expected token request");
		const [url, init] = call;
		expect(url).toBe("https://api.pinterest.com/v5/oauth/token");
		expect(init?.method).toBe("POST");
		expect(init?.headers).toMatchObject({
			Authorization: `Basic ${Buffer.from("app-id:secret").toString("base64")}`,
		});
		expect(String(init?.body)).toContain(
			`redirect_uri=${encodeURIComponent(PINTEREST_REDIRECT_URI)}`,
		);
		request.mockResolvedValueOnce(json({ ...token, scope: "pins:read" }));
		await expect(client.exchangeCode("code-456")).rejects.toThrow("scopes");
		expect(storage.get(PINTEREST_AUTH_KEY)).toMatchObject({
			accessToken: "pina-test",
		});
	});

	it("does not persist a token if the user cancelled during exchange", async () => {
		const storage = emptyStorage();
		const client = new PinterestClient(
			storage,
			app,
			vi.fn<typeof fetch>().mockResolvedValue(json(token)),
		);
		await expect(client.exchangeCode("code", () => false)).rejects.toThrow(
			"cancelled",
		);
		expect(storage.get(PINTEREST_AUTH_KEY)).toBeUndefined();
	});

	it("only calls fixed GET endpoints, validates board IDs, projects fields and paginates", async () => {
		const storage = emptyStorage();
		storage.set(PINTEREST_AUTH_KEY, credential);
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				json({
					items: [{ id: "12", name: "Ideas", secret: "not returned" }],
					bookmark: "next",
				}),
			)
			.mockResolvedValueOnce(
				json({
					items: [
						{
							id: "123",
							title: "A Pin",
							link: "https://example.com",
							unsafe: "not returned",
						},
					],
					bookmark: null,
				}),
			);
		const client = new PinterestClient(storage, app, request);
		expect(await client.listBoards()).toEqual({
			items: [{ id: "12", name: "Ideas" }],
			bookmark: "next",
		});
		await expect(client.listBoardPins("123/../../oauth/token")).rejects.toThrow(
			"Invalid Pinterest board ID",
		);
		expect(await client.listBoardPins("12", "next")).toEqual({
			items: [{ id: "123", title: "A Pin", link: "https://example.com" }],
			bookmark: null,
		});
		expect(request).toHaveBeenCalledTimes(2);
		const call = request.mock.calls[1];
		if (!call) throw new Error("Expected pins request");
		const [url, options] = call;
		expect(String(url)).toBe(
			"https://api.pinterest.com/v5/boards/12/pins?page_size=25&bookmark=next",
		);
		expect(options?.headers).toMatchObject({
			Authorization: "Bearer pina-test",
		});
		expect(options?.method).toBeUndefined();
	});

	it("refreshes expired credentials and redacts upstream error bodies", async () => {
		const storage = emptyStorage();
		storage.set(PINTEREST_AUTH_KEY, {
			...credential,
			expiresAt: Date.now() - 1,
		});
		const request = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				json({ ...token, access_token: "new-pina", refresh_token: "new-pinr" }),
			)
			.mockResolvedValueOnce(json({ items: [] }));
		const client = new PinterestClient(storage, app, request);
		await client.listBoards();
		expect(String(request.mock.calls[0]?.[1]?.body)).toContain(
			"grant_type=refresh_token",
		);
		expect(storage.get(PINTEREST_AUTH_KEY)).toMatchObject({
			accessToken: "new-pina",
			refreshToken: "new-pinr",
		});
		const failure = vi
			.fn<typeof fetch>()
			.mockResolvedValue(
				new Response("secret upstream details", { status: 403 }),
			);
		await expect(
			new PinterestClient(storage, app, failure).listBoards(),
		).rejects.toThrow("HTTP 403");
		await expect(
			new PinterestClient(storage, app, failure).listBoards(),
		).rejects.not.toThrow("secret upstream details");
	});

	it("does not restore credentials when a disconnect wins an in-flight refresh", async () => {
		const storage = emptyStorage();
		storage.set(PINTEREST_AUTH_KEY, {
			...credential,
			expiresAt: Date.now() - 1,
		});
		let resolveRefresh: (response: Response) => void = () => {
			throw new Error("Refresh was not started");
		};
		const refresh = new Promise<Response>((resolve) => {
			resolveRefresh = resolve;
		});
		const request = vi.fn<typeof fetch>().mockReturnValue(refresh);
		const read = new PinterestClient(storage, app, request).listBoards();
		expect(request).toHaveBeenCalledTimes(1);
		storage.remove(PINTEREST_AUTH_KEY);
		resolveRefresh(json({ ...token, access_token: "refreshed" }));
		await expect(read).rejects.toThrow("authorization changed");
		expect(storage.get(PINTEREST_AUTH_KEY)).toBeUndefined();
	});

	it("refuses a missing connection or insufficient scope before API access", async () => {
		const storage = emptyStorage();
		const request = vi.fn<typeof fetch>();
		const client = new PinterestClient(storage, app, request);
		await expect(client.listBoards()).rejects.toThrow("not connected");
		storage.set(PINTEREST_AUTH_KEY, { ...credential, scope: "boards:read" });
		await expect(client.listBoards()).rejects.toThrow("scopes");
		expect(request).not.toHaveBeenCalled();
	});
});

describe("Pinterest callback isolation", () => {
	let callback: PinterestCallback | undefined;
	afterEach(async () => {
		await callback?.close();
		callback = undefined;
	});
	it("rejects mismatched state, accepts a valid code only once, and never echoes credentials", async () => {
		const port = await freePort();
		callback = new PinterestCallback(port);
		const codes: string[] = [];
		const { state, url } = await callback.start(async (code) => {
			codes.push(code);
		});
		expect((await fetch(`${url}?state=wrong&code=leak`)).status).toBe(400);
		expect(
			(
				await fetch(
					`${url}?state=${encodeURIComponent("é".repeat(64))}&code=leak`,
				)
			).status,
		).toBe(400);
		const success = await fetch(`${url}?state=${state}&code=valid`);
		expect(success.status).toBe(200);
		expect(await success.text()).not.toContain("valid");
		expect(codes).toEqual(["valid"]);
	});
	it("fails closed if the callback port is occupied", async () => {
		const port = await freePort();
		const blocker = createServer().listen(port, "127.0.0.1");
		try {
			callback = new PinterestCallback(port);
			await expect(callback.start(async () => {})).rejects.toThrow(
				"unavailable",
			);
		} finally {
			await new Promise<void>((resolve) => blocker.close(() => resolve()));
		}
	});
});
