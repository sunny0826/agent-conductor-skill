# 组织可评审提交与 PR

仅在已有提交／推送／开 PR 授权时执行外部动作，否则交付可评审本地结果。

1. **隔离工作树与小步提交**：基于 trunk 在独立 worktree 工作，保持与无关改动隔离，绝不用 `reset --hard` 覆盖未提交工作。只 stage 本轮具体路径，按可验证单元整理为小而独立可落地的提交，不改写共享历史。
2. **提交前精简与自检**：先运行包内 [代码检查](../references/code-review.md) 清理冗余并核对契约，范围内注释与抑制项按 [注释与补丁约束](../references/code-review.md#注释与补丁约束) 处理；标题、正文与提交说明用 [unslop](../../unslop/SKILL.md) 写清。
3. **按契约校验标题与正文**：标题格式、≤40 行预算、6 节固定顺序与大块证据外置遵照 [worker.md](../worker.md)（单核心符号改动在标题点名，`## Why` 以用户目标开篇，`## Tradeoffs` 仅写审阅者会追问的被拒备选方案）；创建前运行 `node <rigor目录>/scripts/check-pr.mjs --title "<title>" <body.md>` 校验通过。
4. **直接开 Ready PR**：独立工作基于 trunk，确有依赖的后续项以父分支为 base。优先使用宿主 PR 工具设 `draft: false`，或 `gh pr create`（不加 `--draft`）直接开为 Ready（可供审阅），仅当用户或任务书明文要求草稿时例外；正文用结构化参数或文件传入，不拼接 shell 字符串。

创建后读回真实 URL 与状态，绝不伪造。创建 PR 不自动启动 [babysit](babysit.md)，也不授权合并；后续收到 PR 审查意见或派发独立复审时，按 [核实审查意见](../references/review-triage.md) 逐条裁决并遵守同目标 **3 轮熔断**。
