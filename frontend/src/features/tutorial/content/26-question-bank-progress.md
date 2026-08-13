# 26 题库与能力进度
## 1. 它解决什么问题
把生成题目变成可浏览、评价、核验和持续练习的题库。
## 2. PRD 重构
题集发布后不可变；质量标记、指南核验和能力进度是独立可变数据。
## 3. 用户怎么使用
筛选通用/岗位题、搜索、标记质量并查看能力进度。
## 4. 实现总览
immutable set → question list → rating/guide receipt → scoped progress。
## 5. 普通软件部分怎么实现
API 有界分页；repository 原子发布题集并按范围聚合进度。
## 6. AI 在哪里介入
本章浏览和进度不调用模型；生成过程已在第 15 章完成。
## 7. 数据、失败与安全边界
核验 receipt 绑定指南 hash/revision；归档不篡改历史练习。
## 8. 如何测试和评估
测试筛选、分页、不可变题项、质量标记和 scoped progress。
## 9. AI 产品经理应该掌握什么
AI 产物需要后续质量反馈、版本和使用闭环。
## 10. 关键源码索引
- `backend/src/careerdesk/features/questions/service.py`
- `frontend/src/features/questions/QuestionsPage.tsx`
