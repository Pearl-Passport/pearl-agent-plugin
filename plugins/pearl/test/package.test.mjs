import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  EXPECTED_PUBLIC_REPOSITORY_FILES,
  hasExactHttpUrl,
  matchingAdvertisedScopes,
  validatePackage,
  validatePublicCommitEmails,
  validatePublicFileInventory,
  validatePublicText,
  validAdvertisedScopes
} from "../scripts/validate.mjs";
import { validateRegistryManifest } from "../scripts/validate-registry.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPOSITORY_ROOT = path.resolve(ROOT, "..", "..");
const EXPORTED_REPOSITORY_LAYOUT = existsSync(path.join(REPOSITORY_ROOT, "server.json"));
const PUBLIC_REPOSITORY_ROOT = EXPORTED_REPOSITORY_LAYOUT ? REPOSITORY_ROOT : path.join(ROOT, "public");
const REGISTRY_MANIFEST = path.join(EXPORTED_REPOSITORY_LAYOUT ? REPOSITORY_ROOT : ROOT, "server.json");

test("metadata allows only the exact coordinated contracts, without advertising new host tools", () => {
  const common = ["profile:read", "venues:read", "visits:read", "saves:read", "trips:read", "reservations:read", "friends:read", "visits:write", "saves:write", "trips:write"];
  const addition = ["places", "write"].join(":");
  assert.equal(validAdvertisedScopes(common), true);
  assert.equal(validAdvertisedScopes([...common, addition]), true);
  assert.equal(validAdvertisedScopes([...common, addition, addition]), false);
  assert.equal(validAdvertisedScopes([...common, ["payments", "write"].join(":")]), false);
  assert.equal(validAdvertisedScopes(common.slice(1)), false);
  assert.equal(validAdvertisedScopes(null), false);
  assert.equal(validAdvertisedScopes({}), false);
  const reversed = [...common].reverse();
  assert.equal(matchingAdvertisedScopes(common, reversed), true);
  assert.deepEqual(reversed, [...common].reverse());
  assert.equal(matchingAdvertisedScopes(common, [...common, addition]), false);
  assert.equal(matchingAdvertisedScopes(common, [...common, common[0]]), false);
  assert.equal(matchingAdvertisedScopes(null, null), false);
  assert.deepEqual(validatePublicText("docs/oauth.md", addition), []);
  assert.ok(validatePublicText("docs/oauth.md", ["payments", "write"].join(":")).length > 0);
  assert.deepEqual(validatePublicText("docs/oauth.md", "reservations:write flights:write"), []);
  assert.equal(validAdvertisedScopes([...common, addition, "flights:write", "reservations:write"]), true);
  assert.equal(validAdvertisedScopes([...common, addition, "flights:write"]), false);
  assert.equal(validAdvertisedScopes([...common, addition, "reservations:write"]), false);
});

async function json(relativePath) {
  return JSON.parse(await readFile(path.join(ROOT, relativePath), "utf8"));
}

// Member steps live in setup.md; registration and review detail in host-operators.md.
async function hostGuides() {
  const setup = await readFile(path.join(ROOT, "docs", "setup.md"), "utf8");
  const operators = await readFile(path.join(ROOT, "docs", "host-operators.md"), "utf8");
  return `${setup}\n${operators}`;
}

test("the canonical portable package validates", async () => {
  assert.deepEqual(await validatePackage(), []);
});

test("the skill and capability snapshot never name a stale package version", async () => {
  const pkg = await json("package.json");
  for (const relative of ["skills/pearl-concierge/SKILL.md", "skills/pearl-concierge/references/capabilities.md"]) {
    const contents = await readFile(path.join(ROOT, relative), "utf8");
    const versions = [...contents.matchAll(/\b0\.\d+\.\d+\b/g)].map((match) => match[0]);
    assert.deepEqual(versions.filter((version) => version !== pkg.version), [], `${relative} names an older package version`);
  }
});

test("the skill triggers on action requests and stays short and consistent", async () => {
  const skill = await readFile(path.join(ROOT, "skills/pearl-concierge/SKILL.md"), "utf8");
  const description = skill.match(/^---\nname: pearl-concierge\ndescription: ([^\n]+)\n---/)?.[1] ?? "";
  for (const trigger of [/table availability/, /log or edit a visit/, /save or remove a place/, /create a trip or edit its stops/, /preview/]) {
    assert.match(description, trigger);
  }
  assert(skill.split(/\s+/).length < 1700, "Keep per-tool detail in references/capabilities.md");
  assert.doesNotMatch(skill, /Trip creation is not part of/);
  assert.equal((skill.match(/trips_create_prepare/g) ?? []).length, 1, "Describe the trip-creation flow once");
});

test("the skill covers freshness, hand-off links, venue type, profile honesty and reconnection", async () => {
  const skill = await readFile(path.join(ROOT, "skills/pearl-concierge/SKILL.md"), "utf8");
  assert.match(skill, /`checked_live` is `false`[^\n]*(?:as of|last checked)/);
  assert.match(skill, /`pearl_url`/);
  assert.match(skill, /`booking_url`/);
  assert.match(skill, /`venues_recommend` defaults to restaurants[^\n]*`type`/);
  assert.match(skill, /partial[^\n]*low-confidence[^\n]*small sample/i);
  assert.match(skill, /reconnecting only for a permission offered to that host/i);
  assert.match(skill, /Reconnecting cannot bypass membership, eligibility or a host's reviewed tool set/);
  assert.match(skill, /ChatGPT[^\n]*(?:open|link)[^\n]*Pearl/);
});

test("the member quick start is concise, public-safe, and explains revocation", async () => {
  const guide = await readFile(path.join(ROOT, "docs/quick-start.md"), "utf8");
  assert.deepEqual(validatePublicText("docs/quick-start.md", guide), []);
  assert(guide.split(/\s+/).length < 750, "Keep internal detail out of the member guide");
  assert.match(guide, /Settings → Account → Connected apps/);
  assert.match(guide, /https:\/\/app\.joinpearl\.co\/settings\/connected-apps/);
  assert.match(guide, /wait for your explicit confirmation/);
  assert.match(guide, /Pearl Reserve or above, including Pearl Elite/);
  assert.match(guide, /Reservation watchers, airline changes and visit deletion are also unavailable/);
  assert.match(guide, /does not mean a host has approved or listed Pearl/);
});

test("the member setup page is short, per host, and installs from the updatable GitHub source", async () => {
  const setup = await readFile(path.join(ROOT, "docs", "setup.md"), "utf8");
  assert.deepEqual(validatePublicText("docs/setup.md", setup), []);
  assert(setup.split(/\s+/).length < 1000, "Keep registration and review detail in host-operators.md");
  for (const heading of ["## ChatGPT", "## Codex", "## Claude web and desktop", "## Claude Code", "## Cursor", "## Cursor Grok Bot"]) {
    assert.match(setup, new RegExp(`^${heading}`, "m"));
  }
  assert.match(setup, /\*\*Status:\*\*[^\n]*ChatGPT app/);
  assert.match(setup, /codex plugin marketplace add Pearl-Passport\/pearl-agent-plugin/);
  assert.match(setup, /claude plugin marketplace add Pearl-Passport\/pearl-agent-plugin/);
  assert.match(setup, /codex plugin marketplace upgrade pearl-integrations/);
  assert.match(setup, /claude plugin update pearl@pearl-integrations/);
  assert.match(setup, /codex plugin remove pearl@pearl-integrations/);
  assert.match(setup, /claude plugin uninstall pearl@pearl-integrations/);
  assert.match(setup, /rsync -a --delete [^\n]*\/cursor\/ [^\n]*pearl-cursor\//);
  assert.match(setup, /rm -rf ~\/\.cursor\/plugins\/local\/pearl-cursor/);
  assert.doesNotMatch(setup, /marketplace add \.|test ! -e|--branch v\d/);
  assert.doesNotMatch(setup, /canar|coordinated activation|portal|registering the public client|callback/i);
  assert.match(setup, /reconnect Pearl in your app and approve the new permission/);
});

test("the public README installs from the GitHub source with update and removal steps", async () => {
  const readme = await readFile(path.join(PUBLIC_REPOSITORY_ROOT, "README.md"), "utf8");
  assert.match(readme, /codex plugin marketplace add Pearl-Passport\/pearl-agent-plugin/);
  assert.match(readme, /claude plugin marketplace add Pearl-Passport\/pearl-agent-plugin/);
  assert.match(readme, /rsync -a --delete/);
  assert.match(readme, /[Uu]pdate/);
  assert.match(readme, /[Rr]emove|[Uu]ninstall/);
  assert.doesNotMatch(readme, /marketplace add \.|test ! -e|--branch v\d/);
});

test("listing copy uses the Reserve and Elite membership names without expanding OpenAI capabilities", async () => {
  const codex = await json(".codex-plugin/plugin.json");
  const claude = await json(".claude-plugin/plugin.json");
  const cursor = await json("cursor/.cursor-plugin/plugin.json");
  for (const description of [codex.interface.longDescription, claude.description, cursor.description]) {
    assert.match(description, /Eligible Pearl Reserve and Elite members/);
    assert.match(description, /Pearl Reserve or above, including Pearl Elite/);
    assert.match(description, /connection/i);
  }
  const submission = JSON.parse(await readFile(path.join(REPOSITORY_ROOT, "chatgpt-app-submission.json"), "utf8"));
  const description = submission.app_info.description;
  assert.match(description, /Pearl Reserve and Elite members/);
  assert.match(description, /preview and explicit confirmation/);
  assert.match(description, /those actions are not included in this OpenAI plugin version/);
  assert.match(description, /Availability does not hold or book a table/);
  assert.match(description, /visit photo uploads are not included/);
  assert.equal(Object.keys(submission.tools).length, 18);
  for (const tool of ["saves_change_commit", "trips_create_commit", "trip_stops_update_commit", "visits_photos_upload_complete"]) {
    assert.equal(submission.tools[tool], undefined, `${tool} needs separate OpenAI capability approval`);
  }
});

test("public repository validation rejects inventory drift and private metadata", () => {
  assert.deepEqual(validatePublicFileInventory(EXPECTED_PUBLIC_REPOSITORY_FILES), []);
  assert.match(
    validatePublicFileInventory([...EXPECTED_PUBLIC_REPOSITORY_FILES, "UNEXPECTED_INTERNAL_FILE.md"])[0],
    /Unexpected public distribution files/
  );
  const nonPublicEmail = ["reviewer", "example.com"].join("@");
  const localPath = ["", "Users", "reviewer", "secret.txt"].join("/");
  const internalTicket = ["AGENT", "99"].join("-");
  const privateRepository = ["Pearl-Passport", "pearl-app"].join("/");
  assert.match(validatePublicText("README.md", `Contact ${nonPublicEmail}`)[0], /non-public contact email/);
  assert.match(validatePublicText("README.md", `Path ${localPath}`)[0], /local user path/);
  assert.match(validatePublicText("README.md", `Ticket ${internalTicket}`)[0], /internal ticket identifier/);
  assert.match(validatePublicText("README.md", `Repository ${privateRepository}`)[0], /private source repository/);
  const privateNoreply = ["84434824+adxburgess", "users.noreply.github.com"].join("@");
  assert.deepEqual(validatePublicCommitEmails([privateNoreply, "hello@joinpearl.co"]), []);
  assert.match(validatePublicCommitEmails([nonPublicEmail])[0], /non-public commit email/);
});

test("exact URL validation rejects prefixed, suffixed, and look-alike hosts", () => {
  const callback = "https://claude.ai/api/mcp/auth_callback";
  assert.equal(hasExactHttpUrl(`Callback: \`${callback}\`.`, callback), true);
  assert.equal(hasExactHttpUrl(`https://attacker.example/${callback}`, callback), false);
  assert.equal(hasExactHttpUrl(`${callback}.attacker.example`, callback), false);
  assert.equal(hasExactHttpUrl("https://claude.ai.attacker.example/api/mcp/auth_callback", callback), false);
});

test("visit and reservation guidance separates reviewed actions from provider booking", async () => {
  const guide = await readFile(path.join(ROOT, 'docs/visits-and-reservations.md'), 'utf8');
  for (const tool of ['visits_import_prepare', 'visits_import_commit', 'visits_update_prepare', 'visits_update_commit']) {
    assert(guide.includes(tool), `Missing reviewed visit tool: ${tool}`);
  }
  assert.match(guide, /Runtime `tools\/list` is authoritative/);
  assert.match(guide, /Existing grants need reconnection and\s+consent for new permissions/);
  assert.match(guide, /Unknown clients do\s+not inherit another host's permissions/);
  assert.match(guide, /Book, hold, change or cancel.*Not available/);
  assert.match(guide, /before\/after preview then confirmation/);
  assert.match(guide, /host currently asserts human confirmation/);
  assert.match(guide, /Cards are presentation-only/);
  assert.match(guide, /Save\/trip previews and receipts use structured text/);
});

test('candidate itinerary documentation allowlists exact contracts, not arbitrary dark tools', () => {
  for (const family of ['trips_manage', 'trip_flights_link', 'reservations_link']) {
    for (const stage of ['prepare', 'commit']) {
      const name = `${family}_${stage}`;
      assert.deepEqual(validatePublicText('docs/trips.md', `Release candidate only: ${name}. Check runtime discovery.`), []);
      assert.match(validatePublicText('docs/trips.md', `evil_${name}`).join('; '), /unreleased tool contract/);
      assert.match(validatePublicText('docs/trips.md', `${name}_commit`).join('; '), /unreleased tool contract/);
    }
  }
  assert.match(validatePublicText('docs/trips.md', ['payments', 'charge', 'commit'].join('_')).join('; '), /unreleased tool contract/);
});

test("the three host manifests share one logical MCP endpoint", async () => {
  const codex = await json(".codex-plugin/plugin.json");
  const claude = await json(".claude-plugin/plugin.json");
  const cursor = await json("cursor/.cursor-plugin/plugin.json");
  assert.equal(codex.version, claude.version);
  assert.equal(cursor.version, codex.version);
  assert.equal(codex.mcpServers, "./.mcp.json");
  assert.equal(claude.mcpServers, codex.mcpServers);
  assert.equal(cursor.mcpServers["pearl-cursor"].url, "https://agent.joinpearl.co/mcp");
  assert.equal(claude.repository, "https://github.com/Pearl-Passport/pearl-agent-plugin");
  assert.equal(cursor.repository, claude.repository);
});

test("host marketplaces and submission use their current namespaces and schemas", async () => {
  const codexMarketplace = JSON.parse(await readFile(path.join(REPOSITORY_ROOT, ".agents", "plugins", "marketplace.json"), "utf8"));
  const cursorMarketplace = JSON.parse(await readFile(path.join(REPOSITORY_ROOT, ".cursor-plugin", "marketplace.json"), "utf8"));
  const submission = JSON.parse(await readFile(path.join(REPOSITORY_ROOT, "chatgpt-app-submission.json"), "utf8"));
  assert.equal(codexMarketplace.name, "pearl-integrations");
  assert.equal(cursorMarketplace.name, "pearl-integrations");
  assert.equal(cursorMarketplace.plugins[0].name, "pearl-cursor");
  assert.equal(cursorMarketplace.plugins[0].source, "plugins/pearl/cursor");
  assert.equal(submission.$schema, "https://developers.openai.com/apps-sdk/schemas/chatgpt-app-submission.v1.json");
});

test("Cursor uses collision-resistant plugin and MCP identifiers with a secretless public client", async () => {
  const cursor = await json("cursor/.cursor-plugin/plugin.json");
  const claude = await json(".claude-plugin/plugin.json");
  assert.equal(cursor.name, "pearl-cursor");
  assert.notEqual(cursor.name, claude.name);
  assert.deepEqual(Object.keys(cursor.mcpServers), ["pearl-cursor"]);
  assert.deepEqual(cursor.mcpServers["pearl-cursor"].auth, {
    CLIENT_ID: "pearl-cursor",
    scopes: [
      "venues:read",
      "profile:read",
      "visits:read",
      "saves:read",
      "friends:read",
      "trips:read",
      "reservations:read",
      "visits:write",
      "saves:write",
      "trips:write",
      "places:write",
      "flights:write",
      "reservations:write",
      "collections:write",
      "profile:write",
      "friends:write",
      "member_controls:write",
      "reservation_watches:write",
      "visit_photos:write",
      "flights:read",
      "collections:read",
      "member_controls:read",
      "reservation_watches:read",
      "visit_photos:read"
    ]
  });
  assert.equal(JSON.stringify(cursor).includes("CLIENT_SECRET"), false);
});

test("the shared MCP connector contains no static credentials or tool allowlist", async () => {
  const mcp = await json(".mcp.json");
  assert.deepEqual(mcp, {
    mcpServers: {
      pearl: {
        type: "http",
        url: "https://agent.joinpearl.co/mcp",
        headers: { "X-Pearl-Permissions": "personal" }
      }
    }
  });
});

test("the MCP Registry entry is a remote-only projection of the canonical package", async () => {
  const registry = JSON.parse(await readFile(REGISTRY_MANIFEST, "utf8"));
  const pkg = await json("package.json");
  assert.deepEqual(validateRegistryManifest(registry, { expectedVersion: pkg.version }), []);
  assert.equal(registry.$schema, "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json");
  assert.equal(registry.name, "io.github.Pearl-Passport/pearl-agent-plugin");
  assert.deepEqual(registry.repository, {
    url: "https://github.com/Pearl-Passport/pearl-agent-plugin",
    source: "github",
    id: "1343507179",
    subfolder: "plugins/pearl"
  });
  assert.deepEqual(registry.remotes, [{ type: "streamable-http", url: "https://agent.joinpearl.co/mcp" }]);
  assert.equal("packages" in registry, false);
  assert.equal(JSON.stringify(registry).includes("headers"), false);

  const withHeader = structuredClone(registry);
  withHeader.remotes[0].headers = [{ name: "Authorization", value: "Bearer example" }];
  assert.match(validateRegistryManifest(withHeader, { expectedVersion: pkg.version }).join("; "), /only type and url|credentials/);
  const withWrongRepository = structuredClone(registry);
  withWrongRepository.repository.url = "https://github.com/example/lookalike";
  assert.match(validateRegistryManifest(withWrongRepository, { expectedVersion: pkg.version }).join("; "), /repository must be/);
  const withWrongUrl = structuredClone(registry);
  withWrongUrl.remotes[0].url = "https://agent.joinpearl.co/mcp/other";
  assert.match(validateRegistryManifest(withWrongUrl, { expectedVersion: pkg.version }).join("; "), /registry remote must be/i);
});

test("MCP Registry publishing is OIDC-only, checksum-pinned, and release-gated", async () => {
  const workflow = await readFile(path.join(PUBLIC_REPOSITORY_ROOT, ".github", "workflows", "publish-mcp-registry.yml"), "utf8");
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /release:\n\s+types: \[published\]/);
  assert.match(workflow, /environment: mcp-registry-publish/);
  assert.match(workflow, /id-token: write/);
  assert.match(workflow, /login github-oidc/);
  assert.match(workflow, /MCP_PUBLISHER_VERSION: v1\.8\.1/);
  assert.match(workflow, /a06c9096dcb9727c13555b6be26c7effa707b01f06a4c561ba7a3635443cf2cc/);
  assert.match(workflow, /test "\$\{RELEASE_TAG\}" = "v\$\{version\}"/);
  assert.match(workflow, /test "\$\{GITHUB_REF\}" = "refs\/tags\/\$\{RELEASE_TAG\}"/);
  assert.match(workflow, /refs\/tags\/\$\{RELEASE_TAG\}\^\{commit\}/);
  assert.match(workflow, /merge-base --is-ancestor/);
  assert.doesNotMatch(workflow, /MCP_GITHUB_TOKEN|github_pat_|gh[pousr]_/);
  assert.doesNotMatch(workflow, /uses:\s+[^#\n]+@v\d+/i);
});

test("exported GitHub workflows are valid YAML", () => {
  const workflows = [
    path.join(PUBLIC_REPOSITORY_ROOT, ".github", "workflows", "publish-cli.yml"),
    path.join(PUBLIC_REPOSITORY_ROOT, ".github", "workflows", "publish-mcp-registry.yml"),
    path.join(PUBLIC_REPOSITORY_ROOT, ".github", "workflows", "validate.yml")
  ];
  const parsed = spawnSync(
    "ruby",
    ["-e", "require 'yaml'; ARGV.each { |file| YAML.parse_file(file) }", ...workflows],
    { encoding: "utf8" }
  );
  assert.equal(parsed.status, 0, parsed.stderr || parsed.error?.message || "Ruby YAML parser failed");
});

test("the CLI stays read-only by default with narrow opt-in imports and protected publishing", async () => {
  const cliRoot = path.join(REPOSITORY_ROOT, "cli", "pearl");
  const manifest = JSON.parse(await readFile(path.join(cliRoot, "package.json"), "utf8"));
  const source = await readFile(path.join(cliRoot, "src", "index.mjs"), "utf8");
  const oauth = await readFile(path.join(cliRoot, "src", "oauth.mjs"), "utf8");
  const keychain = await readFile(path.join(cliRoot, "src", "keychain.mjs"), "utf8");
  const workflow = await readFile(path.join(PUBLIC_REPOSITORY_ROOT, ".github", "workflows", "publish-cli.yml"), "utf8");
  assert.equal(manifest.name, "@joinpearl/cli");
  assert.equal(manifest.version, "1.1.0-beta.2");
  assert.equal(manifest.private, undefined);
  assert.equal(manifest.publishConfig.provenance, true);
  assert.match(source, /readOnlyHint !== true/);
  assert.match(source, /api\/v1\/capabilities/);
  const { DEFAULT_SCOPES, IMPORT_SCOPES } = await import(path.join(cliRoot, "src", "oauth.mjs"));
  assert(DEFAULT_SCOPES.every(scope => scope.endsWith(":read")));
  assert.deepEqual(IMPORT_SCOPES, ["flights", "reservations", "visits"].map(name => `${name}:write`));
  assert.match(source, /stage === 'commit' && confirmed !== true/);
  assert.match(source, /complete reviewed import workflow/);
  assert.match(source, /readOnlyHint !== true/);
  assert.match(keychain, /'-U', '-w'/);
  assert.match(workflow, /id-token: write/);
  assert.match(workflow, /environment: pearl-cli-publish/);
  assert.match(workflow, /test "\$\{GITHUB_REF\}" = "refs\/tags\/\$\{\{ github\.event\.release\.tag_name \}\}"/);
  assert.match(workflow, /refs\/tags\/\$\{\{ github\.event\.release\.tag_name \}\}\^\{commit\}/);
  assert.doesNotMatch(workflow, /NODE_AUTH_TOKEN|NPM_TOKEN|npm_[A-Za-z0-9]{20,}/);
});

test("reviewed imports may appear in host setup but unrelated writes cannot", () => {
  const candidate = ["flights", "seat", "update", "prepare"].join("_") + " " + ["flights", "write"].join(":");
  assert.deepEqual(validatePublicText("cli/pearl/src/index.mjs", candidate), []);
  assert.deepEqual(validatePublicText("plugins/pearl/docs/setup.md", candidate), []);
  assert(validatePublicText("cli/pearl/src/index.mjs", ["payments", "write"].join(":")).length > 0);
});

test("the snapshot adds six save/trip tools while the ChatGPT submission retains eighteen", async () => {
  const submission = JSON.parse(await readFile(path.join(REPOSITORY_ROOT, "chatgpt-app-submission.json"), "utf8"));
  const snapshot = await readFile(path.join(ROOT, "skills", "pearl-concierge", "references", "capabilities.md"), "utf8");
  const publicTools = Object.keys(submission.tools);
  assert.equal(submission.test_cases.length, 5, "OpenAI portal requires exactly five positive cases");
  assert.equal(submission.negative_test_cases.length, 3);
  const coveredTools = new Set(submission.test_cases.flatMap((item) => item.tools_triggered.split(",").map((name) => name.trim())));
  assert.deepEqual([...coveredTools].sort(), [...publicTools].sort());
  assert.equal(publicTools.length, 18);
  assert.deepEqual(
    ["venues_new_openings", "places_match", "friends_search", "friends_list"].filter((name) => publicTools.includes(name)),
    ["venues_new_openings", "places_match", "friends_search", "friends_list"]
  );
  assert.equal(publicTools.includes("reservation_get"), true);
  for (const name of publicTools) assert.equal(snapshot.includes(`\`${name}\``), true);
  assert.equal(publicTools.includes("reservations_availability"), true);
  assert.deepEqual(
    [...new Set([...snapshot.matchAll(/\b([A-Za-z0-9]+(?:_[A-Za-z0-9]+)*_(?:prepare|commit))\b/g)].map((match) => match[1]))].sort(),
    ["saves_change_commit", "saves_change_prepare", "trip_stops_update_commit", "trip_stops_update_prepare", "trips_create_commit", "trips_create_prepare", "visits_import_commit", "visits_import_prepare", "visits_update_commit", "visits_update_prepare", ...["flights_import", "flights_seat_update", "reservations_import", "visits_items_add"].flatMap(family => [`${family}_prepare`, `${family}_commit`])].sort()
  );
  assert.deepEqual([...new Set([...snapshot.matchAll(/\b([a-z_-]+:write)\b/g)].map((match) => match[1]))], ["visits:write", "saves:write", "trips:write", "flights:write", "reservations:write"]);
  assert.doesNotMatch(snapshot, /reservations_(?:book|booking|cancel|change|modify)_(?:prepare|commit)/);
});

test("hosted Claude documents the fixed public client and reviewed action scope", async () => {
  const claude = await json(".claude-plugin/plugin.json");
  const setup = await readFile(path.join(ROOT, "docs", "setup.md"), "utf8");
  const oauth = await readFile(path.join(ROOT, "docs", "oauth.md"), "utf8");
  const liveValidator = await readFile(path.join(ROOT, "scripts", "validate-live.mjs"), "utf8");
  const claudeOAuthSection = oauth.match(/## Claude web and desktop Chat[\s\S]*?(?=\n## Claude Code CIMD)/)?.[0] ?? "";
  assert.match(claude.description, /Eligible Pearl Reserve and Elite members/);
  for (const document of [setup, oauth]) {
    assert.match(document, /pearl-claude-hosted/);
    assert.match(document, /OAuth Client Secret[^\n]*(?:Leave|leave)[^\n]*empty/);
  }
  assert.match(claudeOAuthSection, /https:\/\/claude\.ai\/api\/mcp\/auth_callback/);
  for (const scope of ["venues:read", "profile:read", "visits:read", "saves:read", "friends:read", "trips:read", "reservations:read"]) {
    assert.equal(oauth.includes(`\`${scope}\``), true);
  }
  assert.match(claudeOAuthSection, /\bvisits:write\b/);
  assert.doesNotMatch(["visits:write", "saves:write", "trips:write"].reduce((text, scope) => text.replaceAll(scope, ""), claudeOAuthSection), /\b[a-z_-]+:write\b/);
  assert.match(liveValidator, /register\.status === 404/);
});

test("Codex uses only the validated OpenAI-hosted CIMD family", async () => {
  const oauth = await readFile(path.join(ROOT, "docs", "oauth.md"), "utf8");
  const guides = await hostGuides();
  for (const document of [oauth, guides]) {
    assert.match(document, /OpenAI-hosted CIMD/);
    assert.match(document, /chatgpt\.com\/oauth\/codex\//);
    assert.match(document, /loopback/);
  }
  assert.match(oauth, /no credentials, query, or fragment/);
  assert.match(oauth, /Any mismatch fails closed/);
  for (const document of [oauth, guides]) {
    assert.match(document, /https:\/\/chatgpt\.com\/oauth\/codex\/client\.json/);
  }
  const setup = await readFile(path.join(ROOT, "docs", "setup.md"), "utf8");
  assert.match(setup, /codex mcp login pearl/);
  assert.match(setup, /no client ID to paste/);
});

test("Cursor Grok Bot setup is marketplace-gated with exact visit actions and no provider writes", async () => {
  const setup = await readFile(path.join(ROOT, "docs", "setup.md"), "utf8");
  const guides = await hostGuides();
  const oauth = await readFile(path.join(ROOT, "docs", "oauth.md"), "utf8");
  const hostTesting = await readFile(path.join(ROOT, "mcp-apps", "HOST-TESTING.md"), "utf8");
  for (const document of [guides, hostTesting]) {
    assert.match(document, /Grok Bot/);
    assert.match(document, /visits_list/);
    assert.match(document, /reservations_list/);
    assert.match(document, /reservation_get/);
    assert.match(document, /reservations_availability|table availability/);
    assert.match(document, /explicit(?:ly)? confirm|explicit confirmation/);
    assert.match(document, /provider action is unavailable|does \*\*not\*\* hold, book, change, cancel/);
  }
  assert.match(setup, /Grok Bot → Plugins/);
  assert.match(setup, /Waiting for authorization/);
  assert.match(setup, /local folder[\s\S]*does not make Pearl available to a hosted Grok Bot/);
  assert.match(setup, /grok\.com[\s\S]*different host/);
  assert.match(oauth, /direct grok\.com custom connector is not a supported install path/);
  assert.deepEqual(
    [...new Set([...`${guides}\n${oauth}`.matchAll(/\b([a-z_-]+:write)\b/g)].map((match) => match[1]))].sort(),
    ["collections:write", "flights:write", "friends:write", "member_controls:write", "places:write", "profile:write", "reservation_watches:write", "reservations:write", "saves:write", "trips:write", "visit_photos:write", "visits:write"]
  );
  assert.doesNotMatch(`${guides}\n${oauth}`, /reservations_(?:book|booking|cancel|change|modify)_(?:prepare|commit)/);
});

test("Claude Code uses trusted CIMD without a static client override", async () => {
  const setup = await readFile(path.join(ROOT, "docs", "setup.md"), "utf8");
  const guides = await hostGuides();
  const oauth = await readFile(path.join(ROOT, "docs", "oauth.md"), "utf8");
  const releasing = await readFile(path.join(ROOT, "docs", "releasing.md"), "utf8");
  for (const document of [guides, oauth]) {
    assert.match(document, /Claude Code/);
    assert.match(document, /Anthropic-hosted CIMD/);
    assert.match(document, /localhost/);
    assert.match(document, /127\.0\.0\.1/);
    assert.match(document, /ephemeral (?:loopback )?port/);
  }
  assert.match(setup, /claude mcp login plugin:pearl:pearl/);
  assert.match(setup, /claude mcp get plugin:pearl:pearl/);
  assert.doesNotMatch(guides, /YOUR_PUBLIC_CLIENT_ID|--callback-port|--client-secret/);
  assert.match(oauth, /http:\/\/localhost:8080\/callback/);
  assert.match(oauth, /--callback-port 8080/);
  assert.match(oauth, /Pearl has not published this fallback client/);
  assert.match(oauth, /Do not reuse `pearl-claude-hosted`/);
  assert.match(releasing, /Claude Code CIMD/);
  assert.doesNotMatch(releasing, /Claude Code static public-client/i);
});

test("submission challenge validation requires an untracked expected token", async () => {
  const pkg = await json("package.json");
  const liveValidator = await readFile(path.join(ROOT, "scripts", "validate-live.mjs"), "utf8");
  assert.equal(pkg.scripts["validate:submission-live"], "node scripts/validate-live.mjs --require-openai-challenge");
  assert.match(liveValidator, /PEARL_EXPECTED_OPENAI_APPS_CHALLENGE_TOKEN/);
  try {
    const runbook = await readFile(path.join(ROOT, "submission", "README.md"), "utf8");
    assert.match(runbook, /PEARL_EXPECTED_OPENAI_APPS_CHALLENGE_TOKEN/);
    assert.doesNotMatch(runbook, /PEARL_EXPECTED_OPENAI_APPS_CHALLENGE_TOKEN=[A-Za-z0-9_-]{12,}/);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
});

test("release validation safely probes both static host registrations", async () => {
  const pkg = await json("package.json");
  const liveValidator = await readFile(path.join(ROOT, "scripts", "validate-live.mjs"), "utf8");
  const releasing = await readFile(path.join(ROOT, "docs", "releasing.md"), "utf8");
  assert.equal(pkg.scripts["validate:host-clients-live"], "node scripts/validate-live.mjs --require-static-host-clients --require-cross-host-actions");
  assert.match(liveValidator, /pearl-claude-hosted/);
  assert.match(liveValidator, /pearl-cursor/);
  assert.match(liveValidator, /https:\/\/invalid\.example\/mcp/);
  assert.match(liveValidator, /invalid_target/);
  assert.match(liveValidator, /invalid_scope/);
  assert.match(liveValidator, /\[\.\.\.scopes, scope\], "invalid_target"/);
  assert.match(liveValidator, /\[scope\], "invalid_scope"/);
  assert.match(liveValidator, /Handshake probes do not prove granted permissions/);
  assert.match(releasing, /validate:host-clients-live/);
});
