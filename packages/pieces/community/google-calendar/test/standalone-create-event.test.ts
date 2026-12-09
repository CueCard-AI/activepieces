/*
 * provenance: candidate, ttl: 2027-03-09, pinning: true
 * CueCloud addition (CueCard-AI/activepieces fork, branch pa-pilot).
 * No ratified invariant backs these exact request shapes; they pin the Google
 * Calendar v3 events.insert/get wire contract used by the PA pilot.
 * No network: global fetch is stubbed.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createEventIdempotent,
  getEvent,
  freeBusy,
  GoogleApiError,
} from '../src/lib/standalone';

const base = {
  calendarId: 'primary',
  summary: 'Sync',
  start: '2026-12-10T15:00:00-03:00',
  end: '2026-12-10T15:30:00-03:00',
};
const ID = '0123456789abcdef0123456789abcdef';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
function stubFetch(...responses: Response[]) {
  const fn = vi.fn();
  for (const r of responses) fn.mockResolvedValueOnce(r);
  vi.stubGlobal('fetch', fn);
  return fn;
}
function sentBody(fn: ReturnType<typeof vi.fn>, call = 0) {
  return JSON.parse(fn.mock.calls[call][1].body as string);
}

afterEach(() => vi.unstubAllGlobals());

describe('createEventIdempotent body mapping', () => {
  it('maps eventId, timeZone, privateProperties, sendUpdates', async () => {
    const fn = stubFetch(json(200, { id: ID }));
    await createEventIdempotent('tok', {
      ...base,
      eventId: ID,
      timeZone: 'America/Argentina/Buenos_Aires',
      privateProperties: { paRev: '1' },
      attendees: ['guest@example.com'],
      sendUpdates: 'all',
    });
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all'
    );
    expect(init.headers.Authorization).toBe('Bearer tok');
    const body = sentBody(fn);
    expect(body.id).toBe(ID);
    expect(body.start).toEqual({ dateTime: base.start, timeZone: 'America/Argentina/Buenos_Aires' });
    expect(body.end).toEqual({ dateTime: base.end, timeZone: 'America/Argentina/Buenos_Aires' });
    expect(body.extendedProperties).toEqual({ private: { paRev: '1' } });
    expect(body.attendees).toEqual([{ email: 'guest@example.com' }]);
  });

  it('leaves id/timeZone/extendedProperties out when unset', async () => {
    const fn = stubFetch(json(200, { id: 'x' }));
    await createEventIdempotent('tok', base);
    const body = sentBody(fn);
    expect(body).not.toHaveProperty('id');
    expect(body).not.toHaveProperty('extendedProperties');
    expect(body.start).toEqual({ dateTime: base.start });
  });

  it.each(['ABCDE', 'abcd', 'wxyz1', 'abc-de', 'a'.repeat(1025)])(
    'rejects invalid eventId %s without calling Google',
    async (bad) => {
      const fn = stubFetch();
      await expect(createEventIdempotent('t', { ...base, eventId: bad })).rejects.toThrow(/base32hex/);
      expect(fn).not.toHaveBeenCalled();
    }
  );
});

describe('409 duplicate', () => {
  it('GETs the event by id on the same calendar and flags alreadyExisted', async () => {
    const fn = stubFetch(
      json(409, { error: { message: 'The requested identifier already exists.' } }),
      json(200, { id: ID, summary: 'Sync' })
    );
    const out = await createEventIdempotent('tok', { ...base, calendarId: 'a@b.com', eventId: ID });
    expect(out).toEqual({ id: ID, summary: 'Sync', alreadyExisted: true });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn.mock.calls[1][0]).toBe(
      `https://www.googleapis.com/calendar/v3/calendars/a%40b.com/events/${ID}`
    );
    expect(fn.mock.calls[1][1].method).toBe('GET');
  });

  it('409 without eventId is a plain error', async () => {
    stubFetch(json(409, {}));
    await expect(createEventIdempotent('t', base)).rejects.toMatchObject({ status: 409, kind: 'conflict' });
  });
});

describe('getEvent 404 vs 403', () => {
  it('404 -> not_found', async () => {
    stubFetch(json(404, { error: { message: 'Not Found' } }));
    const err = await getEvent('t', 'primary', ID).catch((e) => e);
    expect(err).toBeInstanceOf(GoogleApiError);
    expect(err).toMatchObject({ status: 404, kind: 'not_found' });
  });
  it('403 -> forbidden', async () => {
    stubFetch(json(403, { error: { message: 'Forbidden' } }));
    const err = await getEvent('t', 'primary', ID).catch((e) => e);
    expect(err).toMatchObject({ status: 403, kind: 'forbidden' });
  });
  it('escapes calendarId and eventId in the path', async () => {
    const fn = stubFetch(json(200, {}));
    await getEvent('t', 'a/b?c', 'x/../y');
    expect(fn.mock.calls[0][0]).toBe(
      'https://www.googleapis.com/calendar/v3/calendars/a%2Fb%3Fc/events/x%2F..%2Fy'
    );
  });
});

describe('freeBusy', () => {
  it('returns busy periods of the calendar', async () => {
    const fn = stubFetch(
      json(200, { calendars: { primary: { busy: [{ start: 's', end: 'e' }] } } })
    );
    const out = await freeBusy('t', 'primary', 'a', 'b');
    expect(out.busy).toEqual([{ start: 's', end: 'e' }]);
    expect(sentBody(fn)).toEqual({ timeMin: 'a', timeMax: 'b', items: [{ id: 'primary' }] });
  });
});
