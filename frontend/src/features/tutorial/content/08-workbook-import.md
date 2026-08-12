# 08 表格导入岗位

> 一句话解释：表格导入先用本地规则读取标准 xlsx、xls、csv 或 tsv，再把候选岗位变成可剔除、可确认的持久预览；只有非标准内容才可由用户选择模型辅助理解。
>
> 本章性质：在逐条录入后增加批量导入是教学性重构；格式/大小限制、标准表确定性解析、模型 fallback、proposal 和批准写入来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它解决什么问题

很多求职者已经在 Excel 或在线表格里维护岗位。要求他们逐条重录会让迁移成本超过产品价值；但“上传表格后直接入库”又可能把说明页、错误表头、空公司、模糊阶段或重复记录写进看板。

这个功能要同时解决效率与信任：标准模板应快速、离线、零模型成本地解析；无法安全识别的内容不能猜；无论候选来自规则还是模型，都必须让用户先看预览，再由受信页面明确批准写入。

## 2. PRD 重构

以下 PRD 是依据当前实现进行的教学性重构，不代表原作者的真实迭代历史。

### 用户故事

作为已有岗位表的用户，我希望一次导入多条岗位并复用原有阶段、日期、下一步、JD 和备注；系统先展示将新增或更新什么，我可以剔除错误行或取消，从而避免批量污染看板。

### 范围

- 直接文件入口支持 `.xlsx`、`.xls`、`.csv`、`.tsv`，单文件最大 10 MB。
- 页面提供中英文 CareerDesk 模板，并支持选择或拖入文件。
- 标准表识别公司、岗位、部门、渠道、阶段、环节、投递日期、泡池原因、下一步、JD、岗位备注和优先级等别名。
- 单次 proposal 最多 200 个岗位；工作簿读取最多 1000 条数据行、64 列，超过安全或文本预算的行计入 skipped。
- 没有公司或岗位的行跳过，不猜值；重复公司+岗位在批次内合并。
- 非标准表在直接入口返回 `unrecognized`，不自动调用模型；用户可主动把原表交给求职助手解析。
- 规则路径与模型路径最终使用同一个 intake proposal、确认与持久化合同。

### 业务规则

1. 标准表头必须能唯一映射语义，且至少包含公司名称与岗位名称；重复语义列视为非标准，避免猜哪列为准。
2. 日期必须能确定性转为真实 `YYYY-MM-DD`；无效日期不填。时间只有在日期存在且符合 `HH:MM` 时保留。
3. 显式未知阶段不能被当前阶段兜底；关闭阶段不创建下一步，非泡池阶段不保存泡池原因。
4. 每条候选保留 `sheet!row` 来源，预览能解释来自哪一行。
5. operation ID 由服务端生成，不能由模型提供；新预览会 supersede 同一用户的旧 pending 预览。
6. 预览只写 journal/operation，不写固定岗位表；批准才是 sole persistence trigger（唯一持久化触发器）。
7. 批准时再次比较目标依赖 fingerprint；已有岗位变化后旧预览必须失效。
8. 用户可以按一开始计数剔除若干候选，但不能剔除全部或提交越界序号。

### 验收标准

- 合法标准模板在无模型、严格离线状态下生成预览。
- 非标准表明确提示使用模板或主动交给助手，不产生后台模型调用。
- 预览区分新建与更新，标记已存在记录和 skipped 行数，并保留来源行。
- 批准前 applications 表不变化；批准后保留项原子创建/更新，失败不留下部分批次。
- 同一 approve 重试同一剔除选择返回相同终态；换一组剔除选择重放则拒绝。
- 预览后目标岗位被修改时批准失败，并要求重新上传/解析。

## 3. 用户怎么使用

### 标准模板路径

1. 在求职进展点击“从表格导入岗位”。
2. 下载中文或英文模板，填写公司与岗位，按需填写其他列。
3. 选择或拖入 xlsx/xls/csv/tsv，点击“生成导入预览”。
4. 页面显示识别岗位、原始行、已存在提示与跳过数量。
5. 取消不需要的行，点击确认；也可以取消整个 operation。

### 非标准内容路径

若直接入口提示没有识别“公司名称 + 岗位名称”列，用户可以整理成模板，或在已经配置模型时主动把原表作为附件交给求职助手。助手可理解非标准字段，但只生成同一种编号预览；用户仍需在页面确认卡批准，自然语言中的“确认”不是落库授权。

## 4. 实现总览

```text
标准文件入口（无模型）
  → TimelineWorkbookImportDialog 校验后缀 / 10 MB
  → POST /api/timeline/intake-operations/file
  → 临时文件 + parse_standard_workbook
  → 表头别名、日期、阶段、文本预算、sheet!row 来源
  → ApplicationService.parse_standard_positions
  → repository.activate_intake_proposal
  → pending preview

非标准内容（可选模型）
  → 求职助手读取附件的结构化文本
  → ParseJobsTool
  → 无合法 canonical block 时 ApplicationService.parse_batch
  → 模型输出有界 ParsedPosition + 原文依据校验
  → 同一个 activate_intake_proposal

两条路径汇合
  → 用户剔除 / 批准或拒绝
  → approve 再校验 dependencies
  → 单事务写 applications / timeline_entries 并保存回执
```

## 5. 普通软件部分怎么实现

### 5.1 前端文件入口

`TimelineWorkbookImportDialog.tsx` 支持点击与拖放，先检查扩展名和 10 MB。对话框锁定 body 滚动、打开时取得焦点、关闭时恢复原焦点，并在 Tab 到首尾时保持焦点在 modal 内。上传期间 Escape、遮罩和关闭按钮不能中断提交现场。

模板下载在桌面版优先调用 native bridge 保存并打开；浏览器版使用静态 xlsx 资源。提交结果分为：

- `preview`：进入统一 intake 确认卡。
- `unrecognized`：没有安全识别标准公司+岗位列。
- `empty`：识别了表结构但没有可安全导入岗位。
- `superseded`：这次预览已被更新的批次替代。

### 5.2 文件读取与标准映射

`workbook_intake.py` 根据扩展名读取文件：CSV/TSV 尝试 UTF-8 BOM、UTF-8、GB18030；xlsx 用 openpyxl 的只读/data-only 模式；xls 用 xlrd。每个工作表保留自身 header，说明页不会阻止其他标准 sheet 被解析。

表头先去除模板括号提示、空白和下划线，再映射中英文别名。同一语义出现两列时返回非标准，必须由用户修表而不是任意挑一列。标准行保存 `source_kind=workbook` 与 `source_row=工作表!行号`。

值转换采用 fail closed：无效可选字段省略，不截断成看似真实的新值；缺公司/岗位、超记录数或超总文本预算的行计为 skipped。布尔或明确“星标/重点”才映射 high，阶段和日期也只接受可验证值。

### 5.3 canonical block 与模型旁路

标准解析会把候选放入 `[CAREERDESK_STANDARD_ROWS_V1]` JSON block，并附带可读单元格文本。`standard_positions_from_structured_text()` 严格验证 block、数量、来源类型和 skipped 范围。

当附件进入 Agent 时，`ParseJobsTool` 先检查该 block。合法则直接调用 `parse_standard_positions()`，完全绕过模型；没有或损坏才进入 `parse_batch()`。这避免“用户用了标准模板，却因为从聊天导入就额外付费并接受模型误差”。

### 5.4 模型 fallback 的普通软件保护

`ApplicationService.parse_batch()` 用模型把非标准文字转为 `ParsedPosition`，但服务端继续做确定性约束：公司和岗位必须有原文依据；普通文本 JD 必须带精确 Python slice offset 且逐字符相等；批次重复项合并；空结果结束为 failed/empty。

模型只产候选，服务端生成 operation ID，并把候选交给 `activate_intake_proposal()`。ParseJobsTool 自己有 request proposal write fence，确保同一请求不能无限生成多个写 proposal。

### 5.5 预览、依赖与批准

`repository/intake.py` 先在 journal 写入 `jd_batch` 和不可变 owner，发布预览时为每条候选计划 create/update effect：已有字段在输入缺失时保留，JD 变化标记准备失效，关闭阶段清空下一步。

对于更新项，proposal 保存目标 application ID 与完整 dependency fingerprint。批准时在 `BEGIN IMMEDIATE` 中 claim operation、校验剔除索引、确认每个目标仍匹配，然后一次应用全部 effects；任一项冲突导致整批不写。终态记录 action、command hash、剔除选择和实际 created/updated 回执。

## 6. AI 在哪里介入

AI 介入为**可选**，且只服务于非标准输入的语义映射。

| 场景 | 模型 | 原因 |
| --- | --- | --- |
| CareerDesk 标准表头 | 不调用 | 字段、类型和来源行可由规则精确解析 |
| 标准 canonical block 经 Agent 传递 | 不调用 | Tool 验证后直接走同一确定性 service |
| 非标准表/粘贴文字由用户主动交给助手 | 可选调用 | 列名、自由文本和 JD 边界需要语义理解 |
| 最终批准写入 | 不调用 | 授权、依赖校验和事务必须确定性执行 |

模型 fallback 不是“高级路径一定更好”。它增加成本、延迟和误解析可能，只在用户不愿整理模板且确有语义不确定性时提供价值。即便使用模型，也没有写入权限。

## 7. 数据、失败与安全边界

- **文件边界**：只支持四种格式、10 MB；临时文件在解析后删除。
- **解析预算**：最多读取 1000 行、64 列，proposal 最多 200 岗位，并限制 JD 与总文本字符数。
- **来源可追溯**：标准行保留 sheet 和 row；非标准文本的 JD 需要逐字符 span 验证。
- **不安全推断**：无公司/岗位、重复语义列、无效日期/阶段或超限字段不会被猜测补齐。
- **预览不落库**：pending 只在 journal/owner 保存 proposal；固定业务表没有变化。
- **操作身份**：operation ID 服务端生成且绑定 user；模型或其他用户提供的 UUID 没有授权含义。
- **新旧预览**：新批次 supersede 旧 pending，防止用户批准已经看错版本的候选。
- **依赖漂移**：预览后已有岗位变化时整批 stale；系统不把旧 effect 套在新数据上。
- **幂等**：相同批准选择可重试，不同选择复用同一 operation 被拒绝。
- **原子性**：批量任一候选无法安全应用时整批回滚，不产生“前 37 条成功、后面未知”。

## 8. 如何测试和评估

确定性 parser 测试应覆盖：四种格式、多 sheet、中文英文别名、重复语义列、无公司/岗位、Excel 日期时间、无效值、星标/优先级、关闭阶段、泡池、下一步、200/1000 行边界、64 列、文本预算和 source row。

operation 测试应覆盖：preview 前业务表不变、create/update effect、批内去重、新预览 supersede、剔除索引、剔除全部拒绝、依赖漂移、批准原子性、批准/拒绝幂等、相同 ID 不同命令拒绝和 user 隔离。

AI fallback 测试要使用受控模型输出验证：无依据公司/岗位被拒绝、JD span 不匹配失败、空解析终结、合法候选仍只生成 proposal。真实模型评测重点是字段准确率和漏/误导入率，而不是语言流畅度。

人工验收至少准备：标准中文 xlsx、英文 CSV、多工作表且含说明页、缺公司行、重复岗位、非标准列名文件和预览后被另一窗口更新的岗位。每种都核对“预览前无业务写入”和“批准后的实际 effect 与卡片一致”。

产品指标可以看：标准解析成功率、skipped 原因分布、用户剔除率、preview 到 approve 转化、重复/冲突率、模型 fallback 使用率、单批耗时和错误导入率。fallback 使用率高可能说明模板难用，而不一定说明 AI 很受欢迎。

## 9. AI 产品经理应该掌握什么

1. 先问输入是否结构化。规则能可靠解析时，模型不是升级，而是额外风险。
2. fallback 应由用户显式选择，且返回同一个下游 contract，避免两套数据质量标准。
3. 批量导入必须将“解析候选”和“授权写入”分开；预览不是装饰，而是安全边界。
4. provenance（来源）要落到行或原文 span，才能解释和纠错。
5. 幂等 ID、依赖 fingerprint、原子批准和终态回执共同回答“这批到底写了什么”。
6. AI 没有直接数据库权限并不会降低 Agent 能力，反而让用户能信任它参与高影响任务。
7. skipped 行不是单纯失败数。产品应解释原因，让用户知道是缺字段、无法识别还是超安全预算。

## 10. 关键源码索引

- `frontend/src/features/timeline/TimelineWorkbookImportDialog.tsx`：文件选择/拖放、格式/大小校验、模板、modal 焦点和结果状态。
- `backend/src/careerdesk/features/applications/workbook_intake.py`：四格式读取、表头映射、值转换、行来源、预算与 canonical block。
- `backend/src/careerdesk/features/applications/service.py`：确定性标准候选与模型非标准候选汇合的 service。
- `backend/src/careerdesk/features/applications/repository/intake.py`：owner、proposal、effect、dependency fingerprint、批准/拒绝、幂等与回执。
- `backend/src/careerdesk/features/applications/api.py`：10 MB 临时文件入口、显式结果状态和受信批准端点。
- `backend/src/careerdesk/agentic/tools/manage_jobs.py`：canonical block 优先、非标准模型解析、write fence 和“自然语言确认不落库”。

阶段 1 的最后一章转向另一类本地资产：简历文件。它会再次使用“确定性输入在前、可选 AI 派生在后”的原则。
