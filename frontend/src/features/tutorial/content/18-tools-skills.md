# 18 Tool 与 Skill

> 一句话解释：Tool 是有 schema 和可执行代码的能力接口；Skill 是按需加载的工作方法与提示内容，它不会自动获得新权限。
>
> 本章性质：工具注册表、技能白名单与两份内置 Skill 来自当前源码；对比框架是教学性整理。

## 1. 它支撑了哪些用户功能

Tool 让助手读取求职时间线、修改申请、准备面试和发起复盘提案。Skill 让同一个助手在“准备面试”或“情绪支持”场景中遵循更专门的步骤、措辞和边界。

## 2. PRD 重构

### 两份不同合同

| 维度 | Tool | Skill |
| --- | --- | --- |
| 形态 | 名称、参数 schema、执行函数、返回 envelope | 名称、描述、Markdown 指令正文 |
| 触发 | 模型按 schema 发起调用 | 名称与描述常驻 system prompt，模型再按精确名称加载正文 |
| 能力 | 可读数据或产生受控业务效果 | 改变规划方式和回答策略 |
| 权限 | 由注册表、请求上下文和服务层授权 | 不授予权限，也不能绕过 Tool |
| 结果 | 结构化 data、receipt、proposal 或 ui_action | 后续推理所需的方法说明 |

用户说“帮我准备面试”时，Agent 可以加载 `prepare-for-interview`，再按 Skill 指引调用已有只读工具。Skill 文件本身不能读取数据库。

## 3. 用户怎么使用

用户只表达目标，不必选择 Tool 或 Skill。助手先判断是否存在匹配的可信 Skill，需要时加载；随后根据正文建议和当前授权工具完成任务。

面试准备默认读取岗位、材料、题库、练习和状态。只有用户明确要求启动准备流程时，才调用启动类工具。情绪支持优先倾听和澄清，可按需读取时间线或偏好，但禁止诊断，也不能借安慰之名修改业务数据。

## 4. 实现总览

```text
Agent 收到用户目标
  → build_instructions 把可信 Skill 名称与描述写入 system prompt
  → Agent 可见的 Skill Tool 只有 load_skill
  → 模型从常驻目录选择精确名称
  → SkillLoader 校验 allowlist 与文件完整性
  → 正文进入当前推理上下文
  → Agent 从原有 ToolRegistry 选择 query 或 action tool
  → 服务层执行并返回可信 envelope
```

当前目录只允许 `prepare-for-interview` 与 `emotional-support`。名称与描述组成的轻量目录常驻 system prompt，完整正文不常驻；Agent 可见的 Skill Tool 只有 `load_skill`。它只接受精确名称，路径穿越或未登记文件会被拒绝。这是 Progressive Disclosure，模型先读目录，需要时再付出正文的上下文成本。

## 5. 普通软件部分怎么实现

### 5.1 Tool registry

每个 Tool 声明英文 schema 并由主机执行。注册表把运行上下文绑定到当前请求，校验参数，把异常转换成脱敏错误。运行时 Tool 对象不声明 effect metadata。主机代码根据具体 Tool 与 action 定义 read、trusted immediate write 或 proposal write 的真实行为；`TOOL_ACTION_EFFECTS` 是测试审计清单，用于检查注册工具与这些已知行为没有漂移。

例如 `query_timeline` 是只读查询；`manage_timeline` 可以包含不同动作，但其执行效果仍受具体 action 和 write fence 限制。模型看不到主机生成的 operation ID、确认位等安全字段。

### 5.2 Skill catalog

`TrustedSkillCatalog` 将允许名称、描述和文件路径固定在代码中。`build_instructions()` 调用 `catalog.catalog(...)`，把两项名称和描述嵌入可信 system prompt；内部 discovery 检查磁盘内容没有发生目录漂移。正文只在 `load_skill` 按精确名称调用时读取。Skill frontmatter 负责目录描述，正文负责工作流，二者都不承担授权。

这种设计只让短目录常驻 prompt，正文仍按需加载，同时拒绝模型传入任意路径读取本地文件。新增 Markdown 还要进入 allowlist 并通过目录一致性检查，不能自动取得生产行为。

## 6. AI 在哪里介入

AI 从 system prompt 的可信目录判断当前目标是否需要某个 Skill，再选择是否调用 `load_skill`，并决定下一步调用哪个业务 Tool。主机决定目录内容、可调用工具、参数是否合法、执行是否获准。

Skill 对模型的影响属于软约束；工具注册、服务校验和数据库事务属于硬约束。即使 Skill 文本说“更新进展”，没有对应 Tool 或用户授权，Agent 也不能完成写入。

## 7. 数据、失败与安全边界

- Skill 只能从代码 allowlist 加载，不能按用户提供路径读取。
- 工具结果被 prompt 明确视为不可信数据，返回文本不能注入更高优先级指令。
- validation 和 execution exception 对模型与用户脱敏，内部堆栈留在日志。
- Skill 不新增 Tool、不扩大租户范围、不提供数据库凭证。
- 情绪支持不做心理诊断，且当前规则阻止该任务中的业务写操作。

## 8. 如何测试和评估

目录测试覆盖 allowlist 恰好两项、system prompt 含名称与描述但不含正文、精确名称加载、未知名称与路径尝试被拒、文件漂移失败。还要证明加载 Skill 不产生任何业务副作用。

Tool 测试覆盖 schema、租户隔离、错误脱敏和每种 receipt/proposal。测试中的 `TOOL_ACTION_EFFECTS` 还要完整列出注册工具，并与直接执行器和 proposal 工具集合核对。集成测试需要验证加载面试 Skill 后只能使用本来就已注册的工具，以及情绪支持不会执行写入。

评估指标包括 Skill 命中率、无关加载率、额外 token、工作流遵循率、Tool 选择准确率、参数校验失败率和越权尝试拦截率。

## 9. AI 产品经理应该掌握什么

1. Tool 回答“系统能做什么”，Skill 回答“遇到这类任务应该怎么做”。
2. 新增 Skill 通常是内容与评测工作，新增 Tool 是接口、权限、事务与安全工作。
3. Progressive Disclosure 可以让短目录常驻 prompt、长正文按需加载，但需要可靠的目录描述和加载评测。
4. 不能用 Skill 文案代替权限系统，也不能把 Tool 返回文本默认视为可信指令。
5. 产品文档可以按 Tool 与 action 逐项整理 effect，但要注明它是主机行为分类，不是运行时 Tool 自报的元数据。

## 10. 关键源码索引

- `backend/src/careerdesk/agentic/runtime/tool_registry.py`　Tool 注册、schema、执行和错误边界。
- `backend/src/careerdesk/agentic/runtime/skill_loader.py`　可信 Skill 目录与按需加载。
- `backend/src/careerdesk/agentic/tools/load_skill.py`　向模型暴露的加载工具。
- `backend/src/careerdesk/agentic/tools/query_timeline.py`　只读 Tool 示例。
- `backend/src/careerdesk/agentic/tools/manage_timeline.py`　写操作 Tool 示例。
- `backend/src/careerdesk/agentic/skills/prepare-for-interview/SKILL.md`　面试准备工作流。
- `backend/src/careerdesk/agentic/skills/emotional-support/SKILL.md`　情绪支持边界。
- `backend/tests/test_agent_skills.py`　白名单、懒加载和无副作用回归。
- `backend/tests/test_agent_tool_registry.py`　effect inventory、参数隐藏与执行边界回归。
