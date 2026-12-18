# OAuth configuration

Pearl's MCP server is an OAuth 2.1 protected resource. It uses Authorization Code with PKCE `S256`, resource binding, and public-client token authentication (`none`). Dynamic Client Registration (DCR) is disabled.

No OAuth client secret belongs in this package. Public client IDs may be documented because they are identifiers, not credentials. Access tokens, refresh tokens, authorization codes, passwords, and private keys belong only in host-managed secure storage.

Pearl Agent access currently requires an eligible Pearl Reserve or Elite member. The server independently enforces admission, live membership eligibility, and granted scopes; a package or cached token cannot bypass those checks.

## Current host configuration

| Host | OAuth path | Static public registration |
| --- | --- | --- |
| ChatGPT | OpenAI-hosted CIMD | None |
| Codex Desktop and CLI | OpenAI-hosted CIMD (shared or per-install) plus `codex mcp login pearl` | None |
| Claude web and desktop Chat | Pre-registered public client `pearl-claude-hosted` | Required; secret empty |
| Claude Code | Anthropic-hosted CIMD and ephemeral loopback callback | None |
| Cursor IDE, Agents, and Grok Bot | Pre-registered public client `pearl-cursor` | Required; no secret |

The common read scopes are:

- `venues:read`
- `profile:read`
- `visits:read`
- `saves:read`
- `friends:read`
- `trips:read`
- `reservations:read`

Reviewed ChatGPT, Codex, Claude, and Cursor registrations may additionally request:

- `visits:write`

Codex, Claude and Cursor may also request:

- `saves:write`
- `trips:write`

Cursor and hosted Grok Bot may additionally request `places:write` after the coordinated server rollout and package update. This adds missing-place previews and confirmed requests (32 tools with all permissions). It does not enable snipers or booking. Older grants need fresh consent; reinstalling alone cannot expand permissions.

Selected Codex, Claude, Cursor and standalone CLI registrations may also request:

- `flights:write` — record flight details or update a recorded seat; existing flight eligibility still applies.
- `reservations:write` — record a restaurant reservation the member already holds, not make a booking.

The personal rollout also requests `collections:write`, `profile:write`,
`friends:write`, `member_controls:write`, `reservation_watches:write`, `visit_photos:write`,
`flights:read`, `collections:read`, `member_controls:read`, `reservation_watches:read` and `visit_photos:read`.
The personal connection hint requests a consent review. It grants no access by itself.
The member controls cover settings, travel records, shared maps, event guests and concierge inquiries.
Photo access and notify-only alerts have their own permissions. Only enrolled
members on selected registrations receive these permissions after fresh consent.
Their trip permissions can also cover sharing and companion invitations, and
visit permissions can include reversible cleanup. Always check the live tools.

These registrations can also append dishes, wines and drinks with existing
visit-write permission. All four record workflows require a preview and explicit
confirmation. Availability is determined by the exact connection, not a host name.
Older per-install Codex identities may need a reviewed registration update; do not
switch identities or clients to bypass a refusal. ChatGPT's submitted permissions
are unchanged. The CLI still requests seven reads by default; its import-capable
candidate and server activation are separate from public package publication.

These scopes authorize only complete reviewed pairs returned through authenticated `tools/list`. The earlier save/trip/visit set has 30 tools with ten scopes, including six discovery reads (`venue_get`, `reservations_release_window`, `venues_similar`, `venues_nearby`, `events_search`, `tables_browse`). Optional additions vary by exact connection; do not use a fixed tool count as proof of access. ChatGPT remains on its submitted 18-tool/eight-scope contract. Existing grants and tokens are not widened: reconnect and approve new permissions. Unknown clients, retired registrations, MCP Registry-generic clients and direct grok.com connectors remain limited to the seven reads. These permissions exclude provider booking, payment and photo uploads.

A request for a scope the client is not reviewed for is narrowed rather than refused: Pearl drops the unreviewed scope and asks the member to approve the rest. It is refused (`invalid_scope`) only when no permitted read scope remains. Access tokens last 60 minutes and are renewed with the refresh token.

Pearl does not trust a self-reported host name. Static clients and stable hosted CIMD documents are matched exactly. Current Codex releases use the shared OpenAI-hosted CIMD client ID `https://chatgpt.com/oauth/codex/client.json`; earlier releases used a unique per-install URL shaped as `https://chatgpt.com/oauth/codex/<opaque-id>/client.json`. Pearl accepts only those two shapes, with an exact metadata/client-ID match, no credentials, query, or fragment, and an RFC 8252 loopback callback declared by that document where only the port may vary. Any mismatch fails closed.

## ChatGPT

ChatGPT uses OpenAI-hosted CIMD at `https://chatgpt.com/oauth/client.json` and the hosted callback `https://chatgpt.com/connector_platform_oauth_redirect`. Pearl's registration is public-PKCE and has no client secret. Prepare tool or scope additions as a new app-version draft from the reviewed commit. After coordinated backend activation, immediately scan and test that exact production contract before submission; existing grants are not widened, and any scan mismatch triggers an eligibility rollback. Do not treat a backend deployment as a ChatGPT app update or a successful scan as approval.

## Codex

Codex uses its OpenAI-hosted Client ID Metadata Document (CIMD); there is no client ID to paste. Run:

```bash
codex mcp login pearl
```

Current Codex presents the shared `https://chatgpt.com/oauth/codex/client.json` identity; older releases present a per-install `https://chatgpt.com/oauth/codex/<opaque-id>/client.json` identity. Both declare loopback callbacks. Pearl validates the metadata document and allows only RFC 8252 loopback port variation for those identities. If a future Codex host cannot use CIMD, an operator must register the exact callback URI generated by that host and provide a public client ID. Never invent a callback, reuse another host's client, or place a secret in `.mcp.json`.

## Claude web and desktop Chat

| Field | Required value |
| --- | --- |
| OAuth Client ID | `pearl-claude-hosted` |
| OAuth Client Secret | **Leave empty** |
| Redirect URI | `https://claude.ai/api/mcp/auth_callback` |
| Token authentication | `none` |
| PKCE | `S256` |

Enter the exact public client in Advanced settings. Do not attempt an empty-client registration flow; the DCR endpoint remains disabled.

After a release adds permissions, reconnect this connector and approve `visits:write`, `saves:write` and `trips:write` as needed; existing grants retain their original permissions.

## Claude Code CIMD

Claude Code uses Anthropic-hosted CIMD and an RFC 8252 loopback callback on an ephemeral port. Trusted metadata declares both `http://localhost/callback` and `http://127.0.0.1/callback`; only the runtime port varies.

```bash
claude mcp login plugin:pearl:pearl
```

The installed plugin server is namespaced as `plugin:pearl:pearl`. Do not add `--client-id`, `--client-secret`, or `--callback-port` for the normal Claude Code flow.

After a release adds permissions, reconnect the namespaced server to grant `visits:write`, `saves:write` and `trips:write`; existing grants are not widened.

If automatic CIMD discovery fails, Claude Code also supports a separately pre-registered public client. That fallback requires an operator to choose and register an exact callback such as `http://localhost:8080/callback`, then pass the matching public client ID and fixed port:

```bash
claude mcp add --transport http \
  --client-id REGISTERED_PUBLIC_CLIENT_ID \
  --callback-port 8080 \
  pearl https://agent.joinpearl.co/mcp
```

Do not reuse `pearl-claude-hosted`, do not pass `--client-secret`, and do not invent a client registration. Pearl has not published this fallback client; the normal CIMD path remains primary.

## Cursor and Grok Bot

| Field | Required value |
| --- | --- |
| OAuth Client ID | `pearl-cursor` |
| OAuth Client Secret | **None; do not create or track one** |
| Web / Agents redirect URI | `https://www.cursor.com/agents/mcp/oauth/callback` |
| Desktop app redirect URI | `http://localhost:8787/callback` |
| Token authentication | `none` |
| PKCE | `S256` |
| Scopes | `venues:read profile:read visits:read saves:read friends:read trips:read reservations:read visits:write saves:write trips:write places:write flights:write reservations:write` |

Register both callbacks exactly. Grok Bot uses the hosted Cursor callback and does not receive a separate OAuth client.

The Cursor manifest intentionally names both the plugin and its MCP server `pearl-cursor`. This separates Cursor's static public-client configuration from the URL-only `pearl` server used by Codex and Claude Code. All wrappers still resolve to the single production endpoint above.

Cursor Grok Bot is not the same host as the custom connector product at `grok.com`. Pearl has not registered a static xAI client and DCR remains disabled, so a direct grok.com custom connector is not a supported install path in this release. Do not reuse `pearl-cursor`, guess an xAI callback, or supply a client secret.

## Security boundaries

- The package does not register clients, issue tokens, store grants, or implement OAuth.
- A manifest can request a reviewed scope, but only the server can enable a tool. Existing grants are never broadened in place.
- Never add a client secret, token, authorization header, environment file, or callback override to the repository.
- Runtime `tools/list`, OAuth scopes, and server-side eligibility remain authoritative.

## Official host references

- [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp)
- [OpenAI plugin authentication](https://developers.openai.com/plugins/build/auth)
- [Claude connector authentication](https://claude.com/docs/connectors/building/authentication)
- [Claude custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- [Claude Code MCP](https://code.claude.com/docs/en/mcp)
- [Cursor plugin reference](https://cursor.com/docs/reference/plugins.md)
- [Cursor MCP and static OAuth](https://cursor.com/docs/mcp)
- [Grok Bot plugin connections](https://cursor.com/help/grok-bot/connect-plugins)
- [xAI Grok custom MCP connectors](https://docs.x.ai/grok/connectors)
