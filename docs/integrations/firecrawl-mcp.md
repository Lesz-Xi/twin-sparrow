# Firecrawl beside Exa in Twin-Sparrow

Twin-Sparrow uses the existing MCP transport for Firecrawl. The tracked project `.mcp.json` stages the hosted Streamable HTTP endpoint, but contains **no API key** and has `disabled: true` until a coding-agent rebuild is authorized. Exa remains configured independently. After activation, its `tools` allowlist registers only `firecrawl_search` and `firecrawl_scrape` even if an authenticated Firecrawl account advertises more tools; this is a Twin-Sparrow config property, not a Firecrawl URL parameter. This project config is loaded when the TUI runs in this workspace; for other working directories, the same entry belongs in the user-wide `~/.twin-sparrow/agent/.mcp.json`.

## Local authentication

Set `FIRECRAWL_AUTHORIZATION` in the environment **of the process launching `tws`** to the full header value `Bearer <your Firecrawl API key>`. If `FIRECRAWL_API_KEY` is already supplied by a local secret manager or shell environment, the launcher can derive it without placing the key in config or shell history:

```sh
export FIRECRAWL_AUTHORIZATION="Bearer $FIRECRAWL_API_KEY"
tws
```

Do not commit the key, put it in an MCP URL, paste it into chat, or invoke `firecrawl-cli init --all` just to wire the TUI. The config loader accepts an entire `${ENV_NAME}` header reference; it does not interpolate `Bearer ${FIRECRAWL_API_KEY}` inside a longer string. If the authorization variable is missing, Firecrawl is skipped with a diagnostic and the other MCP servers continue loading. A new TUI process must inherit the variable; a variable set in a different terminal session will not reach an already-running process.

## Use and verify

1. **After the coding-agent runtime has been rebuilt**, remove `"disabled": true` from the Firecrawl entry. Do not activate the entry in an older binary: it does not enforce the new tool allowlist and would register all advertised tools.
2. With the credential in the launch environment, restart the TUI, run `/mcp reload`, then `/mcp status`. Check that `firecrawl` is configured and tools were registered. `/mcp status` reports a total tool count, not a per-server list.
3. Ask for a small `firecrawl_search` query (for example, three web results), then a `firecrawl_scrape` of one known public URL. The discovered tool names should be `mcp__firecrawl__firecrawl_search` and `mcp__firecrawl__firecrawl_scrape`; the live server's schemas and response shapes remain authoritative.
4. Confirm search shows the query and candidate source URLs in the operation row. Search is bounded to 2,000 **bytes** of model-visible text; Scrape retains the generic 50 KiB MCP text cap. If either is truncated, do not treat omitted content as read. Refine the query or scrape a selected source rather than requesting full-page text for many results at once.

A Search hit is a discovery lead, not verified page content. For questions about the *current browser page*, Twin-Sparrow still requires a visible viewport capture as well as source text; Firecrawl Scrape alone does not satisfy the viewport condition. The tool-budget, allowlist and operation-row source changes require a coding-agent rebuild and TUI restart before they affect the installed `tws` binary.

This v1 does not add a second provider selector, automatic Exa/Firecrawl fallback, crawl/agent/monitor tool registration, or a local Firecrawl CLI dependency. Removing the `firecrawl` entry from `.mcp.json` rolls back the connection without changing Exa.

Sources: [Firecrawl MCP setup](https://docs.firecrawl.dev/mcp-server), [MCP tool availability](https://docs.firecrawl.dev/mcp-server/tools), [Search](https://docs.firecrawl.dev/features/search).
