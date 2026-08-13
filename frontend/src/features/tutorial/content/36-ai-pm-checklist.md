# 36 AI 产品经理决策清单
## 1. 它支撑了哪些用户功能
用于新功能立项、PRD 评审、模型选型、灰度和复盘。
## 2. PRD 重构
依次回答：用户问题、MVP/非目标、确定性合同、AI 必要性、数据/评测/延迟/成本/隐私/fallback。
## 3. 用户怎么使用
把清单用于一个具体故事；关键项说不清就缩小范围或先做实验。
## 4. 实现总览
问题 → 验收 → 确定性基线 → AI 形态 → 上线门禁 → 失败回流。
## 5. 普通软件部分怎么实现
先建立公开 contract、状态机、权威数据和可观察 UI，再接可替换模型。
## 6. AI 在哪里介入
固定语义任务用 structured task，开放编排用 Agent+Tool，特定 corpus 召回才用 RAG。
## 7. 数据、失败与安全边界
明确 authority、出网数据、确认、预算、供应商不可用和诚实降级。
## 8. 如何测试和评估
组合规则门禁、AI 指标和用户结果；把真实失败加入测试/eval。
## 9. AI 产品经理应该掌握什么
AI PRD 的起点仍是用户问题，模型能力只是方案变量。
## 10. 关键源码索引
- `docs/superpowers/specs/2026-08-12-feature-driven-tutorial-design.md`
- `frontend/src/features/tutorial/tutorialCatalog.ts`
