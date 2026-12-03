# 适配

保留上游核心流程、判断准则与产物契约，面向中文跨宿主环境适配：使用宿主真实工具、路径与用户既有模型配置，移除特定编辑器的专属入口、固定模型名、自动回退、私人转录目录扫描及隐式外部写入权限；缺少能力时如实说明缺口，不因正常自动选择扩大范围或授权。

- **原则与流程完整同步**：覆盖全部 24 条工程原则；编写技能拆为独立的 [authoring-a-skill](../../authoring-a-skill/SKILL.md)；原外部代码清理与界面控制依赖由包内 [代码检查](code-review.md)、[真实表面验证](verification-surfaces.md) 与 [control-ui](../../control-ui/SKILL.md) 承接；高代价不变量按需路由至 [create-formal-verification-skill](../../create-formal-verification-skill/SKILL.md)，模糊术语对齐路由至 [reframe](../../reframe/SKILL.md)。
- **轻量委派与计划体系**：以 [worker.md](../worker.md) 统一向子代理传递持续守则与 Ready PR 规范；移除重型多日编排与固定计划检查器，复杂跨范围任务统一由 [figure-it-out](../playbooks/figure-it-out.md)、[multi-phase-plan](../playbooks/multi-phase-plan.md) 或 [autopilot-full](../playbooks/autopilot-full.md)／[autopilot-stack](../playbooks/autopilot-stack.md) 承接。
- **跨平台只读审校脚本**：提供 `<本技能目录>/scripts/worktree-audit.sh` 盘点 worktree 体积、合并状态与 PR 归属（含 Draft PR），剥离宿主专属聊天转录扫描，删除动作始终保留人工确认门。
- **授权与工具边界**：不强绑特定堆栈工具或外部 watcher CLI；持续巡检依赖宿主真实事件／定时能力，外部提交、推送、合并与删除遵循既有授权，不可逆动作前停机确认。

沿用 [MIT 许可](../LICENSE)。
