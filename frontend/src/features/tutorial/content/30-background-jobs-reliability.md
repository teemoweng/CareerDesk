# 30 后台任务与可靠性
## 1. 它支撑了哪些用户功能
让解析、调研、生成和 Agent turn 跨请求可观察、可重试、可恢复。
## 2. PRD 重构
每项长任务需要持久状态、generation/claim、并发上限、终态和恢复规则。
## 3. 用户怎么使用
立即看到 queued/running；重启后遗留任务变成 interrupted 或 outcome_unknown。
## 4. 实现总览
先落任务身份 → 进程内执行 → CAS 提交；启动扫描 orphan → 可重试失败。
## 5. 普通软件部分怎么实现
指纹与 claim 拦截重复和迟到结果；OS 文件锁保护同一 data dir。
## 6. AI 在哪里介入
AI 只是任务步骤；状态、取消、幂等和提交资格都由普通代码决定。
## 7. 数据、失败与安全边界
当前适合单进程单 worker；多 worker 需要共享 durable queue/lease。
## 8. 如何测试和评估
测试重复、并发、取消、崩溃窗口、迟到结果和重启恢复。
## 9. AI 产品经理应该掌握什么
长任务 PRD 必须定义状态机，而不只是 loading。
## 10. 关键源码索引
- `backend/src/careerdesk/services/recovery.py`
- `backend/src/careerdesk/platform/runtime/instance_lock.py`
