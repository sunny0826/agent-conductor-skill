#!/usr/bin/env node
import fs from "node:fs";
import process from "node:process";
import { checkSkillAdoption } from "./skill-adoption.mjs";

const [file, mode] = process.argv.slice(2);
if (!file || (mode && mode !== "--complete") || process.argv.length > 4) {
  console.error("Usage: node check-task-state.mjs <task-state.json> [--complete]");
  process.exit(2);
}
const problems = [];
const fail = (message) => problems.push(message);
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value) => typeof value === "string" && value.trim().length > 0;
const strings = (value) => Array.isArray(value) && value.every(text);
const evidence = (value) => strings(value) && value.length > 0;
const active = (task) => ["pending", "running", "blocked"].includes(task.status);
const overlaps = (a, b) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
const relativePath = (value) => text(value) && !value.startsWith("~/") && !/[\\:*?\[\]{}]/.test(value)
  && value.split("/").every((part) => part && part !== "." && part !== "..");
const TEMPLATE_PLACEHOLDERS = new Set([
  "用户请求或授权需求",
  "可观察验收结果",
  "工作目录或独立工作树",
  "引用该轮原始结果或会话记录",
]);
const USER_CLAIM_RE = /(?:你|用户)已确认|(?:你|用户)的目视确认|用户验收通过|(?:你|用户)已验收|\b(?:you|the user|user)\s+(?:have\s+|already\s+)?(?:confirmed|verified|approved|visually confirmed)\b/i;
const QUOTE_RE = /[“"「『]([^”"」』\n]{2,200})[”"」』]/g;
const GENERIC_QUOTES = new Set([
  "好的", "好", "通过", "完成", "可以", "没问题", "行", "同意",
  "ok", "yes", "lgtm", "done", "pass", "approved",
]);
const stripCore = (value) => value.replace(/[\s\p{P}\p{S}]+/gu, "").toLowerCase();
function hasSpecificUserQuote(value) {
  const quotes = [...value.matchAll(QUOTE_RE)].map((m) => m[1].trim()).filter(Boolean);
  return quotes.some((q) => {
    const core = stripCore(q);
    return core.length >= 4 && !GENERIC_QUOTES.has(core);
  });
}
function extractSessions(refs) {
  const sessions = new Set();
  if (!strings(refs)) return sessions;
  for (const ref of refs) {
    for (const match of ref.matchAll(/(?:lody:\/\/session\/|session:\/\/)([^?\s/#]+)/gi)) {
      sessions.add(match[1]);
    }
  }
  return sessions;
}

function rows(value, label) {
  if (!Array.isArray(value)) { fail(`${label} must be an array`); return []; }
  const ids = new Set();
  return value.filter((row) => {
    if (!object(row) || !text(row.id)) { fail(`${label} entry needs an id`); return false; }
    if (ids.has(row.id)) fail(`${label}: duplicate id ${row.id}`);
    ids.add(row.id);
    return true;
  });
}

let state;
try { state = JSON.parse(fs.readFileSync(file, "utf8")); }
catch (error) { console.error(`Invalid task state: ${error.message}`); process.exit(1); }
if (!object(state)) { console.error("Task state must be an object"); process.exit(1); }
const goals = rows(state.goals, "goals");
const tasks = rows(state.tasks, "tasks");
if (!goals.length) fail("At least one goal is required");
if (mode === "--complete" && !goals.some((g) => g.status === "active")) fail("Completion needs an active goal");

for (const goal of goals) {
  if (!text(goal.source) || TEMPLATE_PLACEHOLDERS.has(goal.source.trim())) {
    fail(`${goal.id}: source must identify the user request or authorized requirement`);
  }
  if (!["active", "superseded"].includes(goal.status)) fail(`${goal.id}: invalid goal status`);
  const checks = rows(goal.acceptance, `${goal.id}.acceptance`);
  if (!checks.length) fail(`${goal.id}: at least one acceptance item is required`);
  for (const check of checks) {
    const label = `${goal.id}/${check.id}`;
    if (!text(check.expected) || TEMPLATE_PLACEHOLDERS.has(check.expected.trim())) {
      fail(`${label}: expected result is required`);
    }
    if (!["pending", "passed", "blocked"].includes(check.status)) fail(`${label}: invalid acceptance status`);
    if (!strings(check.evidence)) fail(`${label}: evidence must be an array of references`);
    if (text(check.observed) && USER_CLAIM_RE.test(check.observed) && !hasSpecificUserQuote(check.observed)) {
      fail(`${label}: user-confirmation claim in observed must include a specific quoted user excerpt`);
    }
    if (check.status === "passed" && (!text(check.observed) || !evidence(check.evidence))) {
      fail(`${label}: passed needs an observed result and evidence`);
    }
    if (mode === "--complete" && goal.status === "active" && check.status !== "passed") {
      fail(`${label}: ${check.status}; cannot claim completion`);
    }
  }
}
for (const task of tasks) {
  const goal = goals.find((g) => g.id === task.goal);
  if (!goal) fail(`${task.id}: unknown goal ${task.goal}`);
  if (goal?.status === "superseded" && active(task)) fail(`${task.id}: active work belongs to superseded goal ${goal.id}`);
  if (!["pending", "running", "blocked", "done", "stopped"].includes(task.status)) fail(`${task.id}: invalid task status`);
  if (!text(task.owner) || !text(task.workspace) || TEMPLATE_PLACEHOLDERS.has(task.workspace.trim())) {
    fail(`${task.id}: owner and workspace are required`);
  }
  if (!strings(task.writes) || !task.writes.every(relativePath)) fail(`${task.id}: writes must be normalized relative paths, without globs`);
  if (!strings(task.constraints)) fail(`${task.id}: constraints must be an array`);
  if (!strings(task.evidence)) fail(`${task.id}: evidence must be an array`);
  if (["done", "stopped"].includes(task.status) && !evidence(task.evidence)) fail(`${task.id}: ${task.status} needs a result or stop acknowledgement`);
  if (task.review_target !== undefined && !text(task.review_target)) fail(`${task.id}: review_target must be a non-empty string`);
  if (task.review_round !== undefined) {
    if (!Number.isInteger(task.review_round) || task.review_round < 1) fail(`${task.id}: review_round must be a positive integer`);
    else if (task.review_round > 3) fail(`${task.id}: review_round ${task.review_round} exceeds the 3-round hard limit (h1..h3)`);
  }
  if (task.rework_round !== undefined) {
    const raw = task.rework_round;
    const match = typeof raw === "string" ? raw.trim().match(/^h([1-9]\d*)$/i) : null;
    const num = Number.isInteger(raw) && raw >= 1 ? raw : match ? Number(match[1]) : null;
    if (num === null) fail(`${task.id}: rework_round must be h1..h3 or 1..3`);
    else if (num > 3) fail(`${task.id}: rework_round ${raw} exceeds the h1..h3 hard limit`);
  }
  if (mode === "--complete" && active(task)) fail(`${task.id}: ${task.status}; work has not reached a terminal state`);
  checkSkillAdoption(task, mode === "--complete" && goal?.status === "active" && task.status !== "stopped", fail);
}
const reviewCounts = new Map();
const independentSessions = new Map();
const authorSessionsByGoal = new Map();
for (const task of tasks) {
  const goal = goals.find((g) => g.id === task.goal);
  if (!goal || goal.status === "superseded" || task.status === "stopped" || !text(task.owner)) continue;
  const owner = task.owner.trim();
  if (/^(?:implementer|worker|architect)(?:$|[-_])/i.test(owner)) {
    const map = authorSessionsByGoal.get(task.goal) ?? new Map();
    for (const sid of extractSessions(task.evidence)) map.set(sid, task.id);
    authorSessionsByGoal.set(task.goal, map);
  }
}
for (const task of tasks) {
  const goal = goals.find((g) => g.id === task.goal);
  if (!goal || goal.status === "superseded" || task.status === "stopped" || !text(task.owner)) continue;
  const owner = task.owner.trim();
  const isReviewer = /^reviewer(?:$|[-_])/i.test(owner);
  const isVerifier = /^verifier(?:$|[-_])/i.test(owner);
  if (!isReviewer && !isVerifier) continue;
  if (isReviewer) {
    const target = text(task.review_target) ? task.review_target.trim() : task.goal;
    const key = `${task.goal}::${target}::${owner.toLowerCase()}`;
    const group = reviewCounts.get(key) ?? [];
    group.push(task.id);
    reviewCounts.set(key, group);
  }
  const authorSessions = authorSessionsByGoal.get(task.goal);
  for (const sid of extractSessions(task.evidence)) {
    const authorTask = authorSessions?.get(sid);
    if (authorTask && authorTask !== task.id) {
      fail(`${authorTask} and ${task.id}: independent ${isReviewer ? "reviewer" : "verifier"} cannot reuse author session (${sid})`);
    }
    const prior = independentSessions.get(sid);
    if (prior && prior !== task.id) {
      fail(`${prior} and ${task.id}: independent review/verification rounds cannot reuse the same reviewer session (${sid})`);
    } else {
      independentSessions.set(sid, task.id);
    }
  }
}
for (const [key, ids] of reviewCounts) {
  if (ids.length > 3) {
    fail(`${ids.join(", ")}: ${ids.length} review rounds on ${key.split("::")[1]} exceeds the 3-round hard limit (h1..h3)`);
  }
}
const writers = tasks.filter((t) => t.status === "running" && strings(t.writes));
for (let i = 0; i < writers.length; i++) {
  for (const other of writers.slice(i + 1)) {
    const task = writers[i];
    if (task.workspace !== other.workspace) continue;
    if (task.writes.some((a) => other.writes.some((b) => overlaps(a.toLowerCase(), b.toLowerCase())))) {
      fail(`${task.id} and ${other.id}: write paths overlap in ${task.workspace}`);
    }
  }
}
for (const problem of problems) console.error(problem);
console.log(`${goals.length} goals, ${tasks.length} tasks, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
