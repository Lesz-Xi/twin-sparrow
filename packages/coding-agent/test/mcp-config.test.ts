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

function loadProjectConfig(cwd: string) {
	return loadMcpConfig(cwd, createTempDir());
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
					vgpu: {
						type: "http",
						url: "https://vgpu.sh/api/mcp",
						timeoutMs: 30000,
						protocol: "modern",
					},
				},
			}),
		);

		const result = loadProjectConfig(cwd);

		expect(result.diagnostics).toEqual([]);
		expect(result.servers).toEqual([
			{
				name: "rindler",
				type: "http",
				url: "https://rindler-server-production.up.railway.app/mcp",
				timeoutMs: 1234,
			},
			{
				name: "vgpu",
				type: "http",
				url: "https://vgpu.sh/api/mcp",
				timeoutMs: 30000,
				protocol: "modern",
			},
		]);
	});

	it("loads the user-wide config from an unrelated working directory", () => {
		const cwd = createTempDir();
		const agentDir = createTempDir();
		const globalConfigPath = join(agentDir, ".mcp.json");
		writeFileSync(
			globalConfigPath,
			JSON.stringify({
				mcpServers: {
					exa: {
						type: "http",
						url: "https://mcp.exa.ai/mcp",
					},
				},
			}),
		);

		const result = loadMcpConfig(cwd, agentDir);

		expect(result.paths).toEqual([globalConfigPath, join(cwd, ".mcp.json")]);
		expect(result.loadedPaths).toEqual([globalConfigPath]);
		expect(result.servers.map((server) => server.name)).toEqual(["exa"]);
		expect(result.diagnostics).toEqual([]);
	});

	it("lets project config override global servers while preserving the baseline", () => {
		const cwd = createTempDir();
		const agentDir = createTempDir();
		writeFileSync(
			join(agentDir, ".mcp.json"),
			JSON.stringify({
				mcpServers: {
					exa: { type: "http", url: "https://global.example/mcp" },
					shared: { type: "http", url: "https://shared.example/mcp" },
				},
			}),
		);
		writeFileSync(
			join(cwd, ".mcp.json"),
			JSON.stringify({
				mcpServers: {
					exa: { type: "http", url: "https://project.example/mcp" },
				},
			}),
		);

		const result = loadMcpConfig(cwd, agentDir);

		expect(result.servers).toHaveLength(2);
		expect(result.servers.find((server) => server.name === "exa")?.url).toBe(
			"https://project.example/mcp",
		);
		expect(result.servers.find((server) => server.name === "shared")?.url).toBe(
			"https://shared.example/mcp",
		);
	});

	it("lets a project explicitly disable a global server", () => {
		const cwd = createTempDir();
		const agentDir = createTempDir();
		writeFileSync(
			join(agentDir, ".mcp.json"),
			JSON.stringify({
				mcpServers: {
					exa: { type: "http", url: "https://mcp.exa.ai/mcp" },
				},
			}),
		);
		writeFileSync(
			join(cwd, ".mcp.json"),
			JSON.stringify({ mcpServers: { exa: { disabled: true } } }),
		);

		const result = loadMcpConfig(cwd, agentDir);

		expect(result.servers).toEqual([]);
		expect(result.diagnostics).toEqual([]);
	});

	it("keeps a valid global baseline when project config cannot be parsed", () => {
		const cwd = createTempDir();
		const agentDir = createTempDir();
		const globalConfigPath = join(agentDir, ".mcp.json");
		const projectConfigPath = join(cwd, ".mcp.json");
		writeFileSync(
			globalConfigPath,
			JSON.stringify({
				mcpServers: {
					exa: { type: "http", url: "https://mcp.exa.ai/mcp" },
				},
			}),
		);
		writeFileSync(projectConfigPath, "{invalid");

		const result = loadMcpConfig(cwd, agentDir);

		expect(result.loadedPaths).toEqual([globalConfigPath]);
		expect(result.servers.map((server) => server.name)).toEqual(["exa"]);
		expect(result.diagnostics).toHaveLength(1);
		expect(result.diagnostics[0]?.path).toBe(projectConfigPath);
	});

	it("resolves MCP header values from the environment", () => {
		const cwd = createTempDir();
		const variableName = "TWIN_SPARROW_TEST_MCP_API_KEY";
		const previousApiKey = process.env[variableName];
		process.env[variableName] = "test-exa-key";
		try {
			writeFileSync(
				join(cwd, ".mcp.json"),
				JSON.stringify({
					mcpServers: {
						exa: {
							type: "http",
							url: "https://mcp.exa.ai/mcp",
							headers: {
								"x-api-key": `\${${variableName}}`,
							},
						},
					},
				}),
			);

			const result = loadProjectConfig(cwd);

			expect(result.diagnostics).toEqual([]);
			expect(result.servers[0]?.headers).toEqual({
				"x-api-key": "test-exa-key",
			});
		} finally {
			if (previousApiKey === undefined) {
				delete process.env[variableName];
			} else {
				process.env[variableName] = previousApiKey;
			}
		}
	});

	it("skips an MCP server when a referenced header environment variable is missing", () => {
		const cwd = createTempDir();
		const variableName = "TWIN_SPARROW_MISSING_MCP_API_KEY";
		const previousApiKey = process.env[variableName];
		delete process.env[variableName];
		try {
			writeFileSync(
				join(cwd, ".mcp.json"),
				JSON.stringify({
					mcpServers: {
						exa: {
							type: "http",
							url: "https://mcp.exa.ai/mcp",
							headers: {
								"x-api-key": `\${${variableName}}`,
							},
						},
					},
				}),
			);

			const result = loadProjectConfig(cwd);

			expect(result.servers).toEqual([]);
			expect(result.diagnostics[0]?.message).toContain(
				`missing environment variable ${variableName}`,
			);
		} finally {
			if (previousApiKey !== undefined) {
				process.env[variableName] = previousApiKey;
			}
		}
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

		const result = loadProjectConfig(cwd);

		expect(result.servers.map((server) => server.name)).toEqual(["rindler"]);
		expect(result.diagnostics).toHaveLength(1);
		expect(result.diagnostics[0]?.message).toContain(
			'only "http" and "sse" transports are supported',
		);
	});
});
