import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import type { McpServerDefinition } from "./mcp-config.js";

function record(value: unknown): Record<string, unknown> | undefined {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;
}

const schemaMaps = [
	"properties",
	"patternProperties",
	"$defs",
	"definitions",
	"dependentSchemas",
	"dependencies",
];
const schemaValues = [
	"additionalProperties",
	"unevaluatedProperties",
	"propertyNames",
	"items",
	"additionalItems",
	"unevaluatedItems",
	"contains",
	"not",
	"if",
	"then",
	"else",
	"contentSchema",
];
const schemaArrays = ["allOf", "anyOf", "oneOf", "prefixItems"];

/** Strip only the hosted Search/Fetch annotation, never keys in literal argument data. */
export function correctTinyFishInputSchema(
	server: McpServerDefinition,
	tool: Tool,
): {
	inputSchema: Tool["inputSchema"];
	corrected: boolean;
} {
	if (
		server.type !== "http" ||
		server.url !== "https://agent.tinyfish.ai/mcp" ||
		(tool.name !== "search" && tool.name !== "fetch_content")
	) {
		return { inputSchema: tool.inputSchema, corrected: false };
	}

	const inputSchema = structuredClone(tool.inputSchema);
	const seen = new WeakSet<object>();
	let corrected = false;
	function visit(value: unknown): void {
		const node = record(value);
		if (!node || seen.has(node)) return;
		seen.add(node);
		if (Object.hasOwn(node, "example")) {
			delete node.example;
			corrected = true;
		}
		for (const key of schemaMaps) {
			const children = record(node[key]);
			if (children) for (const child of Object.values(children)) visit(child);
		}
		for (const key of schemaValues) {
			const child = node[key];
			if (key === "items" && Array.isArray(child)) {
				for (const item of child) visit(item);
			} else visit(child);
		}
		for (const key of schemaArrays) {
			const children = node[key];
			if (Array.isArray(children)) for (const child of children) visit(child);
		}
	}
	visit(inputSchema);
	return { inputSchema: corrected ? inputSchema : tool.inputSchema, corrected };
}
