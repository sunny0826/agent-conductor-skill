# 定位并改善一次性能问题

1. 测量前先按 [先定门槛再看数字](../references/principles.md#先定门槛再看数字) 写下决策门槛与噪声下限；在 [真实表面](../references/verification-surfaces.md) 捕获真实基线 trace，基线与每次后续数字均用 [benchmark-checklist](../../benchmark-checklist/SKILL.md) 核验，不凭读代码推测性能上限。
2. 直接追踪测得的热点源码路径定位假设，按成本从低到高依次尝试，前项达标即停：
   1. 不做无人使用的工作；
   2. 不重复做；
   3. 少做；
   4. 晚做；
   5. 移出关键等待路径（在用户未等待时做）；
   6. 并发做；
   7. 降低单次成本。
3. 依据 trace 制定修复；跨边界结构改动先走 [architect](../../architect/SKILL.md)。委派实施时依任务难度按 [rigor](../SKILL.md) 匹配推理档位并首行注入 [worker.md](../worker.md)，每次改动后捕获新 trace 并验证再做下一次。
4. 解析并比较可比的原始产物；不同负载、不同结果、单边调优或噪声覆盖差异均不能判赢。
5. 交付基线／改后指标、单位、差值、运行次数与波动范围、瓶颈限制器、真实工作量与产物路径。需要围绕指标多轮持续优化改走 [hillclimb](hillclimb.md)；已有 PR 授权再进 [opening-a-pr](opening-a-pr.md)。
