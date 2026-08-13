# 21 Agent 记录面试复盘

> 一句话解释：Agent 把用户的面试叙述提取成候选事实，经用户逐项确认后，由确定性服务原子投影到申请、时间线、问题库和知识记录。
>
> 本章性质：复盘抽取、批量确认、编辑与撤销流程来自当前源码；按 AI 产品流程解释 candidate facts 与 projection 是教学性重构。

## 1. 它解决什么问题

面试结束后，用户常用一段口语同时讲公司岗位、轮次、结果、下一步、被问问题、知识盲点和情绪。直接让模型“写入数据库”会把推断混进事实，也可能更新错岗位。产品需要保留叙述效率，同时让用户看清将要落库的内容。

## 2. PRD 重构

### 用户故事

作为刚结束面试的求职者，我希望把一段或一批面试叙述交给助手，系统自动整理出候选记录；我可以修改、排除和确认，再一次性更新求职档案，必要时安全撤销。

### 候选事实

抽取结果包含公司与岗位、历史线索、预测状态、唯一下一步、真实问题、知识点，以及来自用户自述的情绪和影响因素。它们在批准前都是 candidate facts，不是数据库事实。

单条复盘和最多 50 条的批量复盘都必须经过 proposal。批量决策必须覆盖所有 pending child，并作为一个事务提交。

## 3. 用户怎么使用

1. 用户在聊天中讲述一次复盘，或提供包含多次复盘的材料。
2. 系统显示识别出的公司岗位、阶段、结果、下一步、问题和知识点。
3. 用户可以编辑候选字段、排除某项，再批准或拒绝整次记录。
4. 批量模式先列出识别到的目标，每条可单独修正，最终一次提交全部 pending 项。
5. 批准后，详情页展示时间线、当前阶段、下一步、题库与知识关联。
6. 时间线小错误可即时编辑；撤销整次复盘需要新的确认卡片。

## 4. 实现总览

```text
用户叙述与可信 source
  → RecordReviewTool 获取主机传入的完整 source
  → ReviewService 判断单条或 batch
  → batch 先抽取 identity manifest
  → 每个目标仅在自己的 source span 内并行抽取
  → deterministic fallback 补足明确结果、渠道或日期
  → 冻结 source digest、target state 与 revision
  → processing → pending_confirmation
  → 页面 edit / exclude / approve / reject
  → CAS 与全量 batch decision
  → 原子 project 到 application、timeline、questions、knowledge、status log
  → completed / rejected / superseded / failed
```

## 5. 普通软件部分怎么实现

### 5.1 可信 source 与隔离抽取

`RecordReviewTool` 在正常路径没有模型可填写的业务参数。完整 source 由 AssistantService 从本次用户输入或附件交给工具，模型不能偷换原文；一 turn 只允许一次尝试。

批量模式先提取 identity manifest，再对每个目标的 source span 并行抽取。后续 task 看不到其他目标原文，降低跨公司串事实。并发数由服务控制，最多处理 50 条。

明确的 outcome、channel 和 today 等信息还会经过确定性 fallback。模型输出必须通过严格 schema，缺少证据的推断不能直接成为 projection。

### 5.2 proposal 状态机

operation 保存 client turn、source digest、目标 application、冻结状态和 revision。状态从 processing 进入 pending_confirmation，再到 completed、rejected、superseded 或 failed。

用户可编辑候选项或排除 batch child。最终 batch decision 必须包含每一个 pending child，并在一个事务内处理。匹配的终态 decision 可以重放；来源、目标或 revision 变化会 conflict。

### 5.3 原子业务投影

批准后服务创建或复用 application，写入 timeline entry，更新 stage、current step 与 next action，保存真实问题，关联知识点，并追加 status log。所有投影在一个事务中完成，任何一步失败都不留下半份复盘。

拒绝只写 proposal 终态，不产生业务投影。问题必须来自真实面试叙述；系统不会把模型生成的练习题冒充为面试官原题。

### 5.4 编辑与撤销

`manage_review(edit_timeline_entry)` 是边界清楚的可信即时动作，可修正 step、date、outcome 与 summary，返回 operation receipt，并提供条件 undo。

整次 `undo` 会先生成 proposal。批准后按原 operation 的派生关系移除或重放 timeline/status，只有确认无其他引用的真实问题才可归档，并在安全时恢复 application 投影。它依赖冻结 revision，不能覆盖之后的新进展。

## 6. AI 在哪里介入

AI 负责从叙述中抽取结构化候选事实，以及在 batch 中识别目标和各自 source span。明显的“记录复盘”请求可以绕过主 Agent 的自由规划，直接进入 ReviewService，但其中的抽取仍调用模型。

proposal 状态机、目标匹配、revision、编辑、批量决策、事务投影和撤销均由普通软件完成。标准工作簿路径还可以完全绕过模型。

## 7. 数据、失败与安全边界

- source 由主机提供并计算 digest，模型参数不能替换原叙述。
- batch 子项只能看自己的 source span，防止公司与问题串线。
- 情绪与影响因素只来自用户自述，不做心理诊断或隐含属性推断。
- 预测 stage 和 next action 在卡片确认前只是候选值。
- 批量批准 all-or-nothing，拒绝不产生半份业务记录。
- 撤销只处理该 operation 的派生资产，并尊重后续 revision 与外部引用。

## 8. 如何测试和评估

抽取测试覆盖单条、多目标、目标歧义、source span 隔离、显式日期渠道结果、真实问题与知识点去重。schema 测试要拒绝不存在的状态、多个 next action 和缺少依据的字段。

状态机测试覆盖 processing、pending、编辑、排除、全量 batch decision、重复 decision、source digest 冲突、revision 冲突与 superseded。事务测试模拟每个 projection 步骤失败，确认 application、timeline、questions、knowledge 和 log 都不会部分落库。

撤销测试核对后续新进展不被覆盖、仍被引用的问题不归档、孤立问题按规则处理。前端测试覆盖卡片内容、逐项编辑、批量完整性、确认恢复与终态显示。

质量指标包括目标识别 precision、字段确认后修改率、真实问题 precision、batch 串线率、proposal 批准率、投影事务失败率、冲突率、撤销率和用户完成一条复盘的时间。

## 9. AI 产品经理应该掌握什么

1. 信息抽取的输出应先定义为 candidate facts，再设计确认与投影。
2. 一段文本包含多目标时，先做 manifest 与 source span 隔离，能降低交叉污染。
3. AI schema 不能代替业务事务。跨表写入仍要由服务原子完成。
4. 用户编辑 proposal 是重要反馈信号，可以反向评估字段级抽取质量。
5. 撤销需要记录派生关系和 revision，从 PRD 开始就要设计，不能上线后临时补。

## 10. 关键源码索引

- `backend/src/careerdesk/agentic/tools/record_review.py`　可信 source、单次尝试与 proposal 入口。
- `backend/src/careerdesk/agentic/tools/manage_review.py`　时间线编辑与撤销 proposal。
- `backend/src/careerdesk/features/reviews/service.py`　单条、batch 抽取、状态机与原子投影。
- `backend/src/careerdesk/features/reviews/repository.py`　operation、候选项、revision 与终态持久化。
- `frontend/src/features/review-record-operations/ReviewRecordProposalBatchCard.tsx`　批量复盘候选、编辑、排除与决策卡片。
- `backend/tests/test_review_record_operations.py`　抽取、proposal、批量决策、投影与撤销回归。
- `frontend/src/features/review-record-operations/reviewRecordProposalBatch.test.mjs`　卡片批量决策与终态回归。
