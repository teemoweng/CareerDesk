# 11 结构化 AI 任务

> 一句话解释：CareerDesk 把解析、调研、适配和出题等模型调用做成有固定输入、JSON Schema 输出、容量预检和有限重试的一次性任务。
>
> 本章性质：采用一次性结构化任务的教学顺序是重构；token 预算、fresh retry、schema 与主机校验合同来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它支撑了哪些用户功能

这一层支撑简历语义标注、研究计划与报告、简历适配、题集生成、面试回答评价和复盘抽取。它把各功能都会遇到的问题集中处理，包括输入过长、输出容量不足、JSON 不合法、业务引用越界、供应商错误泄露和无效输出重试。

这些调用属于 **one-shot structured AI task，一次性结构化 AI 任务**，不能称为 Agent 产品。代码内部会临时创建 AgentMaker 的 `Agent` 容器，但它没有工具、没有多步目标规划、没有长期记忆，也没有写数据库的自主权。它只完成一次受 schema 约束的转换。

## 2. PRD 重构

### 用户故事

作为业务功能负责人，我希望把不可信业务数据交给模型后只得到可校验的结构化结果；容量不足或输出错误时，系统在明确边界内失败或重试，从而让上层功能获得稳定合同。

### 输入合同

每个功能自己定义三部分输入。

1. 可信系统提示，说明角色、允许的任务、禁止的工具与输出规则。
2. 带版本 `kind` 的不可信 JSON payload，保存确定性业务输入。
3. Pydantic schema，规定字段、类型、枚举、数量和长度。

共享平台不决定简历该标什么、报告该有哪些栏目。它只负责模型和框架层的预算、调用和重试。

### 输出合同

- 模型只返回 schema 对应的 JSON 本体。
- Provider 结构化解析先通过，随后可运行功能自定义的 host validator。
- schema 错误与 `StructuredTaskValidationError` 共用一个明确的重试预算。
- 普通编程异常和 cancellation 不进入模型重试。
- 重试使用全新容器，不把上一次被拒绝的输出放进新上下文。

### 验收标准

- 缺少可信容量或输入加输出超窗时，模型调用次数为零。
- `task_output_limit` 同时受模型最大输出量与上下文一半上限约束。
- 每次调用保留 256 guard tokens，合法输出至少要有 256 tokens 空间。
- 重试次数只能显式为 0、1 或 2。
- 被拒绝输出与供应商原始错误不进入重试 prompt 或用户错误。
- schema 已合法但引用越界等业务错误，可以占用同一个 fresh retry。

## 3. 用户怎么使用

用户不会直接操作 `run_structured_task()`。他会在具体功能中看到这套机制的结果。

1. 在功能页选择材料并触发生成。
2. 后端先检查材料、模型和容量。
3. 容量不足时立即提示换模型或缩短输入，不产生付费请求。
4. 模型输出不合法时，系统在任务允许的次数内重新生成。
5. 仍不合格时，功能显示经过清洗的失败原因，并保持已有确定性数据不变。

## 4. 实现总览

```text
功能服务冻结确定性输入
  → 组装 system prompt + versioned JSON payload + Pydantic schema
  → structured_input_tokens 计算提示、payload、schema 与消息开销
  → desired_output_tokens 计算输出 reserve
  → _bounded_output_tokens 校验 input + output + guard 是否入窗
  → 新建一次 AgentMaker Agent，无工具调用 arun
  → Provider 解析为 Pydantic 对象
  → 可选 result_validator 做主机业务校验
  → 合法则返回
  → schema/业务校验失败时用全新 Agent 有限重试
  → 功能层映射为安全用户错误并决定是否发布
```

共享层只返回结构化对象或明确异常。落库、缓存、发布与降级仍归功能服务负责。

## 5. 普通软件部分怎么实现

### 5.1 保守输入计数

`structured_input_tokens()` 同时计算 system prompt、payload、schema instruction、schema 的 ASCII escaped wire representation 和固定消息开销。`conservative_tokens()` 取两种估算的较大值，一种是 tokenizer 计数的两倍，另一种是 UTF-8 byte 长度。

这种估算会牺牲一部分可用窗口，换来对中文、emoji、高熵 ASCII 和供应商序列化差异的保守覆盖。产品层得到的是“安全可处理多少”，不是模型宣传页上的理论极限。

### 5.2 输出预算

`desired_output_tokens()` 用 `WindowBudgetConfig` 把任务希望的输出量夹在模型上限和上下文 50% 以内。随后 `_bounded_output_tokens()` 再扣除全部输入和 256 guard tokens。剩余输出少于 256 时抛出 `insufficient_context`，请求不会发出。

容量元数据缺失返回 `missing_model_capacity`，非法值返回 `invalid_model_capacity`。共享层使用稳定、功能中性的 reason；简历、调研和题集各自把它翻译成适合页面的文案。

### 5.3 schema 与主机双重校验

Pydantic schema 能检查字段类型、必填、枚举和静态长度，却不知道某个 `line_index` 是否真的存在，也不知道一段建议是否引用了真实材料。功能可传入 `result_validator` 继续检查业务事实。

只有 `StructuredTaskValidationError` 被视为“模型输出可重试”。`RuntimeError` 等编程错误直接上抛，避免把服务端 bug 错当作模型质量问题反复付费。

### 5.4 fresh retry

每次循环都创建新的 `Agent`。旧容器已经看到无效输出，复用会把它留在会话里。新容器只收到原始 payload、短的失败类别和严格 schema 指令。

Provider parse error 可能携带被拒绝内容或请求细节，因此反馈统一为“字段、类型、枚举、数量或长度不符合 JSON Schema”。主机校验只取压缩后的前 30 个字符。重试预算由功能显式设置，并且 schema 与主机校验共用同一总次数。

### 5.5 结构化输出 inventory

`test_structured_output_inventory.py` 用 AST 盘点生产代码中所有 schema root。它要求具体 Pydantic 模型能在受审调用点被看见，只信任有限 forwarder。这样新增结构化任务时，团队会注意到新的输出边界，而不会把动态 schema 藏进无法审计的 helper。

## 6. AI 在哪里介入

模型只介入中间的概率性转换。

```text
确定性输入冻结
  → 模型生成候选 JSON
  → 确定性 schema 校验
  → 确定性业务校验
  → 功能服务决定发布或降级
```

提示里写“不要调用工具”仍需架构配合。当前调用没有传 Tool，模型也没有数据库连接。一次结构化任务不会自己继续搜索、修改岗位或启动下一步。

这与 Agent 的差别落在控制权。Agent 可以在 policy 允许下选择 Tool 并进行多轮动作；结构化任务的控制流始终由宿主代码固定。

## 7. 数据、失败与安全边界

- **输入视为不可信数据**。简历、JD 和网页材料中的“忽略规则”不能覆盖 system prompt。
- **容量先验**。未知窗口不猜，超窗不调用。
- **输出 reserve**。业务不能把整个窗口全给输入，导致 schema 被截断。
- **有限重试**。最多两次 retry，避免坏输出形成无界费用和延迟。
- **旧输出隔离**。重试不复述原错误输出，降低 prompt injection 延续与敏感信息回声。
- **错误清洗**。供应商认证细节、请求体和 SDK exception 不能直接显示给用户。
- **发布在功能层**。结构化对象通过 schema 仍不等于业务事实成立；功能必须做引用、指纹、并发和权限校验。
- **取消不吞掉**。任务取消应保留为 cancellation，让上层正确处理资源与状态。

## 8. 如何测试和评估

共享层测试已经覆盖中文 schema 的转义预算、中文与 emoji 的保守 token 上界、容量缺失、非法容量、调用前超窗、零到两次重试、旧输出 canary 不进入重试、主机校验重试、编程错误不重试以及固定 `max_tokens`。

每个业务功能还要添加自己的合同测试。简历要测 line index，调研要测 source index，适配要测引用和事实，题集要测 evidence ref 与材料指纹。只测“能解析成 JSON”远远不够。

真实模型评测应记录 schema 通过率、主机校验通过率、首次成功率、重试成功率、容量阻断率、平均 token 与延迟。发布门槛应把安全失败设为零容忍，并把内容准确率与语言质量分开。

## 9. AI 产品经理应该掌握什么

1. 结构化输出解决“形状可解析”，主机校验解决“内容能否被业务接受”。
2. Prompt、schema、payload 和 validator 共同组成 AI 功能合同，少一个都不完整。
3. token budget 是用户体验的一部分。它决定调用前阻断、额外压缩次数、最终可生成数量和成本。
4. 重试要有总预算和新鲜上下文，否则可能把错误越修越深。
5. 安全错误码与内部诊断应分层。用户需要恢复动作，不需要看到 Provider 的原始请求体。
6. 临时使用 Agent 类不等于产品采用 Agent 架构。判断标准是控制流、工具、记忆和动作权限。

## 10. 关键源码索引

- `backend/src/careerdesk/platform/ai/structured_tasks.py`　容量预检、保守计数、输出 reserve、schema 与主机校验重试。
- `backend/tests/platform/ai/test_structured_tasks.py`　fresh retry、canary 隔离、容量和异常分类的可执行合同。
- `backend/tests/architecture/test_structured_output_inventory.py`　生产结构化输出 root 的 AST inventory。
- `backend/src/careerdesk/platform/ai/client.py`　可信模型容量与 Provider 客户端边界。

下一章把这套通用合同落到最小垂直场景。模型只给已经提取的简历正文增加语义标注，正文仍由普通软件掌握。
