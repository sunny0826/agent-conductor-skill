---
name: authoring-a-skill
description: "用户要求创建或修改技能时，确定触发范围、产物和权限，写出精简正文并核对引用、依赖与归档；普通文档不启用。"
---

# 编写或修改技能

先确定真实请求、触发范围、完成产物和权限；复用用户指定或宿主确认的项目位置，不默认全局。

- **内容裁剪**：正文只保留能改变执行决定的信息；细节放 `references/`，可复跑逻辑放 `scripts/`，产物模板放 `assets/`。不建无用 `README.md`、空目录或孤儿文件。
- **依赖与闭包**：强依赖用相对 Markdown 链接明确连接；可选引用只写技能名和“若已安装”，不写跨技能 Markdown 链接（打包器按链接拉取全部传递闭包）。不假装调用宿主不存在的内置创建工具。
- **风格与触发**：按 [unslop](../unslop/SKILL.md) 清理表达，保留用户风格与必要约束。默认允许自动调用，仅在用户明确要求手动调用时在 `agents/openai.yaml` 设 `policy.allow_implicit_invocation: false`。若编写个人 `<handle>-mode` 习惯技能，只结合明确偏好与当前工作区跨 ≥2 片段的重复证据写短规则，普通任务技能不做历史习惯挖掘。
- **校验与评测**：结构、frontmatter、`agents/openai.yaml`、引用、闭包与归档由仓库 `tools/lint-skills.mjs` 与 `tools/package_skills.py` 机械检查；新增脚本必须实际运行。结构或风险复杂时用未提示预期答案的隔离真实请求评测，主观风格用用户反馈；仅格式检查不能证明好决策。

交付技能路径、决定、验证与缺口；已有授权才提交或开 PR。保留 [MIT 许可](LICENSE)。
