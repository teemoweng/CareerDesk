# 20 Agent 管理求职进展

> 一句话解释：Agent 把自然语言查询和修改意图翻译成确定性 application services，再把结果作为看板、时间线或确认卡片呈现。
>
> 本章性质：查询、更新、导入、删除、合并和面试准备流程来自当前源码；按用户任务串成端到端功能是教学性重构。

## 1. 它解决什么问题

求职记录散落在公司、岗位、阶段、时间线、下一步和面试准备中。用户希望问“本周有什么要跟进”“把两条重复申请合并”“删掉这些测试数据”，又不希望 Agent 因歧义批量改错。

## 2. PRD 重构

### 用户故事与动作路线

| 用户目标 | Tool 路线 | 最终产品形态 |
| --- | --- | --- |
| 查看进展 | `query_timeline` | 确定性结果与看板 UI action |
| 修正少量字段 | `update_application` | 原子更新 receipt，可撤销 |
| 从文件识别岗位 | `parse_jobs` | 导入 proposal，不直接保存 |
| 删除申请 | delete operation | 冻结范围的确认卡片 |
| 合并重复申请 | merge operation | 冲突比较与确认卡片 |
| 启动面试准备 | `request_application_prep` | 后台任务状态卡片 |

验收要求是模型只负责理解意图。所有业务读取和写入都复用 application service，聊天与正式页面看见同一份真相。

## 3. 用户怎么使用

用户可以询问看板、列表、单家公司、历史、近期事项、需关注项目和统计。返回的 UI action 将界面引向对应列表或详情。

明确修正时，一次最多提交 20 个唯一更新，整批原子成功或失败。删除与合并先显示 proposal。标准工作簿可本地确定性解析；非标准文本才调用模型抽取，抽取结果仍需用户确认导入。启动面试准备会立即返回状态卡，后台继续工作，Agent 不在同一 turn 轮询。

## 4. 实现总览

```text
自然语言目标
  → Agent 选择 query_timeline / manage_jobs / manage_timeline
  → Tool 将参数交给 ApplicationService
  → Service 读取或验证业务命令
  → read 返回 allowlisted UI action
  → update 在事务中提交并生成 receipt
  → delete / merge / import 冻结 proposal
  → 用户在页面确认
  → operation service 做 digest、revision 与幂等检查
  → 看板和详情页从数据库重新读取
```

## 5. 普通软件部分怎么实现

### 5.1 确定性查询

`QueryTimelineTool` 支持 board、list、company、history、upcoming、attention 和 statistics。工具不让模型拼 SQL，也不让模型从旧对话猜状态；它调用权威查询服务，再返回受限 data 和 UI action。

### 5.2 明确更新

`UpdateApplicationTool` 仅处理用户明确提出的看板字段修正，不把叙述性进展自动解释为写入。数组长度为 1 至 20，同一目标去重，每 turn 只调用一次。主机签发 operation ID 与可信 client turn，服务以事务保证整批 all-or-nothing。

若更新制造唯一性冲突，系统不擅自选一条覆盖，而是生成带来源与目标快照的 merge proposal。即时更新 receipt 在页面操作面板可见，并提供受条件约束的 undo。

### 5.3 导入、删除与合并

标准结构工作簿使用本地 parser；非标准文本交给 application parsing model。两条路径都只生成最多 200 条候选 proposal，批准前不持久化。

删除 proposal 可以覆盖全部或最多 200 个目标。批准后删除 application 与 timeline，但保留问题、复盘来源、简历和练习等资产，并解除相关引用。拒绝不产生业务投影，不支持半批批准。

merge proposal 冻结 source 与 destination 及其 revision。确认时若任一记录已经变化就冲突，避免用旧比较结果覆盖新编辑。

### 5.4 面试准备

`request_application_prep` 先解析真实岗位，一 turn 只尝试一次，支持 start、retry 与 refresh。它启动后台任务并返回本地状态 UI action；后续进度由正式页面或新的查询读取。

## 6. AI 在哪里介入

AI 用于把自然语言映射到 query/action 参数，以及解析非标准岗位文本。标准表格解析、数据库查询、更新验证、事务、删除保留规则、merge 冲突和后台状态都由普通软件完成。

模型也不负责渲染看板。它返回受控 UI action，前端根据 registry 打开已有页面或卡片。业务展示仍由确定性组件读取服务端数据。

## 7. 数据、失败与安全边界

- 查询只能访问当前租户与用户可见记录。
- `update_application` 不接收模型生成的 operation ID，也不接受超过 20 条的隐式批量修改。
- 导入候选最多 200 条，解析成功不等于已经保存。
- 删除保留独立学习资产，并显式解除引用，避免级联误删。
- merge 和 undo 使用冻结 revision；目标变化时要求重新生成 proposal。
- 后台准备返回 processing 只证明已启动，不能写成准备完成。

## 8. 如何测试和评估

查询测试覆盖七种 action、空结果、时间边界、tenant isolation 和 UI action allowlist。更新测试覆盖唯一目标、20 条上限、整批回滚、重复 operation、revision conflict、merge 分流与 undo。

导入测试分别覆盖标准工作簿本地路径和非标准模型路径，并证明两者批准前不写库。删除测试核对 application/timeline 消失及问题、复盘来源、简历、练习保留。merge 测试覆盖 source/destination 冻结和并发编辑冲突。

指标应区分查询命中率、错误 Tool 选择率、更新一次成功率、proposal 编辑率、合并冲突率、导入批准率、误删申诉、后台准备完成率和操作恢复率。

## 9. AI 产品经理应该掌握什么

1. Agent 层应复用正式页面的 application services，避免制造第二套业务规则。
2. “用户叙述了进展”和“用户要求修改字段”是两种意图，PRD 要分开。
3. 标准格式优先确定性解析，能降低成本、延迟和随机错误。
4. 删除的产品定义必须写清保留对象与解绑规则，不能只写“删除记录”。
5. 后台任务的已启动、处理中、完成和失败需要不同 UI，不应由聊天文案代替。

## 10. 关键源码索引

- `backend/src/careerdesk/agentic/tools/query_timeline.py`　求职进展的确定性查询入口。
- `backend/src/careerdesk/agentic/tools/manage_jobs.py`　岗位解析、删除与合并动作入口。
- `backend/src/careerdesk/agentic/tools/manage_timeline.py`　申请更新与时间线动作入口。
- `backend/src/careerdesk/agentic/tools/request_application_prep.py`　面试准备后台任务入口。
- `backend/src/careerdesk/features/applications/service.py`　申请领域验证与事务服务。
- `backend/tests/test_agent_command_tools.py`　Agent 更新、删除、合并命令回归。
- `backend/tests/test_agent_read_tools.py`　查询动作与 UI action 回归。
- `frontend/src/features/operations/trustedImmediateOperationOutbox.test.mjs`　更新恢复身份的 outbox 回归。
