# 07 岗位详情与历程

> 一句话解释：岗位详情把一个岗位的资料、当前投递投影、下一步安排和事实历程放进同一可编辑闭环；详情页直改靠版本与指纹防冲突，删除/合并和 Agent 修改则分别使用预览或持久回执。
>
> 本章性质：在看板之后完善详情是教学性重构；详情抽屉的直接写入、Agent 可信即时写入、CAS 冲突、删除/合并预览和各自不同的撤销边界来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它解决什么问题

看板适合回答“所有岗位现在在哪里”，但用户推进一个具体岗位时还要回答：JD 是什么、来自哪个渠道、当前走到第几面、下一件事是什么、何时发生过什么、为什么泡池，以及刚才的修改是否与另一窗口或 Agent 冲突。

这些字段并非一张随意编辑的表单。当前阶段是对历程的投影，下一步是独立计划，JD 变化会使准备材料失效，删除会影响题目、简历绑定和历史引用，合并会把两个岗位的关联资料重新归属。因此详情页的核心价值是让影响**可见、可确认、可冲突恢复**。

## 2. PRD 重构

以下 PRD 是依据当前源码做的教学性重构，不代表真实的历史开发顺序。

### 用户故事

作为求职者，我希望打开一个岗位后完整查看与修改资料、当前状态、下一步和历程；若另一窗口或 Agent 同时更新，我的草稿不会静默覆盖新数据；删除或合并前，我能先看到实际影响。

### 功能范围

- 概览显示公司、岗位、部门、渠道、优先级、JD、绑定简历、当前阶段/环节、备注和下一步。
- 支持整体资料编辑，也支持优先级、当前环节、岗位备注和下一步的细粒度命令。
- 支持新增事实历程，可选择是否同步更新当前阶段/环节和下一步。
- 支持编辑、删除人工历程；复盘来源历程要走完整复盘撤销边界。
- 支持岗位删除的影响预览与确认；身份修改碰到已有岗位时进入合并，而不是覆盖。
- 详情页直接编辑调用细粒度 HTTP 接口并返回最新详情，不生成通用操作回执，也不提供通用撤销。
- 用户在聊天中明确要求 Agent 校正岗位时，系统走另一条可信即时操作链，保存持久回执，并在依赖未变化时提供条件撤销。

### 业务规则

1. 详情页直接写入携带 `expected_revision`；历程编辑/删除还携带内容 fingerprint。
2. 关闭阶段清空不兼容下一步；只有泡池阶段保存 pause reason。
3. 修改公司、岗位或 JD 会使语义准备产物失效；修改公司还要同步题目出处字段。
4. 只补记事实历程时不必覆盖当前投影；选择“同时更新”时，事务同时写事实和当前状态。
5. 删除当前状态来源历程时，要恢复到确实产生前一状态的记录，不能简单取上一行。
6. 删除和合并先冻结完整 dependency snapshot 与 effect；批准时依赖已漂移则预览失效，要求重新生成。
7. 只有 Agent 的 `application_update` 持久 operation 才拥有通用条件撤销；它只在目标仍等于最终投影、相关准备和出处未变化时执行，不能覆盖后续工作。

### 验收标准

- 打开详情时，岗位记录和历程来自同一 SQLite snapshot，不出现旧 revision 配新历程。
- 任何过期编辑返回冲突；前端保留用户草稿并展示最新值，而不是清空输入。
- 新增历程可以只记事实，也能选择同步更新状态与下一步，且单事务提交。
- 删除驱动当前状态的历程后，状态正确回退；独立设置的新下一步在兼容时保留。
- 删除、合并、复盘撤销都必须先展示影响，批准后实际写入与预览一致。
- 详情页直改成功后返回最新 detail，但不出现 `application_update` 回执或通用撤销按钮。
- Agent 可信即时修改在聊天区展示持久回执；依赖变化后请求撤销时明确拒绝，不反向覆盖新数据。

## 3. 用户怎么使用

1. 在看板或列表点击岗位，右侧打开详情抽屉。
2. 用户可直接调整阶段或优先级，也可点击“编辑”统一修改 Profile、JD、备注和下一步。
3. 在“历程”新增一次笔试、面试或跟进事实；若它代表当前推进，开启“同时更新当前阶段/环节”。
4. 完成下一步时填写日期、结果与说明，系统按计划推进阶段；若结果为未通过，会转到已挂并清除后续安排。
5. 修改或删除历史记录前阅读影响提示；复盘来源记录通过“撤销整次复盘”处理。
6. 详情页保存是直接 CAS 写入，若改错就再次编辑校正；这里没有“撤销上一次普通编辑”的通用按钮。
7. 若在聊天中明确让 Agent 校正已有岗位，聊天区会显示可信回执；只有这条操作链可能提供条件撤销。
8. 删除岗位时先查看关联历程、题目、简历等影响卡；确认后才执行。若预览期间数据变化，重新核对新预览。

## 4. 实现总览

```text
点击岗位
  → GET /api/timeline/applications/{id}
  → repository 在同一 WAL read snapshot 读取 application + timeline_entries
  → TimelinePage 建立 detail 和分区草稿

详情页直接保存细粒度修改
  → request(expected_revision[, expected_fingerprint])
  → applications/api.py 校验 HTTP contract / user_id
  → repository BEGIN IMMEDIATE
  → 比较 revision、目标和业务不变量
  → 更新 applications 投影和/或 timeline_entries
  → 返回新的完整 detail
  → 不创建 application_update operation，也没有通用 undo

聊天中让 Agent 校正已有岗位
  → update_application tool（manage_timeline.py）解析明确修改意图
  → operations/update.py 原子执行并保存 application_update operation
  → ChatPage / TrustedImmediateOperationsPanel 读取持久回执
  → 满足条件时，用户用新 command ID 请求 undo

删除 / 合并
  → prepare operation 冻结 target + dependencies + effect + fingerprint
  → 页面展示影响并让用户批准/拒绝
  → approve 再次读取依赖并精确比较
  → 单事务执行实际影响、校验 postconditions、保存 terminal receipt
```

## 5. 普通软件部分怎么实现

### 5.1 详情抽屉与草稿

`TimelinePage.tsx` 为 profile、note、current step、next action、新历程和既有历程分别保存 draft/base/dirty/saving 状态。关闭或切换岗位前，`guardUnsavedDetailExit()` 检查未保存工作。并发冲突发生时，界面区分“同一字段冲突”和“其他字段变化”：可安全 rebase 的字段换到最新 revision，需要判断的字段同时保留用户草稿与服务端新值。

详情包含 overview、research、adaptation 三个 tab；本章只讨论无模型也成立的 overview。后续调研和简历适配是独立 AI 工作流，不能反过来成为查看或编辑岗位的前置条件。

### 5.2 读取一致快照

`repository/board.py` 的 `application_detail()` 在读连接上显式 `BEGIN`，把 applications 行和 timeline rows 固定在同一个 WAL snapshot。否则并发写入可能让旧 application revision 配上更新后的历程，前端就会基于不存在的组合编辑。

返回的每条历程带 source、from/to stage/step 和由事实字段计算的 `snapshot_fingerprint`。fingerprint 不是权限令牌，而是让更新/删除精确证明“用户看到的仍是当前这条内容”。

### 5.3 详情页直接写入：细粒度命令与 CAS

`applications/api.py` 分开处理 profile、priority、note、stage、next-action、progress、complete-next-action 和 timeline-entry 修改。这种 API 设计让每条命令只携带需要字段，并能表达不同规则：

- `move_application_stage()` 保留 current step，同时写阶段变化历程。
- `set_application_next_action()` 只更新计划，不伪造一条已发生事实。
- `record_application_progress()` 可只写事实，也可同步更新投影与下一步。
- `complete_application_next_action()` 使用当前计划作为事实来源，失败结果把目标改为 rejected。
- `update_timeline_entry()` 只有当该条真实驱动 current step 时才同步修正投影。
- `delete_timeline_entry()` 若删除 current state entry，会寻找真正产生其 from-state 的前一条状态记录。

这些写入都在 `BEGIN IMMEDIATE` 事务内比较 revision。不是先读后裸写，而是把“确认仍是我看到的版本”与写入放进同一个串行点。

详情页直接编辑通过细粒度 HTTP 接口走 `TimelinePage → applications/api.py → repository/timeline.py`。成功响应是新的 `ApplicationDetail`；这条路径不生成 `application_update` operation，不产生 `TrustedImmediateOperationsPanel` 回执，也没有通用撤销。CAS 能阻止覆盖别人的新数据，但它不是 undo：用户自己改错后只能基于最新 revision 再次校正。

### 5.4 Agent 可信即时修改：持久回执与条件撤销

聊天中的 Agent 是另一条入口。Agent 的 `manage_timeline` 工具入口位于 `manage_timeline.py`，其中 `update_application` 只接受用户明确要求的已有岗位校正，组装目标 identity、`expected_revision` 和变更，再调用 `execute_application_update_batch()`；随后 `operations/update.py` 用 server operation UUID、`client_turn_id`、request digest 和当前依赖构造持久 operation。相同 operation ID 重试同一命令返回原回执，若换了内容则拒绝；实际修改记录 before/final projection、字段 effect、题目出处联动与准备失效信息。

Agent 调用成功后，聊天流只传递可信 operation 标识；`ChatPage` 再由 `TrustedImmediateOperationsPanel` 按 turn/operation ID 读取并校验持久回执，并为仍满足条件的 `application_update` 提供条件撤销动作。它不是详情抽屉的保存结果，也不能把所有直接 HTTP 写入事后包装成可撤销 operation。

撤销不是无条件“再改回去”。新的 command ID 只会在目标仍匹配 final revision、相关准备未重新生成、题目出处未变化、旧自然键未被占用时恢复 before。否则保存拒绝回执并解释原因。

### 5.5 删除与合并

`operations/delete.py` 读取岗位和所有相关依赖，建立有界 preview、dependency fingerprint 和 effect。批准时重新读取完整 bundle；任何目标或依赖漂移都把 operation 标记 stale，不执行过时删除。实际结果必须与预览的移除/解绑计数一致，并通过 postcondition 检查。

`operations/merge.py` 对 source 和 destination 做同样的冻结与再校验，并显式解析字段保留策略、迁移历程/题目/简历引用和最终 destination 投影。它还验证跨表 user ownership，防止一条错误外键把另一用户资料带入合并。

## 6. AI 在哪里介入

详情页核心闭环对 AI 的依赖为**无**。当前资料、事实历程、revision、fingerprint、删除影响和合并依赖都是可精确验证的业务状态，用户无需配置模型就能查看和直接编辑。

模型只在用户选择聊天入口、用自然语言要求“把这个岗位优先级改为高”时参与意图理解。Agent 随后调用 `manage_timeline.py` 的确定性工具，实际写入和撤销由 `operations/update.py` 负责，持久回执由 `TrustedImmediateOperationsPanel` 展示。模型不能伪造回执、直接执行 undo，也不能决定 destructive action 已获授权。

## 7. 数据、失败与安全边界

- **过期 revision**：返回 409，前端刷新并保留草稿；不能 last-write-wins。
- **历程漂移**：revision 相同也要比较 fingerprint，防止目标行内容已经变化。
- **自然键碰撞**：公司/岗位修改若命中已有记录，返回 `merge_required`，不能静默覆盖。
- **关闭流程**：rejected/withdrawn 清空下一步；删除历程回退到关闭状态时也遵守相同规则。
- **派生失效**：公司、岗位或 JD 改变后，旧准备材料不再代表当前输入，必须清理/标记失效。
- **删除授权**：prepare 只生成预览，approve 才写入；预览漂移必须重新确认。
- **入口边界**：详情页直接 CAS 写入没有通用撤销；不能因为 operation 层也能改岗位，就把两条入口描述成同一条链路。
- **Agent 撤销边界**：只恢复该 `application_update` operation 拥有的 effect，不删除后来创建的公司记录，也不覆盖新准备。
- **租户闭合**：删除/合并检查直接和间接引用的 user_id，一处跨用户关系就停止。
- **草稿安全**：前端冲突恢复信息只在当前内存；用户离页前必须明确处理。

## 8. 如何测试和评估

后端测试应覆盖：同 snapshot 详情读取、每个细粒度命令的 revision CAS、历程 fingerprint、关闭阶段规则、下一步完成、current-state 历程编辑/删除回退、自然键冲突、准备失效和事务回滚。

详情页 API 测试还要断言直接 profile/stage/note/next-action 写入只返回最新 detail，不创建 `application_update` operation，也不能通过通用 operation undo 恢复。Agent 可信 operation 测试则验证：tool 传入 turn 与 operation identity、相同 ID 同命令幂等、相同 ID 不同命令拒绝、回执可跨刷新读取，以及撤销被后续修改阻止。删除/合并另测 preview 依赖漂移、批准/拒绝终态冻结、实际 effect 与 preview 一致、跨用户 ID 不泄露和合并后引用闭合。

前端与人工验收至少包含：

1. 编辑多个字段后尝试切换岗位，确认未保存保护。
2. 两窗口修改不同字段，检查安全 rebase；修改同一字段，检查双值选择。
3. 新增“只记历史”和“同步当前状态”两类历程，观察投影差异。
4. 删除当前状态来源历程，核对回退和下一步是否按规则保留。
5. 准备删除预览后，在另一窗口新增关联历程，再批准旧预览，确认失败关闭。
6. 在详情页直接修改岗位，确认返回新详情且聊天区不出现可信回执或通用撤销。
7. 在聊天中让 Agent 修改岗位，确认 `TrustedImmediateOperationsPanel` 显示持久回执；立即撤销应成功，修改依赖后再撤销应被阻止。

产品评估要按入口拆分：详情页关注冲突后草稿保留率与二次校正成功率；Agent 路径关注持久回执展示率、撤销成功/阻止原因分布；高风险路径关注影响预览理解率和误删率。三者不能混成一个“编辑后都能撤销”的指标。

## 9. AI 产品经理应该掌握什么

1. 详情页不是字段集合，而是多个生命周期不同的对象：资料、当前投影、事实历史、计划和派生产物。
2. CAS（Compare-And-Swap，比较并交换）把“我基于哪个版本修改”变成显式合同，是多窗口和 Agent 共存的基础。
3. fingerprint 保护具体内容，revision 保护整体记录；二者解决不同粒度的漂移。
4. 相同业务对象可以有不同入口合同：详情页直改是 CAS + 最新 detail；Agent 直改是 persistent operation + receipt + conditional undo；不能只看“都改了岗位”就合并描述。
5. destructive action 需要“预览 → 用户确认 → 再校验 → 执行 → 回执”，不能只有二次弹窗。
6. 条件撤销不是每次编辑自动拥有的反向按钮，而是某类持久 operation 的补偿命令；后续数据改变时拒绝比强行恢复更安全。
7. AI 适合理解自然语言意图，确定性工具、operation 和页面回执分别负责真实写入、可恢复性与用户可见证据。

## 10. 关键源码索引

- `frontend/src/features/timeline/TimelinePage.tsx`：详情抽屉、分区草稿、冲突 rebase、历程、下一步、删除与复盘撤销入口。
- `frontend/src/features/operations/TrustedImmediateOperationsPanel.tsx`：聊天中可信即时 operation 的持久回执、恢复与条件撤销；不服务详情页直接保存。
- `backend/src/careerdesk/features/applications/api.py`：详情读与资料、阶段、计划、历程、删除等 API 契约。
- `backend/src/careerdesk/features/applications/service.py`：岗位批量输入从解析到可信确认的 service 边界，供后续导入衔接。
- `backend/src/careerdesk/features/applications/repository/timeline.py`：投影/历程事务、revision CAS、下一步和历史回退。
- `backend/src/careerdesk/agentic/tools/manage_timeline.py`：Agent 的 `update_application` 工具，把明确校正意图送入可信 operation 层。
- `backend/src/careerdesk/features/applications/operations/update.py`：Agent 岗位校正的幂等持久回执和条件撤销；不是详情页直接编辑的 repository 路径。
- `backend/src/careerdesk/features/applications/operations/delete.py`：删除依赖冻结、漂移检查、批准/拒绝和 postconditions。
- `backend/src/careerdesk/features/applications/operations/merge.py`：岗位合并的字段决议、关联迁移、租户闭合与可信回执。

下一章把“逐个维护岗位”扩展成批量导入，同时保持同样的预览、确认、冲突和权威写入规则。
