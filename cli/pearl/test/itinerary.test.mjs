import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SERVER, collectReadPages, executeItineraryAction, executeReadCapability, runCli } from '../src/index.mjs';
import { DEFAULT_SCOPES, ITINERARY_SCOPES, normalizeRequestedScopes, validateTokenResponse } from '../src/oauth.mjs';

const handle = `pah_${'a'.repeat(43)}`;
const id = '00000000-0000-4000-8000-000000000001';
const contracts = {
  itinerary: ['trips_manage', ['trips:write'], [true, true]],
  'trip-flights': ['trip_flights_link', ['trips:write', 'flights:read'], [true, true]],
  'trip-reservation': ['reservations_link', ['reservations:write'], [false, true]],
};
const catalog = (kind) => {
  const [family, scopes, destructive] = contracts[kind];
  return { capabilities: ['prepare', 'commit'].map((step, index) => ({
    name: `${family}_${step}`,
    annotations: { readOnlyHint: false, destructiveHint: destructive[index], idempotentHint: true, openWorldHint: false },
    securitySchemes: [{ type: 'oauth2', scopes: [...scopes] }],
  })) };
};
const input = (kind = 'itinerary') => ({ server: DEFAULT_SERVER, session: { scope: contracts[kind][1].join(' ') }, kind,
  stage: 'commit', confirmed: true, arguments: { action_handle: handle, idempotency_key: 'trip-commit-01' } });

test('narrow itinerary commands discover exact complete pairs and send only confirmed handles', async () => {
  for (const kind of Object.keys(contracts)) {
    const calls = [];
    const response = await executeItineraryAction({ ...input(kind), fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return Response.json(calls.length === 1 ? catalog(kind) : { result: { status: 'saved' } });
    } });
    assert.equal(response.result.status, 'saved');
    assert.equal(calls.length, 2);
    assert.deepEqual(JSON.parse(calls[1].options.body), {
      capability: `${contracts[kind][0]}_commit`,
      arguments: { action_handle: handle, idempotency_key: 'trip-commit-01', confirmed: true },
    });
  }
});

test('unsafe itinerary inputs and missing scopes are rejected before network access', async () => {
  const fetchImpl = () => { throw new Error('network must not be reached'); };
  for (const changes of [
    { confirmed: false }, { stage: 'prepare', confirmed: true }, { kind: '__proto__' }, { kind: 'purchase' },
    { stage: 'save' }, { session: { scope: 'trips:read' } },
    { arguments: { action_handle: handle, idempotency_key: 'trip-commit-01', collection_id: id } },
    { arguments: { action_handle: handle, idempotency_key: 'trip-commit-01', confirmed: true } },
    { arguments: { action_handle: handle, idempotency_key: 'short' } },
    { arguments: { action_handle: 'not-a-handle', idempotency_key: 'trip-commit-01' } },
  ]) await assert.rejects(executeItineraryAction({ ...input(), ...changes, fetchImpl }));
  await assert.rejects(executeItineraryAction({ ...input('trip-flights'), session: { scope: 'trips:write' }, fetchImpl }), /flights:read/);
  await assert.rejects(executeItineraryAction({ ...input('trip-flights'), session: { scope: 'flights:read' }, fetchImpl }), /trips:write/);
});

test('missing, duplicate or weakened discovery contracts never execute a mutation', async () => {
  for (const mutate of [
    c => c.capabilities.pop(),
    c => c.capabilities.push(c.capabilities[0]),
    c => { c.capabilities[1].annotations.openWorldHint = true; },
    c => { c.capabilities[0].annotations.readOnlyHint = true; },
    c => { c.capabilities[1].annotations.destructiveHint = false; },
    c => { c.capabilities[1].annotations.idempotentHint = false; },
    c => { c.capabilities[0].securitySchemes[0].scopes = ['trips:write']; },
    c => { c.capabilities[0].securitySchemes[0].scopes = ['trips:write', 'trips:write']; },
    c => c.capabilities[0].securitySchemes.push({ type: 'noauth' }),
  ]) {
    const c = catalog('trip-flights'); mutate(c); let calls = 0;
    await assert.rejects(executeItineraryAction({ ...input('trip-flights'), fetchImpl: async () => {
      calls++; return Response.json(c);
    } }), /not enabled/);
    assert.equal(calls, 1);
  }
});

test('previews preserve local dates and structured inputs but never add confirmation', async () => {
  const args = { idempotency_key: 'trip-preview-01', trip: { name: 'Synthetic overnight trip',
    trip_start_date: '2027-03-13', trip_end_date: '2027-03-16' },
    entries: [{ kind: 'note', operation: 'add', data: { title: 'Walking tour', scheduled_date: '2027-03-14', scheduled_time: '19:00' } }] };
  const calls = [];
  await executeItineraryAction({ ...input(), stage: 'prepare', confirmed: false, arguments: args,
    fetchImpl: async (url, options) => { calls.push({ url, options }); return Response.json(calls.length === 1 ? catalog('itinerary') : { result: {} }); } });
  assert.deepEqual(JSON.parse(calls[1].options.body), { capability: 'trips_manage_prepare', arguments: args });
});

test('itinerary scopes remain opt-in and refresh cannot widen the original consent', () => {
  assert.deepEqual(normalizeRequestedScopes([]), [...DEFAULT_SCOPES]);
  assert.deepEqual(ITINERARY_SCOPES, ['trips:write', 'flights:read']);
  assert.deepEqual(normalizeRequestedScopes('flights:read,trips:write'), [...ITINERARY_SCOPES]);
  assert.throws(() => validateTokenResponse({ token_type: 'Bearer', access_token: `pat_${'a'.repeat(43)}`,
    refresh_token: `prt_${'b'.repeat(43)}`, expires_in: 3600, scope: 'trips:write' }, { allowedScopes: DEFAULT_SCOPES }), /not authorized/);
});

test('CLI parser preserves read alias, explicit confirmation and exact collection identity', async () => {
  const requests = []; const outputs = [];
  const deps = { stdout: { write: v => outputs.push(v) }, stderr: { write: () => {} },
    readCredentialImpl: async () => JSON.stringify({ server: DEFAULT_SERVER, scope: 'trips:read trips:write',
      access_token: 'test', refresh_token: 'test', expires_at: Date.now() + 600000 }),
    fetchImpl: async (url, options) => { requests.push({ url, options }); return Response.json(url.endsWith('/capabilities')
      ? { capabilities: [...catalog('itinerary').capabilities, { name: 'trip_itinerary_get', annotations: { readOnlyHint: true } }] }
      : { result: { status: 'saved' } }); } };
  const args = JSON.stringify({ action_handle: handle, idempotency_key: 'trip-commit-01' });
  assert.equal(await runCli(['itinerary', 'commit', '--input', args, '--json'], deps), 2);
  assert.equal(requests.length, 0);
  assert.equal(await runCli(['itinerary', 'commit', '--input', args, '--confirm', '--json'], deps), 0);
  assert.equal(requests.length, 2);
  assert.equal(await runCli(['itinerary', 'read', id, '--json'], deps), 0);
  assert.deepEqual(JSON.parse(requests[3].options.body), { capability: 'trip_itinerary_get', arguments: { collection_id: id } });
  for (const argv of [['itinerary', 'read', id, '--confirm'], ['itinerary', 'read', 'name'], ['itinerary', 'read', id, '--input', '{}']]) {
    assert.equal(await runCli(argv, deps), 2);
    assert.equal(requests.length, 4);
  }
});

test('generic call cannot execute itinerary actions even when they are enabled', async () => {
  let calls = 0;
  await assert.rejects(executeReadCapability({ server: DEFAULT_SERVER, session: {}, capability: 'trips_manage_commit', arguments: {},
    fetchImpl: async () => { calls++; return Response.json(catalog('itinerary')); } }), /read-only/);
  assert.equal(calls, 1);
});

test('itinerary all traverses supported entries with authoritative coverage and bounded partial results', async () => {
  const request = { capability: 'trip_itinerary_get', arguments: { collection_id: id } };
  const execute = async (page) => ({ result: {
    entries: [{ id: page.arguments.cursor ? 'second' : 'first' }],
    total_count: 2, next_cursor: page.arguments.cursor ? null : 'cursor-1',
    section_coverage: { flights: 'permission_required' },
    pagination: { coverage_state: page.arguments.cursor ? 'complete' : 'partial' },
  } });
  const all = await collectReadPages(request, execute);
  assert.deepEqual(all.result.entries.map(row => row.id), ['first', 'second']);
  assert.equal(all.result.pagination.coverage_state, 'complete');
  assert.equal(all.result.section_coverage.flights, 'permission_required');
  const bounded = await collectReadPages(request, execute, { maxPages: 1 });
  assert.equal(bounded.result.pagination.coverage_state, 'partial');
  assert.equal(bounded.result.pagination.partial_reason, 'page_limit');
  assert.equal(bounded.result.next_cursor, 'cursor-1');
});

test('itinerary read all parser returns nonzero for truncated results and refuses traversal flags on writes', async () => {
  let calls = 0; const output = [];
  const deps = { stdout: { write: v => output.push(v) }, stderr: { write: () => {} },
    readCredentialImpl: async () => JSON.stringify({ server: DEFAULT_SERVER, scope: 'trips:read trips:write',
      access_token: 'test', refresh_token: 'test', expires_at: Date.now() + 600000 }),
    fetchImpl: async (url) => { calls++; return Response.json(url.endsWith('/capabilities')
      ? { capabilities: [{ name: 'trip_itinerary_get', annotations: { readOnlyHint: true } }] }
      : { result: { entries: [{ id: 'first' }], next_cursor: 'cursor-1', pagination: { coverage_state: 'partial' } } }); },
  };
  assert.equal(await runCli(['itinerary', 'read', id, '--all', '--max-pages', '1', '--json'], deps), 6);
  assert.equal(calls, 2);
  assert.equal(JSON.parse(output[0]).result.pagination.partial_reason, 'page_limit');
  assert.equal(await runCli(['itinerary', 'prepare', '--all', '--input', '{}'], deps), 2);
  assert.equal(calls, 2);
});
