# 构建验证队列，交用户落地

完整执行 [autopilot-full](autopilot-full.md) 流程，但任何 owner 与 root 均不执行合并、不开启 auto-merge、不关闭 PR，仅改动以下两处：

1. **用“停在 verified”替代合并步骤**：当队列中各 PR 在当前 head 通过独立验证且远端 CI 全绿后立即停止，将已获证的 PR 移交操作者亲自落地。**移交后未经操作者明确放行，任何代理不得再向这些分支 push。**周期巡检的每次 tick 提示都必须显式引用本文件，确保每轮巡检始终看到 no-merge 规则而不漂移。
2. **按需堆叠（并行规则的唯一例外）**：**只有真正构建在另一 PR 代码之上的 PR 才将其设为父分支**，其余互不依赖的 PR 仍一律直接基于 trunk，不强行拉成一条长链。堆叠 PR 按 [opening-a-pr](opening-a-pr.md) 以父分支为 base；rebase 时子 PR 变基到父 PR 分支、栈底 PR 变基到 trunk。下层 PR 出现新 head 时由负责方 restack 上层 PR，并按 [shipping](shipping.md) 的 `git patch-id` 规则判定上层 verdict 是否有效保留（失效则按增量规则复验）。

交付每项 PR 的链接、当前 head、依赖基线（trunk 或父 PR）、verdict 及签核／未决项（替代已合并列表）；缺少落地授权绝不在结尾悄悄合并。
