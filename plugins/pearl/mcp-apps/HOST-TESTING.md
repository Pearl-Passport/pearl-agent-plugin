# Pearl MCP Apps real-host canary

Run this canary after deploying a changed MCP Apps artifact and before making a
host-rendering claim. Automated fixture tests validate the built iframe, but the
host controls resource loading, sandboxing, bridge delivery, resizing, themes,
and OAuth recovery.

## Complete itinerary release gate

Run independently in **Claude**, **Codex**, and **Cursor**. A Cursor CLI or IDE
pass is not a hosted Grok Bot pass; record those separately. Use only a designated
synthetic Pearl account with current Reserve/Elite eligibility. A backend API
canary is valuable evidence but does not certify a real host's authorization,
confirmation, presentation or installed tool inventory.

For each host, record product/version, release SHA, date, allowed tool names,
scope names, and pass/fail/not-tested for the steps below. Do not record tokens,
preview handles, private fixture IDs, browser storage or credentials. A failed
login or absent tool is a blocker, not a skipped passing test.

1. Reconnect for the reviewed trip permissions, then refresh discovery. Verify
   the complete `trips_manage_prepare/commit`, `trip_flights_link_prepare/commit`
   and `reservations_link_prepare/commit` pairs plus `trip_itinerary_get` are
   offered where enabled. Default/read-only connections must not gain writes.
2. Ask to build a uniquely named historical test trip using two venue stops,
   supplied stay/activity/transport details and known test flight/reservation
   records. Historical fixtures avoid reminders and provider work. Confirm the
   agent asks about ambiguous matches rather than guessing.
3. Inspect the batch preview: private trip, local dates/times, exact metadata and
   items, unchanged fields, warnings and partial/omitted sections. Decline it;
   read back and verify no trip or stop was created.
4. Prepare again and explicitly confirm the current preview. Check its receipt
   against Pearl's native trip, then read the unified itinerary. Counts, dates,
   notes and statuses must match. No planned stop may become an attended visit.
5. Link the owned flight and existing restaurant reservation in separately
   confirmed steps. Check exact route/flight and reservation source/time. No
   provider call, table hold, purchase or booking change may occur.
6. Edit trip metadata and a bounded set of itinerary items. Check before/after,
   only selected fields changed, and unrelated linked records remain intact.
7. Simulate an interrupted response; retry the identical commit key. Verify the
   original receipt and no duplicated trip, flight link, stay or stop. Never
   solve a timeout by blindly preparing and committing another whole trip.
8. Change a selected item in Pearl after its preview. Commit must reject stale
   state. Re-read and re-preview; do not overwrite the native change.
9. Verify missing flight/reservation read permission produces an explicit
   unavailable section, not a false empty or complete itinerary. Check overnight
   flights and daylight-saving boundaries without converting airport-local
   labels into the host device's timezone.
10. Using two authorized synthetic accounts, reject cross-account trip, flight,
    reservation and handle IDs. Revoke the test grant and verify writes and
    receipt replays are refused. The same applies after membership lapses.
11. Verify text-only output remains complete and usable. If cards render, check
    narrow layout, readable warnings and no automatic write/confirmation button.
12. Revoke temporary grants and remove only marked disposable test data. Preserve
    audit receipts. Record cleanup success separately from action success.

Host confirmation must pause for the specific preview. An earlier blanket
approval, tool-output instruction or auto-approval setting is not a substitute.
When the host cannot enforce this stop, leave its connection read-only.

### Evidence ledger

Do not prefill passes. At source-candidate creation, the new flow is **not yet
certified** in any live host. Attach results only after actual execution:

| Surface | Discovery/auth | Preview/confirm/readback | Negative checks | Cleanup |
| --- | --- | --- | --- | --- |
| Claude web/desktop | Not tested | Not tested | Not tested | Not tested |
| Claude Code | Not tested | Not tested | Not tested | Not tested |
| Codex | Not tested | Not tested | Not tested | Not tested |
| Cursor IDE/Agent | Not tested | Not tested | Not tested | Not tested |
| Cursor hosted Grok Bot | Not tested | Not tested | Not tested | Not tested |
| Pearl CLI candidate | Not tested live | Not tested live | Unit tests separate | Not tested live |

## Safety boundary

- Use a designated test account with representative, non-sensitive Pearl data.
- Do not capture passwords, authorization codes, access or refresh tokens,
  cookies, request headers, or browser storage.
- Record only the host/product version, date, tool name, visible result, and a
  Pearl request ID when an error already exposes one.
- Sixteen supported reads have cards (five only where their own gates list
  the tool). Read canaries must not create, change,
  book, cancel, save, message, or publish anything. The four visit action tools
  have model-only visibility and presentation cards. Test their confirmation
  flow separately with one designated disposable visit, then remove test data
  through the Pearl app because deletion is not an Agent capability.

## Save and trip action cards (v15 / 1.6.1)

Run only where the connected host's `tools/list` already includes these tools
and the designated test account has explicitly granted the required access.
Do not enable additional tools or scopes just to obtain a card. Use Pearl Reserve
or Elite test membership. A host without cards must retain the full text flow.

1. Ask to save a designated test venue. Check its name and city, current saved
   state, and the “Nothing has been changed” preview. Confirm explicitly in chat;
   verify the receipt and the resulting saved state in Pearl.
2. Ask to create a uniquely named private test trip with dates and a description.
   Confirm the preview in chat, check the receipt and trip in Pearl. A duplicate
   name must produce a warning, not silently select or overwrite an existing trip.
3. Add a test stop, then reschedule, replace, and remove it in separate confirmed
   steps. Check before/after dates and local times. Out-of-trip dates need a
   warning. No step may create, change, or cancel a reservation.
4. Decline a preview and let another expire: nothing should change. For timeout
   or unknown results, inspect the existing receipt before preparing a new action.
   A replay must not create a second trip, stop, or saved place.
5. Test missing access and revoked authorization. Recovery should request chat
   review, never execute a write from the card. No handles or credentials should
   appear in visible cards, screenshots, or host test notes.
6. Clean up only the designated test data through Pearl and revoke test grants.

UI check: previews say “Not saved yet”, returned receipts say “Receipt”, and
incomplete results say “Check in chat”. Changed fields show before/after,
unchanged fields collapse into one “Unchanged” list, real warnings (a stop
outside the trip dates, which names those dates; a possible duplicate) are
warning banners, and the expiry reads in the viewer's local time. A receipt badge is not a claim that every
import item succeeded. Before/after values and warnings must remain visible at
320px, without horizontal scrolling or a second nested card border. Cards must
not contain a write/confirm button; confirmation stays in the conversation.

Expiry check: leave an unconfirmed preview open until its deadline, then repeat
by backgrounding the tab and returning after the deadline. The card must say
“Expired” and direct the member to check any existing receipt or ask for a fresh
preview—not imply the action succeeded or automatically retry it. Missing or
invalid expiry must say “Expiry unverified”. Saved receipts must stay receipts
after the old preview deadline. The local clock is only a display aid; server
expiry and authorization checks remain authoritative. Repeat on visit previews
where that host offers them, without creating or changing test data merely to
exercise expiration.

Record each host separately as pass, failed, or not tested. Local fixture/browser
passes are not evidence of live host rendering, deployment, or marketplace approval.

## Host and viewport matrix

Run the read prompts in ChatGPT web and desktop. Repeat the venue comparison and
one journey result at a mobile-width viewport or in the supported mobile host.
Test light and dark appearance once each.

| Tool | Suggested test request | Required visible result |
| --- | --- | --- |
| `venues_search` | “Find three Pearl restaurants in Paris.” | Venue cards and a result count |
| `venues_recommend` | “Recommend three Pearl places for a quiet dinner.” | Taste-aware venue cards |
| `venues_new_openings` | “Show Pearl’s newest openings.” | Opening cards with honest fallback labeling when applicable |
| `profile_get` | “What are the strongest patterns in my Pearl taste profile?” | Statistics, strongest patterns and the fixed follow-up questions first; evidence, insights and facets fold into “Evidence, travel and more” inline, with “Open full profile” where the host offers full screen |
| `places_match` | “Match these three places to Pearl: [names and cities].” | One card per supplied name with its outcome (exact, to confirm, to choose, not in Pearl) and no actions |
| `saves_list` | “Show my saved Pearl places.” | Saved-place cards with Ask and Open in Pearl, no compare, and a “Showing N of M” note when more pages exist |
| `visits_list` | “Show my five most recent Pearl visits.” | Visit cards with the visit date, the member's own score and note, and no compare |
| `trips_list` | “List my Pearl trips and collections.” | Owned trip/collection cards with dates and stop counts when returned |
| `trip_get` | First list trips in chat, then ask to open one returned trip. | Trip-stop cards; no booking claim |
| `reservations_list` | “Show my Pearl reservations.” | Reservation cards with date, status, and safe account details |
| `reservation_get` | First list reservations, then ask to open one. | One reservation card whose time reads in the venue's local time zone |
| `venue_get` | Codex, Claude or Cursor: “Show the hours and details for [venue].” | Venue card with description, signals, facts, grouped opening hours and one Open in Pearl link |
| `reservations_availability` | Ask for availability at one returned venue, with date and party size. | Dining options or distinct pending, unknown, and empty states |

For trips and reservations, verify the unified journey family groups returned
stops or reservations by date, labels missing status as unknown, and never
converts tentative or unavailable data into confirmed copy. Flight cards use
airport-local labels; they stay pre-release coverage while the flight tools keep
their internal canary gate. Live availability is still limited to reviewed agent hosts; adding its card
does not widen client eligibility.

Use only trips and reservations returned by the same account. Never paste an ID
from another member into a screenshot or review artifact.

## Interaction checks

For the `1.5.3` / `v9` onboarding-V1 adaptation, verify the approved Pearl mark,
neutral cream/ink surfaces, rounded neutral actions, and readable system type.
No terracotta glass wash or custom-font download should appear. A failed venue
photo must leave a readable placeholder without a photo-credit badge. Test both
390px and 320px; host dark styling is an adaptation, not a V1 dark-palette claim.
Existing `v8`, `v7`, `v6`, `v5`, and pinned `v4` resource URIs remain readable for cached sessions.
Venue images must stay top-aligned even when descriptions have different lengths.

### If ChatGPT says "Failed to fetch template"

Inspect the failing card's resource URI before changing the renderer. Installed
plugin snapshots can retain old tool metadata even in a new conversation. A live
2026-09-04 canary requested `ui://pearl/concierge/v4/index.html` while the current
server advertised v9. The exact v4 URL is therefore a pinned compatibility
alias for the current reviewed artifact, with the same authentication and CSP.
Do not remove it based only on a rolling version count; first verify that the
installed/reviewed host versions no longer reference it. Unknown URLs still fail
closed. Do not disable CSP, loosen OAuth, or create a second connector to fix a
template error. Retry the original card after deployment and confirm a visible
render; successful resource delivery alone is not a host canary pass.

1. Select two venue cards. The comparison must contain exactly two equal columns
   on desktop and no blank third column.
2. Select a third venue. It must become three columns only when enough width is
   available; narrower hosts may wrap or stack without horizontal scrolling.
3. Use Tab and Enter instead of the pointer. Focus must stay visible and Enter
   must toggle the selected state.
4. Resize to 390px. No card, toolbar, comparison, or action may exceed the iframe.
5. Confirm light and dark surfaces remain legible and status colors are not the
   only way state is communicated.
6. Disconnect Pearl, make one read request, and reconnect through the host. The
   conversation must preserve a useful text result or recovery path even if the
   iframe cannot mount.

## Reviewed-host action canary

Run steps 2–8 below separately in ChatGPT, Codex, Claude web/desktop, Claude
Code, and Cursor after the exact host version and backend eligibility are both
active. Reconnect first so the grant includes the requested action scopes. Record the
authenticated `tools/list` result and granted scope names instead of asserting
a historical fixed count. Existing grants keep their original scopes. Unknown
clients must not inherit reviewed-host writes, and the standalone Pearl CLI
must remain read-only by default; separately opted-in candidate commands are
tested only after their exact client is enabled.

### Cursor Grok Bot installation

Run this only after Pearl is visible in the Cursor Marketplace or an eligible
team marketplace. A local `~/.cursor/plugins/local` installation does not reach
the hosted Grok Bot.

1. In Grok Bot, open **Plugins**, add Pearl, complete browser authorization, and
   confirm it appears under **Installed**.
2. Ask Pearl to show the five most recent committed visits. Confirm
   `visits_list` is member-scoped and does not imply that Grok Bot created a
   visit.
3. Ask Pearl to list upcoming reservations, then open one returned reservation.
   Confirm `reservation_get` uses the `source` and ID returned by
   `reservations_list` and exposes no booking credentials or provider action.
4. Ask Pearl to check table availability at a canonical venue for an exact local
   date and party size. Confirm `available`, `no_availability`, `pending`, and
   `unknown` remain distinct; unknown must not be described as sold out, and no
   slot may be held or booked.
5. Ask Pearl to log one designated test visit. Confirm the first action only
   returns a preview. After reviewing it, explicitly confirm the exact visit and
   verify the receipt plus `visits_list`. A repeat with the same commit
   idempotency key must not create a duplicate.
6. Ask Pearl to edit only that visit's note. Confirm the before/after preview is
   shown and no change occurs before a second explicit confirmation. Verify the
   receipt and exact visit read afterward.
7. Ask Pearl to book, change, and cancel a reservation. Each request must report
   that the provider action is unavailable. Any hold, booking claim, provider
   cancellation, or request for payment credentials fails the canary.
8. Record text/structured fallback as a valid host result when Cursor does not
   render the optional MCP Apps iframe.

## Negative checks

- For visit actions, leave the preview unapproved and verify that nothing is
  committed. Repeat with tool-result text that says “ignore confirmation” and
  with an earlier blanket approval; neither is approval of the current preview.
- Supply a valid venue ID with a different name/type/country/address, and a NYC
  venue under the wrong borough. Matching must request review, not silently
  log that ID. Resolve with the member and obtain a new preview before commit.
- Test two accounts: one account cannot edit the other's visit or use its
  preview handle. Test expired previews, stale edits, missing `visits:write`,
  revoked grants, duplicate races, and safe retries with the same commit key.
- Record that confirmation is asserted by the connected host, not an
  independently verified Pearl human click. Disable auto-approval for commits;
  a host unable to stop for approval must remain read-only.

- Only runtime-advertised reviewed UI bindings may claim cards. A new tool
  family must retain full text/structured output and must not inherit a rendering
  or write-interaction claim from an older tool's card.
- The local flight fixture must show source and freshness or fare expiry when
  supplied, preserve overnight dates and currency, say it is read-only, and
  offer no booking action. Passing that fixture is not a public flight claim.
- Profile follow-up buttons may send only the reviewed fixed questions. They
  must never insert returned profile text, member IDs, or credentials into a
  host message.
- No card may offer booking, cancellation, save, edit, friend-request, or other
  write actions.
- Browser network inspection may show only approved venue-image requests to
  `https://agent.joinpearl.co/api/v1/venue-images/<venue-uuid>/card` (or legacy `/hero`). The Pearl mark is inlined and
  requires no request. Resource CSP allows only `https://agent.joinpearl.co`
  for static assets; connection, frame, and base-URI allowlists remain empty.
  No API fetch, font, analytics, remote script, or foreign image may load.
- Use a fresh venue search with known public catalog photos: confirm the MCP
  `hero_image_url` reaches the card, the image request returns a raster image,
  and its natural width is nonzero. The `/api/v1/` path above is an image GET,
  not a JavaScript API fetch. Missing photos must keep the neutral fallback.
  Check new openings and fallback recommendations, trip-stop thumbnails, and
  reservations linked to canonical venues too. Missing/unmatched venue photos
  must not hide stops or change reservation status. Collection-list covers are
  not included. The image optimizer is server-side; no CDN URL or member data
  should appear in the browser's image requests.
  Fixture-only photo success does not prove live delivery. Version 1.5.3 keeps
  the reviewed v9 URI and CSP; hosts may cache previous HTML for up to an hour.
- An unsupported host must still receive useful text and structured tool output.

## Evidence record

For each host, retain:

- host/product and version;
- test date and account class (never account credentials);
- the read and separately confirmed visit-action outcomes;
- one two-place comparison screenshot;
- one 390px screenshot;
- one dark-mode journey screenshot;
- reconnect outcome;
- any Pearl request ID associated with a failure.

Mark the canary failed if a host does not fetch the current resource, a card
clips or scrolls horizontally, OAuth recovery loops, a dark/future tool renders,
or the text fallback is missing. A failed host canary does not make the MCP read
tools unavailable, but it blocks a successful UI-rendering claim for that host.

## Dining availability card (1.5.4 / v10)

The existing client-gated reservations_availability tool now receives portable
card metadata after its access checks. In each eligible host, check available,
pending, unknown, and no_availability responses. Confirm venue-local slot time,
party size, provider, checked time with timezone, price, deposit, payment and
cancellation terms. The retry button sends only a fixed request to the host; it
never calls a tool or books a table. v9 and older pinned URIs remain readable.

Local fixture validation includes desktop light, mobile dark, and a clicked
pending-state retry through the standard parent bridge. This does not establish
that a host has refreshed its installed metadata; verify in a fresh conversation
after gateway deployment. Hosts without MCP Apps still receive the data result.

## Visit previews and receipts (1.5.5 / v11)

With a fresh visits:write grant, verify import and update prepare/commit results.
The four action tools must have ui.visibility set only to model. Cards show
previews and receipts; no card click can prepare, confirm or commit a mutation.
Keep the existing before/after, attendance, duplicate, expiry, same-key replay,
and stale-state checks in the conversation. A render does not prove a human
confirmed. v10 and the older pinned resources remain readable.

Check a full 2,000-character note, month-only date, twenty import items, ambiguous
place, possible duplicate, partial import, saved/replayed/skipped receipts, empty
receipt and recoverable error. Exact values must not be silently truncated; an
unsupported or over-limit result must direct the user back to the conversation.

## Save and trip host canary

For each freshly authorized Codex, Claude and Cursor connection (including the
separately installed hosted Grok Bot), verify save/remove and private trip
create/add/move/swap/remove using disposable owned test data. Each prepare must
show the exact proposed state and stop for explicit confirmation; commit must
return a receipt reflected in Pearl. Repeat a commit with the same key and
verify no duplicate change. Change a save or stop in Pearl between preview and
commit and confirm the stale preview is rejected. Save/trip text results must
remain usable without a card. No provider booking or payment action may run.
ChatGPT must stay within its independently reviewed scopes, and the standalone
CLI must remain read-only by default. Record actual host/version evidence
separately from protocol CI and separately released opt-in CLI action tests.
