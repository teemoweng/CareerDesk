# 14 简历适配与求职准备

> 一句话解释：CareerDesk 冻结岗位 JD、绑定简历和可选调研快照，让模型生成有证据的适配报告，并在主机校验与并发检查通过后才发布。
>
> 本章性质：把适配放在调研之后是教学性重构；read state、容量分流、host validation、input hash、缓存与 publish boundary 来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它解决什么问题

用户拿到一份 JD 后，需要判断简历已经证明了哪些要求、哪些信息只在 JD 中出现、哪些建议可以安全执行。让模型自由改简历很容易产生三类问题，包括把岗位要求写成个人经历、把“简历没写”断言成“候选人不会”、以及用一份已经过期的 JD 或简历生成报告。

CareerDesk 将适配定义为只读分析产物。模型引用主机签发的 JD 与简历片段，宿主验证引用、数字、语言和改写事实，再把当前输入 hash 与结果一起保存。

## 2. PRD 重构

### 用户故事

作为准备具体岗位的求职者，我希望看见岗位要求与简历证据的逐项匹配、主要缺口、可执行建议和安全重写，从而知道下一步该改材料还是准备回答，并能辨认报告使用了哪一版输入。

### 确定性输入

- 当前岗位的公司、职位、部门与完整 JD。
- 当前明确绑定且未归档的简历全文、内容 hash、文件后缀和 extraction receipt。
- 已发布且仍有效的 research snapshot，或用户本次请求明确接受 `no_research`。
- 输出语言、模型型号与可信容量。
- 主机按稳定算法生成的 JD segment 与 resume segment ID。

### 模型输入形态

模型 payload 只含业务数据，不含数据库路径、generation、cache key 等 host-only metadata。简历有两种输入形态。

| 形态 | 适用条件 | 输出限制 |
| --- | --- | --- |
| `full_text` | 完整 JD、简历和安全输出预算能放入上下文 | 可做逐段点评和基于原文的重写 |
| `summarized` | 完整输入超窗，但压缩后仍能保留安全输出预算，且用户明确接受额外调用 | 不提供逐段点评或原文对照重写，缺口必须标明摘要可能遗漏 |

### 模型输出

`ResumeAdaptationReport` 生成总结句、requirement assessments、overall advice，并按模式提供 section reviews、major gaps、next steps 和 analysis caveats。每个要求和缺口引用 JD segment；涉及简历证据时还引用 resume segment。

### 验收标准

- 没有绑定简历、正文不可用或缺 JD 时，不调用模型并给出可恢复状态。
- 调研进行中或失败时先处理调研；只有 disabled/unavailable 且用户明确接受时使用无调研模式。
- 完整输入超窗时先询问是否接受摘要降级，不能静默压缩。
- 模型引用未知 segment、遗漏必须覆盖的要求或提出不安全事实改写时，报告不发布或删除该可选重写。
- 生成期间岗位、简历或调研变化时，旧结果返回 stale 且不进入当前缓存。
- 相同有效 input hash 可以复用缓存；显式 refresh 失败不能删除上一次仍有效的成功报告。

## 3. 用户怎么使用

1. 用户在岗位详情录入 JD，并在简历库绑定该岗位简历。
2. 岗位准备先生成或恢复调研快照。联网禁用时，页面可让用户明确选择“不使用调研继续”。
3. 打开简历适配面板，先看到当前 prerequisite state 和实际会发送的简历形态。
4. 输入过长时，用户阅读“摘要降级会增加调用且不含逐段点评”的说明，再决定是否继续。
5. 成功后查看总结、要求匹配、建议、缺口、逐段点评和重写，并能识别是否来自缓存。
6. 岗位或简历变化后，旧报告标为 stale，用户重新生成新版本。

## 4. 实现总览

```text
ResumeAdaptationPanel GET inspect
  → workflow 冻结 application + JD + bound resume + prep
  → 计算 research attempt 与 artifact state
  → 校验简历 extraction quality 和 JD meaningful content
  → 构建 exact JD/R segments 与 full model payload
  → 计算 capacity receipt
  → 命中合法 input_hash cache 则直接返回
  → full 不入窗时，按用户确认生成并缓存 resume summary
  → compose_validated_resume_adaptation
  → schema + host validator 共用最多两次 fresh retry
  → materialized report + input hash + model metadata
  → _publish_if_current 重新冻结输入
  → 当前 hash 一致才写入 prep.resume_adaptation
```

## 5. 普通软件部分怎么实现

### 5.1 read state 与前置条件

`adaptation_workflow.py` 用同一个 frozen snapshot 驱动 inspect 和 generate。状态包括 `no_resume`、`resume_selection_required`、`resume_reupload_required`、`missing_jd`、`research_running`、`research_failed`、`research_required`、`research_disabled`、`model_required`、`insufficient_model_capacity`、`stale`、`ok` 等。

页面只做状态呈现和用户确认，关键判断由后端重复执行。`expected_resume_id` 可以发现用户打开面板后绑定已经变化，防止把生成结果贴到另一份简历。

### 5.2 精确片段与 extraction receipt

`adaptation.py` 把 JD 和简历切成带位置、长度与 hash 的 `TextSegment`。segment ID 区分 `J` 与 `R`，模型只能引用这些 ID。宿主还检查简历文本是否有足够可分析内容，并根据文件后缀形成 extraction quality receipt。

构建模型 payload 时会递归拒绝 `input_hash`、`snapshot_id`、`file_path`、数据库 ID 等 host-only metadata。模型只看到完成任务所需的数据面。

### 5.3 容量与摘要

工作流先计算 full form 的输入、schema、输出 reserve 和 guard。完整材料放不下时，只在仍有可行 summary target 且用户同意后调用 `compose_resume_summary()`。

摘要任务返回 `target_chars`，主机重新检查它与请求一致，并将摘要按 resume content hash 和 target 缓存。若适配失败，合法摘要可在下次重试复用，避免重复付费。摘要生成后输入又变化时，摘要不能跟随旧任务发布。

### 5.4 input hash 与缓存

`adaptation_input_hash()` 直接覆盖模型 payload、简历 ID 与正文 hash、research fingerprint、summary receipt、schema/prompt/rubric/segment version 和输出语言。输入形态体现在实际 payload 与 summary receipt 中；容量参数本身不在 hash receipt 里。容量变化只有在改变实际模型 payload、输入形态或 summary receipt 时，才会间接改变 hash，因此“换了容量配置”不能单独被当作缓存必然失效的依据。

相同 intent 的并发请求按 event loop 与 input hash 共享 task，减少重复调用。调用者取消等待不会直接取消共享工作；内部仍受 180 秒 hard timeout 控制。

### 5.5 主机校验与发布

`validate_and_materialize_report()` 检查引用存在、要求覆盖、模式专属字段、文本上限、语言、数字与事实边界。重写不能偷偷加入简历或 JD 中不存在的公司、数字、技术事实；带条件的建议必须明确让用户先核实。

某些可选重写不安全时可以单独丢弃，其他未知引用或核心覆盖失败会让整个报告不发布。最终 `_publish_if_current()` 重新读取当前输入并比较完整 hash。只有当前版本对应的 artifact 才写进 prep。

## 6. AI 在哪里介入

AI 在两处介入，均为一次性结构化任务。

1. 可选简历事实摘要。只在完整输入超窗、压缩仍可行且用户同意时调用。
2. 简历适配报告。模型根据 JD、简历和可选调研结构化输出匹配、建议与缺口。

模型不会修改简历库，也不会自动应用重写。它生成的 suggestion 仍是建议，用户是否采纳属于另一个确定性编辑动作。

调研快照给模型提供公司与岗位情报，但适配可以在用户明确接受后走 `no_research`。系统会在 artifact 中记录使用的 research mode 和 snapshot ID，避免无调研报告被误认为完整情报报告。

## 7. 数据、失败与安全边界

- **无证据不等于无能力**。报告只能说当前简历未显示证据，不能给候选人做能力判决。
- **摘要降级显式**。压缩可能遗漏证据，页面和报告 limitation 都要说明。
- **host-only metadata 不出边界**。文件路径、缓存键与内部 hash 不发送给模型。
- **引用归主机所有**。模型引用 ID，主机填充原文证据和范围。
- **事实改写受限**。新增数字、公司、角色强化或技术事实需要原文支持或明确核实条件。
- **缓存指纹以实际输入为准**。Prompt/schema 版本、语言、JD/简历/调研和实际 payload 变化会使旧缓存失效；模型容量只有在改变这些实际输入时才间接生效。
- **条件发布**。慢请求不会覆盖新输入，上一次成功结果也不会因 refresh 的 Provider 失败被删除。
- **安全错误**。原始 SDK exception 可能包含完整简历或请求体，只记录异常类型并返回统一 provider_error。

## 8. 如何测试和评估

确定性测试要覆盖 segment ID、Unicode、提取质量、JD 有效内容、host-only metadata、input hash sensitivity、full/summarized 分流、summary target、摘要缓存、并发共享和 stale publication。

输出合同测试要覆盖 schema 的字段与数量、JD/resume 引用、要求覆盖、摘要模式禁用字段、数字事实、角色强化、跨语言重写、可选不安全重写删除和核心无效报告拒绝。Provider 兼容测试应验证 OpenAI、Anthropic 和 Gemini 的严格 JSON schema 翻译。

真实模型 eval 应使用完整简历、弱证据简历、超长摘要分支、跨行业 JD、中英文材料、含 prompt injection 的 JD 和容易诱发编造成果的案例。指标至少包括 requirement 覆盖率、evidence precision、虚构事实率、安全重写率、摘要分支准确率和用户采纳率。

## 9. AI 产品经理应该掌握什么

1. 简历适配的核心产物是“证据化判断”，不是一篇更漂亮的简历。
2. readiness state 要告诉用户缺哪个前置条件，以及去哪里修复。
3. 输入压缩会改变产品能力。摘要模式减少逐段点评和重写，必须在 UI 中明确说明。
4. AI cache key 应覆盖实际语义输入与政策版本，不能只用 application ID；如果产品希望“模型容量变化必然失效”，就必须把容量身份显式纳入 receipt，而不能依赖间接影响。
5. schema validation、host validation 与 publish validation 分别回答形状、事实和版本三个问题。
6. refresh 失败时保留仍有效的旧报告，能让 AI 功能的可靠性更接近普通软件。

## 10. 关键源码索引

- `frontend/src/features/resume-adaptation/ResumeAdaptationPanel.tsx`　状态、确认、刷新、缓存和报告展示。
- `backend/src/careerdesk/orchestration/application_prep/adaptation_workflow.py`　冻结输入、readiness、容量、summary、缓存、共享任务和 publish boundary。
- `backend/src/careerdesk/orchestration/application_prep/adaptation.py`　片段、payload、input hash、主机引用与事实校验。
- `backend/src/careerdesk/orchestration/application_prep/adaptation_contracts.py`　完整与 gap 报告 schema、模式和文本限制。
- `backend/src/careerdesk/orchestration/application_prep/ai_tasks.py`　适配与摘要 Prompt、deadline、fresh retry 和安全错误。
- `backend/src/careerdesk/orchestration/application_prep/service.py`　上游调研 snapshot 的生产与准备状态。
- `backend/tests/test_application_prep_ai_tasks.py`　结构化 payload、主机校验与 Provider schema 翻译。
- `backend/tests/test_resume_adaptation_workflow.py`　read state、缓存、并发、摘要和发布回归。

下一章沿用“冻结材料、容量预检、模型候选、主机发布”的模式，把简历或简历加 JD 转成不可变面试题集。
