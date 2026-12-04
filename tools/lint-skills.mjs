#!/usr/bin/env node
// Structural lint for the skill source tree. Encodes mechanical rules from
// authoring-a-skill and repo-wide reviews so metadata, closures, script paths,
// and assets stay verified by CI rather than prose discipline.
// Usage: node tools/lint-skills.mjs [--root <repo root>]
// Exit codes: 0 clean, 1 problems found, 2 bad usage.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  headingSlugs,
  parseFrontmatter,
  validateOpenAiYaml,
  validateRoleSkillInstructions,
} from "./lint-skills-lib.mjs";

const MAX_SKILL_BYTES = 20 * 1024;
const KEBAB_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TRIGGER = /用于|时[，,：]|前[，,：]|当/;
const BARE_SCRIPT = /(?:node|python3?|bash|sh)\s+(?:scripts\/|skills\/[a-z0-9-]+\/scripts\/|<path>\/)|包内 `scripts\/|本技能 `scripts\/|（`scripts\//;
const LINK = /\]\(([^)]+)\)/g;
const BACKTICK_SKILL_PATH = /`([a-z0-9-]+(?:\/[a-z0-9._-]+)+\.(?:md|mjs|py|sh|json))`/g;
const IN_PACKAGE_SKILL = /包内\s*`?([a-z][a-z0-9]+(?:-[a-z0-9]+)*)`?/g;
const DELETED_SKILLS = /\b(?:principle-[a-z0-9-]+|type-system-discipline|boundary-discipline)\b/g;
const LEGACY_LODY_TOOLS = /\b(?:lody_machine_list|lody_agent_config_list|lody_agent_role_list|lody_agent_role_get|lody_agent_role_update|lody_session_create_many)\b/g;
const IGNORED_NAMES = new Set(["__pycache__", ".DS_Store"]);

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_NAMES.has(entry.name) || entry.name.endsWith(".pyc")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else if (entry.isFile()) results.push(full);
  }
  return results.sort();
}

function walkDirs(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || IGNORED_NAMES.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    results.push(full, ...walkDirs(full));
  }
  return results.sort();
}

function computeClosure(name, graph) {
  const visited = new Set([name]);
  const queue = [name];
  while (queue.length) {
    const cur = queue.pop();
    for (const next of graph.get(cur) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited;
}

const args = process.argv.slice(2);
if (args.length && !(args.length === 2 && args[0] === "--root")) {
  console.error("Usage: node tools/lint-skills.mjs [--root <repo root>]");
  process.exit(2);
}
const root = path.resolve(args[1] ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const base = path.join(root, "skills");

const problems = [];
const names = fs.readdirSync(base).filter((name) => fs.existsSync(path.join(base, name, "SKILL.md"))).sort();
const nameSet = new Set(names);
const graph = new Map(names.map((name) => [name, new Set()]));
const slugCache = new Map();

const knownScriptNames = new Set();
for (const name of names) {
  const scriptDir = path.join(base, name, "scripts");
  if (!fs.existsSync(scriptDir)) continue;
  for (const file of fs.readdirSync(scriptDir)) {
    if (/\.(?:mjs|py|sh)$/.test(file)) knownScriptNames.add(file);
  }
}
const BARE_KNOWN_SCRIPT = knownScriptNames.size
  ? new RegExp(`\`(?:${[...knownScriptNames].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\s`)
  : null;

const skillDocsCache = new Map();

for (const name of names) {
  const dir = path.join(base, name);
  const raw = fs.readFileSync(path.join(dir, "SKILL.md"), "utf8");
  const fail = (message) => problems.push(`${name}: ${message}`);

  if (!KEBAB_NAME.test(name)) fail(`directory name "${name}" must be lowercase kebab-case`);

  const fm = parseFrontmatter(raw);
  if (!fm || fm.invalidLine) {
    fail("invalid or missing YAML frontmatter");
  } else {
    for (const key of Object.keys(fm.fields)) {
      if (key !== "name" && key !== "description") {
        fail(`unsupported frontmatter key "${key}" (allowed: name, description)`);
      }
    }
    if (fm.fields.name !== name) fail(`frontmatter name "${fm.fields.name ?? ""}" does not match directory "${name}"`);
    if (!fm.fields.description) fail("missing frontmatter description");
  }

  const description = fm?.fields?.description ?? "";
  const title = raw.match(/^# (.*)$/m)?.[1] ?? "";

  if (!TRIGGER.test(description)) fail("description has no trigger condition (用于… / …时，/ …前，)");
  if (title && description.startsWith(title)) fail("H1 repeats the description");
  if (Buffer.byteLength(raw) > MAX_SKILL_BYTES) {
    fail(`SKILL.md is ${Buffer.byteLength(raw)} bytes, over the ${MAX_SKILL_BYTES} budget — move detail to references or a script`);
  }
  if (!fs.existsSync(path.join(dir, "LICENSE"))) fail("missing LICENSE");
  if (fs.existsSync(path.join(dir, "README.md"))) fail("unexpected README.md inside skill directory");

  validateOpenAiYaml(path.join(dir, "agents/openai.yaml"), name, title, fail);

  for (const sub of walkDirs(dir)) {
    const entries = fs.readdirSync(sub).filter((e) => !IGNORED_NAMES.has(e) && !e.endsWith(".pyc"));
    if (entries.length === 0) fail(`empty directory: ${path.relative(dir, sub)}`);
  }

  const allFiles = walkFiles(dir);
  const mdFiles = allFiles.filter((f) => f.endsWith(".md"));
  const mdContents = new Map();
  for (const doc of mdFiles) mdContents.set(doc, fs.readFileSync(doc, "utf8"));
  skillDocsCache.set(name, mdContents);

  for (const file of allFiles) {
    const rel = path.relative(dir, file);
    if (!rel.startsWith(`scripts${path.sep}`)) continue;
    const firstLine = fs.readFileSync(file, "utf8").split(/\r?\n/, 1)[0] ?? "";
    if (rel.endsWith(".sh") || (rel.endsWith(".mjs") && firstLine.startsWith("#!"))) {
      if ((fs.statSync(file).mode & 0o111) === 0) fail(`${rel}: executable script is missing +x permission`);
    }
  }

  const referencedInSkill = new Set([path.join(dir, "SKILL.md")]);
  for (const [doc, docRaw] of mdContents) {
    const relDoc = path.relative(dir, doc);
    if (BARE_SCRIPT.test(docRaw)) {
      fail(`${relDoc}: script path is relative to the skill, not the caller's cwd — write <本技能目录>/scripts/...`);
    }
    if (BARE_KNOWN_SCRIPT) {
      for (const line of docRaw.split(/\r?\n/)) {
        if (BARE_KNOWN_SCRIPT.test(line)) {
          fail(`${relDoc}: bare script name without path prefix — write <本技能目录>/scripts/...`);
          break;
        }
      }
    }
    for (const line of docRaw.split(/\r?\n/)) {
      if (line.includes("若已安装") && /\]\(\.\.\//.test(line)) {
        fail(`${relDoc}: optional reference ("若已安装") must not use a cross-skill Markdown link`);
      }
    }
    for (const match of docRaw.matchAll(DELETED_SKILLS)) {
      fail(`${relDoc}: references deleted principle skill "${match[0]}"`);
    }
    for (const match of docRaw.matchAll(LEGACY_LODY_TOOLS)) {
      fail(`${relDoc}: uses legacy Lody tool name "${match[0]}" — use consolidated lody_catalog / lody_agent_role / lody_session_create`);
    }
    for (const match of docRaw.matchAll(BACKTICK_SKILL_PATH)) {
      const ref = match[1];
      if (nameSet.has(ref.split("/")[0]) && !fs.existsSync(path.join(base, ref))) {
        fail(`${relDoc}: broken backtick skill reference -> ${ref}`);
      }
    }
    for (const match of docRaw.matchAll(LINK)) {
      const cleaned = match[1].trim().replace(/^<|>$/g, "");
      if (!cleaned || /^[a-zA-Z][\w+.-]*:/.test(cleaned)) continue;
      const hashIdx = cleaned.indexOf("#");
      const targetPart = hashIdx === -1 ? cleaned : cleaned.slice(0, hashIdx);
      const rawAnchor = hashIdx === -1 ? "" : cleaned.slice(hashIdx + 1);
      const targetPath = targetPart ? path.resolve(path.dirname(doc), targetPart) : doc;
      if (!fs.existsSync(targetPath)) {
        fail(`${relDoc}: broken reference -> ${cleaned}`);
        continue;
      }
      if (!path.relative(dir, targetPath).startsWith("..")) referencedInSkill.add(targetPath);
      const relToBase = path.relative(base, targetPath);
      if (!relToBase.startsWith("..") && !path.isAbsolute(relToBase)) {
        const owner = relToBase.split(path.sep)[0];
        if (owner && owner !== name && graph.has(owner)) graph.get(name).add(owner);
      }
      if (rawAnchor && targetPath.endsWith(".md")) {
        let anchor = rawAnchor.toLowerCase();
        try { anchor = decodeURIComponent(rawAnchor).toLowerCase(); } catch {}
        if (!slugCache.has(targetPath)) slugCache.set(targetPath, headingSlugs(fs.readFileSync(targetPath, "utf8")));
        if (!slugCache.get(targetPath).has(anchor)) fail(`${relDoc}: broken anchor -> ${cleaned}`);
      }
    }
  }

  const combinedDocText = [...mdContents.values()].join("\n");
  const scriptDir = path.join(dir, "scripts");
  const scriptTexts = fs.existsSync(scriptDir)
    ? walkFiles(scriptDir).map((f) => [f, fs.readFileSync(f, "utf8")])
    : [];
  for (const file of allFiles) {
    const rel = path.relative(dir, file);
    if (!/^(?:references|scripts|assets)\//.test(rel)) continue;
    const baseName = path.basename(file);
    const stem = baseName.replace(/\.[^.]+$/, "");
    const inMd = referencedInSkill.has(file) || combinedDocText.includes(rel) || combinedDocText.includes(`/${baseName}`);
    const inSiblingScript = rel.startsWith("scripts/") && scriptTexts.some(
      ([other, content]) => other !== file && (content.includes(baseName) || content.includes(`import ${stem}`) || content.includes(`from ${stem}`)),
    );
    if (!inMd && !inSiblingScript) fail(`orphan file not referenced in skill docs: ${rel}`);
  }
}

for (const name of names) {
  const closure = computeClosure(name, graph);
  for (const [doc, docRaw] of skillDocsCache.get(name) ?? []) {
    const relDoc = path.relative(path.join(base, name), doc);
    for (const match of docRaw.matchAll(IN_PACKAGE_SKILL)) {
      const claimed = match[1];
      if (nameSet.has(claimed) && !closure.has(claimed)) {
        problems.push(`${name}: ${relDoc}: claims "包内 ${claimed}" but ${claimed} is not in ${name}'s package closure`);
      }
    }
  }
}

validateRoleSkillInstructions(base, nameSet, problems);

const visitState = new Map();
const stack = [];
function detectCycle(node) {
  visitState.set(node, 1);
  stack.push(node);
  for (const next of [...(graph.get(node) ?? [])].sort()) {
    if (visitState.get(next) === 1) {
      problems.push(`dependency cycle: ${[...stack.slice(stack.indexOf(next)), next].join(" -> ")}`);
    } else if (!visitState.has(next)) {
      detectCycle(next);
    }
  }
  stack.pop();
  visitState.set(node, 2);
}
for (const name of names) {
  if (!visitState.has(name)) detectCycle(name);
}

const playbooks = path.join(base, "rigor/playbooks");
const index = path.join(base, "rigor/references/playbooks.md");
if (fs.existsSync(playbooks) && fs.existsSync(index)) {
  const text = fs.readFileSync(index, "utf8");
  const files = fs.readdirSync(playbooks).filter((file) => file.endsWith(".md")).map((file) => file.slice(0, -3));
  const indexed = [...text.matchAll(/^- \[[^\]]+\]\(\.\.\/playbooks\/([^)]+)\.md\)(：\S.*)?$/gm)];
  for (const name of files) {
    const entry = indexed.find((match) => match[1] === name);
    if (!entry) problems.push(`rigor: playbook ${name} is not in references/playbooks.md`);
    else if (!entry[2]) problems.push(`rigor: playbook ${name} has no routing text in references/playbooks.md`);
  }
  for (const entry of indexed) {
    if (!files.includes(entry[1])) problems.push(`rigor: references/playbooks.md lists missing playbook ${entry[1]}`);
  }
}

for (const problem of problems) console.error(problem);
console.log(`skill lint: ${names.length} skills, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
