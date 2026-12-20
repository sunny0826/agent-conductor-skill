# agent-conductor-skill

本仓库提供 22 个技能（唯一源：修改先进本仓库再同步宿主副本）。`docs/` 与 `dist/` 不纳入 Git 跟踪。

```bash
mise exec -- python3 tools/package_skills.py
mise exec -- python3 tools/package_skills.py --check --verify-dist
mise exec -- node tools/lint-skills.mjs
mise exec -- bash -n skills/rigor/scripts/worktree-audit.sh
mise exec -- node --test tools/*.test.mjs
mise exec -- python3 -B -m unittest discover -s tools -p "test_*.py"
```

<!-- generated:readme -->
| 技能 | 用途 | 闭包规模 |
|---|---|---|
| [agent-conductor](skills/agent-conductor/SKILL.md) | 组织 Agent 协作完成任务：核对目标和授权，分配角色、拆解依赖、路由子任务、协调执行并以真实结果决定继续、返工或交付。用于用户要求组织多个 Agent、分配工作、协调执行、检查 AI 执行链路或验证任务结果。需要发现本地 Agent、配置角色模型或调整预算时，调用配套 agent-conductor-setup。 | 4 个技能 / 30 个文件 |
| [agent-conductor-setup](skills/agent-conductor-setup/SKILL.md) | 基于 Lody 分页枚举机器、Agent 配置与角色，生成或更新项目级角色模型与推理预算配置。用于发现 Agent/模型、首次配置、调预算或修复调用配置，也供 agent-conductor 任务前调用。 | 1 个技能 / 7 个文件 |
| [architect](skills/architect/SKILL.md) | 先追踪改动触及的全部系统，再比较两种不同结构形状，选定单一状态拥有者、单一做法且调用者最省心的方案。用于架构设计、模块边界或非平凡结构变更；只要求设计时不自动实施。 | 2 个技能 / 11 个文件 |
| [authoring-a-skill](skills/authoring-a-skill/SKILL.md) | 用户要求创建或修改技能时，确定触发范围、产物和权限，写出精简正文并核对引用、依赖与归档；普通文档不启用。 | 2 个技能 / 6 个文件 |
| [benchmark-checklist](skills/benchmark-checklist/SKILL.md) | 核验具体性能主张的瓶颈、公平性、资源上限、正确性、重复性、端到端意义与实际工作。用于执行性能测量、报告提速或退化、据数字选型；不作为普通任务的强制检查。 | 1 个技能 / 3 个文件 |
| [blast-radius](skills/blast-radius/SKILL.md) | 分析改动、迁移或删除模块可能破坏的间接消费方、耦合依赖与跨边界行为，用真实代码检验关键安全假设。用于改动影响评估、仓库/架构迁移准备分析、大重构前摸排连带风险或回答‘这会影响哪里’；不代替完整功能验收，不自动修复产品。 | 1 个技能 / 3 个文件 |
| [clean-ui-copy](skills/clean-ui-copy/SKILL.md) | 清理或优化界面中多余提示条、防御性免责文案、重复解释、占位文本、内部实现泄漏或装饰性眉题时，先按页面与展示层级全量盘点、按删除/折叠/短标签/保留四级裁决并确认，再实施清理、松绑脆测试并复核无误删；长文润色用 unslop，工程门禁与仓库减负用 fkgpt6。 | 1 个技能 / 4 个文件 |
| [control-ui](skills/control-ui/SKILL.md) | 使用项目已有或宿主可用的浏览器、应用控制工具驱动真实 UI，截图并核对交互结果。用于 Web、Electron 与桌面界面的复现、验收和截图交付；不依赖特定编辑器，不生成模拟界面冒充证据。 | 1 个技能 / 4 个文件 |
| [correct](skills/correct/SKILL.md) | 需要把反复踩坑或评审问题固化为仓库规范与防错机制、避免同类错误再犯时，收集重复实例并优先用架构、类型、lint 检查或行为测试消除错误，文档仅保留无法机检的判断规则；单次偏好不升格为全仓约束。 | 1 个技能 / 3 个文件 |
| [create-formal-verification-skill](skills/create-formal-verification-skill/SKILL.md) | 用于针对高代价并发、重试、状态机、解析器或 unsafe 代码建立模型检查/不变量验证技能，或在合并重构后审计已有形式化验证是否漂移；普通测试能覆盖的常规逻辑不触发。 | 1 个技能 / 4 个文件 |
| [create-verification-skill](skills/create-verification-skill/SKILL.md) | 用于建立或审计项目可复用的 verify-项目名 验收技能与功能地图并跑通验证；执行已有验收请直接用项目的 verify 技能，纯解释、只读审查与小修改不触发。 | 2 个技能 / 8 个文件 |
| [fkgpt6](skills/fkgpt6/SKILL.md) | 清理慢测或多余测试、拆除冗余门禁与重型 CI、退役旧调试桩或强行哈希、治理打包膨胀与文档隐形锁以给项目减负时，先实测盘点、按保留/后移/拆除分级确认，再分波清理并做防误删复核；局部代码与注释清理用 rigor 代码检查，防御性 UI 文案清理用 clean-ui-copy。 | 1 个技能 / 4 个文件 |
| [how](skills/how/SKILL.md) | 探索真实源码并给出清晰的架构心智模型，覆盖入口、调用链、数据流、状态归属与模块边界。用于回答“X 如何工作”、修改前代码导读，以及“放在哪里、由谁负责、属于哪一层”；设计动机需历史证据，交由 why 处理。 | 1 个技能 / 3 个文件 |
| [interrogate](skills/interrogate/SKILL.md) | 多模型纯实跑对抗测试：在独立 worktree 并行派发不同模型对抗者尝试用真实执行打破改动或设计，仅保留经主审重跑证实且违背用户意图的发现。用于跨模型深度审查、高风险大改压力测试、找实现盲点或验证方案能否被实跑击穿时；常规单模型 PR 审查不启用，只报告实证发现，不自动修改产品代码或开 PR。 | 3 个技能 / 14 个文件 |
| [no-prose](skills/no-prose/SKILL.md) | 审计或精简面向 Agent 的散文（AGENTS.md、CLAUDE.md、规则与技能）时，先将可机检规则下沉为代码/lint/测试并删死文案，再盲测消融裁剪；防重复错用 correct，工程减负用 fkgpt6。 | 1 个技能 / 3 个文件 |
| [reflect](skills/reflect/SKILL.md) | 从本次会话证据提炼 6 个月后仍成立的持久改进，并路由到现有技能的具体修改。用于用户明确要求 reflect 或会话复盘时；等待用户批准后再落盘，严禁自动开 PR 或 push。 | 1 个技能 / 3 个文件 |
| [reframe](skills/reframe/SKILL.md) | 教给用户其正在构建事物的专业术语，从解决同形问题的邻近学科借词，并用新术语重写原始描述。用于用户需要精准表达需求、拆解模糊想法，或把白话描述转成能直接驱动 Agent 的工程语言时。 | 1 个技能 / 3 个文件 |
| [rigor](skills/rigor/SKILL.md) | 用于需要跨文件修改、调查或证据交付的非平凡工程任务：匹配包内流程，按相关原则决策，以真实证据交付。闲聊与普通小改动不启用。发现和派发 Agent 用 agent-conductor。 | 15 个技能 / 96 个文件 |
| [tdd](skills/tdd/SKILL.md) | 在修复错误或实现新行为前用最小检查证明失败，完成后用同一检查证明通过。用于用户要求 TDD、失败测试或回归测试，或错误存在明确且低成本的本地测试路径时；不为测试路径不清或代价过高的小改动强行搭建测试环境。 | 1 个技能 / 3 个文件 |
| [typescript-best-practices](skills/typescript-best-practices/SKILL.md) | 修改 .ts、.tsx 的类型、接口或外部输入边界时，建模合法状态、校验外部输入并保持穷尽与可观察测试；纯阅读不启用，不为一个检查新增框架或重构无关代码。 | 1 个技能 / 3 个文件 |
| [unslop](skills/unslop/SKILL.md) | 撰写或润色技术文档、RFC、README、PR 描述、提交说明、解释和评审文字时，明确文档目的并用真实符号写清楚，同时清理套话、虚假归因、术语堆积和机械表达；不替代产品 UI 文案规则，不为风格改动代码或逐字引用。 | 1 个技能 / 3 个文件 |
| [why](skills/why/SKILL.md) | 从 commit、PR 讨论与历史材料追溯设计动机与权衡，而非凭现状代码倒推。用于回答“为什么这样写”“当时为何选 Y”、回归缘由、事故复盘或阈值来源；解释当前运行机制用 how。 | 1 个技能 / 3 个文件 |
<!-- /generated -->
