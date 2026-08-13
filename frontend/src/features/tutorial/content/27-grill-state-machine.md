# 27 Grill 练习状态机
## 1. 它解决什么问题
让练习的开始、回答、跳过、挂起、恢复与完成可恢复且不重复判卷。
## 2. PRD 重构
服务端一次只允许一个 active session，并以 claim token 保护当前题。
## 3. 用户怎么使用
选择题集开始，逐题答或跳过，可挂起后恢复。
## 4. 实现总览
ready set → active session → claim item → answer/skip → next → finished。
## 5. 普通软件部分怎么实现
状态转换和 ordinal 由 service/repository 校验，UI 只展示服务端状态。
## 6. AI 在哪里介入
只有回答判卷调用模型；开始、跳过、挂起和完成都是确定性变化。
## 7. 数据、失败与安全边界
处理中 claim 阻止并发转换；重启将遗留 claim 标为 outcome_unknown。
## 8. 如何测试和评估
测试所有转换、重复提交、迟到响应、重启恢复和用户隔离。
## 9. AI 产品经理应该掌握什么
练习产品先设计状态机，再设计模型反馈。
## 10. 关键源码索引
- `backend/src/careerdesk/features/grill/service.py`
- `frontend/src/features/grill/GrillPage.tsx`
