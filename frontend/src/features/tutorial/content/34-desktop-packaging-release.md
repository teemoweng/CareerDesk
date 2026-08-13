# 34 桌面打包与发布
## 1. 它支撑了哪些用户功能
把源码变成无需 Node/Python、用户可双击运行的本地应用。
## 2. PRD 重构
Vite → FastAPI static → Hatch wheel → PyInstaller → pywebview；Docker 是并行发行形态。
## 3. 用户怎么使用
下载平台 zip、校验 SHA-256/provenance、完整解压并启动。
## 4. 实现总览
frontend/dist → wheel resources → frozen backend + desktop window / Docker → smoke。
## 5. 普通软件部分怎么实现
FastAPI 托管 SPA；wheel 内置 dist；桌面 bootstrap 健康检查后开窗口。
## 6. AI 在哪里介入
打包不调用模型；无 AI 配置仍可使用确定性本地功能。
## 7. 数据、失败与安全边界
单 worker、本地锁、独立 data dir；当前 macOS/Windows 包明确 UNSIGNED。
## 8. 如何测试和评估
从干净 wheel/frozen artifact 初始化 fresh DB、启动、访问页面并检查归档。
## 9. AI 产品经理应该掌握什么
开发服务器可用不等于最终下载产物可交付。
## 10. 关键源码索引
- `backend/hatch_build.py`
- `backend/src/careerdesk/bootstrap/desktop.py`
- `.github/workflows/unsigned-release.yml`
