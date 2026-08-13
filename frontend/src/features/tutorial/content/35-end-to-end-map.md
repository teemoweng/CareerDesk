# 35 完整产品全链路地图
## 1. 它支撑了哪些用户功能
拿到任何功能，都能定位界面、API、业务规则、数据和 AI 配置。
## 2. PRD 重构
统一主图是：用户动作 → React → FastAPI → service/workflow → SQLite/文件；AI 是可选支路。
## 3. 用户怎么使用
例如上传简历沿 UI/API/job/storage/parser/service/database；Agent 查询则经 Tool 复用业务边界。
## 4. 实现总览
结构化任务做受限转换；Agent 编排 Tool；RAG 只检索历史对话；横切隐私、可靠性与测试。
## 5. 普通软件部分怎么实现
feature 拥有 contract/API/UI；service 守业务规则；主库是权威，derived.db 可重建。
## 6. AI 在哪里介入
模型返回候选或参数，宿主继续校验 schema、authority、权限、幂等和事务。
## 7. 数据、失败与安全边界
简历/JD/岗位不属于当前通用 RAG；长任务必须有持久终态；出网受有效权限控制。
## 8. 如何测试和评估
每个纵向切片覆盖 contract、service、API、UI、并发恢复、AI fallback 与构建。
## 9. AI 产品经理应该掌握什么
按用户功能纵向理解产品，比把前端、后端、Agent 分成孤立课程更有效。
## 10. 关键源码索引
- `frontend/src/features/tutorial/tutorialCatalog.ts`
- `backend/src/careerdesk/bootstrap/app.py`
