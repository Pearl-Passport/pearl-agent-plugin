# Pearl capability snapshot

This public documentation snapshot describes the current package. It is not a tool allowlist. The authenticated MCP `tools/list` response is authoritative and may vary by host, member, OAuth grant, or rollout.

## Personal controls

Use the authenticated catalog. For an enrolled member who has approved expanded access, look for these tool families.

- Use flight_records and reservation_records for tracked flights, manual restaurant records, guest invitations and preferences. Removing a tracked record leaves the real booking intact.
- Use visit_records to edit or remove food and wine entries. Visit photo uploads need the supported private file transport, a preview and explicit confirmation. Never send file bytes or tokens in chat.
- Use community for public event attendance, event guests, friend removal and map visibility. Show the recipient, audience and saved-place visibility before asking for confirmation.
- Use member_settings for notification channels, favorite cuisines, Top Five order, existing photos and connection status. Never request account credentials.
- Use concierge_requests to review requests and send inquiries or answers. Show the exact recipient, content and permission to share with the venue before sending.
- Check watch status before creating a notify-only alert. A proposal for automatic booking cannot activate booking or spending authority.

For each family read the current record first, prepare one exact change, show every effect and wait for explicit approval. Commit only the returned handle with a new key. Retry an uncertain commit with the same key and verify the receipt.

## Current public read set

| Tool | Current workflow | Important boundary |
| --- | --- | --- |
| `venues_search` | Search Pearl restaurants, hotels, bars, or wineries and return a bounded comparison shortlist | Request, venue, profile, and social evidence remain separately labeled; search does not prove live availability or member-added provenance |
| `venues_recommend` | Get a bounded profile-aware venue shortlist with a supported top-pick rationale | Recommendation is not a reservation, availability check, or guarantee |
| `venues_new_openings` | Find coming-soon and newly opened venues | Established fallbacks must not be described as openings |
| `places_match` | Reconcile up to 20 supplied names with canonical venues | Returns review states and writes nothing |
| `profile_get` | Read the authenticated member's taste profile, authoritative available counts, and evidence-labeled patterns, travel, revisit, exploration, saves-to-visits, constraints, and recommendation rationale | Preserve coverage/freshness/confidence labels; full revisit analysis requires the exploration lens, constraints are relevance-gated, and a lens never changes member scope |
| `visits_list` | List committed visits, including complete recent-history pagination plus score-ranked favorites and city, cuisine/category, trip, or score filters | Filtered discovery can be explicitly partial; it does not import, edit, or delete visits |
| `saves_list` | List active canonical saved venues with complete-history pagination | Does not save or remove a venue |
| `friends_search` | Search Pearl's privacy-filtered member directory | Does not expose hidden data or send a request |
| `friends_list` | List accepted friends and pending request states | Does not change friendship state |
| `trips_list` | List owned trips and collections with exact-total pagination and exact stop counts | Does not create, share, or edit a trip |
| `trip_get` | Read stops from one owned trip or collection | Does not mutate stops or make bookings |
| `reservations_list` | List reservations recorded in Pearl with exact-total pagination | Does not book, change, or cancel a reservation |
| `reservation_get` | Read one selected reservation by returned source and ID | Does not expose booking credentials or provider actions |

## Read details

- `profile_get`: use only returned counts such as visits, cities, saves and ranked city frequency. Check `history_coverage` and describe counts as authoritative only when its exact-count fields say so. When `analytics` is present, keep each insight's coverage, freshness, confidence, sample size and evidence-source labels, but summarize rather than recite them. Use `lens: "exploration"` for revisit or exploration analysis; other lenses may intentionally skip the full-history scan. `lens: "recommendation"` returns relevant constraints automatically.
- `visits_list`: for complete recent history, follow `next_cursor` with unchanged filters until `pagination.coverage_state` is `complete`. For favorites pass `sort: "score"`, optionally with `city`, `category`/`cuisine`, `trip` or `min_score`. Those filtered paths can be intentionally bounded. Request full notes only when needed, and use an exact `visit_id` lookup to verify one visit.
- `saves_list`: follow `next_cursor` with unchanged `query` and `city` for all saves.
- `trips_list`: totals and per-trip stop counts are exact for the active member-owned index. `trip_get` reads one trip's stops.
- `reservations_list` then `reservation_get`: pass both the returned `source` and `id`.
- `reservations_availability`: results carry a freshness signal. When `checked_live` is `false` the slots are cached and must be described with their observed time. Link `booking_url` or `pearl_url` so the member can book; availability never holds a table.

## Reviewed agent-host additions

After coordinated server and host-version activation, reviewed ChatGPT, Codex, Claude, and Cursor registrations add read-only availability under `reservations:read`. Their two complete confirmed-action families appear only after the member reconnects and grants `visits:write`. Pearl recognizes exact registered principals plus the narrowly validated current OpenAI Codex CIMD client-ID family; it does not trust a client merely because it reports an OpenAI, Anthropic, or Cursor source. Unknown clients, MCP Registry-generic clients, retired registrations, direct grok.com connections, and default read-only Pearl CLI connections remain on the common read set.

| Tool | Current reviewed-host workflow | Important boundary |
| --- | --- | --- |
| `reservations_availability` | Check current restaurant table slots for one canonical Pearl venue, local date, party size, and optional time window | Read-only; pending and unknown remain distinct, unknown is not sold out, and no slot is held or booked |
| `visits_import_prepare` | Preview one new visit or up to 20 minimized historical visit candidates | Creates no visit; raw email/calendar bodies and credentials are forbidden, and attendance/ambiguous/duplicate evidence requires review |
| `visits_import_commit` | Commit only the exact attended and reviewed candidates from an unexpired preview | Requires explicit current confirmation, an opaque handle, exact item IDs, and a separate idempotency key |
| `visits_update_prepare` | Preview allowlisted date, recommendation, score, note, or note-visibility changes to one owned visit | Creates no change and returns an exact before/after preview |
| `visits_update_commit` | Apply the exact confirmed visit edit if the visit is unchanged | Rejects stale state and date collisions unless the returned duplicate-date contract is separately confirmed |

These tools cannot delete visits, edit a provider reservation, book a table, or reuse another host's grant.

Existing grants are never widened. A member who connected before a permission existed sees the reads but not the new preview/commit pair; reconnecting Pearl and approving the permission adds it. Reconnecting never bypasses membership eligibility or a host's reviewed tool set.

## Reviewed saves and trips

Codex, Claude and Cursor connections can receive six more tools after reconnecting for `saves:write` and `trips:write`: 30 tools with all ten scopes, counting the discovery reads below. ChatGPT keeps its submitted 18-tool/eight-scope contract. On ChatGPT, offer the returned Pearl link so the member can save a place or change a trip in Pearl. These actions are not part of the current ChatGPT app. Existing grants are never widened. The standalone Pearl CLI defaults to the 13 common reads; record imports require the separate opt-in described below.

| Tool | Workflow | Boundary |
| --- | --- | --- |
| `saves_change_prepare` | Preview saving or removing one canonical place | Changes nothing; shows current and proposed saved state |
| `saves_change_commit` | Apply the confirmed save change | Rejects stale saved-row identity; safe retries reuse the commit key |
| `trips_create_prepare` | Preview one private trip | Changes nothing and warns about same-name trips |
| `trips_create_commit` | Create the confirmed private trip | Adds no stops, sharing or bookings |
| `trip_stops_update_prepare` | Preview add, move, swap or remove for an owned trip stop | Shows exact before/after; respects linked reservations |
| `trip_stops_update_commit` | Apply the exact confirmed stop change | Rejects changed trip/stop state and never modifies a provider booking |

All commits need an unexpired preview, explicit current confirmation and a separate idempotency key. A preview is not a successful change. Text previews and receipts work without a card; no new write buttons are required.

## Reviewed discovery reads

Codex, Claude and Cursor connections also receive six read-only tools under their existing read scopes, so no reconnect is needed. ChatGPT, the standalone Pearl CLI and unknown clients do not receive them.

| Tool | Workflow | Boundary |
| --- | --- | --- |
| `venue_get` | Exact hours (Monday first, in the venue's time zone), address, booking platform, Pearl context and the member's own saves and visits for one stable venue ID | Booking availability is not checked; private visitor identities are never returned |
| `reservations_release_window` | When one venue's bookings open, or whether a target date is released yet | State only `confirmed` or `repeat_pattern` schedules as fact, hedge `estimated`, and say `unknown` plainly; never invent a cadence; checks no availability |
| `venues_similar` | Same-type peers like one venue (for example when it is booked), with bookable peers flagged | Matching and flags are not availability |
| `venues_nearby` | Venues within a walking radius of one venue, closest first | Does not check hours or availability |
| `events_search` | Pearl food, wine and hospitality events the member can see, with Pearl links | Does not RSVP, buy tickets or save events |
| `tables_browse` | The bookable Pearl venues of a Tables city, with `availability_supported` | Pearl Reserve and Elite (Tables) only; never checks times, holds or books. Call `reservations_availability` for one venue, date and party |

## Structured records on reviewed connections

Selected Codex, Claude, Cursor and Pearl CLI registrations can receive the
following complete pairs during coordinated rollout. New flight and reservation
permissions (`flights:write` and `reservations:write`) need fresh consent. Existing visit-write consent covers item additions,
but every change still requires its own preview and confirmation. Existing
membership and flight-access restrictions remain in force. These additions do
not change the submitted ChatGPT app or imply a host's approval of a new version.

| Pair | Record workflow | Boundary |
| --- | --- | --- |
| `flights_import_prepare` / `flights_import_commit` | Add supplied flight details, including an optional seat and cabin | No ticket purchase, airline assignment or trip attachment; existing records stay unchanged |
| `flights_seat_update_prepare` / `flights_seat_update_commit` | Update the recorded seat on one owned flight | Exact flight and old/new seat must be reviewed; no airline change |
| `reservations_import_prepare` / `reservations_import_commit` | Record an existing restaurant reservation | Exact venue and local date/time; no provider booking or verification |
| `visits_items_add_prepare` / `visits_items_add_commit` | Append dishes, wines and drinks to one owned visit | Up to 20 items; preserves existing items; no separate review publication |

The CLI remains read-only by default. Its import commands are available only in
the separately released import-capable package, after server enablement and
explicit additional consent. Installing an unreleased candidate is not activation.

## Workflow availability matrix

| Workflow | Current public package | Not currently available |
| --- | --- | --- |
| Search and recommendations | Search, new openings, and taste-aware recommendations | Booking actions |
| Member-added places | Search and matching may return provenance only when explicitly supplied | Direct place creation and provenance-only filtering |
| Saves and collections | Read saves; reviewed Codex/Claude/Cursor can confirm save/remove | Custom collection management |
| Trips | Read trips; reviewed Codex/Claude/Cursor can create private trips and edit stops | Share, delete, collaborate, or book |
| Flight and reservation records | Enabled connections can confirm the four record workflows above | Airline changes, ticket purchase, provider booking or verification |
| Reservations | List and read recorded reservation details; reviewed agent hosts can check live table availability, see when a venue's bookings open, and browse a Tables city's bookable venues | Holding a slot, provider booking, changes, cancellation, messaging, payment, or reservation watchers |
| Venue details and discovery | Reviewed Codex, Claude and Cursor hosts can read a venue's hours and details, find similar or nearby places, and search Pearl events | RSVPs, ticketing, saving events |
| Visits and import | Review visits and match structured place evidence; reviewed agent hosts can preview/confirm imports and allowlisted edits after reconnecting for `visits:write` | Clean/delete visits and photo workflows |
| Profile | Read available taste/profile signals | Profile, login, entitlement, privacy, or security changes |
| Friends | Search privacy-filtered members and read friend/request state | Send, accept, decline, cancel, remove, block, or import contacts |
| Matching | Match place names to canonical Pearl venues | People matching and taste-twin matching |

Unavailable does not mean approved, implemented, or scheduled. If a workflow is absent from the current `tools/list`, report it as unavailable and do not simulate it.
