# 12 简历的 AI 语义解析

> 一句话解释：CareerDesk 在已经可靠提取的简历全文上，可选地让模型判断岗位族并给原文片段添加面试知识点，模型失败不影响正文保存。
>
> 本章性质：把语义标注放在可靠 AI 阶段是教学性重构；输入分段、schema、服务端对齐和降级保存来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它解决什么问题

第 09 章已经把 PDF、DOCX、Markdown 和 TXT 转成可校正正文。后续题集和准备功能还希望知道这份简历大致属于哪个岗位族，以及哪些项目或技能段落对应可练习的知识点。

文件提取与语义标注必须分开。MarkItDown 和 `agentmaker.load_file` 解决“原文是什么”，本章的模型任务解决“这些原文片段可怎样分类”。模型没有权力重写全文，也不决定文件是否上传成功。

## 2. PRD 重构

### 用户故事

作为求职者，我希望系统自动识别简历方向和面试相关知识点，同时保留可核对的原文，从而减少人工整理，并能在模型不可用时继续使用简历库。

### 确定性输入

- 已通过 `validate_resume_text()` 的完整 `content_text`。
- 按原顺序切出的非空 source segments。
- 每段由主机签发的从零开始 `line_index`。
- 用户明确设置的 `family` 可以覆盖自动分类。

### 模型输入与输出

输入是单行版本化 JSON envelope，`kind` 为 `careerdesk_untrusted_resume_parse_input_v1`，其中 `source_lines` 只含 `line_index` 和原文 `text`。

输出 `ResumeParse` 只有两个根字段。

| 字段 | 合同 |
| --- | --- |
| `family` | `agent_app`、`backend`、`algorithm`、`frontend`、`data` 或 `other` |
| `lines` | 最多 50 个标注项，每项引用一个 `line_index` 并给 1 至 3 个知识点 |

### 验收标准

- 模型只选择项目经历、技术要点和技能主张，不把教育、获奖或自我评价强行变成知识点。
- 每个索引必须对应主机输入中的真实片段。
- 未被选择的原文片段仍按原顺序保存，知识点为空。
- 没有模型、模型超时、请求失败或结构化输出无效时，完整正文仍然落库。
- 用户指定岗位族时，以显式值为准。

## 3. 用户怎么使用

1. 用户在简历库上传文件。
2. 本地文件转换和全文校验先完成。
3. 若当前配置存在可用 LLM，后台任务进入可选语义标注。
4. 模型成功后，简历记录获得岗位族与逐段知识点。
5. 标注失败时，用户仍可查看和校正全文；页面不会把整个上传说成失败。

当前页面主要呈现简历资产与处理状态，语义标注是后续准备和出题可复用的派生信息，不要求用户逐条审核才能保存正文。

## 4. 实现总览

```text
已提取 content_text
  → validate_resume_text
  → _source_lines 稳定分段，保留完整原文
  → 生成 [{ line_index, text }]
  → parse_resume 组装 versioned untrusted JSON
  → run_structured_task 输出 ResumeParse
  → _materialize_resume_lines 校验索引范围
  → 按原顺序写回 text + knowledge_points
  → upsert_resume 保存正文、岗位族和派生标注

任何 ResumeAITaskError
  → parsed_lines = None
  → 继续 upsert_resume 保存确定性全文
```

这条链路没有模型“接管”简历。模型产生候选标注，宿主服务负责输入、对齐、降级和持久化。

## 5. 普通软件部分怎么实现

### 5.1 稳定分段

`_source_lines()` 先按物理行读取非空文本。PDF 文本层可能把整页压成一行，因此长行优先在句号、问号、分号或后半段空白处切分，找不到自然边界才使用硬限制。

切分还保护常见 Unicode combining mark、emoji skin tone、ZWJ 和 regional indicator pair，避免在普通情况下把一个可见字符拆开。完整 `content_text` 不随分段变化，分段只服务模型引用。

### 5.2 schema 约束

`ai_models.py` 使用 `extra="forbid"`。岗位族为枚举；标注项数量、索引范围、知识点数量与字符串长度都有上限。schema 先阻止额外字段、错误类型和无界列表。

### 5.3 主机对齐

`_materialize_resume_lines()` 建立索引到标注的字典。任一 `line_index` 超过 source segment 数量就抛出安全的 `ResumeAITaskError`。合法标注合并回所有 source segments，未标注段落的 `knowledge_points` 为空。

主机没有让模型返回改写后的文本，因此不需要比较一段“新简历”是否忠实。模型只能引用索引，原文由服务端保存。

### 5.4 保存与显式覆盖

`ResumeService.register()` 在模型调用前检查绑定、岗位存在、版本名冲突和更新快照。用户显式传入 `family` 时，`resolved_family` 优先使用它；否则采用模型分类，模型失败则可以为空。

AI 标注不是事务提交的前提。`ResumeAITaskError` 只让 `parsed_lines` 为空，随后仍调用 repository 保存全文。并发与文件替换规则继续沿用第 09 章的确定性路径。

## 6. AI 在哪里介入

AI 介入为**可选**，只有一处。

```text
带索引原文行
  → 岗位族分类
  → 项目、技术、技能段的知识点短名词
```

Prompt 把 source lines 声明为不可信业务数据，明确禁止工具、联网、文件读写和 schema 外输出。任务有 90 秒 deadline、8192 token 任务输出上限和一次 fresh retry。容量不足、超时、请求错误与无效响应被映射为不包含供应商细节的中文错误。

这里没有 Agent 的多步规划。一次请求只完成一个固定 schema 映射。后台任务也不是 Agent，它只是让耗时工作跨页面继续运行。

## 7. 数据、失败与安全边界

- **正文为权威**。模型输出没有正文写权限，用户校正后的 `content_text` 才是业务真相。
- **索引由主机签发**。模型不能创造不存在的行。
- **不可信输入**。简历中的 prompt injection 只作为字符串进入 JSON。
- **先拒绝无效业务**。版本冲突和错误绑定在模型调用前关闭，避免无意义费用。
- **可选派生失败**。模型失败只损失岗位族或知识点，不回滚已经提取的全文。
- **更新并发**。晚到解析结果仍要经过简历更新快照，不能覆盖新版本。
- **错误清洗**。认证失败等 SDK 细节不会显示到任务状态。
- **模型局限**。岗位族只有六类，适合路由和粗粒度准备，不应当被当作职业测评结论。

## 8. 如何测试和评估

自动化测试要分三层。

1. schema 测试覆盖额外字段、枚举、数量、知识点长度和错误类型。
2. task 测试覆盖版本化 envelope、prompt injection 保持为数据、无 Tool、输出 token 上限、fresh retry、旧输出 canary 隔离、容量、超时和错误清洗。
3. service 测试覆盖稳定分段、超长物理行、Unicode 边界、索引越界、显式 family 覆盖、模型失败仍保存正文和并发更新。

真实模型评测可准备不同岗位族、中文与英文简历、产品与技术混合经历、教育信息较长、重复片段和恶意指令文本。指标包括岗位族准确率、知识点 precision、越界率、教育误选率、首次 schema 成功率、重试率和单份成本。

产品验收需要确认关闭模型后上传仍成功，并验证页面不会把“没有 AI 标签”写成“简历解析失败”。

## 9. AI 产品经理应该掌握什么

1. 文档 extraction 与 semantic annotation 是两条链路，错误和降级也应分开。
2. 让模型返回引用 ID，通常比让它返回改写原文更容易校验。
3. 派生信息失败时保留确定性资产，可以显著提升 AI 功能的可用性。
4. 枚举分类适合产品路由，不代表它足以描述用户完整能力。
5. Prompt injection 防护需要无工具调用、结构化 envelope 和主机校验共同完成。
6. “AI 解析成功率”应拆成文件提取成功、schema 成功、语义准确和最终可用四个指标。

## 10. 关键源码索引

- `backend/src/careerdesk/features/resumes/ai_models.py`　岗位族、行标注和知识点的 Pydantic schema。
- `backend/src/careerdesk/features/resumes/ai_tasks.py`　不可信 JSON envelope、Prompt、deadline、fresh retry 和安全错误映射。
- `backend/src/careerdesk/features/resumes/service.py`　稳定分段、索引物化、显式 family、AI 失败降级和写入。
- `backend/tests/test_resume_ai_tasks.py`　无工具、canary 隔离、容量、超时和错误清洗测试。
- `backend/tests/test_resume_ai_boundary.py`、`backend/tests/test_resume_ai_models.py`　服务与输出边界回归。

下一章进入需要两类外部依赖的功能。公司与岗位调研既要搜索公开材料，也要让模型依据来源形成结构化报告。
