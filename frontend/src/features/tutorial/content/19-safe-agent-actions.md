# 19 Agent 怎样安全地执行操作

> 一句话解释：CareerDesk 把 Agent 动作分成即时读取、可信即时写入和需要页面确认的提案写入，再用幂等、CAS、write fence 与真实 receipt 约束执行。
>
> 本章性质：动作分级、proposal、write fence 和 receipt 校验来自当前源码；安全动作模型是教学性归纳。

## 1. 它支撑了哪些用户功能

它支撑聊天中的申请查询、少量明确字段修正、偏好设置、面试准备启动，以及删除、合并、导入和复盘记录等高风险动作。用户可以享受 Agent 的效率，同时保留对不可逆或影响范围大的变更的控制。

## 2. PRD 重构

### 三类动作

| 类型 | 当前例子 | 是否立刻执行 | 用户如何知道结果 |
| --- | --- | --- | --- |
| Read | 查询看板、公司、历史、临近日程、统计 | 是，只读 | data 与只读 UI action |
| Trusted immediate write | 明确更新申请、编辑复盘时间线、应用偏好、启动准备 | 是，主机补齐安全身份 | operation receipt 与可恢复操作卡 |
| Proposal guarded write | 解析岗位后导入、删除申请、合并申请、记录复盘、撤销复盘 | 否 | 冻结 proposal 卡片，页面批准或拒绝 |

自然语言里的“确认”“批准”不能批准 proposal。批准只能由页面按钮调用专用 endpoint。模型负责准备意图，界面和服务负责确认事实。

## 3. 用户怎么使用

查询会直接返回。用户明确说“把 A 公司改到面试阶段”时，系统可执行边界清楚的可信即时更新，并显示操作 receipt 和可用撤销。

当用户要求删除全部申请、合并重复记录、导入解析结果或写入面试复盘时，助手先展示影响范围与候选变化。用户检查卡片后批准、拒绝或修改。批准后卡片读取最终状态，重复点击不会执行第二次。

## 4. 实现总览

```text
模型选择 Tool
  → registry 校验 effect 与参数
  → RequestProposalWriteFence 检查本 turn 写入阶段
  → read 直接查询
  → trusted immediate 由主机签发 operation_id 后执行事务
  → proposal 冻结来源、目标、revision 与 digest
  → write fence 单调关闭后续业务写
  → 页面按钮提交 decision
  → 服务以 operation_id + expected revision 做 CAS
  → 返回严格 receipt
  → streaming gate 只允许有证据的完成声明
```

## 5. 普通软件部分怎么实现

### 5.1 幂等与 CAS

幂等解决“同一请求重试”。operation ID、client turn ID 与 request digest 共同识别业务命令。相同身份和相同输入重放既有结果；相同身份换输入发生 conflict。

CAS 解决“状态已经变了”。执行时比较预期 revision、attempt ownership 或冻结目标状态，只有仍与 proposal 一致才提交。幂等不能替代 CAS，因为一个旧提案即使只执行一次，也可能覆盖用户刚刚在页面做的新修改。

### 5.2 write fence

`RequestProposalWriteFence` 在单次 Agent 请求内单调变化。第一次高风险 proposal 尝试在数据库 IO 前 trip；此后 `record_review`、`parse_jobs`、`update_application`、删除和 review 写操作都会被挡住。查询与偏好仍可继续。

它阻止模型先提出一个需要人确认的计划，随后又在同一 turn 悄悄执行相关写入。即时更新可以发生在首次 proposal 之前；proposal 出现后，本 turn 不再产生业务写。

### 5.3 可信身份与 receipt

模型 schema 隐藏 `operation_id`、`client_turn_id`、`confirmed` 和 `approved`。这些字段由主机生成或从页面确认请求获得，模型无法自行伪造。

执行结果必须符合严格 receipt envelope，并带本 turn 的 `_VerifiedWriteAttestation`。streaming gate 会压制没有同 turn 成功凭证的“已经完成”措辞。数据库提交、receipt 与 ledger 完成形成一条可审计证据链。

### 5.4 前端操作面板

`TrustedImmediateOperationsPanel` 展示即时操作、恢复、终态和撤销。proposal registry 把不同操作映射到专用卡片。卡片挂在发起它的助手 reply 下方，session outbox 只保存最小 UUID，刷新后向服务端查询真相。

## 6. AI 在哪里介入

AI 负责理解用户意图、选择动作、填写业务参数和解释 proposal。确定 effect、签发身份、冻结 revision、执行事务、批准、CAS 与 receipt 校验全部在模型之外。

因此“Agent 会写数据库”是过度概括。更准确的说法是，Agent 可以申请调用受控写入接口；主机按动作级别决定立即执行、生成提案还是拒绝。

## 7. 数据、失败与安全边界

- proposal 保存冻结来源摘要、目标 ID 和 revision，避免确认时对象偷换。
- 页面按钮是确认通道，聊天文字不是确认通道。
- 高风险 proposal 一旦出现，本 turn 的 write fence 不会重新打开。
- receipt 只能证明对应 operation 的确定结果，不能被模型扩写成更多已完成动作。
- 提交后连接丢失可能产生 unknown，恢复时必须查询 operation 与 ledger，不能盲目重试。
- undo 也是新操作，仍需 revision 与影响范围检查，并非数据库时光倒流。

## 8. 如何测试和评估

工具清单测试要逐个断言 effect 分类。write fence 测试覆盖 proposal 前即时写允许、proposal 后全部业务写阻断、读查询与偏好继续可用，以及 fence 在 IO 前 trip。

幂等测试覆盖重复批准、重复请求、payload conflict；CAS 测试覆盖 revision 改变、目标删除、attempt token 错误。receipt 测试覆盖伪造 envelope、跨 turn receipt、提交失败和 streaming 中的虚假完成声明。前端测试覆盖卡片按钮、刷新恢复、重复点击与所属消息。

指标包括 proposal 批准率、拒绝率、编辑率、冲突率、重复执行数、unknown 恢复时间、write fence 拦截次数、receipt 与数据库对账一致率。

## 9. AI 产品经理应该掌握什么

1. 根据可逆性、影响范围和意图明确度分级，比“所有操作都确认”更可用。
2. 幂等防重复，CAS 防过期覆盖，write fence 防同 turn 越权续写，三者解决不同问题。
3. confirmation 必须是可信 UI 事件，不能让模型解释一句自然语言就取得批准。
4. 操作成功文案也要有证据门槛。receipt 是产品体验的一部分。
5. unknown 是必须设计的业务状态，尤其在流式连接与数据库提交并存时。

## 10. 关键源码索引

- `backend/src/careerdesk/agentic/tools/request_proposal_write_fence.py`　请求内单调 proposal fence。
- `backend/src/careerdesk/agentic/tools/manage_timeline.py`　不同动作效果与受控写入。
- `backend/src/careerdesk/agentic/tools/manage_review.py`　即时编辑与提案撤销。
- `backend/src/careerdesk/orchestration/assistant/service.py`　attestation、streaming gate 与终态。
- `frontend/src/features/operations/TrustedImmediateOperationsPanel.tsx`　即时操作 receipt、恢复和撤销 UI。
- `frontend/src/features/chat/proposalPanelRegistry.tsx`　proposal 类型与卡片注册。
- `backend/tests/test_agent_tool_registry.py`　effect 清单、隐藏参数与 write fence 回归。
- `frontend/src/features/operations/trustedImmediateOperationOutbox.test.mjs`　操作恢复 outbox 回归。
