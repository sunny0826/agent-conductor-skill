# 当前技能读取与采用核验

角色提示词只留职责、权限、技能入口与证据责任；流程以当次读取的技能为准，不固版本或复制全文。改角色配置见 [角色接入说明](role-integration.md)。

## 选择、权威源与重读

1. **候选相关性**：协调者按目标、职责与当前宿主目录筛候选，执行者复核可读性与适用性；不单凭执行者自报查漏。只记相关候选与易混排除项，不为凑使用率套技能。
2. **权威源核对**：以权威源（本仓为源码仓）对照执行机安装内容；本地存在、历史摘要或旧同步回执不证最新。获授权修改的工作树可作依据但标未发布，不称他宿主已同步。只读说明不授安装/同步/提交/推送权；无法核实留缺口，不静默用旧文。
3. **动态提取与重读**：从刚读正文提取可核验要求，不硬编码步骤；改名或移除回目录重选。阶段切换、重派或源更新时重读并调未完成步；已完成阶段留当时证据，不追溯判旧违规也不改旧要求。技能更新不扩范围、预算或授权。

## 组织者与参与者

跨角色流程由协调者组织、派发、整合与裁决；架构师、worker、审查者与 writer 守任务包与 `rigor/worker.md` 边界。仅包授权递归派发时，首行传 `Read <path>/worker.md before anything else.` 并守原门槛与所有权；未授权转派遇建候选、交叉审核或独立验证步骤应回报协调者（工具存在或技能写派发≠授权）。单候选或单审查不得宣称完成完整 Arena、Swarm 或跨模型审核。

## 记录与核验

在 [任务状态对账](task-state.md) 的 `tasks[].skill_review` 由协调者唯一维护（执行者只回传事实；单步任务可留简短回执）：

```json
{
  "assessed_by": "coordinator",
  "catalog_evidence": ["宿主目录记录"],
  "selection_reason": "触发理由",
  "skills": [{
    "name": "tdd", "applicability": "required", "reason": "具本地回归路径",
    "reading": {
      "sources": ["skills/tdd/SKILL.md"], "read_at": "2026-10-08T09:00:00+08:00",
      "evidence": ["read_file 回执"],
      "freshness": { "status": "confirmed", "reason": "对照源码仓", "evidence": ["HEAD 一致"] }
    },
    "requirements": [{
      "id": "R1", "expected": "改前失败、改后同命令过", "status": "verified",
      "observed": "改前退 1，改后退 0", "evidence": ["before.log", "after.log"],
      "review": { "by": "coordinator", "evidence": ["核对两次日志"] }
    }]
  }]
}
```

交付前跑统一检查（字段、枚举、读取、最新性与核验结构由 `<agent-conductor目录>/scripts/skill-adoption.mjs` 强制校验）：

```sh
node <agent-conductor目录>/scripts/check-task-state.mjs <task-state.json> --complete
```

检查器不访 Lody、不跑命令、不懂语义，也查不出隐去的候选或要求。协调者须对照目录与产物做语义核验（如 TDD 核两次日志；文档技能核正文与读者目标，不造假日志），自验不冒充独立审查；失败可交付诚实阶段结果，不宣称采用完成。

## 任务后审计

复用已有记录，不建定时任务或新 Agent。抽查漏选、已读未执行、证据不足与强套。分母是**本应触发该技能的任务数**（非总任务或技能数）；分母不可靠时列实例与未知范围，不编采用率；缺历史证据记“未证明”，不断言未使用。
