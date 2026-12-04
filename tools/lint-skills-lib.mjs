import fs from "node:fs";
import path from "node:path";

const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

export function parseFrontmatter(raw) {
  if (!raw.startsWith("---\n")) return null;
  const end = raw.indexOf("\n---", 4);
  if (end === -1) return null;
  const block = raw.slice(4, end);
  const fields = {};
  for (const line of block.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) return { invalidLine: line };
    let val = match[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    fields[match[1]] = val;
  }
  return { fields };
}

export function parseOpenAiYaml(raw) {
  const sections = {};
  let section = null;
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+#.*$/, "");
    if (!line.trim()) continue;
    const top = line.match(/^([A-Za-z0-9_-]+):\s*(\{\})?\s*$/);
    if (top) {
      section = top[1];
      sections[section] = {};
      continue;
    }
    const nested = line.match(/^  ([A-Za-z0-9_-]+):\s*(.+?)\s*$/);
    if (nested && section) {
      let val = nested[2];
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      } else if (val === "true") val = true;
      else if (val === "false") val = false;
      sections[section][nested[1]] = val;
      continue;
    }
    return { error: `unexpected YAML line "${rawLine.trim()}"` };
  }
  return { sections };
}

export function validateOpenAiYaml(yamlPath, name, title, fail) {
  if (!fs.existsSync(yamlPath)) {
    fail("missing agents/openai.yaml");
    return;
  }
  const parsed = parseOpenAiYaml(fs.readFileSync(yamlPath, "utf8"));
  if (parsed.error) {
    fail(`agents/openai.yaml: ${parsed.error}`);
    return;
  }
  const { sections } = parsed;
  for (const topKey of Object.keys(sections)) {
    if (topKey !== "interface" && topKey !== "policy") {
      fail(`agents/openai.yaml: unknown top-level key "${topKey}"`);
    }
  }
  const iface = sections.interface;
  if (!iface) {
    fail("agents/openai.yaml: missing interface section");
  } else {
    const allowedIface = new Set(["display_name", "short_description", "default_prompt"]);
    for (const k of Object.keys(iface)) {
      if (!allowedIface.has(k)) fail(`agents/openai.yaml: unknown interface key "${k}"`);
    }
    for (const req of ["display_name", "short_description", "default_prompt"]) {
      if (typeof iface[req] !== "string" || !iface[req].trim()) {
        fail(`agents/openai.yaml: interface.${req} must be a non-empty string`);
      }
    }
    if (typeof iface.default_prompt === "string" && !iface.default_prompt.startsWith(`使用 $${name} `)) {
      fail(`agents/openai.yaml: default_prompt must start with "使用 $${name} "`);
    }
    if (typeof iface.short_description === "string" && iface.short_description.endsWith("。")) {
      fail("agents/openai.yaml: short_description should not end with a trailing period (。)");
    }
    if (title && typeof iface.display_name === "string" && iface.display_name.trim()) {
      const suffix = title.includes(" · ") ? title.split(" · ").slice(1).join(" · ").trim() : title.trim();
      if (iface.display_name !== title.trim() && iface.display_name !== suffix) {
        fail(`agents/openai.yaml: display_name "${iface.display_name}" does not match H1 "${title.trim()}" or suffix "${suffix}"`);
      }
    }
  }
  if (sections.policy) {
    for (const [k, v] of Object.entries(sections.policy)) {
      if (k !== "allow_implicit_invocation") fail(`agents/openai.yaml: unknown policy key "${k}"`);
      else if (typeof v !== "boolean") fail("agents/openai.yaml: policy.allow_implicit_invocation must be boolean");
    }
  }
}

export function headingSlugs(mdText) {
  const slugs = new Set();
  const seen = new Map();
  let inFence = false;
  for (const line of mdText.split(/\r?\n/)) {
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^#{1,6}\s+(.+?)\s*$/);
    if (!match) continue;
    const heading = match[1].replace(/[`*_]/g, "").trim().toLowerCase();
    const base = heading.replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");
    if (!base) continue;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    slugs.add(count === 0 ? base : `${base}-${count}`);
  }
  return slugs;
}

export function validateRoleSkillInstructions(base, nameSet, problems) {
  const roleInstrPath = path.join(base, "agent-conductor/assets/role-skill-instructions.json");
  if (!fs.existsSync(roleInstrPath)) return;
  const rawRole = fs.readFileSync(roleInstrPath, "utf8");
  try {
    const parsed = JSON.parse(rawRole);
    if (typeof parsed.heading !== "string" || !parsed.heading.trim()) {
      problems.push("agent-conductor: assets/role-skill-instructions.json missing non-empty heading");
    }
    if (!Array.isArray(parsed.common) || !parsed.common.length || !parsed.common.every((s) => typeof s === "string" && s.trim())) {
      problems.push("agent-conductor: assets/role-skill-instructions.json common must be a non-empty string array");
    }
    const expectedRoles = ["architect", "coordinator", "reviewer", "worker", "writer"];
    const actualRoles = parsed.roles && typeof parsed.roles === "object" ? Object.keys(parsed.roles).sort() : [];
    if (JSON.stringify(actualRoles) !== JSON.stringify(expectedRoles)) {
      problems.push(`agent-conductor: assets/role-skill-instructions.json roles must be ${expectedRoles.join(", ")}`);
    }
    if (UUID_RE.test(rawRole)) {
      problems.push("agent-conductor: assets/role-skill-instructions.json must not contain host UUIDs");
    }
    const allRoleText = [...(parsed.common ?? []), ...Object.values(parsed.roles ?? {})].join("\n");
    for (const m of allRoleText.matchAll(/\b([a-z0-9-]+(?:\/[a-z0-9._-]+)+\.(?:md|mjs|py|sh|json))\b/g)) {
      const ref = m[1];
      if (nameSet.has(ref.split("/")[0]) && !fs.existsSync(path.join(base, ref))) {
        problems.push(`agent-conductor: assets/role-skill-instructions.json references missing path ${ref}`);
      }
    }
    for (const m of allRoleText.matchAll(/(?<![/\w.-])([a-z0-9-]+\.md)\b/g)) {
      if (m[1] !== "SKILL.md") {
        problems.push(`agent-conductor: assets/role-skill-instructions.json uses unqualified path "${m[1]}" — qualify with <skill>/...`);
      }
    }
  } catch (error) {
    problems.push(`agent-conductor: invalid assets/role-skill-instructions.json: ${error.message}`);
  }
}
