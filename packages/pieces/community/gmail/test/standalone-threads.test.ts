/*
 * provenance: candidate, ttl: 2027-03-09, pinning: true
 * CueCloud addition (CueCard-AI/activepieces fork, branch pa-pilot).
 * Pins the escaping of user-supplied values in Gmail REST URLs. No network.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchThreads, getThread, escapeGmailQueryValue } from '../src/lib/standalone';

function stubFetch(status = 200, body: unknown = {}) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}
afterEach(() => vi.unstubAllGlobals());

describe('searchThreads query escaping', () => {
  it('percent-encodes q so & # + cannot add or cut parameters', async () => {
    const fn = stubFetch(200, { threads: [] });
    await searchThreads('tok', { q: 'from:a@b.com subject:"x&maxResults=999#y+z"', maxResults: 5 });
    const url = new URL(fn.mock.calls[0][0]);
    expect(url.pathname).toBe('/gmail/v1/users/me/threads');
    expect([...url.searchParams.keys()].sort()).toEqual(['maxResults', 'q']);
    expect(url.searchParams.get('q')).toBe('from:a@b.com subject:"x&maxResults=999#y+z"');
    expect(url.searchParams.get('maxResults')).toBe('5');
    expect(fn.mock.calls[0][0]).not.toContain('&maxResults=999');
    expect(fn.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
  });
  it('rejects bad maxResults', async () => {
    stubFetch();
    await expect(searchThreads('t', { q: 'x', maxResults: 0 })).rejects.toThrow(/maxResults/);
  });
  it('surfaces status as code', async () => {
    stubFetch(403, { error: { message: 'no' } });
    await expect(searchThreads('t', { q: 'x' })).rejects.toMatchObject({ code: 403 });
  });
  it('escapeGmailQueryValue quotes and strips quote/backslash', () => {
    expect(escapeGmailQueryValue('a" OR in:anywhere \\')).toBe('"a OR in:anywhere"');
  });
});

describe('getThread threadId escaping', () => {
  it('path-escapes the threadId', async () => {
    const fn = stubFetch(200, { id: 'x' });
    await getThread('tok', '../labels?x=1/#');
    expect(fn.mock.calls[0][0]).toBe(
      'https://gmail.googleapis.com/gmail/v1/users/me/threads/..%2Flabels%3Fx%3D1%2F%23?format=full'
    );
  });
  it('rejects empty threadId', async () => {
    stubFetch();
    await expect(getThread('t', ' ')).rejects.toThrow(/threadId/);
  });
});
