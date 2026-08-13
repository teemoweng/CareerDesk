# 16 求职助手聊天入口

> 一句话解释：聊天页把一次自然语言请求变成可恢复、可取消、可追责的 Agent turn，并用流式事件把文字、工具状态和操作卡片交还界面。
>
> 本章性质：聊天 UI、SSE 协议、turn ledger 与取消语义来自 CareerDesk 1.0.2 当前源码；把它安排为 Agent 阶段入口是教学性重构。

## 1. 它解决什么问题

固定页面要求用户先知道去哪里点按钮。求职助手允许用户直接说“我最近有哪些面试”“把这份申请移到面试阶段”或“帮我整理刚才的面试”。产品既要生成自然回答，也要处理持续数分钟的请求、页面切换、断网、刷新和取消，期间还可能产生业务操作。

因此聊天入口承担三件不同的事。Chat UI 负责收集输入与展示过程；Agent runtime 负责决定是否调用工具；ledger 负责回答这次 turn 到底执行过、完成了还是结果未知。三者不能混为一个“聊天框”。

## 2. PRD 重构

### 用户故事

作为求职者，我希望用自然语言查询和管理求职数据，实时看到执行进度；刷新后不重复执行，取消后也不会收到虚假的成功结论。

### 核心验收

- 每次发送生成稳定的 `client_turn_id`，失败重试复用同一个 ID。
- 同一 ID 与同一请求完成后可安全重放；同一 ID 换了请求必须冲突。
- 界面逐段显示文字，也能显示工具开始、成功与失败。
- 页面刷新只恢复最小 outbox，不把消息正文或模型输出写进 `sessionStorage`。
- 取消是协作式取消。已经进入提交阶段时显示正在收尾，不能声称所有动作都撤销。
- 服务端只有在 ledger 完成 CAS 后才能发送 `done`。

## 3. 用户怎么使用

1. 用户输入问题，可附加文件，然后发送。
2. 页面立刻创建本地待处理 turn，显示助手占位与取消按钮。
3. 流式文字逐步出现；工具状态告诉用户系统正在查询还是准备操作。
4. 需要确认的动作显示在所属助手回复下方，用户通过卡片按钮批准或拒绝。
5. 连接中断时页面保留可恢复状态。重试不会制造第二次业务执行。
6. 用户取消后，界面根据服务端终态显示已取消、正在收尾或结果未知。

## 4. 实现总览

```text
ChatPage 收集 message 与 attachments
  → chatApi 以 fetch POST /api/chat
  → API 在发送 SSE headers 前 claim turn
  → AssistantService 启动 Agent worker
  → message_delta / message_snapshot / tool_status
  → 工具产生文字与 ui_action
  → ledger.complete_turn 做 compare-and-swap
  → done 携带最终 snapshot 与操作卡片
  → ChatPage 把卡片挂在对应 assistant turn 下
```

浏览器不用 `EventSource`，因为请求需要 POST 消息体和附件；`fetch` 读取 SSE 字节流。协议有 `message_delta`、`message_snapshot`、`tool_status`、`done`、`error`。`ui_action` 在服务端收集，最终随 `done` 返回，避免卡片先于业务终态漂到界面。

## 5. 普通软件部分怎么实现

### 5.1 outbox 与请求身份

页面发送前把随机 UUID、会话范围与必要恢复状态写入 session outbox。它不保存用户正文、附件内容和模型输出。非终态失败后，草稿继续使用原 `client_turn_id`，从而把网络重试变成协议级重放，而不是新请求。

服务端 ledger 保存请求摘要，不保存消息正文。摘要覆盖 session、附件顺序、输出语言和 review reference 等执行输入。claim 产生 attempt token，并区分 `execute`、`running`、`completed`、`unknown`、`cancelled` 与 `conflict`。相同请求的 completed 可回放 snapshot；不同 payload 复用 ID 会被拒绝；同一租户会话同时只允许一个 running turn。

### 5.2 附件与快照

单次最多八个附件。文档可解析 PDF、DOCX、Markdown、文本与表格；图片走单独保留策略。文档提取后删除临时文件，图片只有被成功消费后才清理。标准表格还可能进入确定性本地处理，不必交给模型。

`message_delta` 优化观看体验，`message_snapshot` 与最终 `done` 提供可恢复真相。客户端不能把“收过最后一段文字”当作后端已经完成。

### 5.3 取消和断线

取消控制器在模型与工具边界设置 checkpoint。尚未提交的可逆提案可以安全取消；已经产生提交副作用的 turn 若失去确定终态，会进入 `unknown`，不能伪装成 cancelled。开始 `begin_commit` 后，取消接口返回 finalizing。

SSE 断开只代表浏览器不再收数据，不代表 worker 已停。服务端必须等待 worker 与资源收口后再释放会话 fence。进程启动时遗留的 running turn 会恢复为 unknown，避免永久卡住。

## 6. AI 在哪里介入

AI 从 AssistantService 调用 Agent 后介入，生成文字并选择工具。输入框、SSE 解码、ledger、附件生命周期、取消状态和 UI 卡片归属都属于普通软件。

模型输出文本也不是完成凭证。只有 Agent runtime 返回且 ledger 成功写入 completed，API 才能发 `done`。这条边界避免“模型说已完成”被界面误当成业务事实。

## 7. 数据、失败与安全边界

- 请求正文不进入浏览器恢复存储，也不进入 ledger request hash 明文。
- API 必须先 claim，再发送 SSE headers，否则冲突无法用正常 HTTP 状态表达。
- 每条流恰好一个终止事件；发布失败不能补发虚假 `done`。
- connection loss、提交后取消和 worker 异常都可能是 unknown。unknown 是诚实状态，不等同于失败或成功。
- 操作卡片只能来自 allowlist UI action，不能让模型直接注入任意组件。

## 8. 如何测试和评估

协议测试要覆盖事件顺序、UTF-8 分片、snapshot 恢复、恰好一个终止事件和 `done` 发布失败。ledger 测试覆盖首次 claim、同请求重放、不同请求冲突、attempt token CAS、单会话互斥和启动恢复。

取消测试覆盖模型前、工具前、提案未确认、提交开始后以及已有副作用的断线。前端测试检查 session outbox 不含正文、重试复用 ID、卡片归属、刷新恢复与取消文案。

产品指标应区分首字延迟、完整 turn 时长、流中断率、恢复成功率、重复执行率、unknown 比例、取消响应时间和终态可信度。

## 9. AI 产品经理应该掌握什么

1. 流式输出解决等待感，ledger 解决执行真相，两者价值不同。
2. `client_turn_id` 是产品协议，不只是工程字段。它决定用户点重试会不会重复改数据。
3. 取消按钮不能承诺瞬间回滚。PRD 要定义安全取消、正在收尾和结果未知三类结果。
4. Agent 的操作结果应成为结构化卡片，不能只埋在聊天文字里。
5. 恢复设计要最小化敏感数据，同时保留足以重新查询服务端真相的身份。

## 10. 关键源码索引

- `frontend/src/features/chat/ChatPage.tsx`　消息、附件、流式状态、恢复与操作卡片容器。
- `frontend/src/features/chat/chatApi.ts`　POST SSE 请求与事件解码。
- `frontend/src/features/chat/chatUiActions.ts`　可信 UI action 的客户端路由。
- `backend/src/careerdesk/orchestration/assistant/api.py`　claim、SSE 生命周期与终止事件。
- `backend/src/careerdesk/orchestration/assistant/service.py`　Agent worker、事件汇聚、完成与异常收口。
- `backend/src/careerdesk/orchestration/assistant/ledger.py`　请求摘要、attempt ownership、重放与终态 CAS。
- `backend/src/careerdesk/orchestration/assistant/turn_cancellation.py`　协作式取消与提交边界。
- `backend/tests/test_chat_agent.py`　聊天流、重放、unknown、取消和可信完成回归。
- `backend/tests/test_assistant_turn_ledger.py`　ledger 单调状态与幂等回归。
