# 核实归属后清理空间

这是少数直接删除用户本地状态且没有代码评审兜底的流程，以下确认门即审查本身。

1. **只读盘点与脚本审计**：先记录 `df -h /`，再运行只读脚本 `bash <本技能目录>/scripts/worktree-audit.sh [-b <pr-base-ref>] [repo-path]`。不传 `-b` 时默认对照 `origin/HEAD`（依次回退 `origin/main`、`origin/master`）判定 `MERGED`；若项目 PR 合入其他集成分支，显式传 `-b origin/<branch>`。脚本直接从 `git worktree list --porcelain` 读取真实路径（绝不手打猜路径，不扫描私人聊天目录），按体积倒序输出 `SIZE / AGE / MERGED / DIRTY / REMOTE / PR / BUCKET / WORKTREE`；远端未刷新时注明可能陈旧。
2. **桶分类只是建议，不是删除授权**：向操作者核实仍在使用的固定工作区、活动会话与后台子工作（某些由活动会话派生的 sibling worktree 不会出现在主列表中）。**Open PR 与 Draft PR 同样持有 worktree（`hold-open-pr`），一律保留不可删除。**归属不清或不可恢复的内容先保留并写明原因。
3. **不可逆丢失前停机确认**：`wip:N` 表示有 N 处已跟踪未提交改动，必须展示 diff 并等操作者明确决定；`scratch:N` 表示未跟踪临时文件，删前列出具体文件名确认；任何删除操作均须取得具体授权，“scratch／cache”命名本身不构成授权。
4. **清理已确认路径并复核收益**：仅对确认无人使用且获授权的 worktree 执行 `git worktree remove`（确认仅为可安全丢弃的 ignored 构建残留时再单独清理并 `git worktree prune`，不盲目 `rm -rf` 未知目录）。Branch refs 会保留，不丢失已提交历史。结束后重跑 `df -h /` 与 `git worktree list` 核对实际回收空间。
5. **模拟器与构建缓存单独核实**：模拟器、旧 runtime、`DerivedData`、包缓存等逐项确认当前工具与使用状态后再按授权清理，不默认 `delete all`，不自动 `sudo`。

交付清理前后 `df -h /` 与回收空间、实际清理路径、每项保留路径的一行理由（关联 PR／未提交改动／活动归属）；缺权限或证据时只交付候选表，不宣称已回收。
