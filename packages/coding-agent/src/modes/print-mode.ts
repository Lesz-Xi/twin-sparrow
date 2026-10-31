/**
 * Print mode (single-shot): Send prompts, output result, exit.
 *
 * Used for:
 * - `pi -p "prompt"` - text output
 * - `pi --mode json "prompt"` - JSON event stream
 */

import type { AssistantMessage, ImageContent } from "@twin-sparrow/ai";
import type { AgentSessionRuntime } from "../core/agent-session-runtime.js";
import { synthesizeWithElevenLabs } from "../core/elevenlabs.js";
import { stripNextModeTags } from "../core/focus-mode-proposal.js";
import { flushRawStdout, writeRawStdout } from "../core/output-guard.js";
import { unwrapWitnessTags } from "../core/witness-line.js";

/**
 * Options for print mode.
 */
export interface PrintModeOptions {
	/** Output mode: "text" for final response only, "json" for all events */
	mode: "text" | "json";
	/** Array of additional prompts to send after initialMessage */
	messages?: string[];
	/** First message to send (may contain @file content) */
	initialMessage?: string;
	/** Images to attach to the initial message */
	initialImages?: ImageContent[];
	/** Optional ElevenLabs audio synthesis for the final assistant response */
	audio?: { enabled: boolean; voiceId?: string };
}

/**
 * Run in print (single-shot) mode.
 * Sends prompts to the agent and outputs the result.
 */
export async function runPrintMode(
	runtimeHost: AgentSessionRuntime,
	options: PrintModeOptions,
): Promise<number> {
	const { mode, messages = [], initialMessage, initialImages, audio } = options;
	const emitAudio = async (): Promise<void> => {
		if (!audio?.enabled) {
			return;
		}

		const text = session.getLastAssistantText();
		if (!text) {
			return;
		}

		const result = await synthesizeWithElevenLabs(text, {
			voiceId: audio.voiceId,
		});
		if (mode === "json") {
			writeRawStdout(
				`${JSON.stringify({
					type: "audio",
					audio: {
						base64: result.base64,
						mimeType: result.mimeType,
						voiceId: result.voiceId,
						text,
					},
				})}\n`,
			);
			return;
		}

		writeRawStdout(`${result.base64}\n`);
	};
	let exitCode = 0;
	let session = runtimeHost.session;
	let unsubscribe: (() => void) | undefined;

	const rebindSession = async (): Promise<void> => {
		session = runtimeHost.session;
		await session.bindExtensions({
			commandContextActions: {
				waitForIdle: () => session.agent.waitForIdle(),
				newSession: async (newSessionOptions) => {
					const result = await runtimeHost.newSession(newSessionOptions);
					if (!result.cancelled) {
						await rebindSession();
					}
					return result;
				},
				navigateTree: async (targetId, navigateOptions) => {
					const result = await session.navigateTree(targetId, {
						summarize: navigateOptions?.summarize,
						customInstructions: navigateOptions?.customInstructions,
						replaceInstructions: navigateOptions?.replaceInstructions,
						label: navigateOptions?.label,
					});
					return { cancelled: result.cancelled };
				},
				switchSession: async (sessionPath) => {
					const result = await runtimeHost.switchSession(sessionPath);
					if (!result.cancelled) {
						await rebindSession();
					}
					return result;
				},
				reload: async () => {
					await session.reload();
				},
			},
			onError: (err) => {
				console.error(`Extension error (${err.extensionPath}): ${err.error}`);
			},
		});

		unsubscribe?.();
		unsubscribe = session.subscribe((event) => {
			if (mode === "json") {
				writeRawStdout(`${JSON.stringify(event)}\n`);
			}
		});
	};

	try {
		if (mode === "json") {
			const header = session.sessionManager.getHeader();
			if (header) {
				writeRawStdout(`${JSON.stringify(header)}\n`);
			}
		}

		await rebindSession();

		if (initialMessage) {
			await session.prompt(initialMessage, { images: initialImages });
		}

		for (const message of messages) {
			await session.prompt(message);
		}

		const state = session.state;
		const lastMessage = state.messages[state.messages.length - 1];

		if (lastMessage?.role === "assistant") {
			const assistantMsg = lastMessage as AssistantMessage;
			if (
				assistantMsg.stopReason === "error" ||
				assistantMsg.stopReason === "aborted"
			) {
				console.error(
					assistantMsg.errorMessage || `Request ${assistantMsg.stopReason}`,
				);
				exitCode = 1;
			} else {
				if (mode === "text") {
					for (const content of assistantMsg.content) {
						if (content.type === "text") {
							writeRawStdout(
								`${stripNextModeTags(unwrapWitnessTags(content.text))}\n`,
							);
						}
					}
				}
				await emitAudio();
			}
		}

		return exitCode;
	} catch (error: unknown) {
		console.error(error instanceof Error ? error.message : String(error));
		return 1;
	} finally {
		unsubscribe?.();
		await runtimeHost.dispose();
		await flushRawStdout();
	}
}
