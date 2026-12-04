---
name: agent-conductor-setup
description: "基于 Lody 发现全部 Agent 和模型，配置角色模型与推理预算：分页枚举 Lody 的机器、Agent 配置（含推理档位）与 Agent 角色，让用户选择角色组合与预算，生成项目级角色配置。用于用户要求发现 Agent 或模型、首次配置、更新角色模型、调整预算或修复调用配置；也供 agent-conductor 在任务组织前调用。"
---

# Agent Conductor Setup · 基于 Lody 的 Agent 与模型配置

Lody 是权威目录：发现须**以 Lody 接口为主、分页穷尽**，不以本地扫描或稀疏候选冒充；本地扫描仅 Lody 不可用时兜底（见附录）。

两条原则：
1. **完整发现**：机器、Agent 配置、Agent 角色均沿 `nextCursor` 翻至无游标（或为空），不得截断。
2. **不替用户决定**：按 [选择优先级与调用场景](references/configuration.md#选择优先级与调用场景) 复用已有选择；仅需新选择时列选项由用户定。零回执故障切换沿用已核目录中同职责可用配置，注原因即可。

## 0. 快速路径

读 `.agent-conductor/models.json`：有效时按 [调用场景](references/configuration.md#选择优先级与调用场景) 分显式设置与 conductor 执行前核验，按 [目录刷新](references/configuration.md#目录刷新唯一定义处两个技能共用) 判是否执行第 2 步；缺失或失效进第 1 步。

## 1. 确认宿主与上下文

无筛选调用 `lody_session_create_options` 取当前配置、机器 id 与项目（`coordinator` 及 `inherit` 来源）；在线态由第 2 步给出。非 Lody 宿主走附录兜底并声明范围不完整。

## 2. Lody 全量发现（分页穷尽）

依次翻页穷尽 `lody_catalog`（`limit=100`）：
1. `lody_catalog(action: "machines")`：全部机器与在线状态。
2. `lody_catalog(action: "agent_configs")`（不加 `query`）：提 `id`、`name`、`agentType`、`machineId` 及 `runConfig`（模型列表、配置级 `reasoningEffortValues`、`modes`、`fastMode`、`planMode`；单模型档位以返回为准，缺用配置级）。
3. `lody_catalog(action: "agent_roles")`：角色、可用状态/原因及目录行模型、推理、权限与 `promptPrefix`。

会话内按 **机器 → 配置 → 模型**（`machineId + agentConfigId + modelId`）汇总并记快照时间（不落盘）。以实际返回判可用性：在线且明确可用标 `callable`，字段缺或状态未识别标 `catalog_unknown` 并报条数（不臆造字段、不把未知当无模型）。角色标 `role`（目录行覆手动参数）。目录仅证接口接受，不做推理/费用/质量实测。

## 3. 复用选择与批量询问

按 [选择优先级与调用场景](references/configuration.md#选择优先级与调用场景) 建映射。确需新选择时按机器压摘要（每配置一行：名称、模型数、代表模型；另列可用角色与预设模型，全清单按需展开），用**一次批量询问**确认：

- **角色组合**：`inherit` / 角色（`agentRoleId`）/ 显式组合（仅 `callable`）；**`coordinator` 固定 `inherit`**。
- **落点项目**（需入项目且无既有约定时问）：机器随组合或角色目录行确定，本项只选该机项目（本机默认当前项目，跨机默认纯 chat），经 `lody_session_create_options(machineId=<落点机器>, localProjectQuery=...)` 解析 id。
- **预算**：继承 / 节省 / 均衡 / 高质量（映射至 `runConfig.reasoningEffortValues`）。
- **范围与外部记忆**：仅本会话 / 写入 `.agent-conductor/models.json`；外部记忆默认不存（已有授权覆本次时不重问）。

失效组合报原因由用户选替或回退，不按模型名猜价或能力。conductor 普通任务自动核验建会话映射，不重设有效角色。

| 角色 | 职责 | 选择依据 |
|---|---|---|
| coordinator | 分流、拆解、汇总与授权 | 固定 `inherit`（主会话） |
| architect | 结构设计、边界与方案比选 | 擅长系统设计与跨模块推演 |
| implementer | 主力实现与跨模块改动 | 匹配预算主力编码，忌超轻量 |
| reviewer | 方案反证、代码与契约审查 | 新会话；`T2` 二席用异家族只读角色 |
| verifier | 独立验证、测量与辅助 | 权限匹配独立会话，不复用实施 |
| writer | 文档与交付说明 | 匹配表达能力与用户偏好 |

## 4. 校验与保存

按 [配置约定](references/configuration.md) 生成 `schema_version=2`（仅 `callable` 写显式，`catalog_unknown` 不写；留失效与 unknown 诊断）。有落盘授权时原子替换 `.agent-conductor/models.json`（保无关字段）并运行：

```sh
node <本技能目录>/scripts/check-models-config.mjs .agent-conductor/models.json
```

有外存授权仅存摘要（数量、角色选择与时间），不存完整目录。

## 5. 应用与交付

经 `lody_session_create`（单条或 `items`）派发：显式传 `machineId + agentConfigId + modelId` 及声明的可选参数；角色传 `agentRoleId`（多机加 `agentRoleMachineId`）且**不传模型/配置/推理覆盖**；需入项目传 `workContext`；`inherit` 省覆盖；权限不超授权。交付在线/离线机器数、配置/角色/组合/`catalog_unknown` 数、角色选择、预算与范围（落盘附链）；不宣称切主会话模型或做推理实测。

## 附录：非 Lody 宿主本地兜底

Lody 不可用时运行只读脚本（参数与隔离测试见 `python3 <本技能目录>/scripts/discover_local.py --help`），交付注明范围不完整：

```sh
python3 <本技能目录>/scripts/discover_local.py --project <项目绝对路径>
```

只输白名单元数据，不推理、不启代理、不印凭证。证据分级：`local-installed` / `defined` + `configured` / `catalog`（均不等于 `callable`；无派发接口不跑 `exec`/`-p` 探测）。
