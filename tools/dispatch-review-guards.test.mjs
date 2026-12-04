import assert from "node:assert/strict";
import test from "node:test";

import { run } from "./contracts-lib.mjs";

const checkDispatch = (text) => run("skills/agent-conductor/scripts/check-dispatch.mjs", text);

test("review packages enforce the 3-round review cap and allow rounds 1..3", () => {
  for (const okLine of ["对 PR #55 进行第 3 轮独立只读复审。", "Perform a fresh independent Round 3 review of PR #55."]) {
    const pkg = `任务包类型：只读审查\n\n${okLine}允许只读命令：git diff、读取源码。\n\n回执：approve 或 request changes。`;
    assert.equal(checkDispatch(pkg).code, 0, checkDispatch(pkg).output);
  }
  for (const overCap of [
    "请对 PR #55 进行第 4 轮独立只读复审。",
    "Please perform a fresh independent read-only Round 4 review of PR #55.",
    "本次操作标识 review-pr-55-r10，请核对最新提交。",
  ]) {
    const pkg = `任务包类型：只读审查\n\n${overCap}允许只读命令：git diff、读取源码。\n\n回执：approve 或 request changes。`;
    const result = checkDispatch(pkg);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /3-round/);
  }
});

test("review packages reject in-place worktree updates and same-session continuation", () => {
  for (const bad of [
    "你的 worktree 目前可能停留在 93e8c15，请先执行 git fetch origin 并 git checkout 1122334 复审。",
    "已推送修复提交，请在同一会话继续复审。",
  ]) {
    const pkg = `任务包类型：只读审查\n\n${bad}允许只读命令：git diff、读取源码。\n\n回执：approve 或 request changes。`;
    const result = checkDispatch(pkg);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, /fresh session/);
  }
  const negated = `任务包类型：只读审查\n\n只读核对固定快照 93e8c15。不要执行 git fetch、git pull 或 git checkout。允许只读命令：git diff、读取源码。\n\n回执：approve 或 request changes。`;
  assert.equal(checkDispatch(negated).code, 0, checkDispatch(negated).output);
});

test("read-only review packages require a real target snapshot and resist false positives", () => {
  const base = (body) => `任务包类型：只读审查\n\n${body}\n允许只读命令：git diff、读取源码。\n\n回执：approve 或 request changes。\n`;
  for (const valid of [
    "目标提交 93e8c15。",
    "审查当前 HEAD。",
    "审查 PR #55。",
    "审查 PR#55。",
    "审查 main..HEAD 差异。",
    "审查 origin/main...feature-x。",
    "审查未提交 diff。",
    "Review working tree changes.",
  ]) {
    const res = checkDispatch(base(valid));
    assert.equal(res.code, 0, `${valid} -> ${res.output}`);
  }
  for (const invalid of [
    "只挑代码问题，不修改文件。",
    "We defaced and acceded to nothing here.",
    "检查 src/../docs 目录下的链接。",
    "覆盖 rounds 1..3 和 h1..h3 规则。",
    "核对正则/HEAD/i 是否误匹配。",
    "核对 `/[/]HEAD/` 与 /(HEAD|93e8c15|PR #55)/i 是否过宽。",
  ]) {
    const res = checkDispatch(base(invalid));
    assert.equal(res.code, 1, `${invalid} unexpectedly passed`);
    assert.match(res.output, /target snapshot/);
  }
  const verNoSnap = "任务包类型：验证\n\n允许只读命令：node --test。\n\n回执：输出退出码。\n";
  assert.equal(checkDispatch(verNoSnap).code, 0);
});
