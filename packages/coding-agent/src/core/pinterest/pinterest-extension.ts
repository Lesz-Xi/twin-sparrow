import { Type } from "@sinclair/typebox";
import type { AuthStorage } from "../auth-storage.js";
import { defineTool, type ExtensionAPI } from "../extensions/types.js";
import { PinterestCallback } from "./pinterest-callback.js";
import {
	PINTEREST_AUTH_KEY,
	PINTEREST_REDIRECT_URI,
	PinterestClient,
	pinterestAppConfig,
} from "./pinterest-client.js";

const bookmark = Type.Optional(
	Type.String({ description: "Opaque bookmark from the previous page" }),
);

export default function pinterestExtension(pi: ExtensionAPI): void {
	const callback = new PinterestCallback();
	let client: PinterestClient | undefined;
	let authGeneration = 0;
	function authorizedRead(storage: AuthStorage): PinterestClient {
		if (process.env.PINTEREST_READ_ENABLED !== "1") {
			throw new Error(
				"Pinterest reads are disabled. Set PINTEREST_READ_ENABLED=1 only after reviewing session retention and the public privacy policy.",
			);
		}
		return connected(storage);
	}
	function connected(storage: AuthStorage): PinterestClient {
		const app = pinterestAppConfig();
		if (!app)
			throw new Error(
				"Pinterest app is not configured. Set PINTEREST_APP_ID and PINTEREST_APP_SECRET locally.",
			);
		client ??= new PinterestClient(storage, app);
		return client;
	}

	pi.registerCommand("pinterest", {
		description:
			"Connect, inspect or disconnect your read-only Pinterest account",
		handler: async (args, ctx) => {
			const action = args.trim() || "status";
			const storage = ctx.modelRegistry.authStorage;
			if (action === "status") {
				storage.reload();
				const credential = storage.get(PINTEREST_AUTH_KEY);
				ctx.ui.notify(
					`Pinterest app: ${pinterestAppConfig() ? "configured" : "missing local app credentials"}\nAccount: ${credential?.type === "pinterest_oauth" ? "authorized (token may require refresh)" : "not connected"}\nReads: ${process.env.PINTEREST_READ_ENABLED === "1" ? "enabled" : "disabled"}\nRedirect URI: ${PINTEREST_REDIRECT_URI}`,
					"info",
				);
				return;
			}
			if (action === "disconnect") {
				authGeneration++;
				await callback.close();
				storage.remove(PINTEREST_AUTH_KEY);
				storage.reload();
				if (storage.get(PINTEREST_AUTH_KEY)) {
					ctx.ui.notify(
						"Pinterest credentials could not be removed. Check auth.json permissions.",
						"error",
					);
					return;
				}
				client = undefined;
				ctx.ui.notify(
					"Local Pinterest authorization removed. Revoke the app in Pinterest settings to invalidate already-issued tokens.",
					"info",
				);
				return;
			}
			if (action === "connect") {
				if (!ctx.hasUI) {
					ctx.ui.notify(
						"Pinterest connection requires an interactive TUI session.",
						"warning",
					);
					return;
				}
				try {
					const api = connected(storage);
					const generation = ++authGeneration;
					const { state } = await callback.start(async (code) => {
						try {
							await api.exchangeCode(code, () => authGeneration === generation);
							ctx.ui.notify(
								process.env.PINTEREST_READ_ENABLED === "1"
									? "Pinterest read-only authorization saved. Use pinterest_boards to read your boards."
									: "Pinterest authorization saved. Reads remain disabled until policy/retention review and PINTEREST_READ_ENABLED=1 in a restarted TUI.",
								"info",
							);
						} catch {
							ctx.ui.notify(
								"Pinterest authorization failed. Check app setup and retry /pinterest connect.",
								"error",
							);
							throw new Error("Pinterest authorization failed");
						}
					});
					ctx.ui.notify(
						`Open this Pinterest authorization URL to grant boards:read and pins:read:\n${api.authorizationUrl(state)}\nCallback expires in 10 minutes.`,
						"info",
					);
				} catch (error) {
					ctx.ui.notify(
						error instanceof Error
							? error.message
							: "Pinterest connection failed.",
						"error",
					);
				}
				return;
			}
			ctx.ui.notify(
				"Usage: /pinterest status | connect | disconnect",
				"warning",
			);
		},
	});

	if (process.env.PINTEREST_READ_ENABLED === "1" && pinterestAppConfig()) {
		pi.registerTool(
			defineTool({
				name: "pinterest_boards",
				label: "Pinterest Boards",
				description:
					"Read one page of boards from the authorized Pinterest account. No publishing or search of other accounts.",
				parameters: Type.Object({ bookmark }),
				execute: async (_id, params, signal, _update, ctx) => ({
					content: [
						{
							type: "text",
							text: JSON.stringify(
								await authorizedRead(ctx.modelRegistry.authStorage).listBoards(
									params.bookmark,
									signal,
								),
							),
						},
					],
					details: undefined,
				}),
			}),
		);
		pi.registerTool(
			defineTool({
				name: "pinterest_board_pins",
				label: "Pinterest Board Pins",
				description:
					"Read one page of Pins from a board on the authorized Pinterest account. No publishing.",
				parameters: Type.Object({ boardId: Type.String(), bookmark }),
				execute: async (_id, params, signal, _update, ctx) => ({
					content: [
						{
							type: "text",
							text: JSON.stringify(
								await authorizedRead(
									ctx.modelRegistry.authStorage,
								).listBoardPins(params.boardId, params.bookmark, signal),
							),
						},
					],
					details: undefined,
				}),
			}),
		);
	}
	pi.on("session_shutdown", async () => {
		authGeneration++;
		await callback.close();
	});
}
