---
name: use-tinyfish
description: Default to TinyFish for ordinary web discovery, URL reading and website interaction; follow shared web-tool routing for targeted Exa retrieval and specific Firecrawl/Alexandria operations. Load when a request needs external web search, current information, page content, extraction or browser automation.
---

# TinyFish — MCP-first execution and optional CLI reference

## Routing gate

Before the first web-tool call of each new task, read `/Users/lesz/Developer/Twin-Sparrow/docs/integrations/web-tool-routing.md` in full; re-read after compaction or a policy change. If unavailable, stop web-tool use and report the blocker. Follow its TinyFish-default, targeted-Exa, structured-provider, evidence and bounded-spend rules under higher-priority instructions. Triggering this skill does not make TinyFish the exclusive provider or require every tool in sequence.

Prefer the existing TinyFish MCP tools and their current schemas. The CLI examples below are an optional reference for an already-authorized CLI workflow, not commands to install or authenticate a second client. If tools/authentication are unavailable, explain the blocker and follow the exposed tool's recovery instructions; do not install software, change credentials or start a login flow without authorization.

---

## When This Skill Should Trigger

Load this guidance whenever a request depends on live web information or page content. TinyFish is the default route, not a monopoly: the shared policy permits targeted Exa retrieval and specific Firecrawl/Alexandria operations. Do not wait for the user to say "TinyFish" or "scrape".

Strong triggers include:

- Search or discovery: search, find, look up, research, compare, latest, current, news, docs, pricing, product details, best options.
- URL/page reading: fetch, read, summarize, extract from this page, inspect this URL, get the content, pull links or metadata.
- Source-backed answers: answer using web sources, verify a fact, check whether something changed, gather information from the web.
- Website work: interact with a site, click through pages, fill forms, log in, collect structured data, handle bot-protected pages.

Default to the lightest tool that can answer:

- No URL and the user needs web information: `search`, then `fetch` the best result(s) if more detail is needed.
- URL provided and only content is needed: `fetch`.
- Page interaction is required (not merely JavaScript-rendered reading): `agent`.
- Explicit raw CDP/Playwright-style control or a demonstrated direct-control need: `browser`.
- A retrieval gap or useful Exa-specific control: follow the shared targeted-Exa route; do not add a second engine automatically.
- Typed provider records or a specific Firecrawl capability: follow the shared route and read the Firecrawl policy before use.

---

## Picking the Right Tool

TinyFish offers search, reading, automation and direct browser control. Select the lightest sufficient operation; these are choices, not a mandatory escalation ladder. A known URL goes directly to Fetch. A JavaScript-heavy reading task also tries Fetch first.

| Tool | When to use | Cost boundary |
|------|-------------|---------------|
| **search** | Find URLs, current facts, docs or product details | Published free within service limits; confirm current terms/account applicability rather than assume |
| **fetch** | Read known URLs, source text, links or metadata, including rendered pages | Published free within service limits; confirm current terms/account applicability rather than assume |
| **agent** | Interaction is necessary: clicks, forms, navigation or state-dependent extraction | Metered; bounded task approval before paid/unknown-cost execution |
| **browser** | Explicit direct CDP/programmatic control or demonstrated control need | Metered; bound session use and obtain paid/unknown-cost approval |

An account balance or paid subscription is not spending authorization. Follow the shared finite-plan, provider-specific units, retry and data-exposure rules; preserve the tool-specific upgrade/top-up instructions.

### Common Patterns

**Research: search → fetch**
Search for a topic, then fetch the best results to read their full content.

```bash
# 1. Find URLs
tinyfish search query "best React state management libraries 2026"

# 2. Read the top results
tinyfish fetch content get --format markdown "https://result1.com" "https://result2.com"
```

**Interaction-dependent extraction: search → agent**
Search to find the right site when its URL is unknown. Use agent only if the authorized extraction actually needs navigation or interaction; ordinary product-page reading uses Fetch.

```bash
# 1. Find the site
tinyfish search query "Nike running shoes official store"

# 2. Automate extraction on it
tinyfish agent run --url "https://nike.com/running" \
  "Extract all running shoes as JSON: [{\"name\": str, \"price\": str, \"colors\": [str]}]"
```

**Incomplete reading: diagnose before escalating**
Try Fetch first for reading. Empty/incomplete output may need a corrected URL/iframe, selector/freshness change or justified alternate Fetch, not automation. Use agent only when the task or observed failure establishes a need for interaction. Do not bypass a paywall or summarize unseen content. Recheck cost and data scope before changing tools.

**Direct control: a separate operation**
Use a raw browser session for an explicit CDP/programmatic-control request or demonstrated direct-control need, not merely because automation is slow or unsuccessful. An ambiguous automation may still be running; inspect its status before retrying. Background runs and cancellation keep their explicit-request gates. Close task-created browser sessions according to the tool rules.

---

## Commands

### `tinyfish search query`

Web search. Returns ranked results with titles, URLs, and snippets.

```bash
tinyfish search query "<query>" [--location <hint>] [--language <hint>] [--pretty]
```

- Returns 10 results by default
- Use `--location` and `--language` for geo-targeted results
- Default output is JSON; `--pretty` for human-readable

```bash
tinyfish search query "best pho in Ho Chi Minh City" --location "Vietnam" --language "en"
```

---

### `tinyfish fetch content get`

Fetch clean, extracted content from one or more URLs. Strips ads, nav, boilerplate — returns just the content.

```bash
tinyfish fetch content get <urls...> [--format markdown|html|json] [--links] [--image-links] [--pretty]
```

- Accepts **multiple URLs** in a single call — they are fetched in parallel server-side
- `--format markdown` (default) — clean readable text
- `--format json` — structured document tree
- `--links` — include all extracted links from the page
- `--image-links` — include extracted image URLs
- Response includes: `url`, `final_url`, `title`, `language`, `author`, `published_date`, `text`, `latency_ms`

```bash
# Fetch one page as markdown
tinyfish fetch content get --format markdown "https://example.com/article"

# Fetch multiple pages with links
tinyfish fetch content get --links "https://site-a.com" "https://site-b.com" "https://site-c.com"
```

---

### `tinyfish agent run`

Run a browser automation using a natural language goal. The agent opens a real browser, navigates, clicks, fills forms, and extracts data.

```bash
tinyfish agent run --url <url> "<goal>" [--sync] [--async] [--pretty]
```

| Flag | Purpose |
|------|---------|
| `--url <url>` | Target URL (bare hostnames get `https://` auto-prepended) |
| `--sync` | Wait for full result without streaming steps |
| `--async` | Submit and return immediately |
| `--pretty` | Human-readable output |

**Output:** Default streams `data: {...}` SSE lines. The final result is the event where `type == "COMPLETE"` and `status == "COMPLETED"` — the extracted data is in the `resultJson` field. Read the raw output directly; no script-side parsing is needed.

**Always specify the JSON structure you want in the goal:**

```bash
tinyfish agent run --url "https://example.com/products" \
  "Extract all products as JSON array: [{\"name\": str, \"price\": str, \"url\": str}]"

tinyfish agent run --url "https://example.com/search" \
  "Search for 'wireless headphones', filter under $50, extract top 5 as JSON: [{\"name\": str, \"price\": str, \"rating\": str}]"
```

**Parallel extraction — when hitting multiple independent sites, make separate calls. Do NOT combine into one goal.**

Good — parallel calls (run simultaneously):
```bash
tinyfish agent run --url "https://pizzahut.com" \
  "Extract pizza prices as JSON: [{\"name\": str, \"price\": str}]"

tinyfish agent run --url "https://dominos.com" \
  "Extract pizza prices as JSON: [{\"name\": str, \"price\": str}]"
```

Bad — single combined call:
```bash
# Don't do this — less reliable and slower
tinyfish agent run --url "https://pizzahut.com" \
  "Extract prices from Pizza Hut and also go to Dominos..."
```

**Managing runs:**

```bash
tinyfish agent run list [--status PENDING|RUNNING|COMPLETED|FAILED|CANCELLED] [--limit N]
tinyfish agent run get <run_id>
tinyfish agent run cancel <run_id>
```

**Batch operations** — submit many runs from a CSV file (`url,goal` columns):

```bash
tinyfish agent batch run --input runs.csv
tinyfish agent batch list
tinyfish agent batch get <batch_id>
tinyfish agent batch cancel <batch_id>
```

---

### `tinyfish browser session create`

Spin up a remote browser instance. Returns a CDP WebSocket URL for programmatic control.

```bash
tinyfish browser session create [--url <url>] [--proxy-country <code> | --proxy-url <url> [--proxy-username <user>] | --no-proxy] [--pretty]
```

- `--url` optionally navigates to a page after creation
- Returns `session_id`, `cdp_url` (WebSocket), and `base_url`
- Use the `cdp_url` with Playwright, Puppeteer, or any CDP client
- By default traffic exits through the TinyFish proxy in the US, with the same IP for the whole session
- `--proxy-country <code>` picks another exit country (ISO 3166-1 alpha-2, e.g. `DE`, `JP`)
- `--proxy-url <url>` routes through the user's own HTTP(S) proxy; `--proxy-username <user>` for auth, password via `TINYFISH_PROXY_PASSWORD` env (never a flag)
- `--no-proxy` connects directly, without a proxy

```bash
tinyfish browser session create --url "https://example.com"
# Returns: { session_id, cdp_url: "wss://...", base_url: "https://..." }

tinyfish browser session create --url "https://example.de" --proxy-country DE
```

---

## General Notes

- **Match the user's language**: Respond in whatever language the user writes in.
- All commands support `--pretty` for human-readable output. Default is JSON.
- Use `--debug` on the root command or set `TINYFISH_DEBUG=1` to log HTTP requests to stderr.
