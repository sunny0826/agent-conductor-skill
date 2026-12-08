#!/usr/bin/env node
// PR title & body linter for rigor's opening-a-pr / worker PR contract.
// Enforces conventional-commit title, <=40-line body, ordered 6 headings
// (Why, What changed, Scope, Tradeoffs, Blast Radius, Verification; Why,
// What changed, Verification required; optional ones omitted when empty),
// no empty sections, and no placeholder markers.
//
// Usage:
//   node check-pr.mjs --title "<title>" <body.md | ->
//   node check-pr.mjs --file <pr-draft.md | ->   (line 1 = title, blank line, body)
// Exit codes: 0 pass, 1 violation, 2 bad usage or unreadable file.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const MAX_BODY_LINES = 40;
const TITLE_RE = /^(feat|fix|refactor|docs|test|chore|perf|ci|build|style|revert)(?:\([A-Za-z0-9._/-]+\))?!?: \S.+$/;
const ORDERED_SECTIONS = [
  "Why",
  "What changed",
  "Scope",
  "Tradeoffs",
  "Blast Radius",
  "Verification",
];
const REQUIRED_SECTIONS = ["Why", "What changed", "Verification"];
const EMPTY_PLACEHOLDER_RE = /^(?:none|n\/a|na|tbd|todo|无|暂无|-|\.{3})[.。]?$/i;
const PLACEHOLDER_TOKEN_RE = /\b(?:TBD|TODO|FIXME)\b|<[^<>\s][^<>]*>/;
const SAFE_ANGLE_RE = /<(?:https?:\/\/|mailto:)[^<>\s]+>|<\/?(?:details|summary|br|hr|sup|sub|kbd|a|img|code|pre|b|i|em|strong|del)(?:\s[^<>]*)?\/?>/gi;

export function validatePrDraft({ title, body }) {
  const problems = [];
  const fail = (message) => problems.push(message);

  if (typeof title !== "string" || !title.trim()) {
    fail("PR title is required");
  } else {
    const cleanTitle = title.trim();
    if (!TITLE_RE.test(cleanTitle)) {
      fail(`PR title must match type(scope): subject (got "${cleanTitle}")`);
    }
    if (PLACEHOLDER_TOKEN_RE.test(cleanTitle)) {
      fail("PR title contains unresolved placeholder (TBD/TODO/<...>)");
    }
  }

  if (typeof body !== "string" || !body.trim()) {
    fail("PR body is required");
    return { problems };
  }

  const normalized = body.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  const lines = normalized.split("\n");
  if (lines.length > MAX_BODY_LINES) {
    fail(`PR body is ${lines.length} lines, over the ${MAX_BODY_LINES}-line budget`);
  }

  let inFence = false;
  let current = null;
  const sections = [];
  const seen = new Set();
  const preamble = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    if (/^```/.test(line)) {
      inFence = !inFence;
      if (current) current.lines.push(line);
      else preamble.push(line);
      continue;
    }
    if (!inFence) {
      const heading = line.match(/^##\s+(.+?)\s*$/);
      if (heading) {
        const name = heading[1];
        if (!ORDERED_SECTIONS.includes(name)) {
          fail(`unknown section heading "## ${name}" (allowed: ${ORDERED_SECTIONS.join(", ")})`);
        } else if (seen.has(name)) {
          fail(`duplicate section heading "## ${name}"`);
        } else {
          const order = ORDERED_SECTIONS.indexOf(name);
          const prev = sections.at(-1);
          if (prev && order < prev.order) {
            fail(`section "## ${name}" is out of order (must appear before "## ${prev.name}")`);
          }
          seen.add(name);
          current = { name, order, lines: [] };
          sections.push(current);
        }
        continue;
      }
      if (/^#\s+/.test(line)) {
        fail("PR body should use ## sections, not H1 headings");
      }
    }
    if (current) current.lines.push(line);
    else if (line.trim()) preamble.push(line);
  }

  if (preamble.length) {
    fail("PR body should start with ## Why instead of untitled preamble");
  }

  for (const required of REQUIRED_SECTIONS) {
    if (!seen.has(required)) {
      fail(`missing required section "## ${required}"`);
    }
  }

  for (const section of sections) {
    const contentLines = section.lines.map((l) => l.trim()).filter(Boolean);
    if (!contentLines.length) {
      fail(`section "## ${section.name}" is empty — fill it or omit optional sections`);
      continue;
    }
    if (contentLines.length === 1 && EMPTY_PLACEHOLDER_RE.test(contentLines[0].replace(/^[-*]\s*/, ""))) {
      fail(`section "## ${section.name}" only contains "${contentLines[0]}" — omit empty optional sections or provide real content`);
    }
    let fence = false;
    for (const rawLine of section.lines) {
      if (/^```/.test(rawLine)) {
        fence = !fence;
        continue;
      }
      const outsideInlineCode = rawLine.replace(/`[^`\n]*`/g, "").replace(SAFE_ANGLE_RE, "");
      if (!fence && PLACEHOLDER_TOKEN_RE.test(outsideInlineCode)) {
        fail(`section "## ${section.name}" contains unresolved placeholder`);
        break;
      }
    }
  }

  return { problems };
}

function usage(message) {
  if (message) console.error(message);
  console.error('Usage: node check-pr.mjs --title "<title>" <body.md | ->');
  console.error("       node check-pr.mjs --file <pr-draft.md | ->");
  process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let title = null;
  let bodyFile = null;
  let draftFile = null;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--title") {
      title = args[(i += 1)];
      if (title === undefined) usage("--title needs a value");
    } else if (arg === "--file") {
      draftFile = args[(i += 1)];
      if (draftFile === undefined) usage("--file needs a path");
    } else if (arg.startsWith("-") && arg !== "-") {
      usage(`Unknown option: ${arg}`);
    } else if (!bodyFile) {
      bodyFile = arg;
    } else {
      usage(`Unexpected argument: ${arg}`);
    }
  }

  if (draftFile && (title !== null || bodyFile !== null)) {
    usage("--file cannot be combined with --title or <body.md>");
  }
  if (!draftFile && (title === null || !bodyFile)) {
    usage("Provide either --file <draft.md | -> or --title <title> <body.md | ->");
  }

  const readInput = (target) => (target === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(target, "utf8"));
  let body;
  try {
    if (draftFile) {
      const raw = readInput(draftFile).replace(/\r\n/g, "\n");
      const firstNewline = raw.indexOf("\n");
      if (firstNewline === -1) {
        title = raw.trim();
        body = "";
      } else {
        title = raw.slice(0, firstNewline).trim();
        body = raw.slice(firstNewline + 1).replace(/^\n+/, "");
      }
    } else {
      body = readInput(bodyFile);
    }
  } catch (error) {
    console.error(`Cannot read PR draft: ${error.message}`);
    process.exit(2);
  }

  const { problems } = validatePrDraft({ title, body });
  for (const problem of problems) console.error(problem);
  console.log(`pr draft: ${problems.length} problems`);
  process.exit(problems.length ? 1 : 0);
}
