# Pinterest read-only connection (local TUI)

This is a native coding-agent extension, **not an MCP server**. It exposes `/pinterest status`, `/pinterest connect`, `/pinterest disconnect`, `pinterest_boards`, and `pinterest_board_pins`. The two tools only GET one page at a time (`page_size=25`) from `/v5/boards` and `/v5/boards/{numeric_board_id}/pins`. There is no publishing, searching other accounts, bulk syncing, or background indexing.

## Before connecting

1. In the Pinterest developer app, register **exactly** `http://localhost:39394/pinterest/callback` as a redirect URI. The previously suggested `http://localhost:39393/callback` belongs to Twin-Sparrow's independent MCP listener and is not used here. Do not change that MCP listener.
2. Provide `PINTEREST_APP_ID` and `PINTEREST_APP_SECRET` to the process that launches the TUI using a local, untracked secret store or local environment. Do not put them in `.mcp.json`, Git, chat, or an OAuth URL. `PINTEREST_READ_ENABLED` defaults to off.
3. Rebuild/install the coding-agent runtime as appropriate and restart the TUI. Run `/pinterest status`. Then `/pinterest connect` in an **interactive** session, open the printed Pinterest authorization URL, and approve only `boards:read` and `pins:read`. The URL contains a short-lived CSRF state but **not** the app secret. The callback listens only on the loopback interface for ten minutes, exchanges the code server-side, and persists the access/refresh tokens in the existing local `~/.twin-sparrow/agent/auth.json` credential store (mode 0600). The app secret itself remains in the launch environment; it is not stored in that file.
4. `/pinterest status` reports whether the app is configured and a local token is present; it is **not** proof of a successful live API read. `/pinterest disconnect` removes the local token but does not revoke already-issued Pinterest tokens. To revoke, use Pinterest account settings.

## Privacy gate and use

**Do not enable reads for users before updating the public Odysxi policy to accurately describe Pinterest authorization, token storage, the fields returned, model-visible tool output, session retention, deletion/revocation, and any model-provider transfer.** The existing policy was written before this connector was live. The read tools are disabled until `PINTEREST_READ_ENABLED=1` is explicitly set in the launch environment and the TUI restarted. Pinterest content is not added to a separate connector cache or knowledge base, but returned board/Pin fields **can be persisted by the TUI as tool results in session history**. The guard does not erase past sessions. Review the actual retention settings and Pinterest Developer Guidelines before enabling it.

When the policy and retention boundary are ready, set `PINTEREST_READ_ENABLED=1` locally, restart the TUI, request one page of `pinterest_boards`, then one page of `pinterest_board_pins` with a board ID returned by the first tool. Pass the opaque `bookmark` for another page only when needed. A successful local test with mocked HTTP does not establish that Trial access, the registered redirect URI, or the live account grants work. Never paste a callback URL containing a code, token, or app secret into chat.

Official references: [Pinterest authentication](https://developers.pinterest.com/docs/getting-started/set-up-authentication-and-authorization/), [pagination](https://developers.pinterest.com/docs/reference/pagination/), [Developer Guidelines](https://policy.pinterest.com/en/developer-guidelines).
