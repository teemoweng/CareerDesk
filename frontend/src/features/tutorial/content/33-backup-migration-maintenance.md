# 33 备份、迁移与维护
## 1. 它支撑了哪些用户功能
创建可恢复备份、查看/搬迁数据目录并安全重建派生 metadata。
## 2. PRD 重构
manifest 记录版本、条目、大小与 SHA-256；恢复要求精确 schema 兼容。
## 3. 用户怎么使用
设置或 CLI 创建备份；搬迁经请求、重启、恢复、验证，旧目录暂时保留。
## 4. 实现总览
主库+uploads → verified archive；relocation → restore/verify；journal → reconcile derived。
## 5. 普通软件部分怎么实现
限制 archive 路径、条目和解压总量；事务中检查来源快照未变化。
## 6. AI 在哪里介入
不需要 AI；完整性靠 manifest、hash、SQLite 与版本证明。
## 7. 数据、失败与安全边界
当前 fresh-only v28，不提供任意旧 schema 的通用迁移链。
## 8. 如何测试和评估
测试 zip slip/bomb、hash/schema 不符、磁盘中断、往返恢复和并发维护。
## 9. AI 产品经理应该掌握什么
本地优先必须同时交付备份、恢复、位置透明和升级边界。
## 10. 关键源码索引
- `backend/src/careerdesk/platform/database/backup.py`
- `backend/src/careerdesk/platform/storage/location.py`
