# 25 知识点、复盘日志与业务上下文
## 1. 它支撑了哪些用户功能
让复盘原文、知识点与状态成为可追踪业务上下文。
## 2. PRD 重构
journal 是来源账本；确认后才原子投影 knowledge 与 status。
## 3. 用户怎么使用
用户批准复盘后，可查询薄弱知识和近期状态规律。
## 4. 实现总览
复盘原文 → 确认 → journal → knowledge/status projections → 专用 Tool。
## 5. 普通软件部分怎么实现
事务绑定来源 revision 与派生关系，支持修正和撤销。
## 6. AI 在哪里介入
模型提取候选；后续查询直接读结构化表，不经过通用 RAG。
## 7. 数据、失败与安全边界
未经确认不发布；派生失败不改来源；跨用户隔离。
## 8. 如何测试和评估
测试原子发布、重复确认、修正撤销和结构化查询。
## 9. AI 产品经理应该掌握什么
模型提取与业务真相必须以确认和可追踪投影分隔。
## 10. 关键源码索引
- `backend/src/careerdesk/features/journal/repository.py`
- `backend/src/careerdesk/features/knowledge/repository.py`
