# 任务状态对账

用于多写者、目标纠正、多轮验收或实施后审查/验证关口（真机/设备验收、发布、部署必建；单步不强制）。复用项目已有记录导出同构 JSON，或从 [模板](../assets/task-state.json) 复制到证据目录，不建竞争计划。协调者唯一更新，子任务只回传证据，不要求提交或外存。

## 更新时机与字段

- **派发前**：`goals` 记用户来源 `source`，`acceptance` 记完整场景与 `expected`（Agent 提议不冒充用户原话；独立审查与用户关口单列）。`tasks` 绑目标、owner、工作区、`writes`（声明检查非文件锁；同 checkout 共用 `workspace`，独立 worktree 分开，跨仓/符号链接先解析真实归属）与约束，含协调者自身写入；审查/返工可附 `review_target`、`review_round`（`1..3`）与 `rework_round`（`h1..h3`）。
- **纠正与交接**：改目标旧项标 `superseded`、新目标另建 id，拿停止回执再标 `stopped`（已完成留 `done`）。写交接等旧 owner 停/完成回执，协调者不替活跃写者改其占用文件。
- **验收（不缩目标、不删失败项）**：证据覆完整 `expected` 才标 `passed`。笼统“验收通过”“没问题了”≠逐项过；小样本只记小样本项，完整路径留 `pending`/`blocked`（不把 19 文件目标缩成 11 文件）。改范围须用户授权更新目标，禁删失败项变绿。“用户/目视确认”须附原话，日志/截图/退出码属产物证据；未跑项留 `pending`/`blocked`。
- **技能采用**：`tasks[].skill_review` 按 [当前技能读取与采用核验](skill-adoption.md) 留证，跨角色由协调者收口。

## 检查入口

派发、改目标或交接后运行，交付前加 `--complete`：

```sh
node <agent-conductor目录>/scripts/check-task-state.mjs <task-state.json> [--complete]
```

普通模式允许 `pending`/`blocked`；`--complete` 要求活动目标验收全过、任务终结且采用核验齐备（未过可交带缺口阶段报告）。脚本只检结构，不跑命令、不读引用、不中止进程也不判语义等价，协调者须亲读产物核对版本、场景与授权。
