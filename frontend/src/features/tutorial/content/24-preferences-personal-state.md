# 24 长期偏好与个人状态
## 1. 它解决什么问题
把用户明确保存的偏好与复盘中的状态因素分开，避免模型凭空“记住”。
## 2. PRD 重构
偏好可增删改并有 revision；状态是最近复盘的只读聚合。
## 3. 用户怎么使用
用户让助手记住城市、方向或表达偏好，也可查询反复出现的状态因素。
## 4. 实现总览
明确指令 → preference Tool → repository；复盘 → status projection → query Tool。
## 5. 普通软件部分怎么实现
偏好以 key/value/revision 保存；状态从权威复盘投影。
## 6. AI 在哪里介入
Agent 只能通过受限 Tool 读写；偏好是数据，不能覆盖系统规则。
## 7. 数据、失败与安全边界
版本冲突失败关闭；四个行为字段的 key 与 value 合计共享 1000 字符预算。
## 8. 如何测试和评估
测试 CRUD、冲突、批量上限、状态聚合、越权指令和用户隔离。
## 9. AI 产品经理应该掌握什么
“个性化”必须由可见、可编辑、可删除的数据合同支撑。
## 10. 关键源码索引
- `backend/src/careerdesk/features/preferences/repository.py`
- `backend/src/careerdesk/agentic/tools/preferences.py`
