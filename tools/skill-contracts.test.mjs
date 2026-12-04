import assert from "node:assert/strict";
import test from "node:test";

import { run } from "./contracts-lib.mjs";

function state() {
  return {
    goals: [{ id: "G1", source: "User: verify the two-bundle report contains 19 files", status: "active",
      acceptance: [{ id: "A1", expected: "Two bundles and report: 19 files", status: "pending", observed: "", evidence: [] }] }],
    tasks: [{ id: "T1", goal: "G1", owner: "worker", workspace: "checkout-1", status: "running",
      writes: ["src/model.py"], constraints: ["No external downloads"], evidence: [],
      skill_review: { assessed_by: "coordinator", catalog_evidence: ["catalog.json"],
        selection_reason: "This fixture exercises task ownership and goal acceptance", skills: [] } }],
  };
}
const checkState = (value, ...args) => run("skills/agent-conductor/scripts/check-task-state.mjs", JSON.stringify(value), ...args);

test("in-progress state is valid but cannot be delivered as complete", () => {
  assert.equal(checkState(state()).code, 0);
  const result = checkState(state(), "--complete");
  assert.equal(result.code, 1);
  assert.match(result.output, /A1.*pending/);
});
test("user correction invalidates active work for the superseded goal", () => {
  const value = state();
  value.goals[0].status = "superseded";
  const result = checkState(value);
  assert.equal(result.code, 1);
  assert.match(result.output, /T1.*superseded/);
  value.tasks[0].status = "stopped";
  value.tasks[0].evidence = ["session://worker stop acknowledgement"];
  assert.equal(checkState(value).code, 0);
});
test("coordinator cannot claim a concurrent worker-owned path", () => {
  const value = state();
  value.tasks.push({ ...value.tasks[0], id: "T2", owner: "coordinator", writes: ["src"] });
  const result = checkState(value);
  assert.equal(result.code, 1);
  assert.match(result.output, /T1.*T2.*overlap/);
  value.tasks[0].status = "stopped";
  value.tasks[0].evidence = ["session://worker stop acknowledgement"];
  assert.equal(checkState(value).code, 0);
});
test("independent workspaces may use the same relative path", () => {
  const value = state();
  value.tasks.push({ ...value.tasks[0], id: "T2", workspace: "checkout-2" });
  assert.equal(checkState(value).code, 0);
});
test("completion requires observed results and evidence for every acceptance item", () => {
  const value = state();
  value.tasks[0].status = "done";
  value.tasks[0].evidence = ["checks.json"];
  value.goals[0].acceptance[0].status = "passed";
  assert.equal(checkState(value, "--complete").code, 1);
  Object.assign(value.goals[0].acceptance[0], { observed: "Two bundles and report: 19 files", evidence: ["inventory.json"] });
  assert.equal(checkState(value, "--complete").code, 0);
  value.goals[0].acceptance.push({ id: "A2", expected: "Independent review", status: "blocked", observed: "dispatch failed", evidence: [] });
  const result = checkState(value, "--complete");
  assert.equal(result.code, 1);
  assert.match(result.output, /A2.*blocked/);
});
test("malformed or empty state cannot pass", () => {
  for (const value of [{}, { goals: [], tasks: [] }, { goals: null, tasks: [] }]) {
    const result = checkState(value);
    assert.equal(result.code, 1);
    assert.match(result.output, /goals|goal/);
  }
});
test("unknown goals, duplicate task ids and ambiguous paths are rejected", () => {
  for (const [change, diagnostic] of [
    [(s) => { s.tasks[0].goal = "missing"; }, /unknown goal/],
    [(s) => { s.tasks.push({ ...s.tasks[0] }); }, /duplicate id/],
    [(s) => { s.tasks[0].writes = ["../src/model.py"]; }, /normalized relative paths/],
    [(s) => { s.tasks[0].writes = ["src/*.py"]; }, /without globs/],
    [(s) => { s.tasks[0].status = "stopped"; }, /stop acknowledgement/],
  ]) {
    const value = state();
    change(value);
    const result = checkState(value);
    assert.equal(result.code, 1);
    assert.match(result.output, diagnostic);
  }
});

test("reviewer tasks enforce the 3-round h1..h3 limit and reject same-session reuse", () => {
  const mkReview = (id, session, extra = {}) => ({
    id, goal: "G1", owner: "reviewer", workspace: `wt-${id}`, status: "done",
    writes: [], constraints: ["Read-only review"], evidence: [`lody://session/${session}?workspace=ws`],
    ...extra,
  });
  const valid = state();
  valid.tasks.push(
    mkReview("R0", "sess-cancelled", { status: "stopped" }),
    mkReview("R1", "sess-1", { review_round: 1, review_target: "PR#55" }),
    mkReview("R2", "sess-2", { review_round: 2, rework_round: "h1", review_target: "PR#55" }),
    mkReview("R3", "sess-3", { review_round: 3, rework_round: "h2", review_target: "PR#55" }),
    mkReview("R4-other-pr", "sess-4", { review_round: 1, review_target: "PR#56" }),
  );
  assert.equal(checkState(valid).code, 0, checkState(valid).output);

  const fourthRound = structuredClone(valid);
  fourthRound.tasks.push(mkReview("R4", "sess-5", { review_target: "PR#55" }));
  assert.equal(checkState(fourthRound).code, 1);
  assert.match(checkState(fourthRound).output, /exceeds the 3-round/);

  for (const [extra, diagnostic] of [
    [{ review_round: 4 }, /review_round.*3-round/],
    [{ rework_round: "h4" }, /rework_round.*h1\.\.h3/],
  ]) {
    const bad = state();
    bad.tasks.push(mkReview("R-bad", "sess-bad", extra));
    const result = checkState(bad);
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, diagnostic);
  }

  const reused = state();
  reused.tasks.push(mkReview("R1", "same-reviewer-uuid"), mkReview("R2", "same-reviewer-uuid"));
  const reuseResult = checkState(reused);
  assert.equal(reuseResult.code, 1, reuseResult.output);
  assert.match(reuseResult.output, /cannot reuse the same reviewer session/);
});

test("verifier fresh-session, cross-role COI, user-claim quotes, template placeholders, and path hygiene are enforced", () => {
  const coi = state();
  coi.tasks[0].evidence = ["lody://session/author-sess?workspace=ws"];
  coi.tasks.push({
    id: "V1", goal: "G1", owner: "verifier", workspace: "wt-v1", status: "done",
    writes: [], constraints: ["Read-only"], evidence: ["lody://session/author-sess?workspace=ws"],
  });
  const coiRes = checkState(coi);
  assert.equal(coiRes.code, 1, coiRes.output);
  assert.match(coiRes.output, /cannot reuse author session/);

  const unquotedClaim = state();
  unquotedClaim.goals[0].acceptance[0].observed = "用户已确认功能通过";
  assert.equal(checkState(unquotedClaim).code, 1);
  assert.match(checkState(unquotedClaim).output, /specific quoted user excerpt/);

  const genericClaim = state();
  genericClaim.goals[0].acceptance[0].observed = '用户已确认“好的”';
  assert.equal(checkState(genericClaim).code, 1);

  const quotedClaim = state();
  quotedClaim.goals[0].acceptance[0].observed = '用户已确认“两个导出包和 19 个文件核对无误”';
  assert.equal(checkState(quotedClaim).code, 0, checkState(quotedClaim).output);

  const placeholder = state();
  placeholder.goals[0].source = "用户请求或授权需求";
  assert.equal(checkState(placeholder).code, 1);

  const tilde = state();
  tilde.tasks[0].writes = ["~/src/model.py"];
  assert.equal(checkState(tilde).code, 1);

  const caseCollision = state();
  caseCollision.tasks.push({ ...caseCollision.tasks[0], id: "T2", owner: "worker-2", writes: ["SRC/Model.py"] });
  assert.equal(checkState(caseCollision).code, 1);
  assert.match(checkState(caseCollision).output, /overlap/);
});
