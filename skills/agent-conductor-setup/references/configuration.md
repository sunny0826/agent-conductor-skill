# 配置与发现约定（Lody）

## 项目配置（schema_version 2）

读写项目根 `.agent-conductor/models.json`（两配套技能共读，不控制宿主）：

```json
{
  "schema_version": 2, "budget": "inherit", "catalog_snapshot": "2026-10-08",
  "roles": {
    "coordinator": { "selection": "inherit" },
    "architect": { "selection": "explicit", "machineId": "<id>", "agentConfigId": "<id>", "modelId": "<id>", "reasoningEffort": null, "modeId": null, "fastMode": null, "planMode": null, "configOptionValues": null, "evidence": "lody-catalog" },
    "reviewer": { "selection": "role", "agentRoleId": "<id>", "agentRoleMachineId": null }
  }
}
```

- **槽位→模板键**（`agent-conductor/assets/role-skill-instructions.json`）：`coordinator→coordinator`、`architect→architect`、`implementer/verifier→worker`、`reviewer→reviewer`、`writer→writer`。
- **`budget` / `coordinator`**：`budget`（`inherit`/`economy`/`balanced`/`quality`，偏好非费用上限）映射 `runConfig.reasoningEffortValues`（`role` 目录行优先）；`coordinator` 固定 `inherit`，手改非 `inherit` 判失效并提示。
- **取值与校验**：显式仅用 `callable` 组合真实 id 与 `runConfig` 声明值（未声明留 `null` 且派发省）；保存角色前核目录行 `promptPrefix`、模型、推理与权限。Schema、互斥、占位符、路径、shell 元字符与凭据由 `node <本技能目录>/scripts/check-models-config.mjs .agent-conductor/models.json` 校验。

## 选择优先级与调用场景

逐角色顺序：**本次用户选择 → 目录核验有效的项目选择 → 默认 `inherit`**。显式 `inherit` 不被项目覆盖；只改指定角色，预算、范围与授权同沿用。失效或未知报原因由用户选替或回退，不静默降级或恢复旧组合；受影响派发暂缓，独立工作继续。

| 场景 | 行为 |
|---|---|
| conductor 核验 | 建会话映射，有效不重问；默认不落盘不外存 |
| 显式调用 setup | 展当前选择；已有直用，仅新选择批量询问 |

落盘或外存前核授权覆目的地与内容；选角色不证工具或写授权。

## 目录刷新（唯一定义处，两个技能共用）

目录仅会话内有效、不落盘；首次列候选或应用已保存选择时全量发现（仅展示不触发）。同会话复用直到：1. 机器离线、配置不可用或模型消失致派发失败；2. 宿主或机器变化。`catalog_snapshot` 超 7 天交付提示复核（不触发发现）。旧字段 `host_machine_id`、`online_machine_ids` 保留不影响判断。

## 兼容、分级与边界

- **v1 兼容**：`schema_version=1` 保 `budget` 与 `inherit`，旧 `explicit` 判失效按 v2 重选。
- **证据分级**：Lody 分 `callable` / `catalog_unknown`（仅接口接受）。本地兜底 `<本技能目录>/scripts/discover_local.py` 分 `local-installed` / `defined` + `configured` / `catalog`，不升 `callable`；失败报诊断，不自动登录或启服务。
- **保存边界**：完整目录含本地路径，禁入项目配置或外存；未指定不改全局配置、不跑推理、不提权。
