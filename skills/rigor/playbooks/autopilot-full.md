# 独立队列构建并获证后合并

root 拥有 verdict，绝不亲自写 PR 代码。每个 PR 由一位独立 owner 从构建推进到合并；任何代码在未通过独立验证前不得合并。本流程仅在用户明确授权队列全生命周期时执行。

1. **操作者关口优先**：授权仅覆盖队列内条目；用户点名亲自处理的项及队列外 PR 一律停在 merge-ready。请求“先说计划／协议”不等于执行 go。
2. **一 PR 一位独立 owner 并防宕机**：
   - 确定仓库实际 forge（默认 `gh` 等已有 CLI／工具，不强绑外部堆栈工具）；所有 owner、verifier 及其下级代理均以独立新鲜子代理按 [rigor](../SKILL.md#委派与所有权) 派发。
   - 互不依赖的 PR 各自直接基于 trunk 并行推进，不堆叠，保证每项独立落地。
   - 早开 PR（按 [opening-a-pr](opening-a-pr.md) 直接开 Ready，非 Draft）让 CI 与审查并行。完成包内 [代码检查](../references/code-review.md) 与 [注释与补丁约束](../references/code-review.md#注释与补丁约束) 后才算 code-ready；随后 rebase 到当前 trunk、在提交头运行受影响路径检查并汇报 code-ready head，再完成自证、CI 与 [babysit](babysit.md) 后汇报 merge-ready（凡 `babysit` 规定“仅上报不 rebase”处，本流程授权 PR owner 自行 rebase 自己的分支并以精确锚定的 `--force-with-lease` 推送）。后续每次改动均汇报新 head；修复轮次停留在当前 base，除非 trunk 冲突、破坏 CI 或改动了同文件，避免反复重启 CI。
   - **假设环境随时宕机**：启动后尽快 push 并建立只追加决策轨迹，**每完成一个可验证单元立即 push 再开始下一单元**。任何派发者都在记录中保存子代理 ID、当前状态与依据同类任务估算的 `stuck-after` 阈值，方便父代理失联时由 root 探查接管。
   - **`--force-with-lease` 精确锚定与外推停机**：只强推自己负责的分支，必须用 `--force-with-lease=<branch>:<expected-sha>` 锚定上次自己推或接手的精确 SHA；一旦检测到非己方推送，立即停机上报 root。
3. **单次完整验证 Swarm 与严格阻塞准绳**：
   - 在首次 code-ready head 按 [并行分片与竞赛](../../agent-conductor/SKILL.md#并行分片与竞赛) 启动独立验证（重跑 gate、在 [真实表面](../references/verification-surfaces.md) 实证核心行为、审计 diff 并核验 merge-ready 回执）。只有新增行为、重设计或大面积新 diff 才重跑完整 swarm。
   - **增量复验分级**：rebase、解冲突或小修仅派单个 verifier 复验新 head；**纯文案改动（wording-only）免 verifier**。每个新 head 仍须独立绿 CI，未受影响 lane 可按 [shipping](shipping.md) 的 `git patch-id` 规则延续。
   - **严格阻塞准绳**：仅因当前 head 可复现的失败运行、用户会踩到的真实 bug、失败 gate 或本 PR 写错的文档行阻塞。base（trunk 或下层 PR）已有问题不阻塞，除非本 PR 复制或新触发了它；其余非阻塞问题记入 follow-up。
4. **合并准备（`merge prep`）、精准 rebase、特判与 3 次熔断**：
   - 绿 CI 本身绝不构成合并授权；仅合并已获独立验证且在目标 trunk 上通过检验的代码。验证 swarm 启动后进入 **`merge prep`**：合并前先 fetch trunk，判断 trunk 变动是否影响本 patch，需要时 rebase 到当前 trunk、汇报新 head 并重等绿 CI：
     - 存在冲突、双边改动同一文件，或 PR 适用的 CI 检查规则变化 → 必须 rebase 并重等绿 CI。
     - 双边修改 lockfile，但在 merge 结果上执行 frozen install 通过且本 PR 变更的包解析结果与当前 head 一致 → 免 rebase；frozen install 失败则必须 rebase 修复。
     - trunk 改动了本 patch 的调用方或依赖（被调用代码、依赖版本） → 在 merge 结果上运行本 patch 检查，通过即可合并。
     - 其余无交集情况直接合并。
   - **3 次熔断**：若 `merge prep` 之后 trunk 变动迫使发生第 3 次 rebase，立即停机上报 root，由协调者串行排期冲突工作。
5. **Root 层治理、禁放宽与巡检**：
   - 任何放宽门禁的改动（提高预算阈值、新增 allowlist）必须先由 verifier 举证，再由 root 新鲜复核签核，且 owner 的记录须指向该签核位置供验证 lane 核查；**严禁禁用检查或将检查改为 soft-fail**（发现必须立即移除）；绝不旁路 forge 强制要求的人工审批。
   - 在宿主真实事件／定时能力下周期巡检：每轮重读本流程，补齐未汇报 head 或漏记子代理等记录漂移；按真实副作用（提交、推送、轨迹行）而非口头自述判断代理是否卡死——报错、无法启动新轮或超过 `stuck-after` 无新进展（以及首轮巡检仍无 push 且无轨迹的 owner）立刻替换（无需等待旧代理停止落地），正在等 root 或操作者回复的代理不算卡死并及时应答。有实质变化才向用户汇报，无变化保持静默。
6. **立即停机**：收到操作者 stop 指令后立刻向所有 owner 广播零写入指令，各 owner 上报当前位置并保留任务书直至放行。

交付队列状态与各 PR 的 head／verdict、实际合并项、门禁签核及理由、未决操作者关口、follow-up 与轨迹路径；宿主缺少独立或持续能力时如实报告缺口。
