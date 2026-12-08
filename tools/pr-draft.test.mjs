import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";

import { root, run } from "./contracts-lib.mjs";

const script = "skills/rigor/scripts/check-pr.mjs";

const goodBody = `## Why
worktree-audit.sh marked closed unmerged PRs as safe.

## What changed
- Restrict safe bucket to merged PRs without local ahead commits.
- Query all open PRs so teammate PRs stay hold-open-pr.

## Verification
- \`node --test tools/worktree-audit.test.mjs\`: 5/5 passed.
- \`bash -n skills/rigor/scripts/worktree-audit.sh\`: exit 0.
`;

test("valid conventional title and concise ordered PR body pass", () => {
  const withInlineGenerics = goodBody.replace("Restrict safe bucket", "Restrict `Promise<Bucket>` / `<skill>` safe bucket");
  const result = run(script, withInlineGenerics, "--title", "fix(rigor): prevent unsafe worktree cleanup buckets");
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /pr draft: 0 problems/);
});

test("revert type, uppercase scope, autolinks, and standard HTML tags pass while real placeholders still fail", () => {
  const richBody = `${goodBody}\n<details><summary>Log</summary>See <https://example.com/run/1>.</details>\n`;
  const passRes = run(script, richBody, "--title", "revert(CLI): restore previous default flag");
  assert.equal(passRes.code, 0, passRes.output);

  const placeholderRes = run(
    script,
    goodBody.replace("Restrict safe bucket", "Restrict <fill-me> bucket"),
    "--title",
    "fix(UI): keep placeholder detection active",
  );
  assert.equal(placeholderRes.code, 1, placeholderRes.output);
  assert.match(placeholderRes.output, /unresolved placeholder/);
});

test("--file mode parses line-1 title plus body", () => {
  const draft = `feat(lint): validate openai.yaml metadata\n\n${goodBody}`;
  const result = spawnSync(process.execPath, [path.join(root, script), "--file", "-"], {
    input: draft,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("bad titles, over-budget bodies, missing/out-of-order/empty sections, and placeholders fail", () => {
  for (const [title, body, pattern] of [
    ["Update worktree script", goodBody, /must match type\(scope\): subject/],
    ["fix: ok", `${goodBody}${"- extra\n".repeat(35)}`, /over the 40-line budget/],
    ["fix: ok", "## Why\nReason.\n\n## What changed\nChange.\n", /missing required section "## Verification"/],
    ["fix: ok", "## What changed\nChange.\n\n## Why\nReason.\n\n## Verification\nTested.\n", /out of order/],
    ["fix: ok", `${goodBody.replace("## Verification", "## Scope\nNone.\n\n## Verification")}`, /omit empty optional sections/],
    ["fix: ok", `${goodBody}\n## Extra\nNoise.\n`, /unknown section heading/],
    ["fix: ok", `${goodBody.replace("## Verification", "## Tradeoffs\nTODO: explain.\n\n## Verification")}`, /unresolved placeholder/],
    ["fix: ok", `Intro text.\n\n${goodBody}`, /start with ## Why/],
  ]) {
    const result = run(script, body, "--title", title);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, pattern);
  }
});

test("usage errors exit 2", () => {
  const result = spawnSync(process.execPath, [path.join(root, script)], { encoding: "utf8" });
  assert.equal(result.status, 2);
});
