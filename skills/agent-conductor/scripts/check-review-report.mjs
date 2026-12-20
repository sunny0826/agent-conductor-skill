#!/usr/bin/env node
// Mechanical validator for Review Contract v1 (`review.v1`) markdown reports.
// Usage: node <本技能目录>/scripts/check-review-report.mjs <report.md | ->
// Exit codes: 0 pass, 1 contract violation, 2 bad usage or read error.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const REQUIRED_YAML_KEYS = [
  "schema",
  "verdict",
  "round",
  "head_sha",
  "base_sha",
  "blocking",
  "non_blocking",
  "probes_dir",
  "clean_worktree",
];

const VALID_VERDICTS = new Set(["APPROVE", "REQUEST_CHANGES"]);
const VALID_ROUNDS = new Set(["R1", "R2", "R3"]);
const BLOCKING_ID_STRICT = /^R[1-3]-B\d+$/;
const NON_BLOCKING_ID_STRICT = /^R[1-3]-N\d+$/;
const BLOCKING_HEADING_RE = /^(#{2,6})\s+(?:\*{1,2})?\[?`?(R\d+-B\d+)`?\]?(?:\*{1,2})?(?=$|[\s:：—–\-|（(])/i;
const NON_BLOCKING_LINE_RE = /^\s*(?:[-*+]|\d+\.)\s+(?:\*{1,2})?\[?`?(R\d+-N\d+)`?\]?(?:\*{1,2})?(?=$|[\s:：—–\-|（(])/i;
const NON_BLOCKING_HEADING_RE = /^#{2,6}\s+(?:\*{1,2})?\[?`?(R\d+-N\d+)`?\]?(?:\*{1,2})?(?=$|[\s:：—–\-|（(])/i;

const REQUIRED_CARD_FIELDS = [
  { key: "location", label: "定位 / Location", core: "(?:定位|Location)" },
  { key: "impact", label: "后果 / Impact", core: "(?:后果|Impact)" },
  { key: "evidence", label: "证据 / Evidence", core: "(?:证据|Evidence)" },
  { key: "minimal_fix", label: "最小改法 / Minimal Fix", core: "(?:最小改法|Minimal\\s+Fix)" },
  { key: "invariant", label: "不变量边界 / Must NOT break", core: "(?:不变量边界|Must\\s+NOT\\s+break)" },
  { key: "sibling_sweep", label: "同类排查 / Sibling Sweep", core: "(?:同类排查|Sibling\\s+Sweep)" },
  { key: "done_when", label: "验收门槛 / Fix Done When", core: "(?:验收门槛|Fix\\s+Done\\s+When)" },
].map((field) => ({
  ...field,
  lineRe: new RegExp(
    `^\\*{0,2}${field.core}\\*{0,2}(?:\\s*[（(][^）)\\n]+[）)])?\\*{0,2}\\s*[:：]\\s*(.*)$`,
    "i",
  ),
  headingRe: new RegExp(
    `^#{3,6}\\s+\\*{0,2}${field.core}(?:\\s*[（(][^）)\\n]+[）)])?\\*{0,2}\\s*$`,
    "i",
  ),
}));

function stripInlineComment(raw) {
  let quote = null;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (quote) {
      if (quote === '"' && ch === "\\" && i + 1 < raw.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(raw[i - 1]))) {
      return raw.slice(0, i).trimEnd();
    }
  }
  return raw.trimEnd();
}

function parseScalar(rawInput) {
  const raw = stripInlineComment(rawInput).trim();
  if (!raw) return { kind: "empty", value: "", raw: "" };
  if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
    const inner = raw.slice(1, -1).replace(/\\(["\\])/g, "$1");
    return { kind: "string", value: inner, raw, quoted: true };
  }
  if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
    const inner = raw.slice(1, -1).replace(/''/g, "'");
    return { kind: "string", value: inner, raw, quoted: true };
  }
  if (raw === "null" || raw === "~") return { kind: "null", value: null, raw };
  if (raw === "true" || raw === "false") return { kind: "boolean", value: raw === "true", raw };
  if (/^-?\d+$/.test(raw)) return { kind: "integer", value: Number(raw), raw };
  return { kind: "string", value: raw, raw, quoted: false };
}

export function extractYamlHeader(markdown) {
  const lines = markdown.split(/\r?\n/);
  let openIndex = -1;
  let closeIndex = -1;
  let fenceChar = null;
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (openIndex === -1) {
      const m = line.match(/^(`{3,}|~{3,})\s*yaml\s*$/i);
      if (m) {
        openIndex = i;
        fenceChar = m[1][0];
        fenceLen = m[1].length;
      }
    } else {
      const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(line)) {
        closeIndex = i;
        break;
      }
    }
  }

  if (openIndex === -1) return { error: "missing ```yaml header block" };
  if (closeIndex === -1) return { error: "unclosed ```yaml header block" };

  const fields = {};
  const rawEntries = {};
  const errors = [];

  for (let i = openIndex + 1; i < closeIndex; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = rawLine.match(/^([A-Za-z0-9_]+):(?:\s*(.*))?$/);
    if (!match) {
      errors.push(`yaml header line ${i + 1}: invalid syntax "${trimmed}"`);
      continue;
    }
    const [, key, rest = ""] = match;
    if (Object.hasOwn(fields, key)) {
      errors.push(`yaml header: duplicate key "${key}"`);
      continue;
    }
    const parsed = parseScalar(rest);
    rawEntries[key] = parsed;
    fields[key] = parsed.value;
  }

  return {
    fields,
    rawEntries,
    errors,
    bodyLines: lines.slice(closeIndex + 1),
  };
}

function updateFenceState(line, state) {
  if (!state.char) {
    const open = line.match(/^\s*(`{3,}|~{3,})/);
    if (open) {
      state.char = open[1][0];
      state.len = open[1].length;
      return true;
    }
    return false;
  }
  const closeRe = new RegExp(`^\\s*${state.char}{${state.len},}\\s*$`);
  if (closeRe.test(line)) {
    state.char = null;
    state.len = 0;
    return true;
  }
  return false;
}

function parseBody(bodyLines) {
  const cards = [];
  const nonBlockingIds = [];
  const fence = { char: null, len: 0 };

  let currentCard = null;

  for (let i = 0; i < bodyLines.length; i += 1) {
    const line = bodyLines[i];
    if (updateFenceState(line, fence)) {
      if (currentCard) currentCard.lines.push(line);
      continue;
    }
    if (fence.char) {
      if (currentCard) currentCard.lines.push(line);
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const blockingMatch = line.match(BLOCKING_HEADING_RE);
      if (blockingMatch) {
        if (currentCard) cards.push(currentCard);
        currentCard = {
          id: blockingMatch[2],
          level: blockingMatch[1].length,
          lines: [],
        };
        continue;
      }

      const nbHeading = line.match(NON_BLOCKING_HEADING_RE);
      if (nbHeading) {
        if (currentCard) {
          cards.push(currentCard);
          currentCard = null;
        }
        nonBlockingIds.push(nbHeading[1]);
        continue;
      }

      if (currentCard && level <= currentCard.level) {
        cards.push(currentCard);
        currentCard = null;
      }

      if (currentCard) currentCard.lines.push(line);
      continue;
    }

    if (!/^\s*\|/.test(line)) {
      const nbLine = line.match(NON_BLOCKING_LINE_RE);
      if (nbLine) {
        nonBlockingIds.push(nbLine[1]);
      }
    }

    if (currentCard) currentCard.lines.push(line);
  }

  if (currentCard) cards.push(currentCard);
  return { cards, nonBlockingIds };
}

function inspectCardFields(cardLines) {
  const found = new Map();
  const fence = { char: null, len: 0 };
  let activeKey = null;

  for (const line of cardLines) {
    if (updateFenceState(line, fence)) {
      if (activeKey) found.get(activeKey).push(line);
      continue;
    }
    if (fence.char) {
      if (activeKey) found.get(activeKey).push(line);
      continue;
    }

    const stripped = line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "");
    let matchedField = null;
    let inlineValue = "";

    for (const field of REQUIRED_CARD_FIELDS) {
      const mLine = stripped.match(field.lineRe);
      if (mLine) {
        matchedField = field;
        inlineValue = mLine[1].trim();
        break;
      }
      if (field.headingRe.test(stripped)) {
        matchedField = field;
        inlineValue = "";
        break;
      }
    }

    if (matchedField) {
      activeKey = matchedField.key;
      if (!found.has(activeKey)) found.set(activeKey, []);
      if (inlineValue) found.get(activeKey).push(inlineValue);
      continue;
    }

    if (activeKey && line.trim()) {
      found.get(activeKey).push(line.trim());
    }
  }

  const missing = [];
  const empty = [];
  for (const field of REQUIRED_CARD_FIELDS) {
    if (!found.has(field.key)) {
      missing.push(field.label);
    } else {
      const text = found.get(field.key).join("\n").trim();
      if (!text) empty.push(field.label);
    }
  }

  const evidenceText = (found.get("evidence") ?? []).join("\n");
  return { missing, empty, evidenceText };
}

function citesE0Probe(evidenceText) {
  if (!evidenceText) return false;
  if (/\bprobes-R[1-3]\b/i.test(evidenceText) || /\bprobes_dir\b/i.test(evidenceText)) {
    return true;
  }
  return /\bE0\b/i.test(evidenceText) && /(?:探针|probe|复现脚本|scratch\/)/i.test(evidenceText);
}

export function validateReviewReport(markdown) {
  const problems = [];
  const fail = (msg) => problems.push(msg);

  const header = extractYamlHeader(markdown);
  if (header.error) {
    fail(header.error);
    return { ok: false, problems, header: null };
  }
  for (const err of header.errors) fail(err);

  const { fields, rawEntries, bodyLines } = header;

  for (const key of REQUIRED_YAML_KEYS) {
    if (!Object.hasOwn(rawEntries, key)) {
      fail(`yaml header missing required key "${key}"`);
    }
  }

  const schemaEntry = rawEntries.schema;
  if (schemaEntry && (schemaEntry.kind !== "string" || schemaEntry.value !== "review.v1")) {
    fail(`schema must be "review.v1" (got ${JSON.stringify(schemaEntry.value)})`);
  }

  const verdictEntry = rawEntries.verdict;
  const verdict = verdictEntry?.kind === "string" ? verdictEntry.value : null;
  if (verdictEntry && (!verdict || !VALID_VERDICTS.has(verdict))) {
    fail(`verdict must be APPROVE or REQUEST_CHANGES (got ${JSON.stringify(verdictEntry.value)})`);
  }

  const roundEntry = rawEntries.round;
  const round = roundEntry?.kind === "string" ? roundEntry.value : null;
  if (roundEntry && (!round || !VALID_ROUNDS.has(round))) {
    fail(`round must be R1, R2, or R3 (got ${JSON.stringify(roundEntry.value)})`);
  }

  for (const shaKey of ["head_sha", "base_sha"]) {
    const entry = rawEntries[shaKey];
    if (!entry) continue;
    const validSha =
      (entry.kind === "string" && entry.value.trim().length > 0) ||
      (entry.kind === "integer" && entry.raw.length > 0);
    if (!validSha) {
      fail(`${shaKey} must be a non-empty SHA string`);
    }
  }

  const blockingEntry = rawEntries.blocking;
  const blockingCount =
    blockingEntry?.kind === "integer" && blockingEntry.value >= 0 ? blockingEntry.value : null;
  if (blockingEntry && blockingCount === null) {
    fail(`blocking must be a non-negative integer (got ${JSON.stringify(blockingEntry.raw)})`);
  }

  const nonBlockingEntry = rawEntries.non_blocking;
  const nonBlockingCount =
    nonBlockingEntry?.kind === "integer" && nonBlockingEntry.value >= 0
      ? nonBlockingEntry.value
      : null;
  if (nonBlockingEntry && nonBlockingCount === null) {
    fail(`non_blocking must be a non-negative integer (got ${JSON.stringify(nonBlockingEntry.raw)})`);
  }

  const probesEntry = rawEntries.probes_dir;
  let probesDirValid = false;
  let probesDirPath = null;
  if (probesEntry) {
    if (probesEntry.kind === "null") {
      probesDirValid = true;
      probesDirPath = null;
    } else if (probesEntry.kind === "string" && probesEntry.value.trim().length > 0) {
      probesDirValid = true;
      probesDirPath = probesEntry.value.trim();
    } else {
      fail("probes_dir must be null or a non-empty path (empty string is not allowed)");
    }
  }

  const cleanEntry = rawEntries.clean_worktree;
  if (cleanEntry && !(cleanEntry.kind === "boolean" && cleanEntry.value === true)) {
    fail(`clean_worktree must be true (got ${JSON.stringify(cleanEntry.raw)})`);
  }

  if (verdict === "APPROVE" && blockingCount !== null && blockingCount !== 0) {
    fail(`APPROVE requires blocking === 0 (got ${blockingCount})`);
  }
  if (verdict === "REQUEST_CHANGES" && blockingCount !== null && blockingCount < 1) {
    fail(`REQUEST_CHANGES requires blocking >= 1 (got ${blockingCount})`);
  }

  const { cards, nonBlockingIds } = parseBody(bodyLines);

  const seenBlocking = new Set();
  let anyE0Probe = false;

  for (const card of cards) {
    if (!BLOCKING_ID_STRICT.test(card.id)) {
      fail(`invalid Blocking ID "${card.id}" (expected ^R[1-3]-B\\d+$)`);
    } else if (round && VALID_ROUNDS.has(round) && !card.id.startsWith(`${round}-`)) {
      fail(`Blocking ID "${card.id}" does not match yaml.round "${round}" (cross-round ID reuse is forbidden)`);
    }
    if (seenBlocking.has(card.id)) {
      fail(`duplicate Blocking ID "${card.id}"`);
    }
    seenBlocking.add(card.id);

    const { missing, empty, evidenceText } = inspectCardFields(card.lines);
    if (missing.length) {
      fail(`Blocking card ${card.id} missing required field(s): ${missing.join(", ")}`);
    }
    if (empty.length) {
      fail(`Blocking card ${card.id} has empty required field(s): ${empty.join(", ")}`);
    }
    if (citesE0Probe(evidenceText)) {
      anyE0Probe = true;
    }
  }

  if (blockingCount !== null && cards.length !== blockingCount) {
    fail(`Blocking card count (${cards.length}) does not match yaml.blocking (${blockingCount})`);
  }

  const seenNonBlocking = new Set();
  for (const id of nonBlockingIds) {
    if (!NON_BLOCKING_ID_STRICT.test(id)) {
      fail(`invalid Non-blocking ID "${id}" (expected ^R[1-3]-N\\d+$)`);
    } else if (round && VALID_ROUNDS.has(round) && !id.startsWith(`${round}-`)) {
      fail(`Non-blocking ID "${id}" does not match yaml.round "${round}" (cross-round ID reuse is forbidden)`);
    }
    if (seenNonBlocking.has(id)) {
      fail(`duplicate Non-blocking ID "${id}"`);
    }
    seenNonBlocking.add(id);
  }

  if (nonBlockingCount !== null && nonBlockingIds.length !== nonBlockingCount) {
    fail(`Non-blocking item count (${nonBlockingIds.length}) does not match yaml.non_blocking (${nonBlockingCount})`);
  }

  if (verdict === "REQUEST_CHANGES" && anyE0Probe && probesDirValid && probesDirPath === null) {
    fail("REQUEST_CHANGES with E0 probe evidence requires a non-empty probes_dir path (cannot be null)");
  }

  return { ok: problems.length === 0, problems, header: fields };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    console.error("Usage: node check-review-report.mjs <report.md | ->");
    process.exit(2);
  }

  const target = args[0];
  let content;
  try {
    content = target === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(target, "utf8");
  } catch (error) {
    console.error(`Cannot read ${target === "-" ? "stdin" : target}: ${error.message}`);
    process.exit(2);
  }

  const result = validateReviewReport(content);
  if (!result.ok) {
    for (const problem of result.problems) console.error(problem);
    process.exit(1);
  }
  console.log("review report ok");
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  main();
}
