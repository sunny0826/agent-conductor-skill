#!/usr/bin/env node
// Validator for .agent-conductor/models.json (schema v2).
// Enforces the schema, role-vs-explicit mutual exclusion, secret/path hygiene,
// and catalog freshness rules so configuration docs don't rely on prose alone.
//
// Usage:
//   node check-models-config.mjs <models.json | -> [--today YYYY-MM-DD]
// Exit codes: 0 valid, 1 violations found, 2 bad usage or unreadable file.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const VALID_BUDGETS = new Set(["inherit", "economy", "balanced", "quality"]);
const VALID_SELECTIONS = new Set(["inherit", "role", "explicit"]);
const ROLE_ONLY_KEYS = ["agentRoleId", "agentRoleMachineId"];
const EXPLICIT_KEYS = [
  "machineId",
  "agentConfigId",
  "modelId",
  "reasoningEffort",
  "modeId",
  "fastMode",
  "planMode",
  "configOptionValues",
  "evidence",
];
const DISALLOWED_KEYS = new Set([
  "headers",
  "env",
  "token",
  "tokens",
  "apikey",
  "api_key",
  "secret",
  "secrets",
  "password",
  "authorization",
  "agents",
  "models",
]);
const ALLOWED_TOP_KEYS = new Set([
  "schema_version",
  "budget",
  "catalog_snapshot",
  "roles",
  "host_machine_id",
  "online_machine_ids",
]);
const ALLOWED_ROLE_ENTRY_KEYS = new Set([
  "selection",
  ...ROLE_ONLY_KEYS,
  ...EXPLICIT_KEYS,
]);

const PLACEHOLDER_RE = /<[^<>\s][^<>]*>/;
const SHELL_META_RE = /[\r\n;|&$`<>]/;
const LOCAL_PATH_RE = /(?:^|[\s"'=])(?:\/Users\/|\/home\/|\/private\/|\/var\/|\/tmp\/|[A-Za-z]:\\|~\/)/;
const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{12,}\b/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/i,
  /-----BEGIN [A-Z ]+ PRIVATE KEY-----/,
];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function parseIsoDate(raw) {
  if (!isNonEmptyString(raw) || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) return null;
  return parsed;
}

function checkScalarSafety(value, fieldPath, fail, { allowShellMeta = false } = {}) {
  if (typeof value !== "string") return;
  if (PLACEHOLDER_RE.test(value)) {
    fail(`${fieldPath}: contains template placeholder (${value.match(PLACEHOLDER_RE)[0]})`);
  }
  if (!allowShellMeta && SHELL_META_RE.test(value)) {
    fail(`${fieldPath}: contains newline or shell metacharacter`);
  }
  if (LOCAL_PATH_RE.test(value)) {
    fail(`${fieldPath}: contains local filesystem path`);
  }
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(value)) {
      fail(`${fieldPath}: looks like a secret or credential`);
      break;
    }
  }
}

function scanTreeForSecretsAndDisallowedKeys(node, pathPrefix, fail) {
  if (Array.isArray(node)) {
    node.forEach((item, idx) => scanTreeForSecretsAndDisallowedKeys(item, `${pathPrefix}[${idx}]`, fail));
    return;
  }
  if (isObject(node)) {
    for (const [key, val] of Object.entries(node)) {
      const next = pathPrefix ? `${pathPrefix}.${key}` : key;
      if (DISALLOWED_KEYS.has(key.toLowerCase())) {
        fail(`${next}: disallowed catalog/credential key "${key}"`);
      }
      scanTreeForSecretsAndDisallowedKeys(val, next, fail);
    }
    return;
  }
  if (typeof node === "string") {
    checkScalarSafety(node, pathPrefix || "<root>", fail);
  }
}

export function validateModelsConfig(config, { today = null } = {}) {
  const problems = [];
  const warnings = [];
  const fail = (message) => problems.push(message);
  const warn = (message) => warnings.push(message);

  if (!isObject(config)) {
    fail("models.json root must be a JSON object");
    return { problems, warnings };
  }

  scanTreeForSecretsAndDisallowedKeys(config, "", fail);

  for (const key of Object.keys(config)) {
    if (!ALLOWED_TOP_KEYS.has(key) && !DISALLOWED_KEYS.has(key.toLowerCase())) {
      fail(`unknown top-level key "${key}"`);
    }
  }

  if (config.schema_version === 1) {
    fail("schema_version is 1 (legacy): migrate to schema_version 2 after re-discovering the Lody catalog");
  } else if (config.schema_version !== 2) {
    fail(`schema_version must be 2, got ${JSON.stringify(config.schema_version)}`);
  }

  if (!VALID_BUDGETS.has(config.budget)) {
    fail(`budget must be one of ${[...VALID_BUDGETS].join(", ")}, got ${JSON.stringify(config.budget)}`);
  }

  const snapDate = parseIsoDate(config.catalog_snapshot);
  if (!snapDate) {
    fail(`catalog_snapshot must be a valid YYYY-MM-DD date, got ${JSON.stringify(config.catalog_snapshot)}`);
  } else {
    const refDate = today ? parseIsoDate(today) : new Date(Date.now());
    if (refDate) {
      const refUtc = Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate());
      const ageDays = Math.floor((refUtc - snapDate.getTime()) / 86_400_000);
      if (ageDays > 7) {
        warn(`catalog_snapshot ${config.catalog_snapshot} is ${ageDays} days old (>7 days); re-verify against current Lody catalog`);
      }
    }
  }

  if (!isObject(config.roles) || Object.keys(config.roles).length === 0) {
    fail("roles must be a non-empty object");
    return { problems, warnings };
  }

  if (!isObject(config.roles.coordinator)) {
    fail("roles.coordinator is required and must use selection: \"inherit\"");
  } else if (config.roles.coordinator.selection !== "inherit") {
    fail(`roles.coordinator.selection must be "inherit", got ${JSON.stringify(config.roles.coordinator.selection)}`);
  }

  for (const [roleName, entry] of Object.entries(config.roles)) {
    const label = `roles.${roleName}`;
    if (!isObject(entry)) {
      fail(`${label}: must be an object`);
      continue;
    }
    for (const key of Object.keys(entry)) {
      if (!ALLOWED_ROLE_ENTRY_KEYS.has(key) && !DISALLOWED_KEYS.has(key.toLowerCase())) {
        fail(`${label}: unknown key "${key}"`);
      }
    }
    if (!VALID_SELECTIONS.has(entry.selection)) {
      fail(`${label}.selection must be one of inherit, role, explicit`);
      continue;
    }

    if (entry.selection === "inherit") {
      for (const key of [...ROLE_ONLY_KEYS, ...EXPLICIT_KEYS]) {
        if (entry[key] !== undefined && entry[key] !== null) {
          fail(`${label}: selection "inherit" cannot set "${key}"`);
        }
      }
      continue;
    }

    if (entry.selection === "role") {
      if (!isNonEmptyString(entry.agentRoleId)) {
        fail(`${label}: selection "role" requires non-empty agentRoleId`);
      }
      if (entry.agentRoleMachineId !== undefined && entry.agentRoleMachineId !== null && !isNonEmptyString(entry.agentRoleMachineId)) {
        fail(`${label}.agentRoleMachineId must be a non-empty string or null`);
      }
      for (const key of EXPLICIT_KEYS) {
        if (entry[key] !== undefined && entry[key] !== null) {
          fail(`${label}: selection "role" cannot combine explicit field "${key}"`);
        }
      }
      continue;
    }

    // selection === "explicit"
    for (const key of ROLE_ONLY_KEYS) {
      if (entry[key] !== undefined && entry[key] !== null) {
        fail(`${label}: selection "explicit" cannot set "${key}"`);
      }
    }
    for (const required of ["machineId", "agentConfigId", "modelId"]) {
      if (!isNonEmptyString(entry[required])) {
        fail(`${label}: selection "explicit" requires non-empty ${required}`);
      } else if (entry[required] === "catalog_unknown") {
        fail(`${label}.${required} cannot be "catalog_unknown"`);
      }
    }
    if (entry.evidence !== "lody-catalog") {
      fail(`${label}.evidence must be "lody-catalog" for explicit selections, got ${JSON.stringify(entry.evidence)}`);
    }
    for (const optStr of ["reasoningEffort", "modeId"]) {
      if (entry[optStr] !== undefined && entry[optStr] !== null && !isNonEmptyString(entry[optStr])) {
        fail(`${label}.${optStr} must be a non-empty string or null`);
      }
      if (entry[optStr] === "catalog_unknown") {
        fail(`${label}.${optStr} cannot be "catalog_unknown"`);
      }
    }
    for (const optBool of ["fastMode", "planMode"]) {
      if (entry[optBool] !== undefined && entry[optBool] !== null && typeof entry[optBool] !== "boolean") {
        fail(`${label}.${optBool} must be a boolean or null`);
      }
    }
    if (entry.configOptionValues !== undefined && entry.configOptionValues !== null && !isObject(entry.configOptionValues)) {
      fail(`${label}.configOptionValues must be null or a plain object`);
    }
  }

  return { problems, warnings };
}

function usage(message) {
  if (message) console.error(message);
  console.error("Usage: node check-models-config.mjs <models.json | -> [--today YYYY-MM-DD]");
  process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let file = null;
  let today = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--today") {
      today = args[(i += 1)];
      if (!parseIsoDate(today)) usage("--today requires a valid YYYY-MM-DD date");
    } else if (args[i].startsWith("-") && args[i] !== "-") {
      usage(`Unknown option: ${args[i]}`);
    } else if (!file) {
      file = args[i];
    } else {
      usage(`Unexpected argument: ${args[i]}`);
    }
  }
  if (!file) usage("Missing <models.json | ->");

  let raw;
  try {
    raw = file === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(file, "utf8");
  } catch (error) {
    console.error(`Cannot read models config: ${error.message}`);
    process.exit(2);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    console.error(`Invalid JSON: ${error.message}`);
    process.exit(1);
  }
  const { problems, warnings } = validateModelsConfig(parsed, { today });
  for (const warning of warnings) console.warn(`warn: ${warning}`);
  for (const problem of problems) console.error(problem);
  console.log(`models config: ${problems.length} problems, ${warnings.length} warnings`);
  process.exit(problems.length ? 1 : 0);
}
