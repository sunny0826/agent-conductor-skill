---
name: typescript-best-practices
description: "修改 .ts、.tsx 的类型、接口或外部输入边界时，建模合法状态、校验外部输入并保持穷尽与可观察测试；纯阅读不启用，不为一个检查新增框架或重构无关代码。"
---

# TypeScript 类型与边界

在外部边界解析校验原始数据，内部信任领域类型并让编译器拒绝非法状态与未处理变体。

| 规则 | 应用 |
|---|---|
| 可辨别联合 | 用 `kind`/`type`/`tag` 字面量区分变体，不用 optional 字段袋表达互斥状态。 |
| 语义品牌 | `id` 等同底层类型而含义不同的值沿用项目 branded/opaque 约定，边界通过校验型类型守卫（`input is AgentId`）产生，严禁用 `as` 强转。 |
| 构造式模型 | 非空用 `[T, ...T[]]`、成对值用元组；范围用 `start` 与经非负校验的 `duration`（普通 `number` 不证明非负）。 |
| 最简单的全定义类型 | 操作对空数组有正确答案就用 `T[]`；`head` 等无答案时才用 `NonEmpty` 或返回可选值，不盲目加强。 |
| `unknown` 而非 `any` | 外部 payload、JSON、IPC、配置、文件和数据库输入先作为 `unknown`，解析后再转为领域类型。 |
| 复用既有 schema | 复用项目现有校验库并从 schema 派生类型，不维护 schema/interface/guard 三份事实；需反向锁定已有类型时用 `const schema: z.ZodType<T> = ...` 让编译器校验对齐。 |
| 不欺骗编译器 | `as` 和 `!` 不是验证，仅在已证事实且类型表达确实不足时才做有依据的边界转换。 |
| 缩小类型顺序 | 判别字段分支 > `in` > `typeof`/`instanceof` > 真实 guard > 有证据断言；guard 须验证声明的全部性质。 |
| 穷尽分支 | `default` 用 `never` 绑定，让未处理新变体在编译期失败。 |
| `satisfies` | 要检查形状且保留字面量类型时优先 `satisfies`，不用 `as` 伪装。 |
| 边界解析 | 验证一次后传具名领域类型，`Record<string, unknown>` 止步于边界；未知字段策略按真实协议决定。 |
| 权威 schema 派生 | proto/OpenAPI/GraphQL/数据库已有形状时直接生成或用 `Pick`/`Omit`/`Parameters`/`ReturnType`/`Awaited`/`typeof` 派生。 |
| 对象参数 | 易误换位置的参数优先具名对象；渲染、解析等热路径先衡量分配成本。 |
| 真实测试 | 跑本地可运行的真实代码并启用框架泄漏/dispose 检查；仅不可本地运行边界才 mock，UI 须真实构建验证。 |
| 结构化诊断 | 使用项目已有结构化 logger 与可定位上下文，不为临时日志新建遥测系统。 |

按任务范围用项目现有类型检查与测试证明改动；工具缺失明确标未验证。保留 [MIT 许可](LICENSE)。
