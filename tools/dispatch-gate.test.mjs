import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { root } from "./contracts-lib.mjs";

const gate = path.join(root, "skills/agent-conductor/scripts/dispatch-gate.mjs");
const reviewPackage = "任务包类型：只读审查\n审查 HEAD 快照。\n允许执行的命令：rg。\n完成后最终回执写入 report.md。\n";

function withFiles(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dispatch-gate-"));
  try {
    const paths = {};
    for (const [name, content] of Object.entries(files)) {
      paths[name] = path.join(dir, name);
      fs.writeFileSync(paths[name], typeof content === "function" ? content(paths) : content);
    }
    return fn(paths);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function runGate(...args) {
  const result = spawnSync(process.execPath, [gate, ...args], { encoding: "utf8" });
  return { code: result.status, output: result.stdout + result.stderr };
}

test("pre passes a clean package with a message pointing at it", () => {
  withFiles({
    "package.md": reviewPackage,
    "message.md": (p) => `请读取并执行任务包 ${p["package.md"]}，完成后给出最终回执。\n`,
  }, (p) => assert.equal(runGate("pre", p["package.md"], p["message.md"]).code, 0));
});

test("pre fails when the message is clean but points at another package", () => {
  withFiles({
    "package.md": reviewPackage,
    "message.md": "请读取并执行任务包 /tmp/other-package.md，完成后给出最终回执。\n",
  }, (p) => {
    const result = runGate("pre", p["package.md"], p["message.md"]);
    assert.equal(result.code, 1);
    assert.match(result.output, /does not point at the checked package/);
  });
});

test("pre fails on a package violation even when the message is clean", () => {
  withFiles({
    "package.md": "任务包类型：只读调查\n完成后最终回执。\n",
    "message.md": (p) => `请读取并执行任务包 ${p["package.md"]}，完成后给出最终回执。\n`,
  }, (p) => {
    const result = runGate("pre", p["package.md"], p["message.md"]);
    assert.equal(result.code, 1);
    assert.match(result.output, /unrecognized package type/);
  });
});

test("pre --inline checks one file as package and message", () => {
  withFiles({ "inline.md": reviewPackage, "bad.md": "任务包类型：只读审查\n没有回执要求。\n" }, (p) => {
    assert.equal(runGate("pre", "--inline", p["inline.md"]).code, 0);
    assert.equal(runGate("pre", "--inline", p["bad.md"]).code, 1);
  });
});

test("pre reports an unreadable file as unverifiable", () => {
  assert.equal(runGate("pre", "/nonexistent/package.md", "/nonexistent/message.md").code, 2);
});

test("post compares the delivered text with the checked message", () => {
  withFiles({ "message.md": "正文\n", "same.txt": "正文\n", "polluted.txt": "开场白\n正文\n" }, (p) => {
    assert.equal(runGate("post", p["message.md"], "--sent", p["same.txt"]).code, 0);
    assert.equal(runGate("post", p["message.md"], "--sent", p["polluted.txt"]).code, 1);
  });
});

test("post --sent without a message file lints the delivered message directly", () => {
  withFiles(
    {
      "clean.txt": "请读取并执行任务包 /tmp/pkg.md，完成后给出最终回执。\n",
      "inline.txt": "你是 Reviewer，直接只读审查仓库代码。",
    },
    (p) => {
      assert.equal(runGate("post", "--sent", p["clean.txt"]).code, 0);
      assert.equal(runGate("post", "--sent", p["inline.txt"]).code, 1);
    },
  );
});

test("usage errors exit 2", () => {
  assert.equal(runGate().code, 2);
  assert.equal(runGate("pre", "only-one.md").code, 2);
});

test("pre rejects substring matches like other-package.md when package.md is relative", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dispatch-gate-rel-"));
  try {
    fs.writeFileSync(path.join(dir, "package.md"), reviewPackage);
    fs.writeFileSync(
      path.join(dir, "bad-message.md"),
      "请读取并执行任务包 other-package.md，完成后给出最终回执。\n",
    );
    fs.writeFileSync(
      path.join(dir, "good-message.md"),
      "请读取并执行任务包 ./package.md，完成后给出最终回执。\n",
    );
    const bad = spawnSync(process.execPath, [gate, "pre", "package.md", "bad-message.md"], {
      cwd: dir,
      encoding: "utf8",
    });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout + bad.stderr, /does not point at the checked package/);

    const good = spawnSync(process.execPath, [gate, "pre", "package.md", "good-message.md"], {
      cwd: dir,
      encoding: "utf8",
    });
    assert.equal(good.status, 0, good.stdout + good.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("pre resolves ~/ package pointers against HOME", () => {
  const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "dispatch-gate-home-"));
  try {
    const pkg = path.join(homeDir, "package.md");
    const msg = path.join(homeDir, "message.md");
    fs.writeFileSync(pkg, reviewPackage);
    fs.writeFileSync(msg, "请读取并执行任务包 ~/package.md，完成后给出最终回执。\n");
    const result = spawnSync(process.execPath, [gate, "pre", pkg, msg], {
      encoding: "utf8",
      env: { ...process.env, HOME: homeDir },
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
  } finally {
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
});
