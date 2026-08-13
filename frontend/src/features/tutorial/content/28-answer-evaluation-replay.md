# 28 回答评估、追问与回放
## 1. 它解决什么问题
用冻结评价契约给出可行动反馈，并保留完整回答历史。
## 2. PRD 重构
返回 meets/partially_meets/needs_work/ungradable；面试题最多追问一次。
## 3. 用户怎么使用
回答、必要时补充追问，完成后查看优势、缺口、下一步和回放。
## 4. 实现总览
frozen rubric + transcript → JudgeVerdict → atomic answer/progress → replay。
## 5. 普通软件部分怎么实现
service 校验追问次数与 claim，同一事务写答案、反馈和进度。
## 6. AI 在哪里介入
无工具结构化判卷；authority 不足返回 ungradable，不强行给分。
## 7. 数据、失败与安全边界
模型失败不丢答案；ungradable/skipped 不推进能力盒；迟到结果被 claim 拦截。
## 8. 如何测试和评估
测试四种 verdict、一次追问、fallback、进度规则和历史回放。
## 9. AI 产品经理应该掌握什么
AI 评价必须先定义 rubric、authority 和“不评价”的合法结果。
## 10. 关键源码索引
- `backend/src/careerdesk/features/grill/ai_tasks.py`
- `backend/src/careerdesk/features/grill/repository.py`
