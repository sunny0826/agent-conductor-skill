import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { root } from "./contracts-lib.mjs";

const lint = path.join(root, "tools/lint-skills.mjs");
const goodSkill = '---\nname: sample\ndescription: "用户要求示例时，给出示例。"\n---\n\n# 示例\n\n正文。\n';
const goodYaml = (name = "sample", displayName = "示例") =>
  `interface:\n  display_name: "${displayName}"\n  short_description: "给出示例"\n  default_prompt: "使用 $${name} 完成当前任务。"\n`;

function runLint(extraRoot) {
  const result = spawnSync(process.execPath, extraRoot ? [lint, "--root", extraRoot] : [lint], { encoding: "utf8" });
  return { code: result.status, output: result.stdout + result.stderr };
}

function withSkill(content, fn, { name = "sample", yaml = true, license = true, displayName = "示例" } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lint-skills-"));
  try {
    const skill = path.join(dir, "skills", name);
    fs.mkdirSync(path.join(skill, "agents"), { recursive: true });
    fs.writeFileSync(path.join(skill, "SKILL.md"), content);
    if (license) fs.writeFileSync(path.join(skill, "LICENSE"), "MIT\n");
    if (yaml === true) fs.writeFileSync(path.join(skill, "agents/openai.yaml"), goodYaml(name, displayName));
    else if (typeof yaml === "string") fs.writeFileSync(path.join(skill, "agents/openai.yaml"), yaml);
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("the repository passes its own lint", () => {
  const result = runLint();
  assert.equal(result.code, 0, result.output);
  const rel = spawnSync(process.execPath, [lint, "--root", "."], { cwd: root, encoding: "utf8" });
  assert.equal(rel.status, 0, rel.stdout + rel.stderr);
});

test("a well-formed skill passes", () => {
  withSkill(goodSkill, (dir) => assert.equal(runLint(dir).code, 0));
});

test("each structural rule rejects its violation", () => {
  for (const [content, diagnostic] of [
    [goodSkill.replace("用户要求示例时，给出示例。", "示例技能。"), /no trigger condition/],
    [goodSkill.replace("# 示例", "# 用户要求示例时，给出示例。"), /H1 repeats/],
    [`${goodSkill}\n运行 \`node scripts/check.mjs\`。\n`, /relative to the skill/],
    [`${goodSkill}\n运行 \`node skills/sample/scripts/check.mjs\`。\n`, /relative to the skill/],
    [`${goodSkill}\n运行 \`node <path>/check.mjs\`。\n`, /relative to the skill/],
    [`${goodSkill}${"字".repeat(8000)}\n`, /over the 20480 budget/],
    [goodSkill.replace('name: sample', 'name: sample\ndisable-model-invocation: true'), /unsupported frontmatter key/],
    [goodSkill.replace('name: sample', 'name: wrong'), /does not match directory/],
    [`${goodSkill}\n使用 \`lody_machine_list\` 发现机器。\n`, /legacy Lody tool name/],
    [`${goodSkill}\n参见 \`principle-fix-root-causes\`。\n`, /deleted principle skill/],
    [`${goodSkill}\n若已安装，见 [other](../other/SKILL.md)。\n`, /must not use a cross-skill Markdown link/],
  ]) {
    withSkill(content, (dir) => {
      const result = runLint(dir);
      assert.equal(result.code, 1, result.output);
      assert.match(result.output, diagnostic);
    });
  }
});

test("missing metadata, bad openai.yaml, missing LICENSE, README.md, empty dir, orphan, and non-exec script fail", () => {
  withSkill(goodSkill, (dir) => assert.match(runLint(dir).output, /missing agents\/openai.yaml/), { yaml: false });
  withSkill(goodSkill, (dir) => assert.match(runLint(dir).output, /missing LICENSE/), { license: false });
  withSkill(goodSkill, (dir) => assert.match(runLint(dir).output, /display_name .* does not match/), {
    yaml: goodYaml("sample", "别的名字"),
  });
  withSkill(goodSkill, (dir) => assert.match(runLint(dir).output, /default_prompt must start with/), {
    yaml: goodYaml("other", "示例"),
  });
  withSkill(goodSkill, (dir) => assert.match(runLint(dir).output, /trailing period/), {
    yaml: goodYaml("sample", "示例").replace('short_description: "给出示例"', 'short_description: "给出示例。"'),
  });
  withSkill(goodSkill, (dir) => {
    fs.writeFileSync(path.join(dir, "skills/sample/README.md"), "# extra\n");
    fs.mkdirSync(path.join(dir, "skills/sample/empty-dir"), { recursive: true });
    fs.mkdirSync(path.join(dir, "skills/sample/references"), { recursive: true });
    fs.writeFileSync(path.join(dir, "skills/sample/references/orphan.md"), "# orphan\n");
    fs.mkdirSync(path.join(dir, "skills/sample/scripts"), { recursive: true });
    fs.writeFileSync(path.join(dir, "skills/sample/scripts/run.sh"), "#!/usr/bin/env bash\necho ok\n", { mode: 0o644 });
    const result = runLint(dir);
    assert.equal(result.code, 1);
    assert.match(result.output, /unexpected README\.md/);
    assert.match(result.output, /empty directory: empty-dir/);
    assert.match(result.output, /orphan file.*references\/orphan\.md/);
    assert.match(result.output, /missing \+x permission/);
  });
});

test("false 包内 skill claims and broken backtick skill paths fail", () => {
  withSkill(
    `${goodSkill}\n由包内 \`other\` 负责，参见 \`other/references/missing.md\`。\n`,
    (dir) => {
      const other = path.join(dir, "skills/other");
      fs.mkdirSync(path.join(other, "agents"), { recursive: true });
      fs.writeFileSync(path.join(other, "LICENSE"), "MIT\n");
      fs.writeFileSync(path.join(other, "agents/openai.yaml"), goodYaml("other", "另一技能"));
      fs.writeFileSync(
        path.join(other, "SKILL.md"),
        '---\nname: other\ndescription: "用于测试时。"\n---\n\n# 另一技能\n\n正文。\n',
      );
      const result = runLint(dir);
      assert.equal(result.code, 1, result.output);
      assert.match(result.output, /claims "包内 other" but other is not in sample's package closure/);
      assert.match(result.output, /broken backtick skill reference -> other\/references\/missing\.md/);
    },
  );
});

test("every playbook needs an index entry with routing text", () => {
  withSkill(goodSkill, (dir) => {
    const rigor = path.join(dir, "skills/rigor");
    fs.mkdirSync(path.join(rigor, "playbooks"), { recursive: true });
    fs.mkdirSync(path.join(rigor, "references"), { recursive: true });
    fs.writeFileSync(path.join(rigor, "playbooks/a.md"), "# a\n");
    fs.writeFileSync(path.join(rigor, "playbooks/b.md"), "# b\n");
    fs.writeFileSync(path.join(rigor, "references/playbooks.md"), "- [a](../playbooks/a.md)\n- [c](../playbooks/c.md)：不存在\n");
    const { output } = runLint(dir);
    assert.match(output, /playbook a has no routing text/);
    assert.match(output, /playbook b is not in/);
    assert.match(output, /lists missing playbook c/);
  });
});

test("the conductor keeps the dispatch gate reachable from its entry file", () => {
  const skill = fs.readFileSync(path.join(root, "skills/agent-conductor/SKILL.md"), "utf8");
  assert.ok(skill.includes("references/dispatch.md"));
  assert.ok(skill.includes("scripts/dispatch-gate.mjs"));
});

test("bare script paths in references/playbooks, broken anchors, and cross-skill cycles are rejected", () => {
  withSkill(goodSkill, (dir) => {
    const refDir = path.join(dir, "skills/sample/references");
    fs.mkdirSync(refDir, { recursive: true });
    fs.writeFileSync(
      path.join(refDir, "guide.md"),
      "# 指南\n\n运行 `python3 scripts/helper.py`，见 [缺失锚点](../SKILL.md#不存在的锚点)。\n",
    );
    const first = runLint(dir);
    assert.equal(first.code, 1, first.output);
    assert.match(first.output, /references\/guide\.md: script path is relative/);
    assert.match(first.output, /references\/guide\.md: broken anchor -> \.\.\/SKILL\.md#不存在的锚点/);

    fs.writeFileSync(path.join(refDir, "guide.md"), "# 指南\n\n见 [other](../../other/SKILL.md)。\n");
    const other = path.join(dir, "skills/other");
    fs.mkdirSync(path.join(other, "agents"), { recursive: true });
    fs.writeFileSync(path.join(other, "LICENSE"), "MIT\n");
    fs.writeFileSync(path.join(other, "agents/openai.yaml"), goodYaml("other", "另一技能"));
    fs.writeFileSync(
      path.join(other, "SKILL.md"),
      '---\nname: other\ndescription: "用于测试循环时。"\n---\n\n# 另一技能\n\n见 [sample](../sample/SKILL.md)。\n',
    );
    const second = runLint(dir);
    assert.equal(second.code, 1, second.output);
    assert.match(second.output, /dependency cycle: other -> sample -> other/);
  });
});
