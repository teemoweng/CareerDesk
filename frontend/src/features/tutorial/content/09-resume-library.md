# 09 简历库：上传并解析

> 一句话解释：用户上传 PDF、DOCX、Markdown 或 TXT 简历后，CareerDesk 先在本地可靠提取并保存全文，再按配置可选地让模型补充岗位族和知识点标注。
>
> 本章性质：PRD 与开发顺序是教学性重构；文件提取、后台阶段、持久化和可选模型标注来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它解决什么问题

求职者往往同时维护通用简历和针对具体岗位的版本。只保存文件名不够：面试准备、问题生成和后续查询需要可读取的正文；但文件格式、扫描件、重复版本、后台处理失败和模型不可用都会影响结果。

简历库要解决的是“把一份用户控制的文件，变成可核对、可更新、可绑定、可追踪的版本化文本资产”，而不是单纯做一次 AI 简历分析。它建立在第 05 章的本地数据底座之上：上传文件是受管理的本机资产，SQLite 中的校正版全文、版本与绑定才是后续功能读取的权威记录。

## 2. PRD 重构

以下 PRD 是根据现有源码进行的**教学性重构**，用于解释当前实现的产品逻辑，不代表原作者真实的需求文档或开发顺序。

### 用户故事

作为求职者，我希望上传一份通用或岗位专属简历，离开页面后后台仍能继续处理，并能查看、校正、替换或归档该版本，从而让后续面试准备使用可信的简历正文。

### 范围

- 支持 PDF、DOCX、`.md` 和 `.txt` 文件。
- 支持通用版与岗位专属版；岗位专属版必须绑定有效岗位。
- 支持后台任务状态、全文查看与人工校正、原位更新和归档。
- 可选模型只负责岗位族与知识点标注，不负责 PDF/DOCX 文件转换。
- 不为扫描图片版 PDF 内置 OCR。

### 业务规则

1. 版本名为空时使用文件名；同名版本不能被新建请求静默覆盖。
2. `binding=application` 必须提供有效岗位，通用版不能携带岗位 ID。
3. 当前上传执行实际发出 queued → extracting → parsing → completed/failed。`jobs.py` 的合法阶段和前端状态文案还声明了 saving，但当前 `api.py` 上传路径从 parsing 直接进入终态，并不会设置 saving；学习者不应把它当作当前可观察阶段。
4. PDF/DOCX 由本地 MarkItDown 转为文本；`.md/.txt` 由 `agentmaker.load_file` 读取。
5. 只有配置了 LLM 时才尝试语义标注；标注失败不能回滚已经确定性提取的全文。
6. 更新保留原版本名和绑定，并通过快照比较避免晚到任务覆盖新内容或复活归档版本。
7. “删除”在数据层是归档；历史引用不会因一次界面操作被硬删除。

### 验收标准

- 四种支持格式都能创建后台任务，并在完成后出现在简历列表。
- 同名、错误格式、不一致绑定和并发任务返回明确错误，且不留下孤儿上传文件。
- 未配置模型时，全文仍能保存和查看；模型标注失败时也一样。
- 扫描版 PDF 提取不到文字时，提示先 OCR 后重新上传。
- 用户校正全文时需要匹配当前内容哈希；过期编辑返回冲突而非覆盖新内容。
- 更新保留版本身份；归档后不能被晚到更新结果恢复。

## 3. 用户怎么使用

1. 用户选择“通用版”或“岗位专属”；后者再选择具体岗位。
2. 用户填写版本名或沿用文件名，选择 PDF、DOCX、Markdown 或 TXT 文件。
3. 点击“上传并解析”，前端提交文件；服务端保存受限副本并创建后台任务。
4. 页面轮询任务列表，展示正在提取、解析、完成或失败；用户可以离开当前页面。
5. 完成后，用户可查看提取正文、人工校正文字、上传新文件原位更新，或归档版本。

## 4. 实现总览

```text
用户选择文件与绑定
  → LibraryPage 提交 multipart/form-data
  → POST /api/resumes/upload 校验并保存上传
  → resume job: queued → extracting
  → extract_document_text 本地提取全文
  → resume job: parsing
  → ResumeService 校验、分段、可选 LLM 标注
  → repository 写入全文、绑定、版本和标注状态
  → resume job: completed / failed
  → LibraryPage 轮询并刷新列表
```

这条链路把确定性文本提取放在前，把概率性语义标注放在后。两者的失败语义不同：提取失败意味着没有可用正文；标注失败只意味着缺少可选派生信息。

## 5. 普通软件部分怎么实现

### 5.1 前端

`LibraryPage.tsx` 提供版本类型、岗位选择、版本名、文件选择和“上传并解析”。文件输入限制为 `.pdf,.docx,.md,.txt`。提交成功返回 `processing` 与 `job_id` 后，页面展示后台任务状态；任务保存在服务端，因此切页或刷新不会把正在处理的工作变成未知状态。

列表只先读取轻量摘要。用户明确点击“查看”时，前端才请求该简历的校正版全文；编辑保存使用当前 `content_hash`，避免拿旧页面覆盖另一处已经更新的内容。原位更新通过隐藏文件选择器提交新文件，版本名和绑定由后端已有记录决定。

### 5.2 API

关键边界位于 `backend/src/careerdesk/features/resumes/api.py`：

- `POST /api/resumes/upload`：检查扩展名、绑定一致性、版本名、重复名和上传大小，随后创建后台任务。
- `GET /api/resumes/jobs`：返回跨页面保留的任务状态。
- `DELETE /api/resumes/jobs/{job_id}`：只允许收起终态任务；处理中任务仍然可见。
- `GET /api/resumes/{resume_id}/text`：按需读取未归档简历全文。
- `PUT /api/resumes/{resume_id}/text`：用内容哈希做并发保护后保存人工校正。
- `PUT /api/resumes/{resume_id}`：上传新文件替换已有版本内容，同时保留版本身份和绑定。
- `DELETE /api/resumes/{resume_id}`：归档版本，并在安全路径边界内尽力清理原文件。

文件处理有 60 秒提取期限。后台任务无论成功还是失败都要进入可解释的终态；失败上传会尽力删除，模型客户端也会在任务结束时关闭。

### 5.3 后端与本地文件提取

`extract_document_text` 根据后缀选择两条明确路径：

| 文件类型 | 本地处理方式 | 模型参与 |
| --- | --- | --- |
| PDF | 预检页数后使用本地 MarkItDown 转换 | 否 |
| DOCX | 预检 ZIP 条目、加密与解压体积后使用本地 MarkItDown 转换 | 否 |
| `.md` | `agentmaker.load_file` 读取 | 否 |
| `.txt` | `agentmaker.load_file` 读取 | 否 |

MarkItDown 被配置为禁用插件，并注入拒绝网络请求的 session；这一步是本地文件转换，不是生成式 AI。若 PDF 只有扫描图片而没有可提取文本，系统不会自动 OCR，而会提示用户先在外部完成 OCR，再重新上传。

提取出的全文经过长度、空内容和段落数量校验，再切成稳定的非空片段。完整 `content_text` 保持为可信正文；后续模型只返回原文片段索引和标签，不能改写或替换全文。

### 5.4 数据链路

简历记录保存版本名、全文、岗位族、绑定、岗位 ID、文件路径、归档状态、内容哈希、提取投影与标注状态。任务状态复用私有 `meta` 表，以用户隔离的键保存 operation、stage、message、resume_id 和时间戳；它是后台工作真相，而不是前端临时 loading 状态。

通用版使用 `binding=family` 且没有 `application_id`；岗位专属版使用 `binding=application` 并关联有效岗位。更新通过简历快照和事务内比较交换保护：如果版本在解析期间被更新或归档，晚到任务返回 stale，不覆盖当前记录。

归档而非硬删除的原因是简历可能已被面试准备或历史产物引用。源文件清理是尽力而为；数据库已经完成归档时，清理失败只返回 warning，不撤销数据状态。

## 6. AI 在哪里介入

AI 介入为**可选**。只有配置了 LLM，`ResumeService` 才调用 `parse_resume`，让结构化任务输出：

- `family`：`agent_app`、`backend`、`algorithm`、`frontend`、`data` 或 `other`。
- `lines`：引用真实 `line_index`，为项目经历、技术要点和技能主张补充 1–3 个知识点。

模型输入中的简历文本被明确当作不可信业务数据；提示要求模型不联网、不调用工具、不读写文件，并只返回固定 schema。服务端还会校验索引范围和输出边界。

最重要的降级规则是：LLM 请求、超时或结构化输出失败时，`ResumeService` 捕获 `ResumeAITaskError`，仍把已经本地提取并校验的 `content_text` 写入数据库，只将标注保留为待处理或缺失。**LLM 标注失败不会回滚文本提取。**

## 7. 数据、失败与安全边界

- **格式与结构**：不支持的扩展名、损坏或加密 DOCX、异常 PDF 会在模型调用前失败。
- **资源边界**：上传大小、用户总存储、PDF 页数、DOCX 条目和解压体积、全文长度及段落数都有上限。
- **扫描 PDF**：没有文本层时提取为空；用户必须先 OCR，系统不虚构识别结果。
- **网络隔离**：本地 MarkItDown 转换拒绝隐式 HTTP，请求不会因文档内容自动访问远程地址。
- **并发**：同名创建、同一版本的并行任务和过期更新都失败关闭，避免静默覆盖。
- **租户隔离**：任务键和简历查询都带用户边界；不存在或无权访问不会泄露其他用户资源。
- **降级**：可选 LLM 不可用时保留全文；源文件清理失败仅提示 warning，不谎称整个上传失败。

## 8. 如何测试和评估

普通自动化测试应覆盖：四种格式分流、空文本与扫描 PDF 提示、DOCX/PDF 预检、拒绝网络、上传与配额边界、任务状态机、重复名、绑定校验、更新竞态、归档、内容哈希冲突，以及模型失败仍保留全文。

AI 边界测试应覆盖：岗位族枚举、知识点数量和长度、无效索引、重复文本的索引对齐、长简历的有界输入、超时、请求失败与 schema 失败。真实模型评测的目标不是让文案更漂亮，而是验证分类和知识点是否与原文对齐、输出是否稳定遵守结构化边界。

人工验收至少包含：上传正常 DOCX、纯文本 `.md`、没有模型配置的离线流程、一个只有图片的扫描 PDF、离开页面后再返回查看任务，以及连续触发两次同名或同版本更新。

## 9. AI 产品经理应该掌握什么

1. 文件转换与语义理解是两种能力：MarkItDown / `agentmaker.load_file` 解决“读到文字”，LLM 解决“给文字加语义标签”。
2. 先保存确定性事实，再附加概率性派生信息，能设计出更可靠的降级路径。
3. “后台任务”不是 Agent；它只是跨请求保存状态的异步工作流。
4. 用户可校正的全文应是产品真相，模型标签只能是可追溯、可失败的派生层。
5. 版本更新必须有并发控制；否则一次慢解析就可能覆盖用户刚刚确认的新内容。
6. AI 验收要同时看输出质量、安全边界和失败后系统是否仍可用。

## 10. 关键源码索引

- `frontend/src/features/library/LibraryPage.tsx`：上传、绑定、任务轮询、全文查看校正、更新和归档界面。
- `frontend/src/features/resumes/resumePresentation.ts`：任务阶段和扫描 PDF / OCR 提示的用户文案。
- `backend/src/careerdesk/features/resumes/api.py`：上传、后台任务、文本校正、更新和归档 API。
- `backend/src/careerdesk/features/resumes/jobs.py`：服务端任务状态机、用户隔离、并发和终态收起。
- `backend/src/careerdesk/platform/storage/documents.py`：PDF/DOCX 预检、本地 MarkItDown、`.md/.txt` 的 `agentmaker.load_file` 与空文本错误。
- `backend/src/careerdesk/features/resumes/service.py`：全文校验、稳定分段、可选模型调用、失败降级和版本写入。
- `backend/src/careerdesk/features/resumes/ai_tasks.py`：结构化提示、超时、重试、schema 与不可信输入边界。
- `backend/src/careerdesk/features/resumes/ai_models.py`：岗位族和知识点输出约束。
- `backend/src/careerdesk/features/resumes/policy.py`：全文、片段和分析投影的确定性限制。
- `backend/src/careerdesk/features/resumes/repository.py`：内容哈希、绑定、标注状态、更新比较交换和归档持久化。
- `backend/src/careerdesk/platform/storage/uploads.py`：随机安全文件名、单文件/个人总额度、分块写入和失败清理。
- `backend/tests/test_resume_ai_boundary.py`、`backend/tests/test_resume_ai_models.py`：模型输出与失败降级边界。
