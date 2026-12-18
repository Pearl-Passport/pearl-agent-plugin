#!/usr/bin/env node

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstat, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED_VERSION = "0.16.0";
const EXPECTED_MCP_URL = "https://agent.joinpearl.co/mcp";
const EXPECTED_REGISTRY_SCHEMA = "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json";
const EXPECTED_REGISTRY_NAME = "io.github.Pearl-Passport/pearl-agent-plugin";
const EXPECTED_PUBLIC_REPOSITORY = "https://github.com/Pearl-Passport/pearl-agent-plugin";
const EXPECTED_PUBLIC_REPOSITORY_ID = "1343507179";
const PUBLIC_CONTACT_EMAIL = "hello@joinpearl.co";
const CLAUDE_HOSTED_CLIENT_ID = "pearl-claude-hosted";
const CLAUDE_HOSTED_CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const CURSOR_CLIENT_ID = "pearl-cursor";
const CURSOR_HOSTED_CALLBACK = "https://www.cursor.com/agents/mcp/oauth/callback";
const CURSOR_LOOPBACK_CALLBACK = "http://localhost:8787/callback";
const PUBLIC_READ_SCOPES = [
  "venues:read",
  "profile:read",
  "visits:read",
  "saves:read",
  "friends:read",
  "trips:read",
  "reservations:read"
];
const REVIEWED_WRITE_SCOPES = ["visits:write", "saves:write", "trips:write"];
const PLACE_REQUEST_SCOPE = ["places", "write"].join(":");
const PERSONAL_READ_SCOPES = ["flights:read", "collections:read", "member_controls:read", "reservation_watches:read", "visit_photos:read"];
const PERSONAL_WRITE_SCOPES = ["collections:write", "profile:write", "friends:write", "member_controls:write", "reservation_watches:write", "visit_photos:write"];
const IMPORT_WRITE_SCOPES = ["flights:write", "reservations:write"];

export function validAdvertisedScopes(scopes) {
  if (!Array.isArray(scopes) || scopes.some(scope => typeof scope !== "string")) return false;
  const actual = JSON.stringify([...scopes].sort());
  const common = [...PUBLIC_READ_SCOPES, ...REVIEWED_WRITE_SCOPES];
  return actual === JSON.stringify(common.sort())
    || actual === JSON.stringify([...common, PLACE_REQUEST_SCOPE].sort())
    || actual === JSON.stringify([...common, PLACE_REQUEST_SCOPE, ...IMPORT_WRITE_SCOPES].sort())
    || actual === JSON.stringify([...CURSOR_SCOPES].sort());
}

export function matchingAdvertisedScopes(left, right) {
  return validAdvertisedScopes(left) && validAdvertisedScopes(right)
    && JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}
const PUBLIC_WRITE_SCOPES = [...REVIEWED_WRITE_SCOPES, PLACE_REQUEST_SCOPE, ...IMPORT_WRITE_SCOPES, ...PERSONAL_WRITE_SCOPES];
const CURSOR_SCOPES = [...PUBLIC_READ_SCOPES, ...PUBLIC_WRITE_SCOPES, ...PERSONAL_READ_SCOPES];
const VISIT_ACTION_TOOLS = [
  "visits_import_commit",
  "visits_import_prepare",
  "visits_update_commit",
  "visits_update_prepare"
];
const REVIEWED_ACTION_TOOLS = [
  ...VISIT_ACTION_TOOLS,
  "saves_change_prepare", "saves_change_commit",
  "trips_create_prepare", "trips_create_commit",
  "trip_stops_update_prepare", "trip_stops_update_commit",
  ...["flights_import", "flights_seat_update", "reservations_import", "visits_items_add"]
    .flatMap(family => [`${family}_prepare`, `${family}_commit`])
].sort();
// Public candidate documentation may name these exact contracts. This is not
// runtime eligibility or a release claim; no arbitrary dark tools are allowed.
const ITINERARY_CANDIDATE_TOOLS = [
  'trip_controls_get', 'trip_controls_prepare', 'trip_controls_commit',
  'trips_manage_prepare', 'trips_manage_commit',
  'trip_flights_link_prepare', 'trip_flights_link_commit',
  'reservations_link_prepare', 'reservations_link_commit',
];
const PUBLIC_READ_TOOLS = [
  "venues_search",
  "venues_recommend",
  "venues_new_openings",
  "places_match",
  "profile_get",
  "visits_list",
  "saves_list",
  "friends_search",
  "friends_list",
  "trips_list",
  "trip_get",
  "reservations_list",
  "reservation_get"
];
const PUBLIC_SUBMISSION_TOOLS = [
  ...PUBLIC_READ_TOOLS,
  "reservations_availability",
  "visits_import_prepare",
  "visits_import_commit",
  "visits_update_prepare",
  "visits_update_commit"
];
const EXPECTED_ASSETS = new Map([
  ["assets/icon.png", "77069494537eb1148d68a2c312f66579db895d4d3dacaaa1cdc89706606e0a07"],
  ["assets/logo.png", "d44a653a7e18653c737a966335c28fc58314fb5e4514179a3733a5264e4f565f"],
  ["cursor/assets/logo.png", "d44a653a7e18653c737a966335c28fc58314fb5e4514179a3733a5264e4f565f"]
]);
const FORBIDDEN_PNG_CHUNKS = new Set(["eXIf", "iTXt", "tEXt", "zTXt", "tIME"]);
export const EXPECTED_PUBLIC_REPOSITORY_FILES = [
  ".agents/plugins/marketplace.json",
  ".claude-plugin/marketplace.json",
  ".cursor-plugin/marketplace.json",
  ".github/workflows/validate.yml",
  ".github/workflows/publish-cli.yml",
  ".github/workflows/publish-mcp-registry.yml",
  ".gitignore",
  "LICENSE",
  "README.md",
  "SECURITY.md",
  "SOURCE.md",
  "TRADEMARKS.md",
  "chatgpt-app-submission.json",
  "cli/pearl/LICENSE",
  "cli/pearl/README.md",
  "cli/pearl/package-lock.json",
  "cli/pearl/package.json",
  "cli/pearl/scripts/validate-package.mjs",
  "cli/pearl/src/diagnostics.mjs",
  "cli/pearl/src/index.mjs",
  "cli/pearl/src/keychain.mjs",
  "cli/pearl/src/oauth.mjs",
  "cli/pearl/test/cli.test.mjs",
  "cli/pearl/test/doctor.test.mjs",
  "cli/pearl/test/import.test.mjs",
  "cli/pearl/test/itinerary.test.mjs",
  "plugins/pearl/.claude-plugin/plugin.json",
  "plugins/pearl/.codex-plugin/plugin.json",
  "plugins/pearl/.mcp.json",
  "plugins/pearl/README.md",
  "plugins/pearl/assets/README.md",
  "plugins/pearl/assets/icon.png",
  "plugins/pearl/assets/logo.png",
  "plugins/pearl/cursor/.cursor-plugin/plugin.json",
  "plugins/pearl/cursor/assets/logo.png",
  "plugins/pearl/cursor/skills/pearl-concierge/SKILL.md",
  "plugins/pearl/cursor/skills/pearl-concierge/agents/openai.yaml",
  "plugins/pearl/cursor/skills/pearl-concierge/references/capabilities.md",
  "plugins/pearl/cursor/skills/pearl-concierge/references/trip-assembly.md",
  "plugins/pearl/docs/oauth.md",
  "plugins/pearl/docs/host-operators.md",
  "plugins/pearl/docs/quick-start.md",
  "plugins/pearl/docs/releasing.md",
  "plugins/pearl/docs/setup.md",
  "plugins/pearl/docs/submission.md",
  "plugins/pearl/docs/trips.md",
  "plugins/pearl/docs/visits-and-reservations.md",
  "plugins/pearl/mcp-apps/README.md",
  "plugins/pearl/mcp-apps/HOST-TESTING.md",
  "plugins/pearl/mcp-apps/TOKENS.md",
  "plugins/pearl/mcp-apps/package.json",
  "plugins/pearl/mcp-apps/scripts/build.mjs",
  "plugins/pearl/mcp-apps/scripts/render-fixture.mjs",
  "plugins/pearl/mcp-apps/scripts/validate.mjs",
  "plugins/pearl/mcp-apps/src/app.mjs",
  "plugins/pearl/mcp-apps/src/artifact.generated.mjs",
  "plugins/pearl/mcp-apps/src/brand-mark-56.png",
  "plugins/pearl/mcp-apps/src/integration.mjs",
  "plugins/pearl/mcp-apps/src/model.mjs",
  "plugins/pearl/mcp-apps/src/styles.css",
  "plugins/pearl/mcp-apps/test/fixtures/availability.json",
  "plugins/pearl/mcp-apps/test/fixtures/flights.json",
  "plugins/pearl/mcp-apps/test/fixtures/journeys.json",
  "plugins/pearl/mcp-apps/test/fixtures/places-match.json",
  "plugins/pearl/mcp-apps/test/fixtures/profile.json",
  "plugins/pearl/mcp-apps/test/fixtures/reservation.json",
  "plugins/pearl/mcp-apps/test/fixtures/save-plan.json",
  "plugins/pearl/mcp-apps/test/fixtures/saves.json",
  "plugins/pearl/mcp-apps/test/fixtures/states-denied.json",
  "plugins/pearl/mcp-apps/test/fixtures/states-empty.json",
  "plugins/pearl/mcp-apps/test/fixtures/states-expired.json",
  "plugins/pearl/mcp-apps/test/fixtures/states-partial.json",
  "plugins/pearl/mcp-apps/test/fixtures/trip-plan.json",
  "plugins/pearl/mcp-apps/test/fixtures/venue-detail.json",
  "plugins/pearl/mcp-apps/test/fixtures/venues.json",
  "plugins/pearl/mcp-apps/test/fixtures/venues-live.json",
  "plugins/pearl/mcp-apps/test/fixtures/visit-update.json",
  "plugins/pearl/mcp-apps/test/fixtures/visits.json",
  "plugins/pearl/mcp-apps/test/integration.test.mjs",
  "plugins/pearl/mcp-apps/test/model.test.mjs",
  "plugins/pearl/package.json",
  "plugins/pearl/scripts/validate-registry.mjs",
  "plugins/pearl/scripts/validate-live.mjs",
  "plugins/pearl/scripts/validate.mjs",
  "plugins/pearl/skills/pearl-concierge/SKILL.md",
  "plugins/pearl/skills/pearl-concierge/agents/openai.yaml",
  "plugins/pearl/skills/pearl-concierge/references/capabilities.md",
  "plugins/pearl/skills/pearl-concierge/references/trip-assembly.md",
  "plugins/pearl/test/package.test.mjs",
  "server.json"
].sort();
const PUBLIC_PACKAGE_PATHS = [
  ".codex-plugin",
  ".claude-plugin",
  ".mcp.json",
  "README.md",
  "docs",
  "mcp-apps",
  "package.json",
  "server.json",
  "scripts/validate-registry.mjs",
  "scripts/validate-live.mjs",
  "scripts/validate.mjs",
  "assets",
  "cursor",
  "skills",
  "test/package.test.mjs"
];
const SECRET_PATTERNS = [
  ["AWS access key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["Google API key", /\bAIza[A-Za-z0-9_-]{35}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{20,}\b/],
  ["OpenAI API key", /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/],
  ["Slack token", /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ["Stripe key", /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}\b/],
  ["Supabase key", /\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{16,}\b/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/],
  ["Bearer token", /Bearer\s+[A-Za-z0-9._~-]{16,}/i],
  ["personal token", /\b(?:pat|prt)_[A-Za-z0-9_-]{12,}\b/],
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["assigned secret", /\b(?:client_?secret|access_?token|refresh_?token|api_?key|password)\b\s*[:=]\s*["'][^"'${}\s][^"']{7,}["']/i]
];
const PRIVATE_METADATA_PATTERNS = [
  ["local user path", /\/(?:Users|home)\/[A-Za-z0-9._-]+(?:\/|\\)/],
  ["Windows user path", /[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\/],
  ["local temporary path", /\/(?:private\/tmp|var\/folders)\//],
  ["Codex worktree path", /\.codex\/worktrees\//],
  ["Codex system-skill path", /~\/\.codex\/skills\/\.system\//],
  ["internal ticket identifier", /\bAGENT-\d+\b/],
  ["private Notion task link", /app\.notion\.(?:com|so)\/p\/[a-f0-9]{24,}/i],
  ["private source repository", new RegExp(["Pearl-Passport", "pearl-app"].join("/"), "i")],
  ["backend source path", new RegExp(["supabase", "functions"].join("/"), "i")],
  ["private storage vendor detail", new RegExp(`\\b${["Bun", "ny"].join("")}\\b`, "i")],
  ["legacy brand metadata", new RegExp(["En", "Primeur", "Club"].join(" "), "i")],
  ["design-tool identifier", new RegExp(`\\b(?:${[
    ["DAG7", "shwG0Ec"].join(""),
    ["UAG1", "uE8lP_o"].join(""),
    ["BAG1", "uOepooI"].join("")
  ].join("|")})\\b`)],
  ["unreleased tool contract", /\b[A-Za-z0-9]+(?:_[A-Za-z0-9]+)*_(?:prepare|commit)\b/],
  ["unreleased photo contract", /\bvisits?_photos?\b/i],
  ["unreleased OAuth scope", new RegExp(`\\b(?:${["collections", "read"].join(":")}|[a-z_-]+:write)\\b`)],
  ["private commit provenance", new RegExp(["private", "source", "commit"].join(" "), "i")]
];

async function findRepositoryRoot(start) {
  let current = start;
  while (true) {
    try {
      await stat(path.join(current, ".agents", "plugins", "marketplace.json"));
      await stat(path.join(current, ".claude-plugin", "marketplace.json"));
      await stat(path.join(current, ".cursor-plugin", "marketplace.json"));
      await stat(path.join(current, "plugins", "pearl"));
      return current;
    } catch {
      const parent = path.dirname(current);
      if (parent === current) throw new Error(`Could not locate repository root above ${start}`);
      current = parent;
    }
  }
}

const REPOSITORY_ROOT = await findRepositoryRoot(PLUGIN_ROOT);

function check(condition, message, errors) {
  if (!condition) errors.push(message);
}

async function readJsonFrom(root, relativePath) {
  return JSON.parse(await readFile(path.join(root, relativePath), "utf8"));
}

async function readPublicWorkflow(name = "validate.yml") {
  const candidates = [
    path.join(PLUGIN_ROOT, "public/.github/workflows", name),
    path.join(REPOSITORY_ROOT, ".github/workflows", name)
  ];
  for (const candidate of candidates) {
    try {
      return await readFile(candidate, "utf8");
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  throw new Error(`Could not locate the public ${name} workflow`);
}

async function readRegistryManifest() {
  for (const candidate of [path.join(PLUGIN_ROOT, "server.json"), path.join(REPOSITORY_ROOT, "server.json")]) {
    try {
      return JSON.parse(await readFile(candidate, "utf8"));
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  throw new Error("Could not locate server.json");
}

async function filesUnder(target) {
  const metadata = await lstat(target);
  if (metadata.isSymbolicLink()) throw new Error(`Distribution path must not be a symlink: ${target}`);
  if (!metadata.isDirectory()) return [target];
  const nested = [];
  for (const entry of (await readdir(target)).sort()) nested.push(...await filesUnder(path.join(target, entry)));
  return nested;
}

async function repositoryFilesUnder(root) {
  const nested = [];
  for (const entry of (await readdir(root)).sort()) {
    if (entry === ".git") continue;
    nested.push(...await filesUnder(path.join(root, entry)));
  }
  return nested;
}

function portableRelative(root, file) {
  return path.relative(root, file).split(path.sep).join("/");
}

export function validatePublicFileInventory(relativeFiles) {
  const actual = [...new Set(relativeFiles.map((relative) => relative.split(path.sep).join("/")))].sort();
  const missing = EXPECTED_PUBLIC_REPOSITORY_FILES.filter((relative) => !actual.includes(relative));
  const unexpected = actual.filter((relative) => !EXPECTED_PUBLIC_REPOSITORY_FILES.includes(relative));
  const errors = [];
  if (missing.length) errors.push(`Missing public distribution files: ${missing.join(", ")}`);
  if (unexpected.length) errors.push(`Unexpected public distribution files: ${unexpected.join(", ")}`);
  return errors;
}

export function isPublicTextFile(relative) {
  return /\.(?:css|json|md|mjs|ya?ml|txt)$/.test(relative) || [".gitignore", "LICENSE"].includes(path.basename(relative));
}

export function validatePublicText(relative, contents) {
  const errors = [];
  // Distribution contracts are reviewed names, not runtime activation gates.
  const allowedTools = [...REVIEWED_ACTION_TOOLS, ...ITINERARY_CANDIDATE_TOOLS];
  const allowedScopes = CURSOR_SCOPES;
  const emails = [...contents.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((match) => match[0].toLowerCase());
  check(emails.every((email) => email === PUBLIC_CONTACT_EMAIL), `${relative} contains a non-public contact email`, errors);
  for (const [kind, pattern] of SECRET_PATTERNS) check(!pattern.test(contents), `${relative} appears to contain a ${kind}`, errors);
  for (const [kind, pattern] of PRIVATE_METADATA_PATTERNS) {
    const reviewedContents = kind === "unreleased tool contract"
      ? allowedTools.reduce((text, name) => text.replace(new RegExp(`\\b${name}\\b`, 'g'), ""), contents)
      : kind === "unreleased OAuth scope" || kind === "unreleased photo contract"
        ? allowedScopes.reduce((text, scope) => text.replaceAll(scope, ""), contents)
        : contents;
    check(!pattern.test(reviewedContents), `${relative} contains a ${kind}`, errors);
  }
  return errors;
}

export function validatePublicCommitEmails(emails) {
  const githubNoreply = ["noreply", "github.com"].join("@");
  return [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))]
    .filter((email) => email !== PUBLIC_CONTACT_EMAIL && email !== githubNoreply && !/@users\.noreply\.github\.com$/.test(email))
    .map((email) => `Public Git history contains a non-public commit email: ${email}`);
}

const HTTP_URL_PATTERN = /https?:\/\/[^\s`<>()\[\]"']+/g;

export function hasExactHttpUrl(contents, expectedUrl) {
  let expected;
  try {
    expected = new URL(expectedUrl);
  } catch {
    return false;
  }

  return [...contents.matchAll(HTTP_URL_PATTERN)].some(([matched]) => {
    const candidate = matched.replace(/[.,;:!?]+$/, "");
    try {
      return candidate === expectedUrl && new URL(candidate).href === expected.href;
    } catch {
      return false;
    }
  });
}

function secretishJsonKey(value) {
  if (Array.isArray(value)) return value.some(secretishJsonKey);
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, child]) =>
    /^(client_?secret|access_?token|refresh_?token|authorization|private_?key)$/i.test(key) || secretishJsonKey(child));
}

function pngInfo(buffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!buffer.subarray(0, 8).equals(signature)) throw new Error("Invalid PNG signature");
  let offset = 8;
  let width;
  let height;
  let sawEnd = false;
  const chunkTypes = [];
  while (offset < buffer.length) {
    if (offset + 12 > buffer.length) throw new Error("Truncated PNG chunk");
    const length = buffer.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > buffer.length) throw new Error("Invalid PNG chunk length");
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    chunkTypes.push(type);
    if (type === "IHDR") {
      width = buffer.readUInt32BE(offset + 8);
      height = buffer.readUInt32BE(offset + 12);
    }
    offset = end;
    if (type === "IEND") {
      sawEnd = true;
      break;
    }
  }
  if (!sawEnd || offset !== buffer.length) throw new Error("Invalid PNG structure");
  return { width, height, chunkTypes };
}

async function validateMarkdownLinks(file, relativeRoot, errors) {
  const contents = await readFile(file, "utf8");
  for (const match of contents.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
    let destination = match[1].trim();
    if (destination.startsWith("<") && destination.endsWith(">")) destination = destination.slice(1, -1);
    destination = destination.split(/\s+["']/)[0];
    if (/^(?:[a-z]+:|#)/i.test(destination)) continue;
    const decoded = decodeURIComponent(destination.split("#")[0].split("?")[0]);
    if (!decoded) continue;
    const resolved = path.resolve(path.dirname(file), decoded);
    try {
      await stat(resolved);
    } catch {
      errors.push(`Broken Markdown link: ${portableRelative(relativeRoot, file)} -> ${destination}`);
    }
  }
}

export async function validatePackage() {
  const errors = [];
  const codex = await readJsonFrom(PLUGIN_ROOT, ".codex-plugin/plugin.json");
  const claude = await readJsonFrom(PLUGIN_ROOT, ".claude-plugin/plugin.json");
  const cursor = await readJsonFrom(PLUGIN_ROOT, "cursor/.cursor-plugin/plugin.json");
  const mcp = await readJsonFrom(PLUGIN_ROOT, ".mcp.json");
  const pkg = await readJsonFrom(PLUGIN_ROOT, "package.json");
  const codexMarket = await readJsonFrom(REPOSITORY_ROOT, ".agents/plugins/marketplace.json");
  const claudeMarket = await readJsonFrom(REPOSITORY_ROOT, ".claude-plugin/marketplace.json");
  const cursorMarket = await readJsonFrom(REPOSITORY_ROOT, ".cursor-plugin/marketplace.json");
  const submission = await readJsonFrom(REPOSITORY_ROOT, "chatgpt-app-submission.json");
  const registry = await readRegistryManifest();

  const versions = [codex.version, claude.version, cursor.version, claudeMarket.plugins?.[0]?.version, cursorMarket.plugins?.[0]?.version, pkg.version, registry.version];
  check(versions.every((version) => version === EXPECTED_VERSION), `All public versions must be ${EXPECTED_VERSION}: ${versions.join(", ")}`, errors);
  check(pkg.engines?.node === ">=22", "Validation must require a supported Node.js release", errors);
  check(codex.name === "pearl" && claude.name === "pearl", "Codex and Claude plugin manifests must be named pearl", errors);
  check(cursor.name === "pearl-cursor", "Cursor must use the collision-resistant pearl-cursor plugin identifier", errors);
  check([codex, claude, cursor].every((manifest) => manifest.author?.email === PUBLIC_CONTACT_EMAIL), `All host manifests must use ${PUBLIC_CONTACT_EMAIL}`, errors);
  check(codex.mcpServers === "./.mcp.json" && claude.mcpServers === "./.mcp.json", "Codex and Claude must share ./.mcp.json", errors);
  check(!Object.hasOwn(codex, "skills") && claude.skills === "./skills/" && cursor.skills === "./skills/", "Codex must use root skill discovery while Claude and Cursor reference their packaged skill trees", errors);
  check([codex.license, claude.license, cursor.license].every((license) => license === "MIT"), "All host manifests must use the reviewed software license", errors);

  check(Object.keys(mcp.mcpServers ?? {}).join(",") === "pearl", "The shared MCP config must define exactly one server", errors);
  check(mcp.mcpServers?.pearl?.type === "http" && mcp.mcpServers?.pearl?.url === EXPECTED_MCP_URL, "The shared MCP config must use Pearl's production HTTP endpoint", errors);
  check(Object.keys(mcp.mcpServers?.pearl ?? {}).sort().join(",") === "headers,type,url" && JSON.stringify(mcp.mcpServers.pearl.headers) === JSON.stringify({"X-Pearl-Permissions":"personal"}), "Allow only the public permission discovery hint", errors);
  check(Object.keys(cursor.mcpServers ?? {}).join(",") === "pearl-cursor", "Cursor must define exactly one collision-resistant MCP server", errors);
  const cursorServer = cursor.mcpServers?.["pearl-cursor"];
  check(cursorServer?.url === EXPECTED_MCP_URL, "Cursor must use the same production MCP endpoint", errors);
  check(cursorServer?.auth?.CLIENT_ID === CURSOR_CLIENT_ID, `Cursor must use public client ${CURSOR_CLIENT_ID}`, errors);
  check(JSON.stringify(cursorServer?.auth?.scopes) === JSON.stringify(CURSOR_SCOPES), "Cursor must request the seven reads plus the reviewed write scopes", errors);
  check(!Object.hasOwn(cursorServer?.auth ?? {}, "CLIENT_SECRET"), "Cursor must not contain CLIENT_SECRET", errors);
  check(![mcp, codex, claude, cursor].some(secretishJsonKey), "Tracked host manifests must not contain credential fields", errors);
  check(registry.$schema === EXPECTED_REGISTRY_SCHEMA, "MCP Registry metadata must use the reviewed 2025-12-11 schema", errors);
  check(registry.name === EXPECTED_REGISTRY_NAME, `MCP Registry metadata must use ${EXPECTED_REGISTRY_NAME}`, errors);
  check(registry.repository?.url === EXPECTED_PUBLIC_REPOSITORY && registry.repository?.source === "github" && registry.repository?.id === EXPECTED_PUBLIC_REPOSITORY_ID,
    "MCP Registry metadata must identify the stable public Pearl repository", errors);
  check(registry.repository?.subfolder === "plugins/pearl", "MCP Registry metadata must point to the canonical package subfolder", errors);
  check(Array.isArray(registry.remotes) && registry.remotes.length === 1, "MCP Registry metadata must define exactly one remote", errors);
  check(registry.remotes?.[0]?.type === "streamable-http" && registry.remotes?.[0]?.url === EXPECTED_MCP_URL,
    "MCP Registry metadata must use Pearl's one Streamable HTTP endpoint", errors);
  check(Object.keys(registry.remotes?.[0] ?? {}).sort().join(",") === "type,url", "MCP Registry remote must not contain headers or variables", errors);
  check(!Object.hasOwn(registry, "packages") && !secretishJsonKey(registry), "MCP Registry metadata must not contain packages or credentials", errors);

  const codexEntry = codexMarket.plugins?.find((entry) => entry.name === "pearl");
  const claudeEntry = claudeMarket.plugins?.find((entry) => entry.name === "pearl");
  const cursorEntry = cursorMarket.plugins?.find((entry) => entry.name === "pearl-cursor");
  check(codexMarket.name === "pearl-integrations" && codexEntry?.source?.path === "./plugins/pearl", "Codex marketplace must target the canonical package", errors);
  check(claudeEntry?.source === "./plugins/pearl", "Claude marketplace must target the canonical package", errors);
  check(cursorMarket.name === "pearl-integrations" && cursorEntry?.source === "plugins/pearl/cursor", "Cursor marketplace must target its isolated source subtree with the host-specific identifier", errors);
  check(cursorEntry?.name === cursor.name, "Cursor marketplace and plugin identifiers must match", errors);
  check(cursorMarket.owner?.email === PUBLIC_CONTACT_EMAIL && cursorEntry?.author?.email === PUBLIC_CONTACT_EMAIL, `Cursor marketplace contacts must use ${PUBLIC_CONTACT_EMAIL}`, errors);
  check([claudeEntry, codex, claude].every((entry) => !/(?:guarded|gated|write|cleanup|photo)/i.test(entry?.description ?? "")), "Public host descriptions must not advertise unreleased or internal workflows", errors);
  for (const description of [codex.interface?.longDescription, claude.description, cursor.description]) {
    check(typeof description === "string" && description.includes("Eligible Pearl Reserve and Elite members") && description.includes("Pearl Reserve or above, including Pearl Elite"), "Host metadata must name Reserve eligibility and preserve supported-connection limits", errors);
  }

  const skill = await readFile(path.join(PLUGIN_ROOT, "skills/pearl-concierge/SKILL.md"), "utf8");
  const capabilitySnapshot = await readFile(path.join(PLUGIN_ROOT, "skills/pearl-concierge/references/capabilities.md"), "utf8");
  const openaiYaml = await readFile(path.join(PLUGIN_ROOT, "skills/pearl-concierge/agents/openai.yaml"), "utf8");
  const canonicalSkillFiles = await filesUnder(path.join(PLUGIN_ROOT, "skills/pearl-concierge"));
  const cursorSkillFiles = await filesUnder(path.join(PLUGIN_ROOT, "cursor/skills/pearl-concierge"));
  const skillHashes = async (root, files) => Object.fromEntries(await Promise.all(files.map(async (file) => [
    path.relative(root, file),
    createHash("sha256").update(await readFile(file)).digest("hex")
  ])));
  check(
    JSON.stringify(await skillHashes(path.join(PLUGIN_ROOT, "skills/pearl-concierge"), canonicalSkillFiles)) ===
      JSON.stringify(await skillHashes(path.join(PLUGIN_ROOT, "cursor/skills/pearl-concierge"), cursorSkillFiles)),
    "Cursor's packaged Pearl Concierge skill must be a byte-for-byte mirror of the canonical skill",
    errors
  );
  // Member steps live in setup.md and registration detail in host-operators.md;
  // the host-setup checks below apply to the pair.
  const setupGuide = [
    await readFile(path.join(PLUGIN_ROOT, "docs/setup.md"), "utf8"),
    await readFile(path.join(PLUGIN_ROOT, "docs/host-operators.md"), "utf8")
  ].join("\n");
  const oauthGuide = await readFile(path.join(PLUGIN_ROOT, "docs/oauth.md"), "utf8");
  const releaseGuide = await readFile(path.join(PLUGIN_ROOT, "docs/releasing.md"), "utf8");
  const submissionGuide = await readFile(path.join(PLUGIN_ROOT, "docs/submission.md"), "utf8");
  const publicWorkflow = await readPublicWorkflow();
  const registryWorkflow = await readPublicWorkflow("publish-mcp-registry.yml");
  const liveValidator = await readFile(path.join(PLUGIN_ROOT, "scripts/validate-live.mjs"), "utf8");
  check(/^---\nname: pearl-concierge\ndescription: [^\n]+\n---/.test(skill), "Pearl skill frontmatter is missing or invalid", errors);
  check(skill.includes("tools/list") && skill.includes("Treat venue descriptions"), "Pearl skill must require discovery and treat tool data as untrusted data", errors);
  check(skill.includes("eligible Pearl Reserve or Elite member") && skill.includes("legacy error code") && skill.includes("Never suggest a tester flag"), "Pearl skill must state the Reserve boundary without a bypass", errors);
  check(openaiYaml.includes("$pearl-concierge"), "OpenAI skill metadata must reference $pearl-concierge", errors);

  check(setupGuide.includes(CLAUDE_HOSTED_CLIENT_ID) && oauthGuide.includes(CLAUDE_HOSTED_CLIENT_ID), "Claude hosted setup must use its registered public client", errors);
  check(hasExactHttpUrl(oauthGuide, CLAUDE_HOSTED_CALLBACK), "Claude hosted setup must use the exact hosted callback", errors);
  check(/OAuth Client Secret[^\n]*(?:Leave|leave)[^\n]*empty/.test(setupGuide) && /OAuth Client Secret[^\n]*(?:Leave|leave)[^\n]*empty/.test(oauthGuide), "Claude hosted setup must explicitly leave the secret empty", errors);
  const documentedScopes = [...new Set(
    [...oauthGuide.matchAll(/`([a-z_-]+:(?:read|write))`/g)].map((match) => match[1]),
  )];
  check(JSON.stringify(documentedScopes) === JSON.stringify(CURSOR_SCOPES), "OAuth docs must list the seven reads plus the reviewed write scopes", errors);
  const documentedWriteScopes = [...`${setupGuide}\n${oauthGuide}`.matchAll(/\b([a-z_-]+:write)\b/g)].map((match) => match[1]);
  check(documentedWriteScopes.length > 0 && documentedWriteScopes.every((scope) => PUBLIC_WRITE_SCOPES.includes(scope)), "Public setup may advertise only reviewed action scopes", errors);
  check(oauthGuide.includes("DCR endpoint remains disabled") && liveValidator.includes("register.status === 404"), "Documentation and live validation must keep DCR disabled", errors);
  check([setupGuide, oauthGuide].every((guide) => guide.includes("Anthropic-hosted CIMD") && guide.includes("localhost") && guide.includes("127.0.0.1") && /ephemeral (?:loopback )?port/.test(guide)), "Claude Code must document its CIMD loopback boundary", errors);
  check(setupGuide.includes("claude mcp login plugin:pearl:pearl") && setupGuide.includes("claude mcp get plugin:pearl:pearl") && !/--client-id|--client-secret|--callback-port/.test(setupGuide), "Claude Code must use its plugin-namespaced CIMD server without static overrides", errors);
  check(hasExactHttpUrl(oauthGuide, "http://localhost:8080/callback") && oauthGuide.includes("--callback-port 8080") && oauthGuide.includes("Pearl has not published this fallback client"), "Claude Code static fallback must use a fixed registered loopback port and remain clearly unavailable", errors);
  check(oauthGuide.includes("Do not reuse `pearl-claude-hosted`") && oauthGuide.includes("do not pass `--client-secret`"), "Claude Code static fallback must not reuse the hosted client or require a secret", errors);
  check(releaseGuide.includes("Claude Code CIMD"), "Release checks must cover Claude Code CIMD", errors);
  check([setupGuide, oauthGuide].every((guide) => guide.includes(CURSOR_CLIENT_ID) && hasExactHttpUrl(guide, CURSOR_HOSTED_CALLBACK) && hasExactHttpUrl(guide, CURSOR_LOOPBACK_CALLBACK)), "Cursor docs must include its public client and both callbacks", errors);
  check(hasExactHttpUrl(submissionGuide, "https://cursor.com/marketplace/publish") && hasExactHttpUrl(submissionGuide, "https://platform.claude.com/plugins/submit"), "Submission docs must link to the current host forms", errors);
  check(submissionGuide.includes("Claude Connectors Directory") && submissionGuide.includes("separate review"), "Submission docs must distinguish Claude plugin and connector review", errors);
  check(submissionGuide.includes("public GitHub repository") && submissionGuide.includes("does not make Pearl an official or approved integration"), "Submission docs must require public source without claiming approval", errors);
  check(/node-version:\s*24\b/.test(publicWorkflow), "Public CI must run on the current Node.js LTS", errors);
  check(/permissions:\s*\n\s*contents:\s*read/.test(publicWorkflow) && publicWorkflow.includes("persist-credentials: false"), "Public CI must use read-only permissions without persisting credentials", errors);
  check(!/uses:\s+[^#\n]+@v\d+/i.test(publicWorkflow), "Public CI actions must be pinned by commit SHA", errors);
  check(publicWorkflow.includes("fetch-depth: 0"), "Public CI must fetch complete history for credential scanning", errors);
  check(publicWorkflow.includes("gitleaks_8.30.1_linux_x64.tar.gz") && publicWorkflow.includes("551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb"), "Public CI must use the reviewed Gitleaks binary and checksum", errors);
  check(registryWorkflow.includes("workflow_dispatch:") && registryWorkflow.includes("release:") && registryWorkflow.includes("types: [published]"),
    "MCP Registry publishing must require a manual or published-release trigger", errors);
  check(registryWorkflow.includes("environment: mcp-registry-publish") && registryWorkflow.includes("id-token: write"),
    "MCP Registry publishing must use a protected OIDC environment", errors);
  check(registryWorkflow.includes("login github-oidc") && !/MCP_GITHUB_TOKEN|github_pat_|gh[pousr]_/.test(registryWorkflow),
    "MCP Registry publishing must use secretless GitHub OIDC and no PAT", errors);
  check(!/uses:\s+[^#\n]+@v\d+/i.test(registryWorkflow) && registryWorkflow.includes("persist-credentials: false"),
    "MCP Registry workflow actions must be pinned and checkout credentials disabled", errors);
  check(registryWorkflow.includes("MCP_PUBLISHER_VERSION: v1.8.1") && registryWorkflow.includes("a06c9096dcb9727c13555b6be26c7effa707b01f06a4c561ba7a3635443cf2cc"),
    "MCP Registry workflow must use the checksum-pinned reviewed publisher", errors);
  check(registryWorkflow.includes("test \"${RELEASE_TAG}\" = \"v${version}\"") && registryWorkflow.includes("merge-base --is-ancestor"),
    "MCP Registry workflow must enforce tag/version consistency and main ancestry", errors);
  check(registryWorkflow.includes("mcp-publisher\" validate server.json") && registryWorkflow.includes("mcp-publisher\" publish server.json"),
    "MCP Registry workflow must validate the exact manifest before publishing it", errors);
  check(registryWorkflow.includes("registry.modelcontextprotocol.io/v0.1/servers/") && registryWorkflow.includes("JSON.stringify(server?.remotes)"),
    "MCP Registry workflow must verify the exact published name, version, and remote", errors);

  const publicToolNames = Object.keys(submission.tools ?? {});
  check(submission.$schema === "https://developers.openai.com/apps-sdk/schemas/chatgpt-app-submission.v1.json", "OpenAI submission schema is incorrect", errors);
  check(JSON.stringify(publicToolNames) === JSON.stringify(PUBLIC_SUBMISSION_TOOLS), `Public submission must contain the exact 18 reviewed tools: ${publicToolNames.join(", ")}`, errors);
  check(publicToolNames.every((name) => capabilitySnapshot.includes(`\`${name}\``)), "The capability snapshot must describe every submitted tool", errors);
  check(PUBLIC_READ_TOOLS.every((name) => submission.tools?.[name]?.annotations?.readOnlyHint === true && submission.tools?.[name]?.annotations?.destructiveHint === false), "The 13 common reads must remain read-only and non-destructive", errors);
  check(submission.tools?.reservations_availability?.annotations?.readOnlyHint === true && submission.tools?.reservations_availability?.annotations?.destructiveHint === false, "Reservation availability must remain read-only and non-destructive", errors);
  check(VISIT_ACTION_TOOLS.every((name) => submission.tools?.[name]?.annotations?.readOnlyHint === false), "Every submitted visit action must be annotated as a write", errors);
  check(submission.tools?.visits_update_commit?.annotations?.destructiveHint === true, "Visit update commit must be annotated destructive", errors);
  check(["visits_import_prepare", "visits_import_commit", "visits_update_prepare"].every((name) => submission.tools?.[name]?.annotations?.destructiveHint === false), "Preview tools and visit import commit must remain non-destructive", errors);
  const documentedActionTools = [...new Set(
    [...`${skill}\n${capabilitySnapshot}\n${setupGuide}\n${oauthGuide}`.matchAll(/\b([A-Za-z0-9]+(?:_[A-Za-z0-9]+)*_(?:prepare|commit))\b/g)]
      .map((match) => match[1]),
  )].sort();
  check(JSON.stringify(documentedActionTools) === JSON.stringify(REVIEWED_ACTION_TOOLS), "Public docs must expose exactly the reviewed action tools", errors);
  const publicWriteScopes = [...new Set(
    [...`${skill}\n${capabilitySnapshot}\n${setupGuide}\n${oauthGuide}`.matchAll(/\b([a-z_-]+:write)\b/g)]
      .map((match) => match[1]),
  )];
  check(JSON.stringify([...publicWriteScopes].sort()) === JSON.stringify([...PUBLIC_WRITE_SCOPES].sort()), "Public docs must expose only the reviewed action scopes", errors);

  for (const [relative, expectedHash] of EXPECTED_ASSETS) {
    const contents = await readFile(path.join(PLUGIN_ROOT, relative));
    const info = pngInfo(contents);
    const expectedSize = relative.endsWith("icon.png") ? 256 : 500;
    check(info.width === expectedSize && info.height === expectedSize, `${relative} must be ${expectedSize}x${expectedSize}`, errors);
    check(!info.chunkTypes.some((type) => FORBIDDEN_PNG_CHUNKS.has(type)), `${relative} must not contain metadata chunks`, errors);
    check(createHash("sha256").update(contents).digest("hex") === expectedHash, `${relative} does not match the reviewed Pearl artwork`, errors);
  }

  let publicFiles = [];
  let publicRelativeRoot = PLUGIN_ROOT;
  try {
    await stat(path.join(REPOSITORY_ROOT, "SOURCE.md"));
    publicFiles = await repositoryFilesUnder(REPOSITORY_ROOT);
    publicRelativeRoot = REPOSITORY_ROOT;
    errors.push(...validatePublicFileInventory(publicFiles.map((file) => portableRelative(REPOSITORY_ROOT, file))));
    try {
      const gitEmails = execFileSync("git", [
        "log",
        "--format=%ae%n%ce",
        "--branches",
        "--remotes=origin",
        "--tags"
      ], {
        cwd: REPOSITORY_ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"]
      }).split("\n");
      errors.push(...validatePublicCommitEmails(gitEmails));
    } catch {
      // A generated export may not be a Git checkout; CI and release clones are.
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    for (const relative of PUBLIC_PACKAGE_PATHS) publicFiles.push(...await filesUnder(path.join(PLUGIN_ROOT, relative)));
  }
  for (const file of publicFiles) {
    const relative = portableRelative(publicRelativeRoot, file);
    const mode = (await stat(file)).mode;
    check((mode & 0o111) === 0, `Distribution file must not be executable: ${relative}`, errors);
    if (/\.md$/.test(file)) await validateMarkdownLinks(file, publicRelativeRoot, errors);
    if (!isPublicTextFile(relative)) continue;
    const contents = await readFile(file, "utf8");
    errors.push(...validatePublicText(relative, contents));
  }

  check(path.relative(REPOSITORY_ROOT, PLUGIN_ROOT) === path.join("plugins", "pearl"), "plugins/pearl must remain the canonical package root", errors);
  const bundleRoots = ["src", "ios", "android"];
  const configFiles = ["vite.config.ts", "capacitor.config.ts", "vercel.json"];
  const bundleCandidates = [];
  for (const root of bundleRoots) {
    try {
      bundleCandidates.push(...await filesUnder(path.join(REPOSITORY_ROOT, root)));
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  for (const name of configFiles) {
    try {
      const target = path.join(REPOSITORY_ROOT, name);
      if ((await stat(target)).isFile()) bundleCandidates.push(target);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  for (const file of bundleCandidates.filter((candidate) => /\.(?:[cm]?[jt]sx?|json|swift|kt|gradle|xml)$/.test(candidate))) {
    const contents = await readFile(file, "utf8");
    check(!/plugins[\\/]pearl/.test(contents) && !/["'`]server\.json["'`]/.test(contents),
      `Application bundle imports distribution artifacts: ${path.relative(REPOSITORY_ROOT, file)}`, errors);
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = await validatePackage();
  if (errors.length) {
    for (const error of errors) console.error(`ERROR: ${error}`);
    process.exitCode = 1;
  } else {
    console.log("Pearl Codex/Claude/Cursor package validation passed.");
  }
}
