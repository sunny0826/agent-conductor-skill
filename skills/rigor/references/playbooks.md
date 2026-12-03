# 执行流程目录

先匹配范围再读对应流程；原型、调查、计划、实施、PR 状态和落地是不同任务。

- [autonomous-run](../playbooks/autonomous-run.md)：持续推进一个可检查的完成条件，直到达成或确认受阻
- [autopilot-full](../playbooks/autopilot-full.md)：用户授权独立 PR 队列的全生命周期，单次完整验证 swarm、合并前精准 rebase 并在获证后合并
- [autopilot-stack](../playbooks/autopilot-stack.md)：沿用 autopilot-full 建队列并验证，按需堆叠依赖 PR，停在 verified 交用户落地不合并
- [babysit](../playbooks/babysit.md)：跟进已有 PR 的冲突、审查讨论与 CI；首行声明 `drive`／`threads-only`／`check` 模式
- [bug-fix](../playbooks/bug-fix.md)：在真实表面复现、二分定位根因并验证修复
- [eval](../playbooks/eval.md)：盲测技能或结构变化，由独立评判比较行为
- [feature](../playbooks/feature.md)：先定领域结构与吞吐检查，再实现并验证新功能
- [figure-it-out](../playbooks/figure-it-out.md)：复杂迁移、跨范围调整、持续项目或无窄流程匹配时，按风险设计阶段并用假设、实证与决策记录推进
- [hillclimb](../playbooks/hillclimb.md)：围绕一个固定指标与冻结 harness 反复改进并验证
- [investigation](../playbooks/investigation.md)：只读调查，交付有引证的运行模型或建议，不修改产品
- [multi-phase-plan](../playbooks/multi-phase-plan.md)：只写轻量多阶段／多 PR 计划（含落地序、依赖图、文件边界与三验清单），停在计划不实施
- [opening-a-pr](../playbooks/opening-a-pr.md)：把已完成的改动整理提交并直接开成 Ready PR（≤40 行固定结构）
- [pause-safely](../playbooks/pause-safely.md)：按明确指令安全暂停进行中的工作并留下恢复点
- [perf-issue](../playbooks/perf-issue.md)：基于真实基线 trace 按成本优先顺序定位并改善性能问题
- [prototype](../playbooks/prototype.md)：用隔离一次性原型回答开放的交互、行为或架构选择
- [refactoring](../playbooks/refactoring.md)：先用行为 pin 锁契约，再不改行为地简化结构并降低读者负担
- [runtime-forensics](../playbooks/runtime-forensics.md)：捕获活进程的 CPU、heap、trace 或日志并定位机制，只诊断不修复
- [session-pickup](../playbooks/session-pickup.md)：读取既有轨迹与真实状态，直接从接手点续作而不重做已完成工作
- [shipping](../playbooks/shipping.md)：用户明确要求合并或落地时，独立验证并自底向上合并连续获证段
- [trace-forensics](../playbooks/trace-forensics.md)：分析已有捕获产物并映射源码，不重跑、不自动修复
- [visual-parity](../playbooks/visual-parity.md)：以图像 diff 而非目测证明界面与基线像素一致
- [worktree-cleanup](../playbooks/worktree-cleanup.md)：先用只读脚本盘点 worktree 体积、合并态与 PR 归属（含 Draft PR），核实后清理无用空间

编写或修改技能用独立的 [authoring-a-skill](../../authoring-a-skill/SKILL.md)。
