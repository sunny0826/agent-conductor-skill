import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { root } from "./contracts-lib.mjs";

const auditScript = path.join(root, "skills/rigor/scripts/worktree-audit.sh");

function git(cwd, ...args) {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.com",
    },
  });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stdout}${res.stderr}`);
  return res.stdout.trim();
}

function parseRows(output) {
  const rows = new Map();
  for (const line of output.split("\n")) {
    if (!line || line.startsWith("#") || line.startsWith("SIZE\t")) continue;
    const [size, age, merged, dirty, remote, pr, bucket, wt] = line.split("\t");
    rows.set(path.basename(wt), { size, age, merged, dirty, remote, pr, bucket, wt });
  }
  return rows;
}

test("worktree-audit.sh passes bash -n syntax check", () => {
  const res = spawnSync("bash", ["-n", auditScript], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
});

test("worktree-audit.sh -h documents usage, base fallback, and output columns", () => {
  const res = spawnSync("bash", [auditScript, "-h"], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  for (const token of ["Usage:", "MERGED", "DIRTY", "REMOTE", "PR", "BUCKET", "hold-wip", "hold-open-pr", "safe"]) {
    assert.match(res.stdout, new RegExp(token), `missing ${token} in -h output`);
  }
});

test("worktree-audit.sh classifies merged, closed, ahead-after-merge, teammate open PR, and WIP safely", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wt-audit-"));
  try {
    const bare = path.join(tmp, "origin.git");
    const main = path.join(tmp, "main");
    const bin = path.join(tmp, "bin");
    fs.mkdirSync(bin, { recursive: true });

    git(tmp, "init", "--bare", "-b", "main", bare);
    git(tmp, "clone", bare, main);
    fs.writeFileSync(path.join(main, "a.txt"), "base\n");
    git(main, "add", "a.txt");
    git(main, "commit", "-m", "init");
    git(main, "push", "-u", "origin", "main");

    const addWt = (name, { commitMsg, push = true, extraLocalCommit = false, wip = false, scratch = false } = {}) => {
      const wt = path.join(tmp, name);
      git(main, "worktree", "add", "-b", name, wt, "origin/main");
      if (commitMsg) {
        fs.writeFileSync(path.join(wt, `${name}.txt`), `${commitMsg}\n`);
        git(wt, "add", `${name}.txt`);
        git(wt, "commit", "-m", commitMsg);
        if (push) git(wt, "push", "-u", "origin", name);
      }
      if (extraLocalCommit) {
        fs.writeFileSync(path.join(wt, `${name}-extra.txt`), "unpushed\n");
        git(wt, "add", `${name}-extra.txt`);
        git(wt, "commit", "-m", "local after merge");
      }
      if (wip) fs.writeFileSync(path.join(wt, "a.txt"), "dirty tracked edit\n");
      if (scratch) fs.writeFileSync(path.join(wt, "scratch.tmp"), "untracked\n");
      return wt;
    };

    // 1. Merged PR, synced with remote -> safe
    addWt("wt-merged-clean", { commitMsg: "merged feature", push: true });
    // 2. Merged PR, but local commit added after merge -> review (NOT safe!)
    addWt("wt-merged-ahead", { commitMsg: "merged feature", push: true, extraLocalCommit: true });
    // 3. Closed (unmerged) PR -> review (NOT safe!)
    addWt("wt-closed-pr", { commitMsg: "closed experiment", push: true });
    // 4. Teammate open PR (only returned when --author @me is NOT set) -> hold-open-pr
    addWt("wt-teammate-open", { commitMsg: "teammate work", push: true });
    // 5. Draft PR by self -> hold-open-pr
    addWt("wt-draft-pr", { commitMsg: "draft work", push: true });
    // 6. Tracked WIP edit on merged branch -> hold-wip
    addWt("wt-dirty-wip", { commitMsg: "merged with wip", push: true, wip: true });
    // 7. Unmerged branch with scratch file only -> review
    addWt("wt-unmerged-scratch", { commitMsg: "unmerged work", push: false, scratch: true });

    // Mock gh CLI distinguishing --state open (all authors) vs --author @me
    const mockGh = path.join(bin, "gh");
    fs.writeFileSync(
      mockGh,
      `#!/usr/bin/env bash
if [[ "$*" == *"--state open"* ]]; then
  cat <<'EOF'
[
  {"number": 104, "state": "OPEN", "isDraft": false, "headRefName": "wt-teammate-open"},
  {"number": 105, "state": "OPEN", "isDraft": true, "headRefName": "wt-draft-pr"}
]
EOF
elif [[ "$*" == *"--author @me"* ]]; then
  cat <<'EOF'
[
  {"number": 101, "state": "MERGED", "isDraft": false, "headRefName": "wt-merged-clean"},
  {"number": 102, "state": "MERGED", "isDraft": false, "headRefName": "wt-merged-ahead"},
  {"number": 103, "state": "CLOSED", "isDraft": false, "headRefName": "wt-closed-pr"},
  {"number": 105, "state": "OPEN", "isDraft": true, "headRefName": "wt-draft-pr"},
  {"number": 106, "state": "MERGED", "isDraft": false, "headRefName": "wt-dirty-wip"}
]
EOF
else
  echo "[]"
fi
`,
      { mode: 0o755 },
    );

    const res = spawnSync("bash", [auditScript, "-b", "origin/main", main], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    });
    assert.equal(res.status, 0, res.stdout + res.stderr);

    const rows = parseRows(res.stdout);
    assert.equal(rows.get("wt-merged-clean")?.bucket, "safe");
    assert.equal(rows.get("wt-merged-clean")?.pr, "#101/merged");

    assert.equal(rows.get("wt-merged-ahead")?.bucket, "review");
    assert.equal(rows.get("wt-merged-ahead")?.remote, "ahead1");

    assert.equal(rows.get("wt-closed-pr")?.bucket, "review");
    assert.equal(rows.get("wt-closed-pr")?.pr, "#103/closed");

    assert.equal(rows.get("wt-teammate-open")?.bucket, "hold-open-pr");
    assert.equal(rows.get("wt-teammate-open")?.pr, "#104/open");

    assert.equal(rows.get("wt-draft-pr")?.bucket, "hold-open-pr");
    assert.equal(rows.get("wt-draft-pr")?.pr, "#105/draft");

    assert.equal(rows.get("wt-dirty-wip")?.bucket, "hold-wip");
    assert.equal(rows.get("wt-dirty-wip")?.dirty, "wip:1");

    assert.equal(rows.get("wt-unmerged-scratch")?.bucket, "review");
    assert.equal(rows.get("wt-unmerged-scratch")?.dirty, "scratch:1");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
