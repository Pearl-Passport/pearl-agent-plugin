#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deleteCredential, readCredential, withCredentialLock, writeCredential } from './keychain.mjs';
import { DEFAULT_SCOPES, login, refresh, revoke } from './oauth.mjs';
import { connectionDiagnostic, discoveryDiagnostic } from './diagnostics.mjs';

export const VERSION = '1.1.0-beta.2';
export const DEFAULT_SERVER = 'https://agent.joinpearl.co';

export const EXIT_CODES = Object.freeze({
  success: 0,
  usage: 2,
  unauthenticated: 3,
  insufficientScope: 4,
  network: 5,
  server: 6,
});

const VALUE_FLAGS = new Set(['input', 'input-file', 'scope', 'server', 'timeout', 'max-pages']);
const BOOLEAN_FLAGS = new Set([
  'all', 'allow-loopback-http', 'authenticated', 'confirm', 'help', 'json', 'no-input', 'no-open', 'version',
]);
const COMMON_FLAGS = new Set(['allow-loopback-http', 'help', 'json', 'no-input', 'server', 'timeout', 'version']);
const COMMAND_FLAGS = new Map([
  ['login', new Set(['no-open', 'scope'])],
  ['doctor', new Set(['authenticated'])],
  ['call', new Set(['input', 'input-file'])],
  ['import', new Set(['input', 'input-file', 'confirm'])],
  ['itinerary', new Set(['input', 'input-file', 'confirm', 'all', 'max-pages'])],
  ['trip-flights', new Set(['input', 'input-file', 'confirm'])],
  ['trip-reservation', new Set(['input', 'input-file', 'confirm'])],
  ['search', new Set(['input', 'input-file'])],
  ['recommend', new Set(['input', 'input-file'])],
  ['new-openings', new Set(['input', 'input-file'])],
  ['match', new Set(['input', 'input-file'])],
  ['visits', new Set(['input', 'input-file', 'all', 'max-pages'])],
  ['favorites', new Set(['input', 'input-file'])],
  ['saves', new Set(['input', 'input-file', 'all', 'max-pages'])],
  ['trips', new Set(['input', 'input-file', 'all', 'max-pages'])],
  ['reservations', new Set(['input', 'input-file', 'all', 'max-pages'])],
  ['friend-search', new Set(['input', 'input-file'])],
]);
const MAX_INPUT_BYTES = 256 * 1024;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export class CliError extends Error {
  constructor(code, message, exitCode = EXIT_CODES.server, options = {}) {
    super(message, { cause: options.cause });
    this.name = 'CliError';
    this.code = code;
    this.exitCode = exitCode;
    this.retryable = options.retryable === true;
    this.userAction = options.userAction;
    this.requestId = options.requestId;
    this.details = options.details;
    this.status = options.status;
  }
}

export function helpText() {
  return `Pearl CLI ${VERSION}

Read your Pearl profile, places, friends, trips, reservations and visits.
Structured imports require separate consent and server rollout approval.

Usage:
  pearl login [--scope SCOPE,...] [--no-open]
  pearl status
  pearl logout
  pearl doctor [--authenticated]
  pearl tools
  pearl call <tool> [--input JSON | --input-file PATH]
  pearl import <flight|flight-seat|reservation|visit-items> prepare --input-file PATH
  pearl import <flight|flight-seat|reservation|visit-items> commit --input-file PATH --confirm
  pearl itinerary read <collection-id> [--all --max-pages 20]
  pearl itinerary <prepare|commit> --input-file PATH [--confirm]
  pearl trip-flights <prepare|commit> --input-file PATH [--confirm]
  pearl trip-reservation <prepare|commit> --input-file PATH [--confirm]
  pearl search <query> [--input JSON]
  pearl recommend [--input JSON]
  pearl new-openings [--input JSON]
  pearl match <JSON-or-file>
  pearl profile [lens]
  pearl visits [--input JSON] [--all --max-pages 20]
  pearl favorites [--input JSON]
  pearl saves [--input JSON] [--all --max-pages 20]
  pearl friend-search <query> [--input JSON]
  pearl friends
  pearl trips [--input JSON] [--all --max-pages 20]
  pearl trip <collection-id-or-name>
  pearl reservations [--input JSON] [--all --max-pages 20]
  pearl reservation <user_reservations|member_reservations> <reservation-id>
  pearl mcp-url

Global options:
  --json                 Machine-readable output and errors
  --server URL           Alternate HTTPS Agent issuer
  --timeout MS           Network timeout from 1000 to 120000 ms
  --no-input             Never prompt (currently all commands are non-interactive)
  --allow-loopback-http  Development only; permits an HTTP loopback server
  --help                 Show help
  --version              Show version

Credentials are stored in macOS Keychain or Linux Secret Service. The CLI
discovers the live tool inventory. Generic call stays read-only. Imports are
limited to the four reviewed workflows above. Itinerary actions need separate
rollout and consent; all commits require a reviewed preview and --confirm.
No command books, purchases, or changes a provider reservation.`;
}

export function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  let positionalOnly = false;
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (positionalOnly) {
      positionals.push(token);
      continue;
    }
    if (token === '--') {
      positionalOnly = true;
      continue;
    }
    if (token === '-h') {
      if (flags.help !== undefined) throw new CliError('duplicate_option', '--help was supplied more than once.', EXIT_CODES.usage);
      flags.help = true;
      continue;
    }
    if (token === '-V') {
      if (flags.version !== undefined) throw new CliError('duplicate_option', '--version was supplied more than once.', EXIT_CODES.usage);
      flags.version = true;
      continue;
    }
    if (!token.startsWith('--')) {
      if (token.startsWith('-')) throw new CliError('unknown_option', `Unknown option: ${token}`, EXIT_CODES.usage);
      positionals.push(token);
      continue;
    }
    const separator = token.indexOf('=');
    const name = token.slice(2, separator === -1 ? undefined : separator);
    const inline = separator === -1 ? undefined : token.slice(separator + 1);
    if (!VALUE_FLAGS.has(name) && !BOOLEAN_FLAGS.has(name)) {
      throw new CliError('unknown_option', `Unknown option: --${name}`, EXIT_CODES.usage);
    }
    if (Object.hasOwn(flags, name)) {
      throw new CliError('duplicate_option', `--${name} was supplied more than once.`, EXIT_CODES.usage);
    }
    if (BOOLEAN_FLAGS.has(name)) {
      if (inline !== undefined) throw new CliError('invalid_option', `--${name} does not take a value.`, EXIT_CODES.usage);
      flags[name] = true;
      continue;
    }
    const value = inline ?? argv[++index];
    if (value === undefined || value.startsWith('--')) {
      throw new CliError('missing_option_value', `--${name} requires a value.`, EXIT_CODES.usage);
    }
    flags[name] = value;
  }
  return { positionals, flags };
}

export function validateCommandFlags(command, flags) {
  if (flags['max-pages'] !== undefined && flags.all !== true) {
    throw new CliError('invalid_option', '--max-pages requires --all.', EXIT_CODES.usage);
  }
  const commandFlags = COMMAND_FLAGS.get(command) ?? new Set();
  for (const name of Object.keys(flags)) {
    if (!COMMON_FLAGS.has(name) && !commandFlags.has(name)) {
      throw new CliError('invalid_option', `--${name} is not valid for pearl ${command}.`, EXIT_CODES.usage);
    }
  }
}

export function normalizeServer(value, { allowLoopbackHttp = false } = {}) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new CliError('invalid_server', '--server must be an absolute URL.', EXIT_CODES.usage);
  }
  if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new CliError('invalid_server', '--server must be an origin without credentials, path, query, or fragment.', EXIT_CODES.usage);
  }
  const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]' || url.hostname === '::1';
  if (url.protocol !== 'https:' && !(allowLoopbackHttp && loopback && url.protocol === 'http:')) {
    throw new CliError('invalid_server', '--server must use HTTPS. HTTP is limited to loopback with --allow-loopback-http.', EXIT_CODES.usage);
  }
  return url.origin;
}

export function parseTimeout(value) {
  if (value === undefined) return 20_000;
  const timeout = Number(value);
  if (!Number.isInteger(timeout) || timeout < 1_000 || timeout > 120_000) {
    throw new CliError('invalid_timeout', '--timeout must be an integer from 1000 to 120000.', EXIT_CODES.usage);
  }
  return timeout;
}

function sanitizeText(value) {
  return String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
}

function assertObject(value, label = 'Input') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new CliError('invalid_input', `${label} must be a JSON object.`, EXIT_CODES.usage);
  }
  return value;
}

export function parseJsonObject(text, label = 'Input') {
  if (Buffer.byteLength(text, 'utf8') > MAX_INPUT_BYTES) {
    throw new CliError('input_too_large', `${label} exceeds 256 KiB.`, EXIT_CODES.usage);
  }
  try {
    return assertObject(JSON.parse(text), label);
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw new CliError('invalid_input', `${label} must contain valid JSON.`, EXIT_CODES.usage);
  }
}

async function readInputFile(path, readFileImpl = readFile) {
  let contents;
  try {
    contents = await readFileImpl(path, 'utf8');
  } catch {
    throw new CliError('input_file_unavailable', `Could not read input file: ${path}`, EXIT_CODES.usage);
  }
  return parseJsonObject(contents, `Input file ${path}`);
}

async function optionalInput(flags, positional, readFileImpl = readFile) {
  const sources = [flags.input !== undefined, flags['input-file'] !== undefined, positional !== undefined].filter(Boolean).length;
  if (sources > 1) throw new CliError('ambiguous_input', 'Use only one JSON input source.', EXIT_CODES.usage);
  if (flags.input !== undefined) return parseJsonObject(flags.input);
  if (flags['input-file'] !== undefined) return readInputFile(flags['input-file'], readFileImpl);
  if (positional !== undefined) {
    if (positional.trim().startsWith('{')) return parseJsonObject(positional);
    return readInputFile(positional, readFileImpl);
  }
  return {};
}

function requirePositionals(positionals, count, usage) {
  if (positionals.length !== count) throw new CliError('usage', usage, EXIT_CODES.usage);
}

export async function aliasRequest(command, positionals, flags, readFileImpl = readFile) {
  if (command === 'search') {
    if (positionals.length > 1) throw new CliError('usage', 'Usage: pearl search <query> [--input JSON]', EXIT_CODES.usage);
    const input = await optionalInput(flags, undefined, readFileImpl);
    const query = positionals[0] ?? input.query;
    if (typeof query !== 'string' || !query.trim()) throw new CliError('usage', 'pearl search requires a query.', EXIT_CODES.usage);
    return { capability: 'venues_search', arguments: { ...input, query } };
  }
  if (command === 'recommend' || command === 'new-openings' || command === 'visits' || command === 'favorites' || command === 'saves') {
    if (positionals.length > 1) throw new CliError('usage', `Usage: pearl ${command} [--input JSON]`, EXIT_CODES.usage);
    const input = await optionalInput(flags, positionals[0], readFileImpl);
    const capability = {
      recommend: 'venues_recommend',
      'new-openings': 'venues_new_openings',
      visits: 'visits_list',
      favorites: 'visits_list',
      saves: 'saves_list',
    }[command];
    return { capability, arguments: command === 'favorites' ? { ...input, sort: 'score' } : input };
  }
  if (command === 'match') {
    if (positionals.length > 1) throw new CliError('usage', 'Usage: pearl match <JSON-or-file>', EXIT_CODES.usage);
    const input = await optionalInput(flags, positionals[0], readFileImpl);
    if (!Array.isArray(input.items) || !input.items.length) throw new CliError('invalid_input', 'pearl match requires a non-empty items array.', EXIT_CODES.usage);
    return { capability: 'places_match', arguments: input };
  }
  if (command === 'profile') {
    if (Object.hasOwn(flags, 'input') || Object.hasOwn(flags, 'input-file')) throw new CliError('invalid_option', 'pearl profile accepts only an optional lens.', EXIT_CODES.usage);
    if (positionals.length > 1) throw new CliError('usage', 'Usage: pearl profile [lens]', EXIT_CODES.usage);
    return { capability: 'profile_get', arguments: positionals[0] ? { lens: positionals[0] } : {} };
  }
  if (command === 'friend-search') {
    if (positionals.length !== 1) throw new CliError('usage', 'Usage: pearl friend-search <query> [--input JSON]', EXIT_CODES.usage);
    const input = await optionalInput(flags, undefined, readFileImpl);
    return { capability: 'friends_search', arguments: { ...input, query: positionals[0] } };
  }
  if (command === 'friends') {
    requirePositionals(positionals, 0, 'Usage: pearl friends');
    return { capability: 'friends_list', arguments: {} };
  }
  if (command === 'trips') {
    requirePositionals(positionals, 0, 'Usage: pearl trips');
    return { capability: 'trips_list', arguments: await optionalInput(flags, undefined, readFileImpl) };
  }
  if (command === 'trip') {
    requirePositionals(positionals, 1, 'Usage: pearl trip <collection-id-or-name>');
    const value = positionals[0];
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    return { capability: 'trip_get', arguments: isUuid ? { collection_id: value } : { collection_name: value } };
  }
  if (command === 'reservations') {
    requirePositionals(positionals, 0, 'Usage: pearl reservations');
    return { capability: 'reservations_list', arguments: await optionalInput(flags, undefined, readFileImpl) };
  }
  if (command === 'reservation') {
    requirePositionals(positionals, 2, 'Usage: pearl reservation <source> <reservation-id>');
    if (!['user_reservations', 'member_reservations'].includes(positionals[0])) {
      throw new CliError('invalid_input', 'Reservation source must be user_reservations or member_reservations.', EXIT_CODES.usage);
    }
    return { capability: 'reservation_get', arguments: { source: positionals[0], reservation_id: positionals[1] } };
  }
  throw new CliError('unknown_command', `Unknown command: ${command}`, EXIT_CODES.usage);
}

function publicError(payload, status) {
  const envelope = payload?.error && typeof payload.error === 'object' ? payload.error : payload;
  const code = sanitizeText(envelope?.code || (typeof payload?.error === 'string' ? payload.error : `http_${status}`));
  const message = sanitizeText(envelope?.message || envelope?.error_description || payload?.message || `Pearl request failed (${status}).`);
  const exitCode = status === 401 ? EXIT_CODES.unauthenticated
    : code === 'insufficient_scope' ? EXIT_CODES.insufficientScope
    : status === 429 || status >= 500 ? EXIT_CODES.server
    : EXIT_CODES.server;
  return new CliError(code, message, exitCode, {
    status,
    retryable: envelope?.retryable === true || status === 429 || status >= 500,
    userAction: sanitizeText(envelope?.user_action) || undefined,
    requestId: sanitizeText(envelope?.request_id || payload?.request_id) || undefined,
    details: envelope?.details,
  });
}

async function readBoundedResponseText(response) {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) {
    throw new CliError('response_too_large', 'Pearl response exceeded the CLI safety limit.', EXIT_CODES.server);
  }
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      await reader.cancel('Pearl response exceeded the CLI safety limit.');
      throw new CliError('response_too_large', 'Pearl response exceeded the CLI safety limit.', EXIT_CODES.server);
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function requestJson(url, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  let response;
  try {
    response = await fetchImpl(url, {
      method: options.method ?? 'GET',
      headers: {
        accept: 'application/json',
        ...(options.session ? { authorization: `Bearer ${options.session.access_token}` } : {}),
        ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
    });
  } catch (error) {
    throw new CliError('network_error', sanitizeText(error?.message || 'Pearl network request failed.'), EXIT_CODES.network, { retryable: true, userAction: 'retry' });
  }
  const text = await readBoundedResponseText(response);
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    throw new CliError('invalid_response', 'Pearl returned a non-JSON response.', EXIT_CODES.server);
  }
  if (!response.ok) throw publicError(payload, response.status);
  return payload;
}

export async function runtimeCapabilities({ server, session, fetchImpl = fetch, timeoutMs = 20_000 }) {
  const payload = await requestJson(`${server}/api/v1/capabilities`, { session, fetchImpl, timeoutMs });
  if (!Array.isArray(payload.capabilities)) throw new CliError('invalid_response', 'Pearl returned an invalid capability catalog.', EXIT_CODES.server);
  return payload;
}

export async function executeReadCapability({ server, session, capability, arguments: args, fetchImpl = fetch, timeoutMs = 20_000 }) {
  const deadline = Date.now() + timeoutMs;
  const catalog = await runtimeCapabilities({ server, session, fetchImpl, timeoutMs });
  const definition = catalog.capabilities.find((item) => item?.name === capability);
  if (!definition) throw new CliError('capability_unavailable', `Pearl did not advertise the requested tool: ${capability}`, EXIT_CODES.server);
  if (definition.annotations?.readOnlyHint !== true) {
    throw new CliError('write_tool_refused', 'Pearl CLI only executes runtime-advertised read-only tools.', EXIT_CODES.usage);
  }
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new CliError('request_timeout', 'Pearl discovery exceeded the request deadline.', EXIT_CODES.network, { retryable: true, userAction: 'retry' });
  return requestJson(`${server}/api/v1/execute`, {
    method: 'POST',
    body: { capability, arguments: assertObject(args, 'Tool input') },
    session,
    fetchImpl,
    timeoutMs: remaining,
  });
}

const IMPORT_FAMILIES = Object.freeze({
  'flight-seat': ['flights_seat_update', 'flights:write'],
  flight: ['flights_import', 'flights:write'],
  reservation: ['reservations_import', 'reservations:write'],
  'visit-items': ['visits_items_add', 'visits:write'],
});

export async function executeStructuredImport({ server, session, kind, stage, arguments: args, confirmed = false, fetchImpl = fetch, timeoutMs = 20_000 }) {
  const family = IMPORT_FAMILIES[kind];
  if (!family || !['prepare', 'commit'].includes(stage)) throw new CliError('invalid_import', 'Choose flight, flight-seat, reservation or visit-items and prepare or commit.', EXIT_CODES.usage);
  if (stage === 'commit' && confirmed !== true) throw new CliError('confirmation_required', 'Review the prepare result, then use --confirm to commit its exact handle.', EXIT_CODES.usage);
  if (stage === 'prepare' && confirmed) throw new CliError('invalid_option', '--confirm is only allowed on commit.', EXIT_CODES.usage);
  assertObject(args, 'Import input');
  if (stage === 'commit' && (Object.keys(args).some(key => !['action_handle','idempotency_key'].includes(key)) ||
    !/^pah_[A-Za-z0-9_-]{40,80}$/.test(args.action_handle))) {
    throw new CliError('invalid_import', 'Commit input must contain only the preview action_handle and a new idempotency_key.', EXIT_CODES.usage);
  }
  if (typeof args.idempotency_key !== 'string' || args.idempotency_key.length < 8 || args.idempotency_key.length > 128) {
    throw new CliError('invalid_import', 'Provide an idempotency_key of 8–128 characters; reuse it only when retrying the same step.', EXIT_CODES.usage);
  }
  if (!String(session.scope ?? '').split(/\s+/).includes(family[1])) throw new CliError('insufficient_scope', `Reconnect with ${family[1]} after this import is enabled for Pearl CLI.`, EXIT_CODES.insufficientScope);
  const deadline = Date.now() + timeoutMs;
  const catalog = await runtimeCapabilities({ server, session, fetchImpl, timeoutMs });
  const pair = ['prepare','commit'].map(step => catalog.capabilities.find(item => item.name === `${family[0]}_${step}`));
  if (pair.some(item => !item || item.annotations?.readOnlyHint !== false || item.annotations?.openWorldHint !== false ||
    item.annotations?.destructiveHint !== false || item.annotations?.idempotentHint !== true ||
    !item.securitySchemes?.some(scheme => scheme.type === 'oauth2' && scheme.scopes?.length === 1 && scheme.scopes[0] === family[1]))) {
    throw new CliError('capability_unavailable', 'Pearl has not enabled the complete reviewed import workflow for this connection.', EXIT_CODES.server);
  }
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new CliError('request_timeout', 'Pearl discovery exceeded the request deadline.', EXIT_CODES.network);
  return requestJson(`${server}/api/v1/execute`, {
    method: 'POST', session, fetchImpl, timeoutMs: remaining,
    body: { capability: `${family[0]}_${stage}`, arguments: { ...args, ...(stage === 'commit' ? { confirmed: true } : {}) } },
  });
}

// Narrow reviewed families only. A CLI update cannot enable a server workflow;
// both stages, their scope contract, and the current grant must agree at runtime.
const ITINERARY_FAMILIES = Object.freeze({
  itinerary: { family: 'trips_manage', scopes: ['trips:write'], destructive: [true, true] },
  'trip-flights': { family: 'trip_flights_link', scopes: ['trips:write', 'flights:read'], destructive: [true, true] },
  'trip-reservation': { family: 'reservations_link', scopes: ['reservations:write'], destructive: [false, true] },
});

export async function executeItineraryAction({ server, session, kind, stage, arguments: args, confirmed = false, fetchImpl = fetch, timeoutMs = 20_000 }) {
  const contract = Object.hasOwn(ITINERARY_FAMILIES, kind) ? ITINERARY_FAMILIES[kind] : null;
  if (!contract || !['prepare', 'commit'].includes(stage)) {
    throw new CliError('invalid_itinerary_action', 'Choose itinerary, trip-flights or trip-reservation and prepare or commit.', EXIT_CODES.usage);
  }
  if (stage === 'commit' && confirmed !== true) {
    throw new CliError('confirmation_required', 'Review the prepare result, then use --confirm to commit its exact handle.', EXIT_CODES.usage);
  }
  if (stage === 'prepare' && confirmed) throw new CliError('invalid_option', '--confirm is only allowed on commit.', EXIT_CODES.usage);
  assertObject(args, 'Itinerary input');
  if (stage === 'commit' && (Object.keys(args).some(key => !['action_handle', 'idempotency_key'].includes(key)) ||
    !/^pah_[A-Za-z0-9_-]{40,80}$/.test(args.action_handle))) {
    throw new CliError('invalid_itinerary_action', 'Commit input must contain only the preview action_handle and a new idempotency_key.', EXIT_CODES.usage);
  }
  if (typeof args.idempotency_key !== 'string' || args.idempotency_key.length < 8 || args.idempotency_key.length > 128) {
    throw new CliError('invalid_itinerary_action', 'Provide an idempotency_key of 8–128 characters; reuse it only when retrying the same step.', EXIT_CODES.usage);
  }
  const granted = new Set(String(session.scope ?? '').split(/\s+/));
  if (contract.scopes.some(scope => !granted.has(scope))) {
    throw new CliError('insufficient_scope', `Reconnect with ${contract.scopes.join(' and ')} after this itinerary workflow is enabled for Pearl CLI.`, EXIT_CODES.insufficientScope);
  }
  const deadline = Date.now() + timeoutMs;
  const catalog = await runtimeCapabilities({ server, session, fetchImpl, timeoutMs });
  const pair = ['prepare', 'commit'].map(step => catalog.capabilities.filter(item => item?.name === `${contract.family}_${step}`));
  if (pair.some((matches, index) => matches.length !== 1 || (() => {
    const item = matches[0];
    return item.annotations?.readOnlyHint !== false || item.annotations?.openWorldHint !== false ||
      item.annotations?.destructiveHint !== contract.destructive[index] || item.annotations?.idempotentHint !== true ||
      !Array.isArray(item.securitySchemes) || item.securitySchemes.length !== 1 ||
      item.securitySchemes[0]?.type !== 'oauth2' || !Array.isArray(item.securitySchemes[0]?.scopes) ||
      item.securitySchemes[0].scopes.length !== contract.scopes.length ||
      new Set(item.securitySchemes[0].scopes).size !== contract.scopes.length ||
      contract.scopes.some(scope => !item.securitySchemes[0].scopes.includes(scope));
  })())) {
    throw new CliError('capability_unavailable', 'Pearl has not enabled the complete reviewed itinerary workflow for this connection.', EXIT_CODES.server);
  }
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new CliError('request_timeout', 'Pearl discovery exceeded the request deadline.', EXIT_CODES.network);
  return requestJson(`${server}/api/v1/execute`, {
    method: 'POST', session, fetchImpl, timeoutMs: remaining,
    body: { capability: `${contract.family}_${stage}`, arguments: { ...args, ...(stage === 'commit' ? { confirmed: true } : {}) } },
  });
}

// Keep pagination in the client; the server remains authoritative for filters,
// ownership and coverage. Never turn a bounded or interrupted scan into "all".
export async function collectReadPages(request, execute, { maxPages = 20, timeoutMs = 20_000, now = Date.now } = {}) {
  const field = { visits_list: 'visits', saves_list: 'saved', trips_list: 'collections', reservations_list: 'reservations', trip_itinerary_get: 'entries' }[request.capability];
  if (!field || !Number.isInteger(maxPages) || maxPages < 1 || maxPages > 100) {
    throw new CliError('invalid_option', '--all supports history lists with --max-pages from 1 to 100.', EXIT_CODES.usage);
  }
  const deadline = now() + timeoutMs;
  const rows = [];
  const cursors = new Set();
  let cursor = request.arguments.cursor ?? null;
  if (cursor) cursors.add(cursor);
  let last;
  let pages = 0;
  let bytes = 0;
  let reason = 'page_limit';
  let recovery;
  while (pages < maxPages) {
    const remaining = deadline - now();
    if (remaining <= 0) { reason = 'deadline'; break; }
    let page;
    try {
      page = await execute({ ...request, arguments: { ...request.arguments, ...(cursor ? { cursor } : {}) } }, remaining);
    } catch (error) {
      if (!last) throw error;
      reason = 'read_failed';
      recovery = error instanceof CliError ? { code: error.code, retryable: error.retryable, user_action: error.userAction } : { code: 'read_failed' };
      break;
    }
    const result = page?.result;
    if (!result || !Array.isArray(result[field]) || !result.pagination ||
      !['complete', 'partial'].includes(result.pagination.coverage_state) ||
      !(result.next_cursor === null || (typeof result.next_cursor === 'string' && result.next_cursor.length > 0))) {
      throw new CliError('invalid_response', 'Pearl returned an invalid history page.', EXIT_CODES.server);
    }
    const pageBytes = Buffer.byteLength(JSON.stringify(page), 'utf8');
    if (bytes + pageBytes > MAX_RESPONSE_BYTES) { reason = 'size_limit'; break; }
    bytes += pageBytes;
    rows.push(...result[field]);
    pages += 1;
    last = page;
    cursor = result.next_cursor;
    if (!cursor) { reason = result.pagination.coverage_state === 'complete' ? null : (result.pagination.partial_reason || 'source_partial'); break; }
    if (cursors.has(cursor)) { reason = 'cursor_loop'; break; }
    cursors.add(cursor);
  }
  if (!last) throw new CliError('history_unavailable', 'No history page completed within the response budget.', EXIT_CODES.server, { retryable: true, userAction: 'retry' });
  return {
    ...last,
    result: {
      ...last.result,
      [field]: rows,
      next_cursor: cursor,
      pagination: {
        ...last.result.pagination,
        coverage_state: reason === null ? 'complete' : 'partial',
        returned_count: rows.length,
        truncated: reason !== null,
        partial_reason: reason,
      },
    },
    traversal: { pages_fetched: pages, started_from_cursor: Boolean(request.arguments.cursor), ...(recovery ? { error: recovery } : {}) },
  };
}

function validateSession(value, server) {
  if (!value || typeof value !== 'object' || value.server !== server
    || typeof value.access_token !== 'string' || typeof value.refresh_token !== 'string'
    || !Number.isFinite(value.expires_at)) {
    throw new CliError('invalid_credentials', 'Stored Pearl credentials are invalid. Run pearl logout, then pearl login.', EXIT_CODES.unauthenticated, { userAction: 'reconnect' });
  }
  return value;
}

function credentialAccount(server) {
  // Compatibility with the original internal CLI credential account key.
  return new URL(server).host;
}

export async function loadSession(server, options = {}) {
  const read = options.readCredentialImpl ?? readCredential;
  const write = options.writeCredentialImpl ?? writeCredential;
  const refreshImpl = options.refreshImpl ?? refresh;
  const lock = options.withCredentialLockImpl ?? withCredentialLock;
  const account = credentialAccount(server);
  const raw = await read(account);
  if (!raw) throw new CliError('not_connected', 'Pearl CLI is not connected. Run pearl login.', EXIT_CODES.unauthenticated, { userAction: 'reconnect' });
  let session;
  try {
    session = validateSession(JSON.parse(raw), server);
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw new CliError('invalid_credentials', 'Stored Pearl credentials are invalid. Run pearl logout, then pearl login.', EXIT_CODES.unauthenticated, { userAction: 'reconnect' });
  }
  if (session.expires_at > Date.now() + 30_000) return session;
  return lock(account, async () => {
    const currentRaw = await read(account);
    if (!currentRaw) throw new CliError('not_connected', 'Pearl CLI is not connected. Run pearl login.', EXIT_CODES.unauthenticated);
    const current = validateSession(JSON.parse(currentRaw), server);
    if (current.expires_at > Date.now() + 30_000) return current;
    let next;
    try {
      next = await refreshImpl(current, { fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs });
    } catch (error) {
      if (error?.code === 'invalid_grant' || error?.status === 401 || error?.status === 403) {
        throw new CliError('refresh_failed', 'Pearl authorization is no longer usable. Check your Pearl access, then reconnect if eligible.', EXIT_CODES.unauthenticated, { userAction: 'reconnect', cause: error });
      }
      throw new CliError('refresh_unavailable', 'Pearl could not refresh this connection. Try again; your stored connection was kept.', EXIT_CODES.network, { retryable: true, userAction: 'retry', cause: error });
    }
    await write(account, JSON.stringify(next));
    return next;
  });
}

async function doctor({ server, authenticated, fetchImpl, timeoutMs, sessionLoader }) {
  const checks = [];
  let stage = 'gateway';
  let exitCode = EXIT_CODES.server;
  try {
    const health = await requestJson(`${server}/health`, { fetchImpl, timeoutMs });
    checks.push({ name: 'gateway', ok: health.ok === true,
      ...(typeof health.version === 'string' && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(health.version) ? { version: health.version } : {}),
      ...(health.ok !== true ? { diagnostic: connectionDiagnostic({ retryable: true }, { authenticated: false }) } : {}),
    });
    if (health.ok !== true) return { report: { ok: false, server, checks }, exitCode };
    stage = 'oauth';
    const oauth = await requestJson(`${server}/.well-known/oauth-authorization-server`, { fetchImpl, timeoutMs });
    const oauthOk = oauth.issuer === server
      && oauth.authorization_endpoint === `${server}/oauth/authorize`
      && oauth.token_endpoint === `${server}/oauth/token`
      && oauth.revocation_endpoint === `${server}/oauth/revoke`
      && Array.isArray(oauth.code_challenge_methods_supported)
      && oauth.code_challenge_methods_supported.includes('S256')
      && Array.isArray(oauth.token_endpoint_auth_methods_supported)
      && oauth.token_endpoint_auth_methods_supported.includes('none')
      && oauth.authorization_response_iss_parameter_supported === true;
    checks.push({
      name: 'oauth',
      ok: oauthOk,
      ...(oauth.issuer === server ? { issuer: server } : {}),
      ...(!oauthOk ? { diagnostic: discoveryDiagnostic() } : {}),
    });
    if (!oauthOk) return { report: { ok: false, server, checks }, exitCode };
    if (authenticated) {
      stage = 'authenticated_catalog';
      const session = await sessionLoader();
      const catalog = await runtimeCapabilities({ server, session, fetchImpl, timeoutMs });
      checks.push({ name: 'authenticated_catalog', ok: true, read_tool_count: catalog.capabilities.filter((item) => item.annotations?.readOnlyHint === true).length });
      const available = new Set(catalog.capabilities.filter((item) => item.annotations?.readOnlyHint === true).map((item) => item.name));
      checks.push({ name: 'workflows', ok: true, mode: 'read_only', available: {
        search: available.has('venues_search'),
        profile: available.has('profile_get'),
        visits: available.has('visits_list'),
        saves: available.has('saves_list'),
        trips: available.has('trips_list') && available.has('trip_get'),
        reservations: available.has('reservations_list') && available.has('reservation_get'),
      }, message: 'These are read workflows. Structured imports use separate prepare/commit commands and require explicit permission plus a reviewed server rollout.' });
    }
    exitCode = EXIT_CODES.success;
  } catch (error) {
    checks.push({ name: stage, ok: false, diagnostic: connectionDiagnostic(error, { authenticated: stage === 'authenticated_catalog' }) });
    exitCode = error instanceof CliError ? error.exitCode : EXIT_CODES.server;
  }
  return { report: { ok: checks.every((check) => check.ok), server, checks }, exitCode };
}

function printOutput(value, json, stdout = process.stdout) {
  if (typeof value === 'string' && !json) stdout.write(`${value}\n`);
  else stdout.write(`${JSON.stringify(value, null, json ? 0 : 2)}\n`);
}

function printError(error, json, stderr = process.stderr) {
  const known = error instanceof CliError
    ? error
    : new CliError('unexpected_error', sanitizeText(error?.message || error), EXIT_CODES.server);
  const envelope = {
    code: known.code,
    message: sanitizeText(known.message),
    retryable: known.retryable,
    ...(known.userAction ? { user_action: known.userAction } : {}),
    ...(known.requestId ? { request_id: known.requestId } : {}),
    ...(known.details !== undefined ? { details: known.details } : {}),
  };
  if (json) stderr.write(`${JSON.stringify({ error: envelope })}\n`);
  else stderr.write(`Pearl error [${envelope.code}]: ${envelope.message}${envelope.request_id ? ` (request ${envelope.request_id})` : ''}\n`);
  return known.exitCode;
}

export async function runCli(argv = process.argv.slice(2), dependencies = {}) {
  let parsed;
  try {
    parsed = parseArgs(argv);
    const command = parsed.positionals.shift();
    if (parsed.flags.version || command === 'version') {
      printOutput(VERSION, parsed.flags.json, dependencies.stdout);
      return EXIT_CODES.success;
    }
    if (parsed.flags.help || !command || command === 'help') {
      printOutput(helpText(), false, dependencies.stdout);
      return EXIT_CODES.success;
    }
    validateCommandFlags(command, parsed.flags);
    const server = normalizeServer(parsed.flags.server || process.env.PEARL_AGENT_URL || DEFAULT_SERVER, {
      allowLoopbackHttp: parsed.flags['allow-loopback-http'] === true,
    });
    const timeoutMs = parseTimeout(parsed.flags.timeout);
    const fetchImpl = dependencies.fetchImpl ?? fetch;
    const readCredentialImpl = dependencies.readCredentialImpl ?? readCredential;
    const writeCredentialImpl = dependencies.writeCredentialImpl ?? writeCredential;
    const deleteCredentialImpl = dependencies.deleteCredentialImpl ?? deleteCredential;
    const load = () => loadSession(server, {
      readCredentialImpl,
      writeCredentialImpl,
      withCredentialLockImpl: dependencies.withCredentialLockImpl,
      refreshImpl: dependencies.refreshImpl,
      fetchImpl,
      timeoutMs,
    });
    let result;

    if (command === 'login') {
      requirePositionals(parsed.positionals, 0, 'Usage: pearl login [--scope SCOPE,...] [--no-open]');
      const session = await (dependencies.loginImpl ?? login)({
        server,
        scopes: parsed.flags.scope ? parsed.flags.scope.split(',') : DEFAULT_SCOPES,
        noOpen: parsed.flags['no-open'] === true,
        fetchImpl,
        timeoutMs,
      });
      await writeCredentialImpl(credentialAccount(server), JSON.stringify(session));
      result = { connected: true, server, scopes: String(session.scope || '').split(/\s+/).filter(Boolean), expires_at: new Date(session.expires_at).toISOString() };
    } else if (command === 'status') {
      requirePositionals(parsed.positionals, 0, 'Usage: pearl status');
      const raw = await readCredentialImpl(credentialAccount(server));
      if (!raw) result = { connected: false, server };
      else {
        let session;
        try { session = validateSession(JSON.parse(raw), server); }
        catch { throw new CliError('invalid_credentials', 'Stored Pearl credentials are invalid. Run pearl logout, then pearl login.', EXIT_CODES.unauthenticated); }
        result = { connected: true, server, scopes: String(session.scope || '').split(/\s+/).filter(Boolean), expires_at: new Date(session.expires_at).toISOString() };
      }
    } else if (command === 'logout') {
      requirePositionals(parsed.positionals, 0, 'Usage: pearl logout');
      const raw = await readCredentialImpl(credentialAccount(server));
      let remoteRevoked = false;
      let warning;
      if (raw) {
        try {
          await (dependencies.revokeImpl ?? revoke)(validateSession(JSON.parse(raw), server), { fetchImpl, timeoutMs });
          remoteRevoked = true;
        } catch {
          warning = 'Local credentials were removed, but remote revocation could not be confirmed.';
        } finally {
          await deleteCredentialImpl(credentialAccount(server));
        }
      }
      result = { connected: false, remote_revoked: remoteRevoked, ...(warning ? { warning } : {}) };
    } else if (command === 'doctor') {
      requirePositionals(parsed.positionals, 0, 'Usage: pearl doctor [--authenticated]');
      const diagnosis = await doctor({ server, authenticated: parsed.flags.authenticated === true, fetchImpl, timeoutMs, sessionLoader: load });
      printOutput(diagnosis.report, parsed.flags.json === true, dependencies.stdout);
      return diagnosis.exitCode;
    } else if (command === 'mcp-url') {
      requirePositionals(parsed.positionals, 0, 'Usage: pearl mcp-url');
      result = `${server}/mcp`;
    } else if (command === 'tools') {
      requirePositionals(parsed.positionals, 0, 'Usage: pearl tools');
      result = await runtimeCapabilities({ server, session: await load(), fetchImpl, timeoutMs });
    } else if (command === 'import') {
      requirePositionals(parsed.positionals, 2, 'Usage: pearl import <flight|flight-seat|reservation|visit-items> <prepare|commit> --input-file PATH [--confirm]');
      result = await executeStructuredImport({ server, session: await load(), kind: parsed.positionals[0], stage: parsed.positionals[1],
        arguments: await optionalInput(parsed.flags, undefined, dependencies.readFileImpl), confirmed: parsed.flags.confirm === true, fetchImpl, timeoutMs });
    } else if (command === 'itinerary' && parsed.positionals[0] === 'read') {
      requirePositionals(parsed.positionals, 2, 'Usage: pearl itinerary read <collection-id>');
      if (parsed.flags.confirm || parsed.flags.input !== undefined || parsed.flags['input-file'] !== undefined) {
        throw new CliError('invalid_option', 'Itinerary read accepts a collection ID, not confirmation or write input.', EXIT_CODES.usage);
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parsed.positionals[1])) {
        throw new CliError('invalid_input', 'Use the exact owned collection ID from pearl trips.', EXIT_CODES.usage);
      }
      const request = { capability: 'trip_itinerary_get', arguments: { collection_id: parsed.positionals[1] } };
      const execute = async (pageRequest, remaining = timeoutMs) => executeReadCapability({ server, session: await load(),
        ...pageRequest, fetchImpl, timeoutMs: remaining });
      result = parsed.flags.all
        ? await collectReadPages(request, execute, { timeoutMs, maxPages: parsed.flags['max-pages'] === undefined ? 20 : Number(parsed.flags['max-pages']) })
        : await execute(request);
    } else if (Object.hasOwn(ITINERARY_FAMILIES, command)) {
      if (parsed.flags.all || parsed.flags['max-pages'] !== undefined) {
        throw new CliError('invalid_option', '--all and --max-pages are only allowed on itinerary read.', EXIT_CODES.usage);
      }
      requirePositionals(parsed.positionals, 1, `Usage: pearl ${command} <prepare|commit> --input-file PATH [--confirm]`);
      result = await executeItineraryAction({ server, session: await load(), kind: command, stage: parsed.positionals[0],
        arguments: await optionalInput(parsed.flags, undefined, dependencies.readFileImpl), confirmed: parsed.flags.confirm === true, fetchImpl, timeoutMs });
    } else {
      let request;
      if (command === 'call') {
        if (parsed.positionals.length < 1 || parsed.positionals.length > 2) {
          throw new CliError('usage', 'Usage: pearl call <tool> [--input JSON | --input-file PATH]', EXIT_CODES.usage);
        }
        const [capability, positionalInput] = parsed.positionals;
        request = { capability, arguments: await optionalInput(parsed.flags, positionalInput, dependencies.readFileImpl) };
      } else {
        request = await aliasRequest(command, parsed.positionals, parsed.flags, dependencies.readFileImpl);
      }
      const execute = async (pageRequest, remaining = timeoutMs) => executeReadCapability({ server, session: await load(), ...pageRequest, fetchImpl, timeoutMs: remaining });
      result = parsed.flags.all
        ? await collectReadPages(request, execute, { timeoutMs, maxPages: parsed.flags['max-pages'] === undefined ? 20 : Number(parsed.flags['max-pages']) })
        : await execute(request);
    }

    printOutput(result, parsed.flags.json === true, dependencies.stdout);
    return (parsed.flags.all && result.result.pagination.coverage_state !== 'complete')
      ? EXIT_CODES.server : EXIT_CODES.success;
  } catch (error) {
    return printError(error, parsed?.flags?.json === true, dependencies.stderr);
  }
}

const invokedPath = process.argv[1]
  ? (() => {
    try { return realpathSync(process.argv[1]); } catch { return process.argv[1]; }
  })()
  : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = await runCli();
}
