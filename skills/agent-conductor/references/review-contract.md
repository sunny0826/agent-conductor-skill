# Review Contract v1（`review.v1`）

代码审查报告采用双层结构，让主审 10 秒扫读拍板、修复方一次修净（杜绝修一漏一、删探针、顺手改 Nit 与 R2/R3 无效重跑）。落盘或回传前用机检校验：

```sh
node <本技能目录>/scripts/check-review-report.mjs <report.md | ->
```

退出码：`0` 通过，`1` 违规，`2` 用法或读取错误。

## Layer 1：10 秒决策头

报告顶部必须以首个 `yaml` 代码块开头，紧接 10 秒决策表。

### 必填 YAML 头

```yaml
schema: review.v1
verdict: REQUEST_CHANGES   # APPROVE | REQUEST_CHANGES
round: R1                  # R1 | R2 | R3
head_sha: 1234567890abcdef
base_sha: fedcba0987654321
blocking: 1                # APPROVE 必须为 0；REQUEST_CHANGES 必须 >= 1
non_blocking: 1            # 非负整数
probes_dir: ~/.agent-conductor/tasks/<任务>/scratch/probes-R1   # 纯 E1 或 APPROVE 可为 null；不可为空串
clean_worktree: true       # 必须为 true（审后仓库状态与审前一致）
```

### 10 秒决策表与全局 ID 规则

| ID | 级别 | 一句话后果 | 位置 | 证据 | 本轮动作 |
|---|---|---|---|---|---|
| `R1-B1` | Blocking | 越界输入导致状态落盘损坏 | `src/store.ts:42` | E0 探针退出 `1` | 本轮必修 |
| `R1-N1` | Non-blocking | 冗余分支略增阅读负担 | `src/store.ts:88` | E1 源码 | 不改，入台账 |

- **跨轮唯一 ID**：Blocking 固定 `R<轮>-B<序>`（`^R[1-3]-B\d+$`），Non-blocking 固定 `R<轮>-N<序>`（`^R[1-3]-N\d+$`）。
- **轮次绑定**：本轮所有 ID 前缀必须与 `yaml.round` 一致，报告内无重复，**严禁跨轮复用旧 ID**（例如 `R2` 仅用 `R2-B*`/`R2-N*`）。

## Layer 2：一次修净详情区

### Blocking 修复卡（每条强制 7 个原子字段）

标题格式 `### \`R<轮>-B<序>\` <简短标题>`（或 `####`），卡片数量必须等于 `yaml.blocking`，每条必须齐全以下 7 项（兼容英文标签）：

- **定位**（`Location`）：`file:line` + 完整调用链。
- **后果**（`Impact`）：当前 HEAD 可触发的具体失败、数据、安全或契约后果。
- **证据**（`Evidence`）：E0 精确命令、退出码、≤3 行关键输出与探针路径；或已排除上游守卫的闭合 E1 静态证明。
- **最小改法**（`Minimal Fix`）：最小必要改动方向，不借机重构。
- **不变量边界（Must NOT break）**：修复时严禁破坏的接口、兼容或既有行为。
- **同类排查（Sibling Sweep）**：同文件、相邻模块或同模式中需一并排查的兄弟点位，防止修一漏一。
- **验收门槛（Fix Done When）**：1 条可直接复跑的精确命令及通过判据。

### Non-blocking 区

> 默认不改 · 仅入 Harvest Packet · 严禁同轮顺手改动 · 复审不升格

每条严格 1 行，以本轮唯一 ID 开头（数量必须等于 `yaml.non_blocking`）：

- `R1-N1` `src/store.ts:88` 冗余分支可留后续清理，不影响正确性。

### 已跑验证与未验证项

- **已跑验证**：列出实跑命令、退出码与关键结果，**必须包含 `git status --porcelain`**（确认只读零写入）。
- **未验证项**：写清未覆盖路径、受限依赖或跳过原因（无则写“无”）。

## 提速提质协议（4 条硬约束）

1. **噪音红线**：正文建议 ≤2.5KB（重型复现放仓外 `probes_dir`）。严禁记录调试过程、缺工具踩坑或探针首跑报错流水账；严禁“落盘报告 + 回执贴全文”双份重复——报告已落盘时，回执只贴顶部 `yaml` 块 + 10 秒决策表 + 报告文件路径。
2. **失败探针保留权**：`verdict: REQUEST_CHANGES` 时保留仓外 `probes_dir` 内的最小失败探针，供修复方红→绿复跑及下轮复审重放，不在汇报前删除；`APPROVE` 后统一清理。
3. **R2/R3 Fast-Verify 增量复核协议**：复审仅核验上轮保留探针、已采纳阻塞项与 `prev_sha..head_sha` 增量 diff；Go 测试使用 `-mod=readonly` 并复用宿主 `GOCACHE`（仅隔离 `TMPDIR`），跳过任务包已附绿日志的全量 build 或重型套件；严禁把上轮 Non-blocking 升格为 Blocking，严禁构造脱离真实调用链的二阶极限假设。
4. **上下文省流读取协议**：常规审查直接按角色内置的 `review.v1` 契约执行，严禁开局批量加载 `rigor`、`blast-radius`、`unslop` 技能全家桶或整批 `references/*.md`，严禁整文件读取 `check-review-report.mjs`（直接运行机检命令按退出码与报错行修正）；大 PR 先用 `git diff --stat` 分桶，按模块分批 `git diff -- <path>` 并分段读取源码（避免单步吐出 50KB+ 全量 diff）；带截图目录时仅按需抽查与核心改动直接相关的 1–2 张关键图，不批量通读全目录。
