#!/usr/bin/env node
// Dispatch-package linter. Task packages drift toward suppression openers and
// missing contract terms even when the skill text forbids them, so the shape is
// checked here instead of relying on the writer's discipline alone.
// Usage:
//   node check-dispatch.mjs <dispatch.md | ->            lint a package
//   node check-dispatch.mjs --message <message.md | ->   lint a dispatch message
// "-" reads stdin, so inline packages and messages can be checked without a
// temp file. Message mode is the structural anchor for the "dispatch message
// carries only a pointer and a receipt requirement" rule, preventing
// suppression openers from migrating from packages into covering messages.
//
// The package declares its own type on the leading line, and the value must be
// exactly one of 实施 / 只读审查 / 验证 (or "package type: implementation /
// read-only review / verification"); substring matches would silently accept
// out-of-contract values like 只读调查, so the check is a whitelist.
// Undeclared packages are still rejected (exit 1); the heuristic only decides
// how they are classified.
// Known limits, kept deliberately: in package mode suppression openers are
// only checked in the first three lines; review/verification command
// boundaries are only checked when the type is declared; grant and boundary
// wording variants outside the patterns below read as absent. In message
// mode: light 不-verb boundary phrasing (只挑…，不要修改 / 不要提交) is
// tolerated and only 禁止/严禁/不得/不许 carriers are rejected — the two
// forms sit on one lexical continuum, so tightening would break tolerated
// challenge-role openers; Chinese compounds 不得不/不得已 are exempted from
// the 不得 pattern, though other meta-mentions of audited wording can still
// hit; text appended after an inline package skips the prohibition check
// because the inline form is treated as package content. Message mode
// validates the supplied file, not what the host actually sent; dispatch
// through a host file-input option (Lody --prompt-file) so the checked text is
// the sent text.
import fs from "node:fs";
import process from "node:process";

const args = process.argv.slice(2);
const messageMode = args.includes("--message");
const file = args.find((arg) => arg !== "--message");
if (!file || args.filter((arg) => arg !== "--message" && arg !== file).length > 0) {
  console.error("Usage: node check-dispatch.mjs <dispatch.md | ->  |  --message <message.md | ->");
  process.exit(2);
}

let text;
if (file === "-") {
  try { text = fs.readFileSync(0, "utf8"); }
  catch (error) { console.error(`Cannot read stdin: ${error.message}`); process.exit(1); }
} else {
  try { text = fs.readFileSync(file, "utf8"); }
  catch (error) { console.error(`Cannot read dispatch package: ${error.message}`); process.exit(1); }
}

const problems = [];
const fail = (message) => problems.push(message);
let declaredType = null;

// Shared patterns for both modes.
const workerCharterLine = /^\s*Read\s+\S*worker\.md\s+before anything else\.?\s*$/i;
const packageTypeLine = /^\s*(?:任务包类型|package type)[:：]/i;
const suppressionOpeners = [
  [/只执行任务/, "execution-suppression opener"],
  [/不要.{0,6}思考/, "thought-suppression opener"],
  [/无需思考/, "thought-suppression opener"],
  [/自作主张/, "blanket no-initiative opener"],
  [/不要问.{0,3}问题/, "question-suppression opener"],
  [/\bjust execute\b/i, "execution-suppression opener"],
  [/\bdo(?:n't| not)\s+think\b/i, "thought-suppression opener"],
  [/\bdo(?:n't| not)\s+ask\s+(?:any\s+)?questions?\b/i, "question-suppression opener"],
];

function leadingPackageTypeLine(value) {
  const nonEmpty = value.split("\n").map((line) => line.trim()).filter(Boolean);
  if (!nonEmpty.length) return null;
  if (packageTypeLine.test(nonEmpty[0])) return nonEmpty[0];
  if (workerCharterLine.test(nonEmpty[0]) && nonEmpty[1] && packageTypeLine.test(nonEmpty[1])) {
    return nonEmpty[1];
  }
  return null;
}
const receiptPattern = /(回执|回报|最终[^\n。；]{0,4}(?:报告|回复|结论)|VERDICT|裁决|\bwhen\s+done,?\s+reply\s+with\s*:)/i;
const overCapReviewPattern =
  /(?:第\s*(?:[4-9]|[1-9]\d+)\s*轮[^\n。；]{0,16}(?:审查|复审|审核|终审)|\bround\s*(?:[4-9]|[1-9]\d+)\b[^\n.;]{0,28}\b(?:review|re-?review|audit)\b|\breview(?:[-_][a-z0-9]+)*[-_]r(?:[4-9]|[1-9]\d+)\b)/i;
const sameSessionReviewPattern =
  /(?:(?:同一|原|当前)会话[^\n。；]{0,10}(?:继续)?(?:复审|重审|再审|审查)|(?:worktree|工作树)[^\n。；]{0,24}(?:可能)?停留在)/i;
const stripQuotedRegexes = (value) =>
  value.replace(/\/(?:\[(?:\\.|[^\]\n])*\]|\\.|[^/\n\\]){1,2000}\/[gimsuy]*/g, (m) => {
    const body = m.slice(1, m.lastIndexOf("/"));
    // Strip regex literals (those with alternation, quantifiers, escapes, classes, or explicit flags)
    // while leaving plain filesystem paths like `src/app/main.ts` intact.
    const flags = m.slice(m.lastIndexOf("/") + 1);
    return (/[|{}\[\]\\^$?*+]/.test(body) || (flags.length > 0 && !/\s/.test(body))) ? "" : m;
  });

const reviewSnapshotPatterns = [
  // Commit SHA (7-40 hex chars) requiring at least one digit so English words like "defaced" do not match.
  /(?<![0-9A-Za-z_/-])(?=[0-9a-f]{7,40}(?![0-9A-Za-z_/-]))(?=[0-9a-f]*\d)[0-9a-f]{7,40}(?![0-9A-Za-z_/-])/i,
  // Explicit HEAD reference
  /\bHEAD(?:[~^]\d*)*\b/,
  // PR #N or PR#N
  /\bPR\s*#\d+\b/i,
  // Git diff range a..b or a...b (excluding path traversal like src/../docs, numeric intervals like 1..3, and h1..h3)
  /(?<![0-9A-Za-z_./-])(?!(?:\d+|h\d+)\.\.\.?(?:\d+|h\d+)(?![0-9A-Za-z_./-]))[A-Za-z0-9_][A-Za-z0-9_./-]*\.\.\.?[A-Za-z0-9_][A-Za-z0-9_./-]*(?![0-9A-Za-z_./-])/,
  // Explicit uncommitted / working-tree diff wording
  /(?:未提交|\buncommitted\s+(?:diff|changes?)\b|\bworking\s+tree\b)/i,
];
const hasReviewSnapshot = (value) => {
  // Remove path-traversal segments like `src/../docs` before testing diff-range syntax.
  const withoutTraversal = value.replace(/[A-Za-z0-9_.-]+\/\.\.(?:\/[A-Za-z0-9_.-]+)*/g, " ");
  return reviewSnapshotPatterns.some((pattern) => pattern.test(withoutTraversal));
};

function hasReceiptRequirement(value) {
  if (receiptPattern.test(value)) return true;
  return value.split(/[\n。；，!?！？]/).some((clause) =>
    /^\s*(?:(?:请|完成后|结束后|交付时)\s*回传(?!了|过)\s*[:：]?\s*[^\s:：]|回传\s*[:：]\s*[^\s:：])/.test(clause));
}

if (messageMode) {
  // Dispatch-message mode: the message must carry a pointer to the package
  // file (or be an inline package led by its type declaration) plus a receipt
  // requirement, and no suppression openers or boundary clauses — boundaries
  // live in the package, where they are linted for consistency.
  const inlinePackage = leadingPackageTypeLine(text) !== null;
  // A `.md` path alone is not a package pointer: an incidental document path
  // inside a task body must not count as a package pointer. Require an
  // execution/package cue before a path on the same line, and inspect later
  // paths as well so context docs do not mask the real pointer.
  const pointerPattern = /(?:[~/]|[.]{1,2}\/|[A-Za-z]:\\)[^\s，。；）)"'《》`]*\.md/gi;
  const hasPointer = [...text.matchAll(pointerPattern)].some((match) => {
    const lineStart = text.lastIndexOf("\n", match.index) + 1;
    const prefix = text.slice(lineStart, match.index);
    return /(?:任务包|\bpackage\b|请(?:完整)?(?:读取并)?执行|请(?:完整)?读取|先完整读|\bexecute\b)/i.test(prefix);
  });
  if (!hasPointer && !inlinePackage) {
    fail("dispatch message has no package pointer — point at the package file path, or inline the full package led by its 任务包类型 declaration");
  }
  if (!hasReceiptRequirement(text)) {
    fail("no receipt requirement (回执 / 回报 / 回传要求 / 最终报告 / 最终回复 / 最终结论 / 裁决) in the dispatch message");
  }
  for (const [pattern, label] of suppressionOpeners) {
    if (pattern.test(text)) {
      fail(`${label} /${pattern.source}/ in dispatch message — replace with decidable boundaries in the package: commands, paths, exemptions`);
    }
  }
  if (!inlinePackage && /(禁止|严禁|不得(?!不|已)|不许)/.test(text)) {
    fail("dispatch message carries prohibition/boundary clauses (禁止/严禁/不得/不许) — boundaries belong in the package, keep the message to pointer plus receipt requirement");
  }
  const strippedMessage = stripQuotedRegexes(text);
  if (overCapReviewPattern.test(strippedMessage)) {
    fail("review round exceeds the 3-round cap (h1..h3 / Round 1..3) — stop patching and adjudicate via Harvest Packet or escalate");
  }
  if (sameSessionReviewPattern.test(strippedMessage)) {
    fail("review dispatch reuses an existing session/worktree — open a fresh session pinned to the new snapshot SHA");
  }
  for (const problem of problems) console.error(problem);
  console.log(`dispatch message: ${problems.length} problems`);
  process.exit(problems.length ? 1 : 0);
}

// 1. Package type declaration. The declaration leads the package (first
// non-empty line); extra or misplaced declaration lines are rejected. The
// value is matched exactly against the three contract values rather than
// substring matching, which would accept out-of-contract values (e.g. 只读调查).
// A package that both implements and verifies declares 实施 (the stronger class).
const typeLines = [...text.matchAll(/^\s*(?:任务包类型|package type)[:：]\s*(.+?)\s*$/gim)];
if (typeLines.length === 0) {
  fail("no package-type declaration — lead with 任务包类型：实施 / 只读审查 / 验证");
} else {
  if (!leadingPackageTypeLine(text)) {
    fail("package-type declaration must be the first line of the package (or immediately follow the optional worker.md charter line)");
  }
  if (typeLines.length > 1) {
    fail(`duplicate package-type declaration (${typeLines.length} lines) — keep exactly one leading line`);
  }
  const value = typeLines[0][1];
  const normalized = value.trim().toLowerCase();
  if (/^(?:实施|implementation)$/.test(normalized)) declaredType = "implementation";
  else if (/^(?:只读审查|read[- ]?only review|review only)$/.test(normalized)) declaredType = "review";
  else if (/^(?:验证|verification)$/.test(normalized)) declaredType = "verification";
  else fail(`unrecognized package type "${value}" — use 实施 / 只读审查 / 验证`);
}
const isBounded = declaredType === "review" || declaredType === "verification";

// 2. Strip slash-delimited regex literals of the form /(...)/flags before
// pattern matching, so a review package that quotes an audited regex (e.g.
// the grant patterns of this very script) is not read as granting writes.
// Only alternation/quantifier bodies (containing | or {) are stripped; prose
// paths and parentheses survive.
const stripped = stripQuotedRegexes(text);

// 3. Suppression openers. Global "just execute, don't think" lines are not
// decidable boundaries; the first three lines are where they appear in
// practice (known limit: a suppression line placed fourth or later passes).
const opener = stripped.split("\n").slice(0, 3).join("\n");
for (const [pattern, label] of suppressionOpeners) {
  if (pattern.test(opener)) {
    fail(`${label} /${pattern.source}/ — replace with decidable boundaries: commands, paths, exemptions`);
  }
}

// 4. Every package needs a receipt channel so completion claims stay checkable.
// 最终{0,4}(报告|回复|结论) covers wording like 最终完整报告 / 最终回复 /
// 最终结论 seen in real packages.
if (!hasReceiptRequirement(stripped)) {
  fail("no receipt requirement (回执 / 回报 / 回传要求 / 最终报告 / 最终回复 / 最终结论 / 裁决) — completion claims need a checkable channel");
}

// 5. Write grants. Sentences that merely prohibit or deny a write ("git push
// 一律禁止", "作者没有 git push", "do not commit") are stripped first, and so
// are sentences that describe a third party's actions or claims (被审…声明 /
// 核对作者是否…) — a review package verifying someone else's boundary must
// not read as granting it. File-write grants (只能改…文件 / 只拥有…文件 /
// 唯一写入) classify a package as implementation even without VCS wording;
// writing a designated report file does not.
const negation = /(不要|禁止|不得|不许|一律不|没有|并未|未曾|never|forbidden|do not|don'?t)/i;
const thirdParty = /(被审|作者|对方|声称|声明|是否)/;
const clauseSplit =
  /(?=[，,]\s*(?:但|不过|不要|禁止|不得|不许|而|你?(?:可以|允许|能够)|请|but\b|except\b|do not\b|don'?t\b|never\b|you (?:may|can)\b|please\b))/i;
const affirmative = stripped
  .split(/[\n。；!?！？]/)
  .filter((sentence) => sentence.trim() && !thirdParty.test(sentence))
  .flatMap((sentence) => sentence.split(clauseSplit))
  .filter((clause) => clause.trim() && !negation.test(clause))
  .join("\n");
const vcsGrants = /(git (commit|push|merge)|gh pr (create|merge)|提交你改的|开(一个|一条)?.{0,8}PR|创建.{0,6}PR|合并(进|到|入).{0,20}(main|主分支|主干))/i.test(affirmative);
const fileGrants = /(只能?改[^\n。；]{0,6}文件|只拥有[^\n。；]{0,4}文件|唯一写入|可写的?文件|允许你?(?:写|改)[^\n。；]{0,6}文件)/.test(affirmative);
const heuristicGrants = vcsGrants || fileGrants;

let grantsWrites;
if (declaredType === "implementation") grantsWrites = true;
else if (isBounded) {
  if (heuristicGrants) {
    fail("declared read-only/review but the text grants writes — fix the type or the grants");
  }
  grantsWrites = heuristicGrants;
} else grantsWrites = heuristicGrants;

if (grantsWrites) {
  if (!/(自身执行|再分工|重派|回报协调者|worker\.md)/.test(stripped)) {
    fail("implementation package lacks an execution-identity term (自身执行 / 确需再分工先回报协调者重派 / worker.md)");
  }
  if (!/(失败基线|相对基线|无新增失败|预存失败|已知失败)/.test(stripped)) {
    fail("implementation package lacks a failure baseline (失败基线 / 相对基线无新增失败 / 预存失败)");
  }
}

// 6. Command boundary for declared review/verification packages: the allowed
// command list (or an explicit "runs no commands") must be stated, not just
// implied by ordered instructions or a bare mention of the word — executors
// otherwise treat the package as open-ended. Boundary headers need a colon so
// prose that merely mentions 验证命令/命令边界 does not pass.
if (isBounded &&
    !/(?<![不莫])允许[^\n。；]{0,12}(?:命令|执行|运行|搜索|只读)|(?:可用|可以|能够)[^\n。；]{0,60}(?:命令|执行|运行)|(?:命令边界|验证命令)[^\n。；]{0,30}[:：]|在[^\n。；]{0,30}运行[:：]|不要?(?:执行|运行|跑)(?:任何)?命令|(?:allowed|permitted|verification) commands?|command boundary|(?:runs?|execute) no commands/i.test(stripped)) {
  fail("review/verification package lacks a command boundary (允许执行的命令… / 不执行任何命令 / 验证命令在…运行：)");
}

// 7. Review target snapshot, round cap, and fresh-session boundary for read-only review packages.
if (declaredType === "review") {
  if (!hasReviewSnapshot(stripped)) {
    fail("review package lacks a verifiable target snapshot (commit SHA, HEAD, PR #N, diff range a..b, or explicit uncommitted-diff wording)");
  }
  if (overCapReviewPattern.test(stripped)) {
    fail("review round exceeds the 3-round cap (h1..h3 / Round 1..3) — stop patching and adjudicate via Harvest Packet or escalate");
  }
  if (sameSessionReviewPattern.test(stripped) || /\bgit\s+(?:fetch|pull|checkout|switch|reset)\b/i.test(affirmative)) {
    fail("review dispatch reuses or mutates an existing session/worktree — open a fresh session pinned to the new snapshot SHA");
  }
}

for (const problem of problems) console.error(problem);
console.log(`dispatch package: ${grantsWrites ? "implementation" : "read-only"}${isBounded ? " (declared bounded)" : declaredType ? ` (declared ${declaredType})` : ""}, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
