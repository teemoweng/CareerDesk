# 23 对话 RAG 与检索边界
## 1. 它支撑了哪些用户功能
找回历史对话，不是把简历、JD、岗位和题库统一塞进向量库。
## 2. PRD 重构
当前 corpus 只有对话消息；结构化业务数据继续由专用 Tool 查询。
## 3. 用户怎么使用
用户问“之前聊过什么”时检索；无授权或无 key 时仍用本地 FTS5。
## 4. 实现总览
消息 → derived.db FTS5 → 可选 embedding 混合召回 → conversation_search。
## 5. 普通软件部分怎么实现
主库保存消息；derived.db 保存可重建索引和 bookkeeping。
## 6. AI 在哪里介入
只有显式授权且 OpenAI key 可用时调用官方 `text-embedding-3-small`；否则纯本地。
## 7. 数据、失败与安全边界
严格离线优先；embedding 不改变 corpus；索引失败不能删除历史。
## 8. 如何测试和评估
测试 FTS、授权组合、混合排序、删除同步、跨用户隔离与重建。
## 9. AI 产品经理应该掌握什么
RAG 先定义 corpus、权限、更新和引用，再选择向量技术。
## 10. 关键源码索引
- `backend/src/careerdesk/platform/ai/retrieval.py`
- `backend/src/careerdesk/agentic/tools/conversation_search.py`
