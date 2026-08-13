# 31 输入安全与信任边界
## 1. 它支撑了哪些用户功能
安全接收文件、网页、JD 和对话，不让损坏或恶意输入越权或拖垮应用。
## 2. PRD 重构
单文件 10MB；DOCX 最多 2000 条目/32MB 解压；PDF 最多 200 页。
## 3. 用户怎么使用
正常文件照常处理；超限、损坏、加密或扫描 PDF 得到可行动错误。
## 4. 实现总览
Host/Origin/body/auth → 私有上传 → 文档预检 → untrusted envelope → schema/service。
## 5. 普通软件部分怎么实现
随机私有路径、个人额度、拒绝网络的 MarkItDown session 和安全 Problem Details。
## 6. AI 在哪里介入
外部文字只是不可信数据；模型输出继续经过 schema、权限与业务校验。
## 7. 数据、失败与安全边界
防 archive bomb、SSRF、Prompt injection、跨用户访问和跨站写入。
## 8. 如何测试和评估
测试资源极限、链接攻击、跨用户/Origin、注入样例和临时文件清理。
## 9. AI 产品经理应该掌握什么
输入安全是逐层缩小能力的流水线，不是一句 prompt。
## 10. 关键源码索引
- `backend/src/careerdesk/platform/storage/documents.py`
- `backend/src/careerdesk/platform/http/request_trust.py`
