# 15 岗位定制题集生成

> 一句话解释：CareerDesk 冻结简历或简历加 JD，先计算模型能安全处理的材料与题量，再异步生成有证据、可版本化且不会被旧输入覆盖的面试题集。
>
> 本章性质：把题集作为 Agent 前的最后一个闭环 AI 功能是教学性重构；readiness、材料指纹、后台 claim、结构化出题、主机过滤和原子发布来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它解决什么问题

用户需要两类练习材料。通用练习从某份简历出发，围绕经历、动机、行为和专业能力提问；岗位定制练习再加入具体 JD，覆盖公司业务相关类别。两类题都要避免编造候选人经历、泄露联系方式、引用已经变化的简历，以及用旧策略题集启动新练习。

产品还要处理长材料。上下文不足时，系统需要在调用前算出是否可直接生成、是否要先压缩某类材料、最多能生成几题。生成耗时可能达到数分钟，因此状态必须跨页面持久化。

## 2. PRD 重构

### 用户故事

作为求职者，我希望选择简历或具体岗位生成一组有依据的面试题，离开页面后任务仍能完成；材料变化后可以生成新版本，同时保留旧题集和练习历史。

### 两种 edition 与确定性输入

| edition | 必需输入 | 可用类别 |
| --- | --- | --- |
| `basic` | 一份未归档、正文与 segments 可用的简历 | HR 动机、简历深挖、行为情境、专业领域、案例与工作样例 |
| `custom` | 一个岗位、绑定简历和非空 JD | basic 全部类别，加 `business_company` |

`freeze_input()` 从数据库事务快照读取真实材料。basic material claim 包含 resume ID、content hash 和 extraction receipt。custom claim 还包含 application ID、公司、岗位、部门、JD hash 与简历 hash。

当前 custom 出题输入使用简历和 JD，不把第 13 章 research snapshot 加入材料；请求合同也拒绝已经移除的 `include_research` 字段。调研与定制题集是两条可以独立运行的分支。

### 模型输入与输出

模型 envelope 包含版本化 `kind`、edition、允许类别、有效题量上限、容量模式、材料和输出语言。材料直接传递或先压缩，每个 evidence ref 都使用主机签发的 `basis_kind` 与 `ref_id`。

`GeneratedQuestionSet` 输出 questions 与 coverage。单题包括题面、类别、渠道、回答形式、难度、证据引用、能力标签、评价方式、rubric、answer guide 和可否追问。

### 验收标准

- readiness 在付费调用前说明材料、JD、模型和容量是否就绪。
- 最多生成 30 题，实际有效上限还受输出 token reserve 影响。
- 模型可以少出题；材料不足时不能为了凑数量编问题。
- evidence ref 必须存在于输入材料，发布后的 excerpt 由主机从冻结材料填充。
- 敏感属性问题、无效证据、重复题和 edition 外类别不能进入题集。
- 材料或政策改变后，旧题集保留可读，但不能启动新的练习。
- 后台失败保存安全错误码，重试同一命令不会重复制造未知题集。

## 3. 用户怎么使用

1. 用户进入拷打室的“开始练习”，选择通用练习或岗位定制。
2. 通用练习选择简历；岗位定制选择已经绑定简历并填写 JD 的岗位。
3. 页面读取 readiness，展示材料是否齐全、是否需要可追溯压缩、额外调用数和最大题量。
4. 用户点击生成。页面收到 processing 后轮询题集状态，可以离开当前页。
5. 完成后，题集出现在可用列表，用户选择每次题数并开始练习。
6. 失败题集可以重试或删除。材料变化后生成新题集，旧版本和历史练习不被改写。

## 4. 实现总览

```text
GrillPage 选择 edition 与 resume/application
  → GET /api/interview-generation/readiness
  → freeze_input 读取确定性材料与 receipt
  → capacity_for 计算 direct / compressed / blocked
  → POST generate + client_command_id
  → claim_generation 持久化 running question set
  → BackgroundTasks 执行 run_pending
  → 可选 summarize_material
  → generate_question_set 结构化出题
  → schema + evidence ref host validation
  → _materialize 过滤类别、敏感内容、重复题并填充证据
  → 再次 freeze_input 比对 material fingerprint
  → publish_generation 原子写入 items 与 coverage
  → 状态 ready / failed
```

## 5. 普通软件部分怎么实现

### 5.1 冻结材料与指纹

简历 segments 先切成最多 800 字符的小段，保留稳定 ref ID。custom 的 JD 使用 `J1`、`J2` 等 ID 切段。email、URL、电话和账号标识在发布题面、answer guide 与 evidence excerpt 时被替换。

`material_fingerprint` 是 material claim 的 canonical SHA-256。`current_policy_fingerprint()` 还覆盖 generation prompt、schema、rubric、segmentation、summary 和 redaction 版本。题集生成记录另外保存 model fingerprint、generation fingerprint、output locale 和完整 input receipt。

### 5.2 readiness 与容量分流

`capacity_for()` 先计算 schema cost、输出 reserve 和 256 guard，再为每道题预留约 700 output tokens，得出 1 至 30 的 `effective_question_limit`。

单个材料自身就超过输入预算时直接 blocked。所有材料能放下时为 direct。custom 的多材料总量超限但每项单独可处理时，优先把较大的材料压缩到预算内，并返回 `compressed_materials` 与 `extra_calls`。basic 只有一类简历材料，无法靠该跨材料压缩路径修复时会阻断。

### 5.3 后台 claim 与幂等

API 使用 `client_command_id` 和 request digest 调用 `claim_generation()`。新 claim 立即返回 processing，持久化题集状态为 running，再把 LLM ownership 交给后台 worker。

相同完成命令可重放 ready，相同失败命令重放安全终态，不确定运行中的命令返回 processing。相同 command ID 携带不同请求会返回 command conflict。

### 5.4 主机物化

`_validate_question_evidence()` 在结构化任务内检查模型 evidence ref。`_materialize()` 再用冻结材料建立 ref map，并执行发布策略。

- edition 外类别被计入 policy omission。
- 涉及年龄、性别、婚育、宗教、病史等敏感属性的题面或指引被过滤。
- 规范化后重复题只保留一个。
- evidence basis 与 ref 必须匹配，excerpt 由主机材料生成并脱敏。
- answer authority 固定为 `model_generated_unverified`。
- coverage 根据实际发布题目重新计算。

### 5.5 原子发布与旧题集

模型完成后，工作流重新执行 `freeze_input()`。材料指纹变化会把本次 generation 标为 `input_changed`。`publish_generation()` 还要求 generation ownership 与预期指纹一致，并在一个持久化边界中写入题集 items 和 coverage。

开始练习时再次检查题集为 ready、未归档、kind 为 generated、policy fingerprint 当前且材料指纹仍相同。历史 library snapshot 和 stale set 可以阅读，不能启动新 session。

删除没有练习引用的题集会物理删除；已经用于 session 的题集改为归档，从而保留历史回放。

## 6. AI 在哪里介入

AI 为**必需**，最多有两个阶段。

1. 材料摘要。只在 custom 多材料总量超预算且分项仍可处理时，对被选中的材料分别压缩，并保留 evidence refs。
2. 题集生成。模型在无 Tool、无网络、无文件和无记忆的结构化任务中生成问题、rubric 与答题指引。

题量不由模型自由决定。模型可以在主机上限内按材料支持度少生成，主机不会让它用空泛问题补齐目标。输出最多允许两次 fresh retry，schema 与 evidence host validation 共用同一预算。

模型生成的答题指引只是 coaching guide，界面明确说明它不是唯一标准答案。用户可在题库中标记好题、需改进，并单独确认回答指南。

## 7. 数据、失败与安全边界

- **材料最小化**。basic 只发所选简历，custom 只发绑定简历与 JD；当前不发送 research snapshot。
- **PII redaction**。联系方式和账号从持久化题面、指引与 evidence excerpt 中去除。
- **敏感属性过滤**。涉及受保护或健康信息的题不发布。
- **证据归主机所有**。模型只给 ref，主机决定 excerpt、hash 与 source range。
- **输出标注**。answer authority 为模型生成且未经人工核验，不能伪装成官方答案。
- **安全失败码**。未知 `ValueError` 与普通异常统一为 `unexpected_generation_error`，内部信息不写入用户状态。
- **取消收口**。取消中的生成记为 `outcome_unknown`，避免继续显示 running 假象。
- **版本不改写**。输入或政策更新使旧题集 stale，但不会修改已经发生的练习历史。

## 8. 如何测试和评估

输入测试要覆盖 basic/custom 选择、归档简历、空正文、缺 JD、提取 receipt、材料 hash 和事务内快照。容量测试覆盖默认 Provider 容量、自定义型号容量缺失、direct、compressed、单材料 blocked、输出只够一题和最大 30 题。

AI 与发布测试要覆盖 summary ref、question evidence ref、超题量、edition 外类别、敏感属性、PII、重复题、零支持题、材料生成中变化、generation ownership、原子 publish、安全错误码和 cancellation。

端到端验收应观察生成后离页、完成后自动出现、失败重试、材料变化后新旧题集并存、stale 题集不能开始、已有 session 的题集只能归档。

真实模型指标包括有效发布题数、证据 precision、类别覆盖、重复率、安全过滤率、问题可练习性、rubric 可操作性、答案指南虚构率、首次/重试成功率、压缩额外调用和单题成本。

## 9. AI 产品经理应该掌握什么

1. 出题前的 readiness 能把材料错误、容量错误和模型错误拆开，让用户知道该改什么。
2. 题集属于版本化内容资产。生成新版本不应覆盖旧练习的题面。
3. evidence ref 需要主机拥有来源文本与 hash，才能在发布后解释题目根据什么产生。
4. “最多 30 题”只是产品上限，实际题量由输出预算和材料支持度共同决定。
5. 模型生成 rubric 与 answer guide 仍要标注权威等级，并允许用户质量反馈。
6. background job、幂等 command 和原子 publish 让 AI 功能具备普通软件应有的可追踪终态。
7. 定制题集不必强耦合所有已有 AI 产物。当前只用简历与 JD，降低了前置依赖和缓存复杂度。

## 10. 关键源码索引

- `frontend/src/features/grill/GrillLabPage.tsx`　实验室入口、练习与题库两个视图。
- `frontend/src/features/grill/GrillPage.tsx`　edition 选择、readiness、生成、轮询、失败重试、版本与归档。
- `backend/src/careerdesk/orchestration/interview_generation/api.py`　readiness、后台生成、状态、归档和开始练习 API。
- `backend/src/careerdesk/orchestration/interview_generation/workflow.py`　冻结输入、容量、指纹、claim、物化、发布和 stale 检查。
- `backend/src/careerdesk/orchestration/interview_generation/ai_tasks.py`　材料摘要与题集 schema task、evidence validator 和安全错误。
- `backend/src/careerdesk/features/questions/sets.py`　题集持久化、generation claim、终态与不可变 items。
- `backend/tests/test_interview_generation_refactor.py`　readiness、后台 claim、原子发布、旧策略与材料变化回归。

到这里，CareerDesk 已经拥有多条可靠的封闭 AI 工作流。下一阶段才进入真正的 Agent 产品，重点从“固定代码决定下一步”转向“模型在策略约束下选择 Tool”。
