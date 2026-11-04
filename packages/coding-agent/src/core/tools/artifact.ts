import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { Text } from "@twin-sparrow/tui";
import type { ToolDefinition } from "../extensions/types.js";
import { NativeArtifactStore } from "../native-artifacts/store.js";
import type { ArtifactOrigin } from "../native-artifacts/types.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

const schema = Type.Object(
	{
		action: Type.Union([
			Type.Literal("create"),
			Type.Literal("revise"),
			Type.Literal("read"),
			Type.Literal("list"),
		]),
		title: Type.Optional(Type.String({ maxLength: 160 })),
		offset: Type.Optional(Type.Integer({ minimum: 0, maximum: 512 })),
		limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
		source: Type.Optional(
			Type.String({
				description:
					"Complete self-contained HTML source. Saving never executes it; at most 128 KiB UTF-8.",
			}),
		),
		artifactId: Type.Optional(Type.String()),
		revisionId: Type.Optional(
			Type.String({
				description: "Exact revision for read; omit to read the current head.",
			}),
		),
		expectedRevision: Type.Optional(
			Type.String({
				description:
					"Required for revise; stale revisions fail rather than overwrite.",
			}),
		),
	},
	{ additionalProperties: false },
);
export type ArtifactToolInput = Static<typeof schema>;
export interface ArtifactToolOptions {
	readonly store?: NativeArtifactStore;
	readonly origin?: () => ArtifactOrigin;
	readonly readOnly?: boolean;
}
export function createArtifactToolDefinition(
	cwd: string,
	options: ArtifactToolOptions = {},
): ToolDefinition<typeof schema, unknown> {
	return {
		name: "artifact",
		label: "artifact",
		description: options.readOnly
			? "Read or list project-bound native HTML artifacts. Creation and revision are disabled in this read-only tool set. This does not execute, attach or publish anything."
			: "Create, revise, read or list Twin-Sparrow's project-bound native HTML artifacts. Revisions retain their source; this does not open, execute, attach or publish anything. List metadata before reading source; never use this to approve a reviewable plan.",
		promptSnippet: options.readOnly
			? "Read exact saved artifact revisions and list current-project metadata; no mutations"
			: "Create/revise durable project artifacts; read exact revisions and list project metadata",
		promptGuidelines: [
			"Use artifact create for an intentional native artifact, not an ordinary repository edit. Use expectedRevision when revising. Preview is source inspection only; do not claim active HTML/JavaScript ran.",
		],
		parameters: schema,
		renderCall(_args, theme) {
			return new Text(
				theme.fg("toolTitle", theme.bold("artifact · native source")),
				0,
				0,
			);
		},
		renderResult(result, renderOptions, theme) {
			return new Text(
				renderOptions.expanded
					? result.content
							.filter((part) => part.type === "text")
							.map((part) => (part.type === "text" ? part.text : ""))
							.join("\n")
					: theme.fg(
							"dim",
							"Native artifact result · expand for saved IDs, revision and details",
						),
				0,
				0,
			);
		},
		async execute(_callId, input, signal) {
			if (!Value.Check(schema, input))
				throw new Error("Invalid artifact operation arguments.");
			signal?.throwIfAborted();
			const store = options.store ?? new NativeArtifactStore();
			let result: unknown;
			if (input.action === "list") {
				const { realpath } = await import("node:fs/promises");
				const project = await realpath(cwd);
				const listing = await store.list();
				const own = listing.entries.filter((item) => item.project === project);
				const offset = input.offset ?? 0;
				const limit = input.limit ?? 20;
				result = {
					entries: own
						.slice(offset, offset + limit)
						.map(({ id, title, head, updatedAt }) => ({
							id,
							title,
							head,
							updatedAt,
						})),
					total: own.length,
					nextOffset: offset + limit < own.length ? offset + limit : null,
					issues: listing.issues,
				};
			} else if (input.action === "read") {
				if (!input.artifactId) throw new Error("artifactId is required.");
				const saved = await store.read(input.artifactId, input.revisionId);
				const { realpath } = await import("node:fs/promises");
				if (saved.artifact.project !== (await realpath(cwd)))
					throw new Error(
						"Artifact belongs to another project. Open that project to read it through this tool.",
					);
				result = saved;
			} else {
				if (options.readOnly)
					throw new Error(
						"Artifact mutations are disabled in this read-only tool set.",
					);
				if (input.source === undefined)
					throw new Error("Complete source is required.");
				if (
					input.action === "revise" &&
					(!input.artifactId || !input.expectedRevision)
				)
					throw new Error("Revise requires artifactId and expectedRevision.");
				if (
					input.action === "create" &&
					(input.artifactId || input.expectedRevision || input.revisionId)
				)
					throw new Error(
						"Create cannot supply an existing artifact/revision ID.",
					);
				const saved = await store.save(
					{
						cwd,
						title: input.title,
						source: input.source,
						artifactId: input.artifactId,
						expectedRevision: input.expectedRevision,
						origin: options.origin?.() ?? { sessionId: null, entryId: null },
					},
					signal,
				);
				result = {
					artifact: saved.artifact,
					revision: saved.revision,
					state: "saved",
					preview: "not opened; source inspection only",
					attached: false,
					published: false,
				};
			}
			return {
				content: [{ type: "text", text: JSON.stringify(result) }],
				details: result,
			};
		},
	};
}
// SDK construction rebuilds built-ins by name. Preserve native policy/store configuration
// separately from the implementation, so runtime session provenance can still be rebound.
const nativeToolOptions = new WeakMap<object, ArtifactToolOptions>();
export function getArtifactToolOptions(
	tool: object | undefined,
): ArtifactToolOptions | undefined {
	return tool ? nativeToolOptions.get(tool) : undefined;
}
export const createArtifactTool = (
	cwd: string,
	options: ArtifactToolOptions = {},
) => {
	const configuration = Object.freeze({ ...options });
	const tool = wrapToolDefinition(
		createArtifactToolDefinition(cwd, configuration),
	);
	nativeToolOptions.set(tool, configuration);
	return tool;
};
export const artifactToolDefinition = createArtifactToolDefinition(
	process.cwd(),
);
export const artifactTool = createArtifactTool(process.cwd());
