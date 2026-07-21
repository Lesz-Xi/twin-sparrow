import { type Static, Type } from "@sinclair/typebox";
import type { AgentTool } from "@twin-sparrow/agent";
import { Text } from "@twin-sparrow/tui";
import { theme } from "../../modes/interactive/theme/theme.js";
import type { ToolDefinition } from "../extensions/types.js";
import { HindsightBuffer } from "../hindsight-buffer.js";
import { SandboxManager, type SandboxSession } from "../sandbox-manager.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

const sandboxSchema = Type.Object({
	action: Type.Union(
		[
			Type.Literal("init"),
			Type.Literal("write"),
			Type.Literal("run"),
			Type.Literal("cleanup"),
		],
		{
			description: "Action to perform in the sandbox",
		},
	),
	files: Type.Optional(
		Type.Array(Type.String(), { description: "Files to shadow (for init)" }),
	),
	filePath: Type.Optional(
		Type.String({ description: "Path to write (for write)" }),
	),
	content: Type.Optional(
		Type.String({ description: "Content to write (for write)" }),
	),
	command: Type.Optional(
		Type.String({ description: "Command to run (for run)" }),
	),
	args: Type.Optional(
		Type.Array(Type.String(), {
			description: "Args for the command (for run)",
		}),
	),
	sessionId: Type.Optional(
		Type.String({ description: "Existing session ID (optional)" }),
	),
});

export type SandboxToolInput = Static<typeof sandboxSchema>;

export class ThoughtSandboxTool {
	private manager: SandboxManager;
	private activeSessions = new Map<string, SandboxSession>();
	private hindsight = new HindsightBuffer();

	constructor(projectRoot: string) {
		this.manager = new SandboxManager(projectRoot);
	}

	createDefinition(): ToolDefinition<
		typeof sandboxSchema,
		undefined,
		Record<string, never>
	> {
		return {
			name: "thought_sandbox",
			label: "thought-sandbox",
			description:
				"Simulate code changes in a workspace-local sandbox before applying them to the source. Use this for complex refactors, type checks, or performance verification.",
			parameters: sandboxSchema,
			execute: async (_id, args) => {
				const {
					action,
					files,
					filePath,
					content,
					command,
					args: cmdArgs,
					sessionId,
				} = args;

				try {
					if (action === "init") {
						const session = await this.manager.createSession(files || []);
						this.activeSessions.set(session.id, session);
						return {
							content: [
								{
									type: "text",
									text: `Sandbox initialized (ID: ${session.id}). Files shadowed: ${session.originalFiles.join(", ")}`,
								},
							],
							details: undefined,
						};
					}

					const session = sessionId
						? this.activeSessions.get(sessionId)
						: Array.from(this.activeSessions.values())[0];
					if (!session) {
						throw new Error(
							"No active sandbox session found. Use 'init' first.",
						);
					}

					if (action === "write") {
						if (!filePath || content === undefined)
							throw new Error("filePath and content required for write");
						await this.manager.writeToSandbox(session, filePath, content);
						return {
							content: [
								{ type: "text", text: `Wrote to sandbox: ${filePath}` },
							],
							details: undefined,
						};
					}

					if (action === "run") {
						if (!command) throw new Error("command required for run");
						const result = await this.manager.runInSandbox(
							session,
							command,
							cmdArgs || [],
						);

						if (!result.success) {
							this.hindsight.addRecord({
								sessionId: session.id,
								timestamp: Date.now(),
								proposedChanges: `Command: ${command} ${cmdArgs?.join(" ") || ""}`,
								errorTrace: result.stderr || result.stdout,
							});
						}

						let output = result.stdout + result.stderr;
						if (result.code !== 0) {
							output += `\n\nCommand exited with code ${result.code}`;
							output += `\n\n${this.hindsight.formatForPrompt()}`;
						}
						return {
							content: [{ type: "text", text: output }],
							details: undefined,
						};
					}

					if (action === "cleanup") {
						await this.manager.cleanupSession(session);
						this.activeSessions.delete(session.id);
						return {
							content: [
								{
									type: "text",
									text: `Sandbox cleaned up (ID: ${session.id})`,
								},
							],
							details: undefined,
						};
					}

					throw new Error(`Unknown action: ${action}`);
				} catch (err: any) {
					return {
						content: [
							{ type: "text", text: `Error in sandbox: ${err.message}` },
						],
						isError: true,
						details: undefined,
					};
				}
			},
			renderCall: (args) => {
				const action = args?.action || "...";
				return new Text(
					theme.fg("toolTitle", theme.bold(`sandbox:${action}`)),
					0,
					0,
				);
			},
			renderResult: (result) => {
				const first = result.content[0];
				const text = (first && "text" in first ? first.text : "") || "";
				return new Text(theme.fg("toolOutput", text), 0, 0);
			},
		};
	}
}

export function createThoughtSandboxTool(
	projectRoot: string,
): AgentTool<typeof sandboxSchema> {
	const tool = new ThoughtSandboxTool(projectRoot);
	return wrapToolDefinition(tool.createDefinition());
}
