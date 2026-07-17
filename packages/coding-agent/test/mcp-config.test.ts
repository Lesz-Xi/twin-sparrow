import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadMcpConfig } from "../src/core/mcp/mcp-config.js";

const tempDirs: string[] = [];

function createTempDir(): string {
	const dir = join(
		tmpdir(),
		`twin-sparrow-mcp-${Date.now()}-${Math.random().toString(16).slice(2)}`,
	);
	mkdirSync(dir, { recursive: true });
	tempDirs.push(dir);
	return dir;
}

describe("MCP config loading", () => {
	afterEach(() => {
		while (tempDirs.length > 0) {
			const dir = tempDirs.pop();
			if (dir) {
				rmSync(dir, { recursive: true, force: true });
			}
		}
	});

	it("loads project .mcp.json HTTP servers", () => {
		const cwd = createTempDir();
		writeFileSync(
			join(cwd, ".mcp.json"),
			JSON.stringify({
				mcpServers: {
					rindler: {
						type: "http",
						url: "https://rindler-server-production.up.railway.app/mcp",
						timeoutMs: 1234,
					},
				},
			}),
		);

		const result = loadMcpConfig(cwd);

		expect(result.diagnostics).toEqual([]);
		expect(result.servers).toEqual([
			{
				name: "rindler",
				type: "http",
				url: "https://rindler-server-production.up.railway.app/mcp",
				timeoutMs: 1234,
			},
		]);
	});

	it("skips unsupported transports without failing the whole file", () => {
		const cwd = createTempDir();
		writeFileSync(
			join(cwd, ".mcp.json"),
			JSON.stringify({
				mcpServers: {
					local: { command: "node", args: ["server.js"] },
					rindler: { type: "http", url: "https://example.com/mcp" },
				},
			}),
		);

		const result = loadMcpConfig(cwd);

		expect(result.servers.map((server) => server.name)).toEqual(["rindler"]);
		expect(result.diagnostics).toHaveLength(1);
		expect(result.diagnostics[0]?.message).toContain(
			'only "http" and "sse" transports are supported',
		);
	});
});
