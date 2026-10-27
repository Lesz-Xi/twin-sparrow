# Firecrawl beside Exa in Twin-Sparrow

Twin-Sparrow uses the existing MCP transport for Firecrawl. The user-wide `~/.twin-sparrow/agent/.mcp.json` entry makes it available across working directories; the tracked project `.mcp.json` has the same hosted Streamable HTTP endpoint so this workspace does not override it with a disabled entry. Neither config contains an API key. Exa remains configured independently. Firecrawl's `tools` allowlist registers only `firecrawl_search` and `firecrawl_scrape` even if an authenticated Firecrawl account advertises more tools; this is a Twin-Sparrow config property, not a Firecrawl URL parameter. A project-level `firecrawl` entry overrides the user-wide entry, so a project that explicitly disables it remains an exception.

## Local authentication

On macOS, 2041's **Plugins → MCP Connections → Firecrawl** opens a native secure editor. Paste the raw API key there (without `Bearer`). It is saved as a generic-password item under service `dev.twin-sparrow.mcp.firecrawl`, account `default`. The sidebar receives only `key saved`, `set up`, or `unavailable` metadata; `key saved` does **not** prove that a query succeeds. New Twin-Sparrow processes read this item at startup, construct the complete bearer header, and leave the parent shell unchanged. Replace or remove the item in the same editor; restart an existing TUI after rotation.

The manual route remains available when no Keychain item exists: set `FIRECRAWL_AUTHORIZATION` in the environment **of the process launching `tws`** to the full header value `Bearer <your Firecrawl API key>`. If `FIRECRAWL_API_KEY` is already supplied by a local secret manager or shell environment, derive it without placing the key in config or shell history:

```sh
export FIRECRAWL_AUTHORIZATION="Bearer $FIRECRAWL_API_KEY"
tws
```

Do not commit the key, put it in an MCP URL, paste it into chat, or invoke `firecrawl-cli init --all` just to wire the TUI. The config loader accepts an entire `${ENV_NAME}` header reference; it does not interpolate `Bearer ${FIRECRAWL_API_KEY}` inside a longer string. A saved Keychain item takes precedence over a stale manual export. A missing item preserves the manual route; an unreadable or malformed saved item fails closed with a credential diagnostic, without printing the secret. If no authorization variable is available, Firecrawl is skipped and the other MCP servers continue loading. A variable set in a different terminal session will not reach an already-running process.

## Use and verify

1. Verify the installed coding-agent runtime enforces the `tools` allowlist before enabling Firecrawl in any config. If an installation still has `"disabled": true`, rebuild its runtime before removing that flag. An older binary could register all advertised tools.
2. With the credential in the launch environment, restart the TUI, run `/mcp reload`, then `/mcp status`. Check that `firecrawl` is configured and tools were registered. `/mcp status` reports a total tool count, not a per-server list.
3. Ask for a small `firecrawl_search` query (for example, three web results), then a `firecrawl_scrape` of one known public URL. The discovered tool names should be `mcp__firecrawl__firecrawl_search` and `mcp__firecrawl__firecrawl_scrape`; the live server's schemas and response shapes remain authoritative.
4. Confirm search shows the query and candidate source URLs in the operation row. Search is bounded to 2,000 **bytes** of model-visible text; Scrape retains the generic 50 KiB MCP text cap. If either is truncated, do not treat omitted content as read. Refine the query or scrape a selected source rather than requesting full-page text for many results at once.

A Search hit is a discovery lead, not verified page content. For questions about the *current browser page*, Twin-Sparrow still requires a visible viewport capture as well as source text; Firecrawl Scrape alone does not satisfy the viewport condition. On another installation, tool-budget, allowlist and operation-row source changes require a coding-agent rebuild and TUI restart before they affect the installed `tws` binary.

This v1 does not add a second provider selector, automatic Exa/Firecrawl fallback, crawl/agent/monitor tool registration, or a local Firecrawl CLI dependency. Removing the `firecrawl` entry from `.mcp.json` rolls back the connection without changing Exa.

Sources: [Firecrawl MCP setup](https://docs.firecrawl.dev/mcp-server), [MCP tool availability](https://docs.firecrawl.dev/mcp-server/tools), [Search](https://docs.firecrawl.dev/features/search).
