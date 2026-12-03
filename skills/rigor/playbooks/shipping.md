# 独立验证后自底向上合并

前提是用户明确授权 merge／land／ship 或 merge-when-ready；Babysit、绿 CI 或机器人批准均不等于独立验证和合并权。

1. **固定 forge 并独立验证每个 PR**：确定仓库实际 forge（默认 `gh` 等可用 CLI／工具，不强绑外部堆栈工具）与自底向上 PR 列表。每个 PR 由非作者、非集成者的独立 verifier 在 [真实表面](../references/verification-surfaces.md) 对比 parent 与 head 实测用户路径，并记录实际身份与 `PASS`、`PASS+NOTES` 或 `FAIL`。缺独立验证能力须如实报告，不宣称安全；对外发表评语须已有授权。
2. **只取自底向上连续获证段（含解耦逃生规则）**：从最低未合并 PR 向上走到第一个非 `PASS`／`PASS+NOTES` 的 PR 即停，其下方为本次落地段，顶端为上限（ceiling）。未验证 PR 上方的已验证 PR 原则上等待；**解耦逃生规则**：若该上层 PR 的分支既不包含也不依赖下层未验证代码，可将其 patch 移回 trunk，**先针对 trunk 重新取得新 verdict**（旧 verdict 是在下层代码之上验证的，trunk 不含该代码），再作为独立 PR 合并。
3. **核对 verdict 仍覆盖当前代码**：合并前对比 verdict SHA 与当前 head 的 `git patch-id`。若差异仅在测试、文档或 lint 配置，且依赖构建的 lane 在旧 SHA 连续构建两次对比新 SHA 一次后证明构建产物仅含可解释噪声（两次旧构建间同样出现的差异，或嵌入 commit SHA，并逐文件列明噪声），该 lane 结论可保留；无构建产物的 dev session 无法证明一致，必须重跑，其余实质漂移均需重验。新改动本身仍须刷新检查与审查。
4. **自底向上一次合并一个，并核验落地基线**：始终合并当前最低未合并 PR（按项目约定选择 merge／squash），绝不跳层。合并命令返回后**必须读回 forge 状态**（如 `state`、`mergedAt`、`baseRefName`），确认已真实 `MERGED` 且 **`baseRefName === trunk`**——既防止把刚进 merge queue 或刚开启 `--auto` 当成已合并，也防止误合并进父分支而非 trunk。仅对当前 head 已获证的底项按需开启 auto-merge。每合并一项后，fetch 远端、将原以该分支为 base 的下一项 retarget 到 trunk、把其 patch 移到新 trunk 上并用 `--force-with-lease` 推送，再按第 3 步核验 verdict 与新 checks 后合并。
5. **落地期间保持拓扑稳定**：除第 4 步推进下一项外，不改栈内其他分支或 base。父 PR 合并后子 PR 的 base 自动迁往 trunk 属正常行为，不是待修复故障；若队列或合并卡住，先查因再改动。使用宿主真实 watcher／定时能力观察，最终判定以 forge `mergedAt`／`state` 为准。
6. **抵达上限即停**：连续获证段全部落地后停止；延长落地段必须回到第 1 步重新取得独立 verdict。

交付本次获证段与上限、每项 PR 的 verdict 与验证者身份、实际合并项与读回确认（含 `baseRefName`）、以及下一缺口所需条件。
