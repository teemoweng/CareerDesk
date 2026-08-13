# 17 Agent 是怎样组装出来的

> 一句话解释：CareerDesk 在每次请求中把大模型、系统指令、工具、记忆、运行策略和可观测钩子装配成 Agent；模型只是推理部件，不等于 Agent。
>
> 本章性质：AgentMaker 依赖与 factory 装配来自当前源码；用“组装”解释 Agent 架构是面向 AI 产品经理的教学表达。

## 1. 它支撑了哪些用户功能

它支撑第 16 章的自然语言求职助手，也为后续查询申请、修改进展、准备面试和记录复盘提供统一运行时。用户看见的是一个助手，后台实际组合了多个职责明确的部件。

## 2. PRD 重构

Agent 的产品合同可以写成一句话。它在给定用户、会话和本次请求的范围内，读取可信数据，按策略选择被授权的 Tool，使用有限记忆生成回答，并用可信 receipt 说明执行结果。

验收时必须分开核对以下能力。

| 部件 | 产品问题 |
| --- | --- |
| LLM | 用哪个模型理解与规划，容量多大 |
| system prompt | 它应该遵守哪些业务规则和信任边界 |
| Tool registry | 本次请求具体允许调用什么 |
| session store | 多轮上下文从哪里来、隔离到谁 |
| run policy | 最多走多少轮、调用多少工具、花多少 token 和时间 |
| hooks、tracer | 如何展示过程、记录异常与审计 |
| compactor | 长对话如何压缩又不越过模型上下文 |

## 3. 用户怎么使用

用户不需要“创建 Agent”。登录、选择模型并打开求职助手后，系统按当前用户和会话自动装配。切换 Provider、模型、语言或行为偏好，会影响下一次装配；它不会修改已经完成的 turn。

当上下文变长时系统按模型容量决定是否压缩。若 Provider 没有可信 context window 配置，生产运行不凭空猜测容量并启用 compactor。

## 4. 实现总览

```text
assistant request
  → factory 解析 tenant、user、session、model 与 preferences
  → 创建 request-scoped ToolRegistry
  → 创建 session store 与 conversation memory
  → 载入 system prompt 与 hooks
  → RunPolicy 限制 turns、tools、tokens、deadline
  → 可选 ContextCompactor
  → AgentMaker Agent(...)
  → AssistantService 驱动 stream
```

`factory.py` 是装配点。项目依赖外部 Python 包 `agentmaker[anthropic,gemini,rag,search]==0.2.0`，仓库中没有一份可以等同于 AgentMaker 框架本体的完整复制源码。CareerDesk 自己负责的是业务 prompt、toolset、策略和接入层。

## 5. 普通软件部分怎么实现

### 5.1 请求级隔离

Tool registry 在每次请求中创建，并绑定当前 tenant 与 user service。这样相同工具名在不同用户 turn 中仍使用各自的数据边界。session store 和 conversation memory 绑定会话，不能退化成全局聊天历史。

行为偏好只接收四个允许字段，所有字段的 key 与 value 合计最多 1000 字符。它们进入 prompt 时仍是数据，不取得更高优先级。任意用户文本都不能覆盖系统信任规则。

### 5.2 运行预算

当前 `RunPolicy` 设定最多 10 turns、24 次 tool calls、150000 tokens 和 180 秒 deadline。它们分别限制循环深度、外部动作、模型消耗和墙钟时间。产品上应为超限设计明确失败，而不是让界面无限等待。

compaction threshold 为可信 context window 的 60%。小于 1024 的无效容量被拒绝；缺少容量时只允许测试替身走特殊路径，生产不会开启无依据压缩。

### 5.3 prompt 与 runtime 分工

系统 prompt 声明输入信任层级、工具结果是不可信数据、读写规则和完成声明规则。runtime 则真正控制工具白名单、预算、取消、receipt 与 ledger。只在 prompt 写“不要乱改数据”不构成安全机制。

## 6. AI 在哪里介入

LLM 接收对话、prompt 和工具 schema，产生下一段文字或下一次工具调用。Agent 则是 LLM 加运行循环、Tool、记忆、策略、状态和主机约束后的软件单元。

模型可以选择调用 `query_timeline`，但不能凭自己执行数据库查询；它可以描述完成意图，但只有工具的可信执行结果能证明动作发生。把模型名写进设置页，只是替换 Agent 的一个部件。

## 7. 数据、失败与安全边界

- AgentMaker 是外部依赖，升级版本可能改变运行行为，需要锁版本和回归测试。
- 每次请求重新绑定工具上下文，避免跨租户复用可变状态。
- 用户偏好和工具返回值都作为不可信数据，不能变成系统指令。
- deadline、tool-call 和 token budget 必须由主机执行，不能靠模型自律。
- 没有可信 context window 时不推测压缩阈值，避免静默丢失上下文。

## 8. 如何测试和评估

装配测试应断言模型、prompt、registry、session store、hooks、policy 和 compactor 都传给 Agent；不同用户得到不同 request context；非法偏好被丢弃或截断；未知模型容量不会启用生产压缩。

运行测试覆盖最大 turns、tool calls、deadline、取消 checkpoint 和 context compaction。升级 AgentMaker 时，必须重跑聊天协议与所有工具效果测试，不能只验证 import 成功。

可观测指标包括每 turn 模型调用数、工具调用数、压缩发生率、预算超限率、端到端时长、Provider 错误率和跨版本行为差异。

## 9. AI 产品经理应该掌握什么

1. 模型负责语言推理，Agent 负责受控地完成任务，两者不可互换。
2. Agent 方案评审至少要问 prompt、Tool、memory、policy、state 和 observability 六类问题。
3. “支持长对话”依赖真实模型容量与压缩策略，不是一句宣传文案。
4. 安全约束要落到 runtime 与数据库边界，prompt 只承担语义引导。
5. 外部 Agent 框架负责通用循环，产品仓库仍要拥有业务授权与真相边界。

## 10. 关键源码索引

- `backend/pyproject.toml`　AgentMaker extras 与锁定版本声明。
- `backend/src/careerdesk/agentic/agents/career_assistant/factory.py`　Agent 的唯一业务装配点。
- `backend/src/careerdesk/agentic/agents/career_assistant/prompt.py`　系统规则与信任边界。
- `backend/src/careerdesk/agentic/agents/career_assistant/policy.py`　运行预算与 compactor 条件。
- `backend/src/careerdesk/agentic/agents/career_assistant/toolset.py`　请求级工具集合。
- `backend/src/careerdesk/orchestration/assistant/service.py`　装配后的 stream 驱动与终态收口。
- `backend/tests/test_chat_agent.py`　Agent 装配、流事件和运行策略回归。
