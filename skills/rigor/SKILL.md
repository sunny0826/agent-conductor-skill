---
name: rigor
description: "用于需要跨文件修改、调查或证据交付的非平凡工程任务：匹配包内流程，按相关原则决策，以真实证据交付。闲聊与普通小改动不启用。发现和派发 Agent 用 agent-conductor。"
---

# Rigor

Rigor 匹配工程流程，并在某项决定需要时读取对应原则。发现、配置和调度见 [agent-conductor](../agent-conductor/SKILL.md)。首先区分解释、调查、设计、计划、实施、审查和发布，保留用户指定关口。

每次任务从宿主当前技能目录读取适用 `SKILL.md` 及必要引用，不固定技能版本或沿用旧步骤。多代理协作或需要正式采用对账时按 [当前技能读取与采用核验](../agent-conductor/references/skill-adoption.md) 留证（已有任务表则复用其 `skill_review`，不重复维护状态）；单代理轻量任务直接将实际采用体现在决定、动作与产物中，无需叠加额外台账仪式。

## 先确定可证明的目标

首条回复先用一两句话复述用户目标与满足该目标的最小改动，随后推进；每个子代理任务书（brief）、PR `## Why` 与最终报告均以该目标开篇。需求模糊、措辞偏外行或术语尚未对齐时，先用 [reframe](../reframe/SKILL.md) 框清专业术语与问题边界。

明确完成条件、范围与授权，读取实际项目约定。用户给出具体环境入口（本地配置文件、集群上下文、命令）时，先用该入口验证；被纠正后停止沿用旧入口，不反复探测其他机器。实施前直接追踪现有源码路径与状态归属，涉及历史动机时用 [why](../why/SKILL.md)。先命名数据形状与 [领域结构](references/principles.md#先定数据结构与领域模型)，非机械接口／归属变更用 [architect](../architect/SKILL.md)。可观察的行为分歧应调查或按 [prototype](playbooks/prototype.md) 做隔离原型，不能把可运行的问题交用户猜；真正产品偏好或必需授权仍由用户决定。用户明确选择一个选项（包括「保持默认／不设置」）后，按该选项实现；需要偏离时先说明并取得同意，不用行为相同或防御性理由替代用户决定。提出真实专业判断，坦诚优先于附和——当建议或扩张范围不值当时，直说“不做／不采用”并给理由。

采用哪个原则就先读 [原则清单](references/principles.md) 的完整条目，说明它改变了哪项具体决定，不罗列未用标签。多步工作记录阻塞前置、独立工作流、共享可变状态和最小安全分解；不适用写原因。

## 匹配执行流程

用 [流程目录](references/playbooks.md) 匹配任务，读取对应文件，把实际步骤放入待办，跳过项保留原因。复杂、跨范围、持续推进或没有窄流程匹配时，直接用 [figure-it-out](playbooks/figure-it-out.md) 设计执行，或按授权进入 [autopilot-full](playbooks/autopilot-full.md)／[autopilot-stack](playbooks/autopilot-stack.md)；单一可检验完成条件用 [autonomous-run](playbooks/autonomous-run.md)，不因措辞宏大强行叠多层调度。

只读调查和只做计划不能自动进入实施或开 PR。PR 状态问题选 [babysit](playbooks/babysit.md) 的明确模式；合并请求才选 [shipping](playbooks/shipping.md)，绿 CI 不是独立行为证明。长期工作只用宿主真实活动句柄、事件或定时能力；缺能力交付状态和缺口，不自行启动 Agent CLI 冒充派发或循环。

## 委派与所有权

先区分组织者与参与者。协调者负责派发与整合；执行角色只完成分配给本会话的流程阶段。技能要求候选、独立评判或验证时，由参与者回报需求，协调者按已有授权安排；参与者不自行创建子 Agent，也不把单阶段结果称为完整协作流程。

**启动任何子代理或后台 worker 时**（适用于全部流程），任务书第一行必须写入 `Read <path>/worker.md before anything else.`（其中 `<path>` 为本技能目录的绝对路径，指向 [worker.md](worker.md)），随后只给目标、具体任务与必要文件指针，并按 `worker.md` 向下传递守则。宿主具备子代理能力时，实施类流程（`feature`、`bug-fix`、`perf-issue`、`hillclimb`）坚持委派实施以保持审核分离，不得以少代码协议跳过；协调者对所有子代理交付负责：亲自审阅 diff、核对证据并撰写自己的结论，不转发“已完成”自述。

**按难度匹配推理档位与模型**：按实际可用工具与用户已有配置选择派发，必要时用包内 [setup](../agent-conductor-setup/SKILL.md)，不复制特定宿主路径或硬编码模型名。在用户已配置的模型家族内按任务难度动态升降推理强度：高难或微妙设计／根因任务可升档，常规验证、调度、轮询、胶水打包与机械编辑应降档。最高例外档位仅在用户明确点名，或常规高档对同一任务书连续两次未通过检查时才可启用，并写明触发原因；单纯“任务难”不构成例外。独立性和实际身份须记录；同模型多人不是跨模型。

覆盖／竞赛按 [agent-conductor](../agent-conductor/SKILL.md#并行分片与竞赛)，多方案比较按 [arena](../architect/references/arena.md)，对抗审核用 [interrogate](../interrogate/SKILL.md)。任务包、派发门、事实核对和返工范围按 [派发契约](../agent-conductor/references/dispatch.md) 与 [agent-conductor](../agent-conductor/SKILL.md) 执行。独立写者分离目录／分支，先处理阻塞的共享原语。

返工、重试或队列下一项默认派发干净的新子代理（带齐原任务书、所有后续指令与上轮报告／分支）；仅当强依赖昂贵的现场状态（已有 checkout、未提交改动或运行中进程）时才续用旧子代理。纯文档改动检查内容、链接与格式；若改变可执行契约或生成输入，再验证相应影响。没有委派能力时可自行完成允许的工作，但必须报告要求的独立阶段未完成，不能等不存在的子代理。

## 写清楚与证明结果

使用 [unslop](../unslop/SKILL.md) 写清楚并按读者目的组织结构：先说使用者和维护者看到的实际变化，再给必要技术细节。用户可见的交付回复只写结果、证据和缺口，待办更新、工具步骤与自检旁白留在任务状态或证据文件。只引用实际读过或产生的证据，测量、推导与未知在结论附近标明。范围内注释、抑制项与补丁审查按 [代码检查](references/code-review.md#注释与补丁约束) 执行。

运行与驱动验证用 [真实表面验证](references/verification-surfaces.md)，产品精简审核用 [代码检查](references/code-review.md)，PR 审查意见按 [核实审查意见](references/review-triage.md) 裁决。性能与 Eval 数字先按 [先定门槛再看数字](references/principles.md#先定门槛再看数字) 与 [benchmark-checklist](../benchmark-checklist/SKILL.md) 核对；高代价并发／状态机／解析器不变量按需使用 [create-formal-verification-skill](../create-formal-verification-skill/SKILL.md)。长任务在任务状态或工作记录保留决策轨迹，是否提交由既有授权决定。

任务书或会话授权划定本轮可逆写入范围（如 commit、push、开 Ready PR、分支或安全 worktree 清理），范围内可逆工作自主推进不阻塞人类；未获该项授权前停在本地可评审状态。获得开 PR 授权后，按 [worker.md](worker.md) 与 [opening-a-pr](playbooks/opening-a-pr.md) 创建并校验 PR。无论是否托管，4 类不可逆动作（部署、删数据、强推共享分支、向本次运行外的人员发消息）及合并、全局配置等未授权外部写入始终停机确认（遵照 [worker.md](worker.md)；代码可回滚不等于获得外发消息、生产修改或发布权，调用技能本身不自动授予外部写权限）。观察到技能错误可修本轮授权范围内的说明，其他仓库／全局问题交付建议，不无界扩张。

结论包含目标对照、事实、选择、取舍、证据和开放项；没有真实验证就不报告完成。模式常驻和自动发现按宿主真实能力，不假定一次技能调用会注册常驻模式或改变后续会话。

保留 [MIT 许可](LICENSE)。
