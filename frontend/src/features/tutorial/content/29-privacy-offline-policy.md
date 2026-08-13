# 29 隐私、出网与严格离线
## 1. 它支撑了哪些用户功能
让用户分别控制模型、网页调研、深度调研和对话向量化，并用严格离线暂停全部出网。
## 2. PRD 重构
凭证回答“能否认证”，授权回答“是否允许”，effective policy 还叠加严格离线总闸。
## 3. 用户怎么使用
逐项授权；总闸开启时子选择保留但暂停，关闭后恢复。
## 4. 实现总览
credential + child consent + strict_offline → effective permission → 调用前检查。
## 5. 普通软件部分怎么实现
前端解释开关关系；后端计算有效权限，深度调研还依赖网页调研有效。
## 6. AI 在哪里介入
模型不能改变政策；key 存在也不自动获得出网许可。
## 7. 数据、失败与安全边界
严格离线覆盖后台重试与 fallback；CSP 和后端共同收紧。
## 8. 如何测试和评估
遍历总闸/子权限/key 组合，证明拒绝分支没有网络请求。
## 9. AI 产品经理应该掌握什么
凭证、用户同意和运行时有效政策必须分开建模。
## 10. 关键源码索引
- `frontend/src/features/settings/outboundPolicy.ts`
- `backend/src/careerdesk/core/config.py`
