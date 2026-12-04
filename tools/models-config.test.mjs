import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";

import { root, run } from "./contracts-lib.mjs";

const script = "skills/agent-conductor-setup/scripts/check-models-config.mjs";
const check = (value, ...args) => run(script, JSON.stringify(value), ...args);

function validConfig() {
  return {
    schema_version: 2,
    budget: "balanced",
    catalog_snapshot: "2026-12-01",
    host_machine_id: "machine-1",
    online_machine_ids: ["machine-1"],
    roles: {
      coordinator: { selection: "inherit" },
      architect: {
        selection: "explicit",
        machineId: "machine-1",
        agentConfigId: "cfg-codex",
        modelId: "gpt-6.2-astra",
        reasoningEffort: "high",
        modeId: "agent",
        fastMode: false,
        planMode: true,
        configOptionValues: null,
        evidence: "lody-catalog",
      },
      reviewer: {
        selection: "role",
        agentRoleId: "role-reviewer-1",
        agentRoleMachineId: "machine-1",
      },
      writer: { selection: "inherit" },
    },
  };
}

test("valid schema v2 models config passes", () => {
  const result = check(validConfig(), "--today", "2026-12-04");
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /0 problems, 0 warnings/);
});

test("stale catalog_snapshot (>7 days) emits warning without failing", () => {
  const result = check(validConfig(), "--today", "2026-12-20");
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /warn: catalog_snapshot.*>7 days/);
});

test("schema_version 1 gets explicit migration diagnostic", () => {
  const cfg = validConfig();
  cfg.schema_version = 1;
  const result = check(cfg, "--today", "2026-12-04");
  assert.equal(result.code, 1, result.output);
  assert.match(result.output, /schema_version is 1.*migrate to schema_version 2/);
});

test("coordinator must inherit and cannot carry overrides", () => {
  const cfg = validConfig();
  cfg.roles.coordinator = { selection: "role", agentRoleId: "r1" };
  assert.equal(check(cfg).code, 1);

  const cfg2 = validConfig();
  cfg2.roles.coordinator = { selection: "inherit", modelId: "gpt-6.2-sol" };
  const result = check(cfg2);
  assert.equal(result.code, 1);
  assert.match(result.output, /selection "inherit" cannot set "modelId"/);
});

test("role and explicit selection fields are mutually exclusive", () => {
  const roleWithExplicit = validConfig();
  roleWithExplicit.roles.reviewer.modelId = "gpt-6.2-sol";
  const r1 = check(roleWithExplicit);
  assert.equal(r1.code, 1);
  assert.match(r1.output, /selection "role" cannot combine explicit field "modelId"/);

  const explicitWithRole = validConfig();
  explicitWithRole.roles.architect.agentRoleId = "role-1";
  const r2 = check(explicitWithRole);
  assert.equal(r2.code, 1);
  assert.match(r2.output, /selection "explicit" cannot set "agentRoleId"/);

  const unknown = validConfig();
  unknown.roles.architect.modelId = "catalog_unknown";
  const r3 = check(unknown);
  assert.equal(r3.code, 1);
  assert.match(r3.output, /cannot be "catalog_unknown"/);

  const badEvidence = validConfig();
  badEvidence.roles.architect.evidence = "local-installed";
  const r4 = check(badEvidence);
  assert.equal(r4.code, 1);
  assert.match(r4.output, /evidence must be "lody-catalog"/);
});

test("placeholders, secrets, local paths, shell metachars, and disallowed keys are rejected", () => {
  for (const [mutate, pattern] of [
    [(c) => { c.roles.reviewer.agentRoleId = "<role-id>"; }, /placeholder/],
    [(c) => { c.roles.architect.modelId = "sk-1234567890abcdef"; }, /secret or credential/],
    [(c) => { c.roles.architect.machineId = "/Users/alice/.lody"; }, /local filesystem path/],
    [(c) => { c.roles.architect.modeId = "agent; rm -rf /"; }, /shell metacharacter/],
    [(c) => { c.headers = { Authorization: "x" }; }, /disallowed catalog\/credential key "headers"/],
    [(c) => { c.agents = []; }, /disallowed catalog\/credential key "agents"/],
  ]) {
    const cfg = validConfig();
    mutate(cfg);
    const result = check(cfg, "--today", "2026-12-04");
    assert.equal(result.code, 1, result.output);
    assert.match(result.output, pattern);
  }
});

test("stdin input and usage errors work as documented", () => {
  const ok = spawnSync(process.execPath, [path.join(root, script), "-", "--today", "2026-12-04"], {
    input: JSON.stringify(validConfig()),
    encoding: "utf8",
  });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);

  const bad = spawnSync(process.execPath, [path.join(root, script)], { encoding: "utf8" });
  assert.equal(bad.status, 2);
});
