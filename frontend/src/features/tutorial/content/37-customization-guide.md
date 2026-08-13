# 37 从 CareerDesk 开始定制
## 1. 它支撑了哪些用户功能
把第一次修改做成小而完整、可验证、可回滚的用户结果。
## 2. PRD 重构
先写用户故事、范围和成功/空/失败/重复/权限/取消/恢复验收。
## 3. 用户怎么使用
在总图定位相似功能，只复用结构与安全规则，完成后走真实流程并更新教程。
## 4. 实现总览
故事 → 失败测试/contract → service/repository → API → feature UI → AI 边界 → 全门禁 → commit。
## 5. 普通软件部分怎么实现
后端 feature 拥有业务边界，跨 feature 放 orchestration；前端 feature 拥有 contract/API/UI。
## 6. AI 在哪里介入
最后才选择 structured task、Agent Tool 或 scoped RAG，并补授权、schema、fallback 和 eval。
## 7. 数据、失败与安全边界
不提交密钥/真实简历；写操作有用户范围、revision、确认、幂等和恢复。
## 8. 如何测试和评估
运行 Ruff、backend pytest、frontend test/typecheck/build，并验收深链、窄屏、暗色和错误状态。
## 9. AI 产品经理应该掌握什么
第一项定制应是一个最小纵向切片，而不是大规模“AI 化”重构。
## 10. 关键源码索引
- `CONTRIBUTING.md`
- `backend/tests/test_backend_boundaries.py`
- `frontend/src/features/featureApiArchitecture.test.mjs`
