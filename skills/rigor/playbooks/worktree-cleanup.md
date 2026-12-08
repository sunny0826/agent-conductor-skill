# 核实归属后清理空间

这是直接删除用户本地状态且无代码评审兜底的流程，以下确认门即审查本身。

1. **只读盘点**：先记录 `df -h /`，再运行 `bash <rigor目录>/scripts/worktree-audit.sh [-b <base>] [repo-path]`（参数、默认基线与列含义见 `bash <rigor目录>/scripts/worktree-audit.sh -h`）。仅使用脚本枚举的真实路径，绝不猜路径或扫描私人聊天目录；远端未刷新时注明可能陈旧。
2. **核实人类归属与分桶边界**：审计分类仅为建议。先向操作者核实仍在使用的工作区、活动会话与派生子 worktree；关联 Open／Draft PR（`hold-open-pr`）、含未提交跟踪改动（`hold-wip`）、未合并／`ahead`／已关闭未合并（`review`）或归属不清的目录一律保留。
3. **分级推进与不可逆确认**：
   - **`safe`（干净、已合并、无 `ahead` 且经核实无人使用）**：在操作者明确发起空间清理的授权范围内可直接移除并列明清单；若仅含未跟踪 `scratch:N` 文件，删除前须逐一列明具体文件名（非明确可丢弃的临时产物时停机确认）。
   - **高风险项一律停机确认**：任何 `hold-wip`、正在使用、`review` 目录或未跟踪代码／数据文件，必须先展示 diff 或完整文件名清单，待操作者逐项明确授权后方可删除。
4. **按授权清理并复核**：仅对已确认且获授权路径执行 `git worktree remove`（确认仅为可丢弃的 ignored 残留时再单独清理并 `git worktree prune`，不盲目 `rm -rf`）；本地模拟器、不可用 runtime 与构建缓存（如 macOS 上的 `xcrun simctl` 测试／不可用模拟器、旧 runtime、`DerivedData`、`DeviceSupport` 等）逐项核实后再清理，不默认全删、不自动 `sudo`。结束后重跑 `df -h /` 与 `git worktree list` 核对实际回收空间。

交付清理前后 `df -h /` 与回收空间、已清理路径及每项保留路径的一行理由；缺权限或证据时只交付候选表，不宣称已回收。
