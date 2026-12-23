# 派发契约

所有正式实施、审查、验证子会话以及全部 Lody/MCP 派发均须遵循本页完整流程（含 `dispatch-gate`）。仅同会话内不写仓库且不充当正式审查／验证门的轻量只读探测或 `eval` 脱敏副本，可免落盘 `package.md`/`message.md` 与 `dispatch-gate`，改用极简启动（`Read <path>/worker.md before anything else.` + 目标 + 只读任务与文件指针）；严禁把正式审查、验证或写任务伪装为轻量探测以绕过派发门。

## 任务包与消息

包须写清目标、范围、边界、输入、完成条件、验证方法、最终回执地址、执行身份（是否授权按 `rigor/worker.md` 递归派发；未授权自执行或回报协调者），以及执行者与协调者的检查分工。优先给可读路径，无法共享时内联全文。

- **落盘与首行**：包保留至验收关闭（不放自动清理目录），首行声明 `任务包类型：实施`、`任务包类型：只读审查` 或 `任务包类型：验证`（既实施又验证声明 `实施`）。传递 worker 宪章时，允许首行写 `Read <path>/worker.md before anything else.`，紧接第二行写 `任务包类型：...`。
- **底线与核对**：任务书门槛即全部门槛，不加检增轮；仅当前 HEAD 失败或可触发缺陷阻塞，预存问题一行报。执行者动手前须核对包内代码断言，不符即停报；需用技能时写目标宿主可读路径或内联规则。
- **消息与重读**：禁令用可判定边界（命令、路径、豁免），消息只载包指针与回执要求。技能源中途更新后下次派发前重读（长会话核部署副本 `SKILL.md` 哈希）；重读不替派发门。

## 派发门

```sh
GATE=<agent-conductor目录>/scripts/dispatch-gate.mjs
node "$GATE" pre <package.md> <message.md>                      # 发送前：包、消息、指针
node "$GATE" pre --inline <message.md>                          # 内联任务包
node "$GATE" post <message.md> --session <id>                   # 发送后：用 lody CLI 核对首条
node "$GATE" post <message.md> --sent - [--role-prefix <text>]  # 无 lody CLI 时喂入 MCP 读回首条
node "$GATE" post --session <id>                                # 无消息文件时补验首条（无 CLI 改 --sent -）
```

退出码：`0` 通过，`1` 违规，`2` 无法核实。契约规则由 `<agent-conductor目录>/scripts/dispatch-gate.mjs` 调用 `<agent-conductor目录>/scripts/check-dispatch.mjs` 与 `<agent-conductor目录>/scripts/check-sent-dispatch.mjs` 强制校验。

1. 创建前须通过 `pre`（退出 `0`）；`post --session` 不替 `pre`。
2. 原样发送已检文件（如 Lody `--prompt-file <message.md>`）；仅收字符串时原样传入并用 `node <agent-conductor目录>/scripts/check-dispatch.mjs --message -` 复检，禁转抄或加开场白。
3. 派发后即跑 `post`：退出 `1`（违规/污染）须取消子会话、重检新文件重发；退出 `2` 若因 `PATH` 缺 `lody` CLI，改用宿主 MCP（如 `lody_session_history`）读回子会话首条用户消息，经 `--sent - [--role-prefix <text>]` 复验；仍无法核实时留缺口并查角色 `promptPrefix` 或读取故障，不据此取消或判过。

## 派发前核对事实

用实际命令核实断言，无法核实的标交执行者核对或不写：

- **环境与样本**：核分支、checkout、路径、依赖与基线（`fetch` 后 pin commit）；脏工作树用暂存区或纯净快照跑门禁。涉历史/外部数据先取真实样本（构造样本仅单测，不作真实链路验收）；静态约束、运行态、权限、他会话回执与设计基准以源码实测为准。
- **基线与自洽**：验收脚本先自证失败非零退出；命令不与禁令冲突，瞬态副作用写豁免。派发记失败基线（判相对无新增失败）；共享 checkout 并行写者只检各自范围，全范围放集成串行跑。
- **工具与外操作**：标工具实态（已确认／不可用／`unknown`，父有≠子有）。Git 提交/推送显式授权（缺省禁）；外部保存单一责任人；审批被拒回传内容与原因，不绕过或换人重试。

### 范围增量、回执与续用规则

- **范围变更**：冻结后变更标授权来源（用户原话/Agent 推导），超授权先确认（审查过≠授权）；改已审方案或增新契约/命令/链路/交互的已授权增量继承同级独立审查（大小由审查者判）；改目标先停旧任务再改包。
- **回执与切配置**：回执截断读落盘报告；超窗零回执且无产物则取消旧会话并查副作用。同配置零回执最多重试一次即切同职责可用配置并注原因；仅改预算/档位或用户指定角色才确认。
- **会话续用**：新工作、重试、队列、独立审查与验证默认开新会话；仅同返工循环（`h1..h3`）或保高迁移成本现场时续用，续用复核不计独立审查（停机不算复用）。

## 审查与验证派发

声明客观快照（HEAD SHA/暂存区指纹/diff 范围）、完成条件与防过度防御边界，不附作者自辩；精简审查派发无需重复粘贴角色前缀已有禁令；审查期冻结范围，改动即作废重开。

- **MCP 隔离与上下文省流**：派发只读审查会话时，Lody `lody_session_create` 须显式传 `mcpServerIds: []`（防止继承项目默认选中的无关外部 MCP 占满起手基线）。若任务包附带截图目录，写明核心改动对应的 1–2 张关键截图，提示审查者按需抽查，不批量通读全目录。
- **输出契约与增量复核**：代码审查报告遵循 [review-contract.md](review-contract.md) 输出 `review.v1` 格式，落盘或回传前用 `node <本技能目录>/scripts/check-review-report.mjs <report.md>` 机检；R2/R3 复审按 `Fast-Verify` 协议仅核验上轮保留探针、已采纳阻塞项与 `prev_sha..head_sha` 增量 diff（严禁升格上轮 Non-blocking 或构造二阶极限假设）。
- **COI 与零污染**：本轮写者、集成者、参审方案的架构师/反证会话、及读过作者推理的协调者丧失独立审查/验证资格；每轮开新会话（外部记忆不作当前事实），严禁 `session_chat` 复审或审查 worktree `git fetch/pull/checkout`。
- **主审裁决与 3 轮熔断**：协调者主审裁决，仅当前 HEAD 失败或可触发缺陷阻塞（预存一行报），非阻塞入台账（Harvest Packet）直接收口，不回传讨 `Approve`。单目标上限 **3 轮**（`h1..h3`）；补丁引二阶复杂度时优先回退收窄。
- **只读零写入作废与失败探针保留**：写明命令边界与瞬态豁免；临时探针仅放仓库外 `probes_dir`（如 `~/.agent-conductor/tasks/<任务>/scratch/probes-R1/`），`REQUEST_CHANGES` 时保留最小失败探针供修复方复跑与下轮重放，`APPROVE` 后再清理。只读零写入作废判据为「审后 `git status --porcelain` 与审前一致且源码/配置/Git 状态零修改」，不因仓外探针已清净的瞬态落盘冤枉重跑。
- **结构化通道**：按会话身份挂接的通道先预检身份，不可预检或未过时预写降级条款（改文本报告并声明）；身份失败即降级，格式失败修正重传一次再降级。
