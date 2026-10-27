---
name: pinterest-review
description: Context-first visual review of a saved Pin or linked original using browser/UI tools and, after documented privacy clearance, the native Pinterest connector. Use for Pin critique, visual inspiration, or "review the pin"; recover the reference from conversation or an existing browser before asking for a link or upload. Keep Pin metadata, linked-source text, and observed pixels distinct. Never scrape Pinterest or download Pin images.
---

# Pinterest visual review

## Purpose

Move from Chief's selected reference to one honest visual interpretation with the fewest necessary observations. A fresh upload is not the default prerequisite. This is a visual-evidence protocol, not an OAuth command, a Pinterest scraper, or an image archive. Invoke as `/skill:pinterest-review <Pin reference, original-source URL, or question>`. The native `/pinterest` command remains exclusively for `status`, `connect`, and `disconnect`.

## Capability, permission, and evidence are separate

- **Connector:** `pinterest_boards` and `pinterest_board_pins` are read-only tools from a native extension, not a Pinterest MCP server. They locate authorized board/Pin records when the privacy gate is cleared; metadata is not visual evidence. Do not use `/mcp` to diagnose this connector.
- **Browser/UI:** `find_roots`, `launch_browser`, `observe_ui`, and `read_text` can inspect an independently linked original source under the gates below. This route does not depend on Pinterest API clearance and must not be used to bypass restrictions on Pinterest pages or the source's own terms.
- **Evidence:** an available tool is not proof of an accessible source, and an accessible source is not proof of captured pixels. Say which boundary actually blocks the task; do not describe a policy restriction as a missing browser capability.

## Resolve the reference before asking

Loading this skill without an explicit URL does not by itself prove that no reference exists. For "review the pin", recover the intended object before replying:

1. Check the current request and recent conversation for the selected Pin, an already-returned Pin record, original-source URL, or viewable reference image. Reuse this context without a new Pinterest API read. An attachment showing a TUI error is evidence about the workflow, not the Pin image to critique.
2. With an unambiguous image or known original-source URL, take its direct route below; no browser discovery or board listing is needed. Prefer an explicitly identified, already-open original-source root when one is available. Browser titles, URLs, and sidecar metadata are navigation cues only, never proof of appearance or article content.
3. If Chief refers to the current/selected reference but its source is not in context, use `find_roots` once, when available, to locate a relevant existing browser surface. Do not inspect unrelated tabs or assume that a project's homepage is the requested original source. Do not observe, scrape, or capture a Pinterest page. If multiple plausible references remain, ask which one rather than guessing.
4. When the connector is needed, check the local integration guidance at `../../docs/integrations/pinterest-read-only.md` and any documented superseding clearance it references. Resolve that path from this skill's canonical directory, not the current project. Read available local evidence yourself; do not ask Chief to find a clearance record that is already accessible. If no current documented clearance is available, the API route stays blocked; continue with an independently linked source or supplied image if available. Do not inspect secret stores or private environment values to decide this.
5. Only after these applicable checks, if no permitted identifiable reference remains, name the actual gap and ask one precise question for the smallest missing input. If browser tools are unavailable, state that limitation rather than claiming you checked open pages. Do not retry discovery or repeat the same request on the next turn without new context.

## Enforcement gate

Before making a visual claim:

1. Identify the **Pin record**, the **linked source page**, and the **pixels actually seen** as separate objects. A link, title, description, alt text, or carousel index does not prove which image Pinterest displays.
2. Require an actual image attachment in the conversation or image-bearing viewport tool result. A DOM image node, alt text, `image: "always"` request, or tool success message without image bytes is **not** visual evidence.
3. For a current page or linked source, capture a visible viewport and read the relevant visible DOM/source text or caption before a source-grounded analysis. Treat title and URL only as navigation/provenance cues.
4. Do not automate access to or extraction from Pinterest pages, fetch image/CDN URLs, download Pin images, create a Pin-image cache, or script screenshots through shell/CDP. Respect restrictions on the independently linked source too. If access or pixel capture fails, stop and ask Chief for an image attachment; do not infer appearance from metadata.
5. Do not make a new Pinterest API read while the public-policy and TUI session-retention review remains unresolved. Tool registration, a connected account, a previous successful read, and `PINTEREST_READ_ENABLED=1` are not evidence that the review passed. A later documented clearance may permit only narrow, authorized reads; never treat it as permission to scrape or download images. This gate blocks new API reads, not every permitted linked-source or attachment route.
6. Do not claim a capture is ephemeral just because no local image file was saved. In normal TUI sessions, completed tool-result messages are appended to session history; an image-bearing viewport result can therefore persist and be sent to a model provider. If the source's terms or Chief's requirements forbid that retention, do not capture it. Do not save a second copy; disclose the boundary when it matters.

## Choose the shortest permitted route

| What Chief supplied | Route |
| --- | --- |
| Viewable image attachment | Analyze directly; no Pinterest lookup or browser launch. State that the attachment is the seen image, not an independently verified Pinterest copy. |
| Already-known linked original URL | Use an explicitly known matching open root; otherwise open that URL directly in an available managed browser. Reuse the root returned by `launch_browser`; do not relist boards/Pins or call `find_roots` first. On this machine Chrome is installed and Helium is not; do not try Helium speculatively. |
| Already-open original-source page | Reuse an explicitly known matching root; if no root is identified, use `find_roots` once to locate the existing page, then `observe_ui` on that root. Do not create a second browser session. |
| Only Pin ID or Pinterest URL | Complete reference recovery above without accessing the Pinterest page. Until the retention/policy gate is resolved, use any recovered original-source URL or image; if none is available, request the missing source instead of calling `pinterest_boards` or `pinterest_board_pins`. After documented clearance, use only the authorized connector and only the minimum necessary page. |
| "Review the pin" without an explicit reference | Check recent context, then relevant existing browser roots once if needed. Use a recovered permitted source; if the target is ambiguous, ask which reference. Do not start with an upload request or list every board just to find a target. |

For an original-source page: **launch or locate → `observe_ui(root, mode: "fused", image: "always")` → verify an actual image payload → `read_text` or narrowly read visible source/caption text → analyze**. If the first observation has no pixels, do not fan out into `search_ui`, `inspect_ui`, repeated roots, raw image URLs, or ad hoc CDP screenshot scripts. Report the capture gap and request an attachment or repair the supported browser-observation capability separately.

If the source is a carousel, state the displayed slide and do not imply that it is Pinterest's exact Pin image unless independently verified. If the page changes between viewport and text read, repeat the observation or mark the mismatch rather than merging different states.

## Output contract

Do not open with an activation-only reply such as "Pinterest review is active. Please attach a screenshot." Proceed with the permitted evidence route, or briefly identify a real blocker after checking context. Do not repeat the same policy explanation or apologize across several turns. Do not promise a specific critique (for example, silhouette or botanical fit) unless Chief's question actually asks for it.

If blocked, give one concise reason, what relevant context you actually checked, and one next action. For example, after checking context and relevant browser roots: "I found only the project homepage, not the reference's original source. New Pinterest API reads are still privacy-gated; send the original-source URL and I can inspect it through the browser." Do not use this example as a fixed opener, and never claim a browser check you did not perform.

When evidence is available, respond naturally and compactly, making these four facts legible:

- **Seen:** exact source surface and slide/frame or user attachment actually viewed.
- **Visual reading:** observed composition, palette, texture, light, spatial hierarchy, and mood; omit unsupported details.
- **Interpretation:** answer Chief's actual question (for example, whether the visual fits wabi-sabi), separating observation from judgment.
- **Limit:** state what remains unverified about the Pinterest Pin or rights/source identity. Never say “Pin #N shows…” when only a linked external slide was seen.

## Acceptance checks

- With the already-known Pin #9 external link, there are no new Pinterest API reads or board-listing calls and no `find_roots` call before a directly launched browser root. A visual claim requires attached viewport pixels plus source text. The reply identifies the first linked Instagram slide and does not claim the Pinterest image was verified.
- When viewport pixels are absent or access is blocked, the reply contains no invented visual analysis and asks for the actual image.
- With only a Pin ID and the retention gate unresolved, check existing context and relevant browser roots before requesting the missing source; make no Pinterest API call and do not observe the Pinterest page.
- With "review the pin" and a known external URL in recent context, proceed directly to that source without asking Chief to resend it. With a matching explicitly known open root, reuse it instead of launching another session.
- With "review the pin" and an already-open original but no URL in conversation, locate the relevant root once, obtain viewport pixels and source text, then analyze. A browser title alone is insufficient.
- With only unrelated project pages open, ask once for the missing original-source URL; state the API gate concisely, not a tool-availability failure. Do not repeat a capability inventory or ask Chief to locate accessible local guidance.
- With a workflow-error screenshot, address the reported workflow failure; do not treat that screenshot as the reference image for a visual critique.
- Compare elapsed time, tool calls, and correction count against the earlier Pin #9 attempt; skill loading or text-contract tests alone are not proof of improved live behavior.
