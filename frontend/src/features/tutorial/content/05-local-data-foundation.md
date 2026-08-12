# 05 本地数据底座

> 一句话解释：本地数据底座让岗位、简历、历程、偏好和任务状态拥有明确的保存位置、用户边界与事务规则，使产品在没有模型时仍然可信可用。
>
> 本章性质：从底座开始开发是教学性重构；FastAPI 装配、平台目录、身份解析、SQLite schema、事务和 fresh-only v28 来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它支撑了哪些用户功能

本章支撑求职进展、简历库、题库、拷打室、求职助手会话、偏好和后续 RAG。用户看到的是卡片、文本与状态，真正决定“下次打开还在不在、另一窗口会不会覆盖、备份能不能恢复”的是数据底座。

它还支撑一个关键产品承诺：**不配置模型也能使用本地工作台**。模型可以暂时不可用，但岗位和简历不能因此消失；AI 结果可以重新生成，用户确认过的业务事实必须有权威来源。

## 2. PRD 重构

以下 PRD 是依据当前源码进行的教学性重构，不代表原作者的历史开发记录。

### 用户故事

作为求职者，我希望私密求职资料默认保存在自己控制的运行环境中；应用异常退出、后台任务重试或模型失效时，已经确认的数据仍保持一致，并且不同用户不能互相读取记录。

### 数据产品规则

1. 主 SQLite 数据库是岗位、简历、历程、会话和偏好的权威来源。
2. `derived.db` 只保存可重建的语义/全文检索派生数据，不进入权威备份判断。
3. 所有核心业务表带 `user_id`，repository 查询和写入必须带用户范围。
4. 多表写入用事务完成；失败不能留下半份历程或半份导入结果。
5. 连接启用 WAL、外键与有限等待；交互写入锁等待过长时返回可重试的“数据库忙”，不无限卡住界面。
6. 当前 schema 是 fresh-only：全新库直接创建最终声明；已有库必须已经是物理 v28 且满足 manifest。本基线不提供 v1 到 v28 的通用迁移链。
7. 缺失的派生索引或触发器可原子重建；缺表、表定义漂移、未知旧版本或未来版本必须拒绝打开，不能用空表掩盖损坏。

### 验收标准

- 全新专用数据目录能创建完整 v28 数据库并通过物理 manifest 校验。
- 当前 v28 库可以重新打开；缺失可重建索引/触发器时修复后再次校验。
- v1–v27、v29 以上、版本为 0 但已有对象、v28 缺表或定义漂移均在写打开前停止。
- 两个用户使用同一服务时，API 只返回当前身份的数据。
- 事务中任一步失败时全部业务写入回滚；数据库锁超时返回明确的可重试错误。
- `derived.db` 删除或重建不会删除主库业务记录。

## 3. 用户怎么使用

普通用户不会直接操作 SQLite。第一次启动时，CareerDesk 选择数据、配置和日志目录，建立或校验数据库；之后每次打开功能页面，后端从同一个权威库读取当前用户的记录。

源码开发模式默认使用仓库下的资源位置；安装版遵循操作系统目录：macOS 使用 `~/Library/Application Support/CareerDesk` 和 `~/Library/Logs/CareerDesk`，Windows 使用 `LOCALAPPDATA`，Linux 使用 XDG data/config/state 目录。显式 `APP_DATA_DIR` 和 `APP_LOG_DIR` 必须指向专用子目录，不能直接指向文件系统根、HOME、系统临时根或项目资源根。

身份同样由运行模式决定：本机 development/desktop 可使用显式 fake user；server 模式必须由可信网关提供 `Remote-User`，并通过共享密钥证明请求确实经过网关。

## 4. 实现总览

```text
启动 CareerDesk
  → core/paths 解析只读资源与可写数据目录
  → lifespan / create_app 校验运行配置与身份边界
  → init_db 对数据库先只读预检
      ├─ 全新且无对象：原子创建最终 schema + indexes + triggers + user_version=28
      ├─ 当前 v28：校验表 profile，必要时重建缺失派生对象
      └─ 旧版 / 未来版 / 漂移：停止启动，要求从验证备份恢复或使用匹配版本
  → FastAPI 装配业务路由和安全中间件
  → repository 在 user_id 范围内读写
  → transaction 以 WAL、foreign_keys 和 busy timeout 保护提交
```

主库与派生库关系如下：

```text
careerdesk.db（权威）
  ├─ applications / timeline_entries
  ├─ resumes / questions / grill_sessions
  ├─ journal / preferences / assistant_turns
  └─ meta 与可信操作回执

derived.db（可重建）
  └─ 对话 FTS / embedding 等派生检索结构
```

## 5. 普通软件部分怎么实现

### 5.1 FastAPI 组合根

`bootstrap/app.py` 是后端入口而不是业务逻辑大杂烩。它安装 request ID、Problem Details、请求体限制、Host/Origin 信任和响应安全中间件，再组合助手、岗位、准备、题集、练习、偏好、简历、复盘、维护与设置路由。`/healthz` 只返回固定 `ok`，避免泄露磁盘、版本和组件细节；最后挂载 Vite 静态前端。

写请求还需要固定的浏览器来源标记。它不是密码，而是让后端区分受信页面写操作与跨站普通请求的一层 transport contract（传输契约）。真正身份仍由 `current_user_id()` 解析。

### 5.2 路径与私有文件

`core/paths.py` 把代码资源与可写数据分开。源码 checkout 可以继续使用仓库布局，安装 wheel 后代码留在只读包目录，数据进入操作系统用户目录。路径规范化会拒绝过宽目标，防止实例锁或权限收紧误作用于 HOME、项目根或系统临时根。

上传文件和数据库不是随意拼接用户输入路径；后续 storage 层会创建私有目录、随机文件名并拒绝符号链接逃逸。这里的产品含义是：本地优先不等于“随便写本地磁盘”，仍需明确管理边界。

### 5.3 身份边界

`auth.py` 不从请求 body 或 query 接受用户身份。server 模式必须关闭 debug、配置 gateway secret、禁用 fake user，并设置精确 Host/HTTPS Origin allowlist。共享密钥用常量时间比较后才信任 `Remote-User`；直接暴露后端端口时，伪造一个用户名头不能越权。

desktop/development 没有网关时可使用配置的 `dev_fake_user`，这是本机便利方案，不应被写成生产认证设计。即使当前主要是单用户桌面产品，表级 `user_id` 仍保留隔离，为共享服务模式和错误防护建立边界。

### 5.4 schema 与事务

`schema.py` 用 STRICT 表、CHECK、UNIQUE、外键、索引和触发器声明固定业务结构。物理 `SCHEMA_VERSION = 28`，领域声明是 fresh revision 1。启动时不仅检查版本号，还计算表 profile、索引与触发器 fingerprint；“标着 v28”但结构被替换的库不会被信任。

`connection.py` 在读写打开前用只读连接检查主文件及未 checkpoint 的 WAL，再读写打开后复验。连接启用 `PRAGMA journal_mode=WAL`、`busy_timeout`、`foreign_keys=ON`，并注册用于自然键比较的确定性空白归一化函数。

`transaction()` 让跨表写入成功时一起提交、异常时一起回滚。交互命令使用更短等待；锁冲突被转换为 `DatabaseBusy`，FastAPI 再返回 503 和 `retryable: true`，而不是伪装成未知 500。

### 5.5 权威库与派生库

`derived_db_path()` 在主库旁创建 `derived.db`，同样强化权限并启用 WAL。源码明确说明它保存可重建的 semantic/FTS 数据、排除在备份之外，批量索引也不会与主业务库争同一写锁。

因此“数据都在后端”在部署层面可以成立，但产品判断还必须区分：主库里是用户确认的业务事实，派生库里是能从事实重算的检索加速。备份、恢复、删除和故障优先级完全不同。

## 6. AI 在哪里介入

本章 AI 介入为**无**。数据库版本、表约束、身份、事务提交和路径边界都必须是可证明的确定性规则。模型无法可靠判断一笔写入是否已经提交，也不应决定某个请求属于哪个用户。

AI 功能会读取主库材料并把结果写回受控字段或派生结构，但必须通过同一 repository/transaction 边界。模型输出只是输入之一，不能绕过 schema、user_id、版本比较或用户确认。`derived.db` 可能服务 RAG，却不代表数据库本身是 AI。

## 7. 数据、失败与安全边界

- **权威性**：`careerdesk.db` 是业务真相；前端 state、模型上下文和 `derived.db` 都不是。
- **fresh-only 限制**：v28 是当前物理契约，不是“已经实现 27 次升级”。旧库没有通用自动迁移路径，正式升级需结合备份/恢复另行设计。
- **fail closed**：缺表、漂移、未知对象依赖或版本不匹配时停止，而不是建空表继续运行。
- **有限自修复**：只允许重建声明为派生的 indexes/triggers；用户数据表不能被“修复”为新的空表。
- **并发**：WAL 提升读写并行度，但 SQLite 仍是单写者模型；busy timeout 和短事务控制等待，不等于无限并发。
- **身份**：fake user 只属于本机模式；server 模式的网关 secret、Host 与 Origin 缺一不可。
- **目录**：显式数据目录必须专用，防止权限、实例锁、迁移或清理作用到宽泛路径。
- **可恢复性**：派生库可删重建，主库损坏则应从已验证备份恢复，不能以重新索引替代数据恢复。

## 8. 如何测试和评估

数据库测试应构造真实临时 SQLite 文件，而不是 mock SQL：

1. 空文件首次初始化后检查 `user_version=28`、必需表、索引、触发器和 manifest。
2. 分别删除必需索引、触发器和业务表：前两者可重建，后者必须拒绝。
3. 创建 v27、v29、无版本但有表、版本存在但无表和定义漂移样本，确认写打开前失败。
4. 在事务中制造后半段异常，确认前半段业务写入也回滚。
5. 制造写锁超时，确认交互请求得到稳定 503/problem code 且可安全重试。
6. 使用两个 user ID 写入同类记录，验证任一 repository/API 不返回另一用户数据。
7. 删除 `derived.db` 后重建检索，确认主库记录和备份不受影响。

产品评估应关注：异常退出后的数据完整性、冲突提示是否可行动、首次启动成功率、备份可恢复率、路径配置错误能否在写入前阻止，以及没有模型时核心功能是否仍可完成。

## 9. AI 产品经理应该掌握什么

1. “本地优先”是数据所有权、出网策略和部署方式的组合，不只是数据库文件在电脑上。
2. 数据分类要先于 AI：权威事实、用户可编辑文本、可信操作回执和可重建派生索引具有不同生命周期。
3. SQLite 足以支撑单机产品，但多 worker、高并发写入和远程协作会改变架构选择。
4. schema 版本号不是迁移能力。没有旧版本转换代码，就必须诚实标注 fresh-only。
5. 自动修复只应触碰可重建对象；对用户表“尽量继续”可能把真实损坏伪装成数据丢失。
6. AI 降级是否可靠，取决于普通软件底座能否独立保存输入、状态和结果，而不是 Prompt 写得多好。
7. 身份与租户边界即使在单用户 MVP 中也值得保留，因为它减少未来部署变化和当前错误查询的风险。

## 10. 关键源码索引

- `backend/src/careerdesk/bootstrap/app.py`：FastAPI 组合根、安全中间件、Problem Details、路由、健康检查与前端托管。
- `backend/src/careerdesk/core/paths.py`：源码/安装版资源边界、操作系统目录和专用数据/日志目录校验。
- `backend/src/careerdesk/auth.py`：desktop/development fake user 与 server 网关身份契约。
- `backend/src/careerdesk/platform/database/schema.py`：STRICT schema、物理 v28、fresh-only 边界和 manifest 验证。
- `backend/src/careerdesk/platform/database/connection.py`：只读预检、WAL、外键、事务、锁等待、派生库和初始化规则。

有了可定位、可隔离、可校验的数据底座，下一章才能把岗位状态做成一个真正无需模型也可工作的求职看板。
