# 32 Tracing、评测与测试
## 1. 它支撑了哪些用户功能
定位运行问题、阻止代码回归，并衡量真实模型在代表任务上的质量。
## 2. PRD 重构
trace 只留类型、模型、状态、延迟与 token 等元数据；真实 eval 必须确认成本和预算。
## 3. 用户怎么使用
日常跑封闭测试；需要比较模型时才显式运行真实评测。
## 4. 实现总览
hermetic tests + metadata trace + versioned real-model eval → 发布证据。
## 5. 普通软件部分怎么实现
trace allowlist 后写私有 JSONL，并按大小、时间和文件数轮转。
## 6. AI 在哪里介入
真实 eval 绑定 dataset/implementation fingerprint、模型、Git 和重复次数。
## 7. 数据、失败与安全边界
不记录 prompt/回答；日常测试不读取真实 key；总 token budget 防失控。
## 8. 如何测试和评估
分别验证代码合同、运行定位、任务准确率/grounding/Tool 参数与用户结果。
## 9. AI 产品经理应该掌握什么
测试、trace 和 eval 回答三个不同问题，不能互相替代。
## 10. 关键源码索引
- `backend/src/careerdesk/platform/ai/tracing.py`
- `ai-evals/run.py`
