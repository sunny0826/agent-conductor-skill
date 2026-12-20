import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";

import { root, run } from "./contracts-lib.mjs";
import { validateReviewReport } from "../skills/agent-conductor/scripts/check-review-report.mjs";

const SCRIPT = "skills/agent-conductor/scripts/check-review-report.mjs";
const checkReport = (text) => run(SCRIPT, text);

function runStdin(text) {
  const res = spawnSync(process.execPath, [path.join(root, SCRIPT), "-"], {
    input: text,
    encoding: "utf8",
  });
  if (res.error) throw res.error;
  return { code: res.status, output: res.stdout + res.stderr };
}

function makeApproveReport() {
  return `# 审查报告

\`\`\`yaml
schema: review.v1
verdict: APPROVE
round: R2
head_sha: 1234567890abcdef
base_sha: fedcba0987654321
blocking: 0
non_blocking: 0
probes_dir: null
clean_worktree: true
\`\`\`

| ID | 级别 | 一句话后果 | 位置 | 证据 | 本轮动作 |
|---|---|---|---|---|---|
| - | - | 无阻塞与非阻塞问题 | - | E0 复跑绿 | 直接收口 |

## 已跑验证
- \`git status --porcelain\`：空输出，退出码 0。

## 未验证项
- 无
`;
}

function makeBlockingCard(id, overrides = {}) {
  const fields = [
    ["定位", overrides.location ?? "`src/store.ts:42`（`save()` -> `writeAtomically()`）"],
    ["后果", overrides.impact ?? "非法 key 导致目标文件写入半截损坏。"],
    ["证据", overrides.evidence ?? "E0 探针 `~/.agent-conductor/tasks/demo/scratch/probes-R1/repro.mjs` 退出码 `1`，输出 `ERR_CORRUPT`。"],
    ["最小改法", overrides.minimal_fix ?? "在 `writeAtomically()` 前校验 key 并拒绝路径分隔符。"],
    ["不变量边界（Must NOT break）", overrides.invariant ?? "保持合法 ASCII key 的现有落盘路径与返回结构不变。"],
    ["同类排查（Sibling Sweep）", overrides.sibling_sweep ?? "一并核对 `src/store.ts:90` `remove()` 与 `src/cache.ts:18` 同类拼接点。"],
    ["验收门槛（Fix Done When）", overrides.done_when ?? "`node ~/.agent-conductor/tasks/demo/scratch/probes-R1/repro.mjs` 退出码 `0`。"],
  ];
  const lines = fields
    .filter(([label]) => !overrides.omit || !label.startsWith(overrides.omit))
    .map(([label, val]) => `- **${label}**：${val}`);
  return `### \`${id}\` 越界 key 破坏落盘\n\n${lines.join("\n")}\n`;
}

function makeRequestChangesReport(yamlOverrides = {}) {
  const yaml = {
    schema: "review.v1",
    verdict: "REQUEST_CHANGES",
    round: "R1",
    head_sha: "abc1234",
    base_sha: "def5678",
    blocking: "2",
    non_blocking: "1",
    probes_dir: "~/.agent-conductor/tasks/demo/scratch/probes-R1",
    clean_worktree: "true",
    ...yamlOverrides,
  };
  const yamlLines = Object.entries(yaml).map(([k, v]) => `${k}: ${v}`).join("\n");
  return `# 审查报告

\`\`\`yaml
${yamlLines}
\`\`\`

| ID | 级别 | 一句话后果 | 位置 | 证据 | 本轮动作 |
|---|---|---|---|---|---|
| \`R1-B1\` | Blocking | 越界 key 破坏落盘 | \`src/store.ts:42\` | E0 探针退出 1 | 本轮必修 |
| \`R1-B2\` | Blocking | 并发重试丢回执 | \`src/queue.ts:71\` | E1 闭合调用链 | 本轮必修 |
| \`R1-N1\` | Non-blocking | 冗余临时变量 | \`src/store.ts:120\` | E1 源码 | 不改，入台账 |

## Blocking

${makeBlockingCard("R1-B1")}
#### \`R1-B2\` 并发重试丢回执

- **Location**: \`src/queue.ts:71\` (\`dispatch()\` -> \`retry()\`)
- **Impact**: Concurrent retry drops acknowledgement callback.
- **Evidence**: E1 static trace confirms upstream guard does not lock the queue map.
- **Minimal Fix**: Guard \`pending.set\` with per-key mutex.
- **Must NOT break**: Existing single-worker retry order and timeout error code.
- **Sibling Sweep**: Check \`src/queue.ts:115\` \`cancel()\` for the same map race.
- **Fix Done When**: \`node --test test/queue-race.test.mjs\` exits 0.

## Non-blocking

> 默认不改 · 仅入 Harvest Packet · 严禁同轮顺手改动 · 复审不升格

- \`R1-N1\` \`src/store.ts:120\` 冗余临时变量可留后续清理。

## 已跑验证
- \`git status --porcelain\`：空输出，退出码 0。

## 未验证项
- 无
`;
}

test("valid APPROVE report with 0 blocking passes via CLI and exported validator", () => {
  const report = makeApproveReport();
  const cli = checkReport(report);
  assert.equal(cli.code, 0, cli.output);
  assert.equal(validateReviewReport(report).ok, true);
});

test("valid REQUEST_CHANGES report with 2 complete Blocking cards and 1 Non-blocking passes", () => {
  const report = makeRequestChangesReport();
  const cli = checkReport(report);
  assert.equal(cli.code, 0, cli.output);
  assert.equal(validateReviewReport(report).ok, true);
});

test("stdin mode (-) validates both valid and invalid reports", () => {
  const ok = runStdin(makeApproveReport());
  assert.equal(ok.code, 0, ok.output);
  const bad = runStdin("# no yaml header here\n");
  assert.equal(bad.code, 1, bad.output);
  assert.match(bad.output, /missing .*yaml/i);
});

test("missing YAML header fails", () => {
  const res = checkReport("# Review\n\nEverything looks good.\n");
  assert.equal(res.code, 1);
  assert.match(res.output, /missing .*yaml/i);
});

test("invalid verdicts such as PASS or Changes Requested fail", () => {
  for (const verdict of ["PASS", "Changes Requested", "LGTM"]) {
    const res = checkReport(makeRequestChangesReport({ verdict }));
    assert.equal(res.code, 1, `verdict ${verdict} unexpectedly passed`);
    assert.match(res.output, /verdict must be APPROVE or REQUEST_CHANGES/);
  }
});

test("APPROVE with blocking > 0 fails", () => {
  const res = checkReport(makeRequestChangesReport({ verdict: "APPROVE" }));
  assert.equal(res.code, 1);
  assert.match(res.output, /APPROVE requires blocking === 0/);
});

test("REQUEST_CHANGES with blocking === 0 fails", () => {
  const report = makeApproveReport().replace("verdict: APPROVE", "verdict: REQUEST_CHANGES");
  const res = checkReport(report);
  assert.equal(res.code, 1);
  assert.match(res.output, /REQUEST_CHANGES requires blocking >= 1/);
});

test("missing any one of the 7 required Blocking fields fails", () => {
  const fieldPrefixes = [
    "定位",
    "后果",
    "证据",
    "最小改法",
    "不变量边界",
    "同类排查",
    "验收门槛",
  ];
  for (const omit of fieldPrefixes) {
    const report = `# 审查报告

\`\`\`yaml
schema: review.v1
verdict: REQUEST_CHANGES
round: R1
head_sha: abc1234
base_sha: def5678
blocking: 1
non_blocking: 0
probes_dir: ~/.agent-conductor/tasks/demo/scratch/probes-R1
clean_worktree: true
\`\`\`

${makeBlockingCard("R1-B1", { omit })}
`;
    const res = checkReport(report);
    assert.equal(res.code, 1, `missing field ${omit} unexpectedly passed`);
    assert.match(res.output, /missing required field/);
  }
});

test("duplicate Blocking IDs and duplicate Non-blocking IDs fail", () => {
  const dupBlocking = makeRequestChangesReport().replace("#### `R1-B2`", "#### `R1-B1`");
  const resB = checkReport(dupBlocking);
  assert.equal(resB.code, 1);
  assert.match(resB.output, /duplicate Blocking ID "R1-B1"/);

  const dupNonBlocking = makeRequestChangesReport({ non_blocking: "2" }).replace(
    "- `R1-N1` `src/store.ts:120` 冗余临时变量可留后续清理。",
    "- `R1-N1` `src/store.ts:120` 冗余临时变量可留后续清理。\n- `R1-N1` `src/store.ts:130` 另一处重复 ID。",
  );
  const resN = checkReport(dupNonBlocking);
  assert.equal(resN.code, 1);
  assert.match(resN.output, /duplicate Non-blocking ID "R1-N1"/);
});

test("cross-round ID reuse (ID round prefix mismatching yaml.round) fails", () => {
  const mismatch = makeRequestChangesReport({ round: "R2" });
  const res = checkReport(mismatch);
  assert.equal(res.code, 1);
  assert.match(res.output, /does not match yaml\.round "R2"/);
});

test("clean_worktree: false fails", () => {
  const res = checkReport(makeApproveReport().replace("clean_worktree: true", "clean_worktree: false"));
  assert.equal(res.code, 1);
  assert.match(res.output, /clean_worktree must be true/);
});

test("probes_dir empty string fails, null is allowed for pure E1 REQUEST_CHANGES, and null fails when E0 probe is cited", () => {
  const emptyProbes = checkReport(makeRequestChangesReport({ probes_dir: '""' }));
  assert.equal(emptyProbes.code, 1);
  assert.match(emptyProbes.output, /probes_dir must be null or a non-empty path/);

  const e0WithNull = checkReport(makeRequestChangesReport({ probes_dir: "null" }));
  assert.equal(e0WithNull.code, 1);
  assert.match(e0WithNull.output, /E0 probe evidence requires a non-empty probes_dir/);

  const pureE1 = `# 审查报告

\`\`\`yaml
schema: review.v1
verdict: REQUEST_CHANGES
round: R1
head_sha: abc1234
base_sha: def5678
blocking: 1
non_blocking: 0
probes_dir: null
clean_worktree: true
\`\`\`

${makeBlockingCard("R1-B1", { evidence: "E1 静态调用链证实上游未做长度校验，可直接触发越界。" })}
`;
  const e1Ok = checkReport(pureE1);
  assert.equal(e1Ok.code, 0, e1Ok.output);
});

test("bad CLI usage or missing file exits with code 2", () => {
  const noArgs = spawnSync(process.execPath, [path.join(root, SCRIPT)], { encoding: "utf8" });
  assert.equal(noArgs.status, 2);
  const missing = spawnSync(process.execPath, [path.join(root, SCRIPT), "/nonexistent/review-report.md"], { encoding: "utf8" });
  assert.equal(missing.status, 2);
});
