import type { AuthStorage, PinterestOAuthCredential } from "../auth-storage.js";

export const PINTEREST_AUTH_KEY = "pinterest:personal-read";
export const PINTEREST_REDIRECT_URI =
	"http://localhost:39394/pinterest/callback";
const API_ORIGIN = "https://api.pinterest.com";
const SCOPES = new Set(["boards:read", "pins:read"]);

export interface PinterestAppConfig {
	appId: string;
	appSecret: string;
}

export function pinterestAppConfig(
	env: NodeJS.ProcessEnv = process.env,
): PinterestAppConfig | undefined {
	const appId = env.PINTEREST_APP_ID?.trim();
	const appSecret = env.PINTEREST_APP_SECRET?.trim();
	return appId && appSecret ? { appId, appSecret } : undefined;
}

function record(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		throw new Error("Pinterest returned an invalid response");
	}
	return value as Record<string, unknown>;
}

function text(value: unknown): string | undefined {
	return typeof value === "string" ? value : undefined;
}

function credential(storage: AuthStorage): PinterestOAuthCredential {
	storage.reload();
	const saved = storage.get(PINTEREST_AUTH_KEY);
	if (!saved || saved.type !== "pinterest_oauth" || !saved.accessToken) {
		throw new Error(
			"Pinterest is not connected. Run /pinterest connect first.",
		);
	}
	if (
		![...SCOPES].every((scope) => saved.scope.split(/[\s,]+/).includes(scope))
	) {
		throw new Error(
			"Pinterest authorization lacks the required read-only scopes. Reconnect.",
		);
	}
	return saved;
}

function saveCredential(
	storage: AuthStorage,
	value: PinterestOAuthCredential,
): void {
	storage.set(PINTEREST_AUTH_KEY, value);
	storage.reload();
	const saved = storage.get(PINTEREST_AUTH_KEY);
	if (
		saved?.type !== "pinterest_oauth" ||
		saved.accessToken !== value.accessToken
	) {
		throw new Error(
			"Pinterest credentials could not be saved. Check auth.json permissions.",
		);
	}
}

export class PinterestClient {
	private refreshInFlight?: Promise<PinterestOAuthCredential>;
	constructor(
		private readonly storage: AuthStorage,
		private readonly app: PinterestAppConfig,
		private readonly request: typeof fetch = fetch,
	) {}

	authorizationUrl(state: string): string {
		const url = new URL("https://www.pinterest.com/oauth/");
		url.search = new URLSearchParams({
			client_id: this.app.appId,
			redirect_uri: PINTEREST_REDIRECT_URI,
			response_type: "code",
			scope: "boards:read,pins:read",
			state,
		}).toString();
		return url.toString();
	}

	private async tokenRequest(
		body: URLSearchParams,
	): Promise<PinterestOAuthCredential> {
		let response: Response;
		try {
			response = await this.request(`${API_ORIGIN}/v5/oauth/token`, {
				method: "POST",
				headers: {
					Authorization: `Basic ${Buffer.from(`${this.app.appId}:${this.app.appSecret}`).toString("base64")}`,
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body,
				signal: AbortSignal.timeout(15000),
			});
		} catch {
			throw new Error(
				"Pinterest token request failed. Check connectivity and try again.",
			);
		}
		if (!response.ok)
			throw new Error(
				`Pinterest token request failed (HTTP ${response.status}).`,
			);
		let result: Record<string, unknown>;
		try {
			result = record(await response.json());
		} catch {
			throw new Error("Pinterest returned an invalid token response.");
		}
		if (
			typeof result.access_token !== "string" ||
			!result.access_token ||
			typeof result.expires_in !== "number" ||
			!Number.isFinite(result.expires_in) ||
			result.expires_in <= 0 ||
			typeof result.scope !== "string"
		) {
			throw new Error("Pinterest returned an incomplete token response.");
		}
		const value: PinterestOAuthCredential = {
			type: "pinterest_oauth",
			accessToken: result.access_token,
			refreshToken: text(result.refresh_token),
			expiresAt: Date.now() + result.expires_in * 1000,
			scope: result.scope,
		};
		if (
			![...SCOPES].every((scope) => value.scope.split(/[\s,]+/).includes(scope))
		) {
			throw new Error("Pinterest did not grant the required read-only scopes.");
		}
		return value;
	}

	async exchangeCode(
		code: string,
		stillPending: () => boolean = () => true,
	): Promise<void> {
		const token = await this.tokenRequest(
			new URLSearchParams({
				grant_type: "authorization_code",
				code,
				redirect_uri: PINTEREST_REDIRECT_URI,
			}),
		);
		if (!stillPending())
			throw new Error("Pinterest authorization was cancelled.");
		saveCredential(this.storage, token);
	}

	private async accessToken(): Promise<string> {
		const current = credential(this.storage);
		if (current.expiresAt > Date.now() + 60000) return current.accessToken;
		const refreshToken = current.refreshToken;
		if (!refreshToken)
			throw new Error("Pinterest token expired. Run /pinterest connect again.");
		this.refreshInFlight ??= (async () => {
			const refreshed = await this.tokenRequest(
				new URLSearchParams({
					grant_type: "refresh_token",
					refresh_token: refreshToken,
				}),
			);
			this.storage.reload();
			const latest = this.storage.get(PINTEREST_AUTH_KEY);
			if (
				latest?.type !== "pinterest_oauth" ||
				latest.accessToken !== current.accessToken ||
				latest.refreshToken !== current.refreshToken
			) {
				throw new Error("Pinterest authorization changed. Retry the read.");
			}
			const next = {
				...refreshed,
				refreshToken: refreshed.refreshToken ?? current.refreshToken,
			};
			saveCredential(this.storage, next);
			return next;
		})();
		try {
			return (await this.refreshInFlight).accessToken;
		} finally {
			this.refreshInFlight = undefined;
		}
	}

	private async get(
		path: string,
		bookmark: string | undefined,
		signal?: AbortSignal,
	): Promise<unknown> {
		const url = new URL(path, API_ORIGIN);
		url.searchParams.set("page_size", "25");
		if (bookmark) url.searchParams.set("bookmark", bookmark);
		const token = await this.accessToken();
		let response: Response;
		try {
			response = await this.request(url, {
				headers: { Authorization: `Bearer ${token}` },
				signal: signal
					? AbortSignal.any([signal, AbortSignal.timeout(15000)])
					: AbortSignal.timeout(15000),
			});
		} catch {
			throw new Error(
				"Pinterest read failed. Check connectivity and try again.",
			);
		}
		if (!response.ok)
			throw new Error(`Pinterest read failed (HTTP ${response.status}).`);
		try {
			return await response.json();
		} catch {
			throw new Error("Pinterest returned invalid JSON.");
		}
	}

	async listBoards(bookmark?: string, signal?: AbortSignal): Promise<unknown> {
		return projectPage(await this.get("/v5/boards", bookmark, signal), "board");
	}

	async listBoardPins(
		boardId: string,
		bookmark?: string,
		signal?: AbortSignal,
	): Promise<unknown> {
		if (!/^\d{1,32}$/.test(boardId))
			throw new Error("Invalid Pinterest board ID.");
		return projectPage(
			await this.get(`/v5/boards/${boardId}/pins`, bookmark, signal),
			"pin",
		);
	}
}

function projectPage(data: unknown, kind: "board" | "pin"): unknown {
	const page = record(data);
	if (!Array.isArray(page.items))
		throw new Error("Pinterest returned an invalid page.");
	return {
		items: page.items.slice(0, 25).map((item: unknown) => {
			const entry = record(item);
			return kind === "board"
				? {
						id: text(entry.id),
						name: text(entry.name),
						description: text(entry.description),
						privacy: text(entry.privacy),
					}
				: {
						id: text(entry.id),
						title: text(entry.title),
						description: text(entry.description),
						link: text(entry.link),
						created_at: text(entry.created_at),
					};
		}),
		bookmark: text(page.bookmark) ?? null,
	};
}
