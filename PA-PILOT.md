# PA-PILOT: CueCloud changes on this fork

This is a fork of Activepieces (https://github.com/activepieces/activepieces),
MIT licensed. The upstream `LICENSE` file is unchanged and its copyright and
permission notice remain in force for all code here, including the additions below.

Branch `pa-pilot` carries CueCloud additions for the personal-assistant pilot.
Each new file has a header naming this fork.

## google-calendar piece (`packages/pieces/community/google-calendar`)
- `src/lib/standalone.ts` (new, no Activepieces runtime needed, only `fetch`):
  `createEventIdempotent`, `getEvent`, `freeBusy`, `freeBusyRaw`, `GoogleApiError`,
  `validateEventId`. Re-exported from `src/index.ts`.
- Create Event action: optional `event_id` (base32hex, lowercase, 5..1024, sent as
  `body.id`), `time_zone` (IANA, on start and end), `private_properties`
  (`extendedProperties.private`). On HTTP 409 with an event id it GETs the event on the
  same calendar and returns it with `alreadyExisted: true` (retry after a crash is idempotent).
  Behaviour with these unset is unchanged.
- Get Event by ID and Find Busy/Free actions now call the standalone functions.
  404 and 403 stay distinct (`GoogleApiError.kind`).

## gmail piece (`packages/pieces/community/gmail`)
- `src/lib/standalone.ts` (new): `searchThreads`, `getThread` (threadId path-escaped,
  query values URL-encoded), `escapeGmailQueryValue`, `GmailApiError`.
  Re-exported from `src/index.ts`.
- Get Thread and List Threads actions call these functions.

## Tests
`test/standalone-create-event.test.ts` (calendar) and `test/standalone-threads.test.ts`
(gmail): mocked `fetch`, no network. Run `npx vitest run test/standalone-*` inside the piece.
