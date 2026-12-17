# Building a trip from supplied plans

Discovery is authoritative. These tools are a staged release, not a promise that
every host has them. Existing `trips_create` and `trip_stops_update` pairs remain
the fallback for private trips with canonical place stops.

## Assemble, review, save

1. Read the member's existing trips to avoid creating the same trip twice. Ask
   which trip when names overlap. Extract only the itinerary facts needed from
   user-supplied material or the host's separately authorized connectors. Do not
   send raw emails, booking codes, room access codes, passports or payment data.
2. Match places against Pearl first. Ask about ambiguous venues, dates, airports
   and times. An unmatched place is not a canonical stop: use an available place
   request flow or leave it explicitly unresolved, never invent a location ID.
3. When `trips_manage_prepare` and `trips_manage_commit` are available, preview
   a new private trip or patches to an existing owned trip, with at most 25
   selected place, note, stay or rental-car changes. Activities and transfers can
   be explicitly labeled notes; they are not bookings. Do not silently turn a
   duplicate canonical venue into a note to bypass a refusal.
4. Show a concise day-by-day preview, including removals, changed dates, missing
   details and warnings. Wait for confirmation, commit the exact handle and
   report its receipt. A batch is atomic; separate batches are not. On an
   interruption, read back before preparing more changes and never recreate
   successful entries. Reuse a commit's idempotency key for identical retries.

## Attach held travel records

- Import a supplied flight with the existing `flights_import` pair if necessary.
  `trip_flights_link_prepare`/`commit` attaches or detaches its exact owned flight
  ID. Both trip-write and flight-read consent plus existing flight access are
  required. Detach must preserve the flight record and its other trip links.
- Read or import an existing restaurant reservation, then use
  `reservations_link_prepare`/`commit` with its exact source and ID to attach it
  to the selected owned trip. Review any reused stop's schedule change. Linking
  never books, changes or cancels a reservation with the restaurant.
- Each link has its own explicit preview and confirmation. Never claim the
  entire trip saved atomically when records or links needed separate commits.

## Verify the resulting itinerary

Use `trip_itinerary_get` when present and follow `next_cursor` until null. Keep
the same note-selection options while paging. Check section coverage: missing
flight/reservation permission is **not** evidence that the trip contains none.
Personal note bodies are opt-in. If a cursor becomes stale, restart the read.
Otherwise read place stops using paginated `trip_get` and state its narrower scope.

Preserve airport/venue-local clocks and supplied offsets. Never infer a timezone,
flight completion, attendance, confirmed provider booking, or feasible connection
from a date alone. Separate recorded plans from verified bookings, and summarize
which items remain unresolved or require the Pearl app.

## Personal trip controls

When available, use `trip_controls_get` for sharing, companions, invitations,
events, archived trips, destination search and exact flight or published stay IDs.
For a manual hotel use a stay entry with its name, optional Pearl hotel ID,
check-in, checkout and room details. Places can be marked as backups.
Use `trip_controls_prepare` for one action. Show the exact recipient, audience,
flight visibility and any notification before requesting confirmation. Only then
call `trip_controls_commit`. Give the member the returned link. Sending it to
someone else requires a separate request. Archive is reversible. Preserve the
complete ordered destination list unless the member requests removals.
