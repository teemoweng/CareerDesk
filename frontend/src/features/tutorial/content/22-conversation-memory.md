# 22 对话记忆的保存与压缩
## 1. 它支撑了哪些用户功能
让 Agent 在后续轮次记住当前用户的历史，同时允许清空和恢复。
## 2. PRD 重构
历史消息是权威记录；窗口超限时压缩上下文，不删除原始会话。
## 3. 用户怎么使用
连续追问可复用上下文；清空后新会话不再读取旧历史。
## 4. 实现总览
消息 → SQLite session store → 有界上下文 → Agent；超限 → compactor。
## 5. 普通软件部分怎么实现
`conversation.py` 按用户和会话保存消息，factory 每次装配 memory。
## 6. AI 在哪里介入
模型消费有界历史；压缩是上下文管理，不授予额外业务权限。
## 7. 数据、失败与安全边界
会话隔离；原始记录与摘要分开；清空同时清理派生索引。
## 8. 如何测试和评估
测试跨轮、超限压缩、用户隔离、清空、重启和模型失败。
## 9. AI 产品经理应该掌握什么
记忆必须定义范围、真源、容量、删除与失败行为。
## 10. 关键源码索引
- `backend/src/careerdesk/agentic/memory/conversation.py`
- `backend/src/careerdesk/agentic/agents/career_assistant/factory.py`
