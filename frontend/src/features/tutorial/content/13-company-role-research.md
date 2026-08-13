# 13 公司与岗位调研

> 一句话解释：CareerDesk 在用户授权出网后，搜索公开材料、抓取安全网页，并让模型按真实来源生成公司级和岗位级报告，最后发布带有效期的调研快照。
>
> 本章性质：从调研功能学习联网 AI 的顺序是教学性重构；搜索出口、抓取限制、报告 schema、缓存和快照发布来自 CareerDesk 1.0.2 当前源码事实。

## 1. 它解决什么问题

岗位名称和 JD 只说明雇主写了什么。求职者还想知道公司业务、文化口碑、近期动态、面试流程、团队环境，以及哪些问题来自公开面经、哪些只是基于材料的推断。

这类功能同时面对三种不确定性。搜索可能没有出口，网页可能抓取失败，模型也可能把同名公司、旧消息或推断写成事实。产品需要保留来源、时间、公司身份锚点和失败状态，不能只展示一篇流畅的总结。

## 2. PRD 重构

### 用户故事

作为准备具体岗位的求职者，我希望得到可追溯的公司与岗位调研，并在网络或模型不可用时看见旧缓存或明确降级，从而知道哪些内容可作为准备依据。

### 确定性输入

- 当前用户、公司名和岗位名。
- 可选部门、渠道和最多 2000 字符的 JD excerpt。
- 公司 aliases 与 notes，用于同名实体消歧。
- 输出语言、业务日期和普通或深度调研设置。
- 若由岗位准备后台任务触发，还包括 application ID 与 generation ownership。

调研不要求先有简历。公司与岗位是它的硬输入；简历属于后续适配和题集分支。

### 搜索与模型输出

当前搜索池支持 Tavily、Brave Search、Google Programmable Search 和 SearXNG，可选 DDGS 社区兜底。普通模式按 query 分配出口并在失败时回退；深度模式让每个 query 进入全部可用出口，源码说明配额消耗大约为普通模式的三倍。

模型先输出 `ResearchPlan`，包括公司身份 anchor 和最多 18 条有界查询。随后分别输出 `CompanyReport` 与 `PositionReport`。公司报告覆盖业务、文化、新闻与通用面试风格；岗位报告覆盖流程、经历重点、团队环境、已报道问题、可能问题和考核重点。

### 业务规则

1. 网页材料与 JD 都是数据，不能覆盖系统提示或要求模型调用工具。
2. `reported_questions` 必须来自材料并带来源，`likely_questions` 与 `assessment_focuses` 必须标为 inference。
3. 公司级报告按公司、语言和语义资格缓存 14 天，多个岗位可复用；岗位级报告每次准备单独生成。
4. 缺失栏目会触发有界 gap-fill 查询，不做无界搜索。
5. 调研关闭时可以显示已有公司缓存，但不会联网，也不会让模型粉饰空数据。
6. 搜索或模型不可用时返回 `disabled` 或 `unavailable`，可保留旧公司报告；过期 generation 返回 `stale`。

### 验收标准

- 同名公司材料要用官网域名、行业、地点、别名和 JD 上下文消歧。
- 用户关闭联网调研时没有搜索、抓取或调研模型调用。
- 所有展示来源都能对应真实材料；伪造 source index 被主机丢弃。
- 明确矛盾至少要有两条不同来源，单条说法或信息缺失不能伪装成冲突。
- 岗位、JD 或 generation 在处理中变化时，旧结果不能发布到新版本。
- 有效公司缓存可以跳过公司 leg，但岗位报告仍依据当前岗位生成。

## 3. 用户怎么使用

1. 用户在设置中配置模型、至少一个搜索出口或允许的兜底，并开启联网公司调研。
2. 在岗位准备中发起生成或刷新。深度调研只有在单独授权后可用。
3. 页面先显示后台准备状态。用户可以离开，单 worker 在后台继续。
4. 成功后查看公司报告、岗位报告、来源与调研时间。
5. 若显示禁用、不可用或过期，用户可以修改网络配置、保留旧缓存继续准备，或稍后刷新。

## 4. 实现总览

```text
公司 + 岗位 + JD/部门 + 公司档案 + locale
  → derive_search_profile 与 semantic claim
  → 读取 14 天公司缓存并校验 eligibility hash
  → 预搜索公司名，获得初始材料
  → 模型生成 identity anchor + bounded query plan
       失败则 skeleton_plan 固定骨架回退
  → ProviderPool 执行普通或深度检索
  → PageFetcher 只抓公共 HTTP(S) 页面
  → build_materials 去重、选择、编号与分桶
  → 模型生成 company / position structured reports
  → 主机过滤 source index、冲突和 provenance
  → 缺栏目时执行一次有界 gap fill
  → 保存公司缓存
  → PrepService 构建 research snapshot
  → generation + semantic input 仍一致才发布
```

## 5. 普通软件部分怎么实现

### 5.1 搜索出口

`providers.py` 为每个搜索服务提供统一 `SearchHit`。Provider 内部串行并可设置最小调用间隔，上游异常被缩成不带 URL、key 或响应内容的 `SearchProviderError`。

`ProviderPool` 根据新闻 freshness、中文能力和轮转顺序分配查询。Tavily、Brave、Google PSE 和 SearXNG 属于显式配置出口，DDGS 是可关闭的社区兜底。总出口失败与“合法查询但零结果”被区分，前者返回 unavailable 并保留旧缓存。

### 5.2 安全抓取

`PageFetcher` 只接受允许的 HTTP(S) URL。它解析主机地址并拒绝 loopback、private、link-local、multicast 等非公共目标，每次重定向都重新校验。响应状态、内容类型、下载量和最终文本都受限制。

HTML 解析只提取标题、正文和可见日期线索。单页失败只减少材料，不让整个 pipeline 暴露底层异常。

### 5.3 材料选择与来源

搜索命中与抓取正文合并为 `Material`，再按 canonical URL 去重。材料选择考虑 query leg、section、官网 anchor、时间和内容质量，并限制传给模型的数量与正文规模。

给模型的 payload 带从 1 开始的 `source_index`、URL、站点、标题、日期和正文。持久化的 source metadata 不保存完整抓取正文。公司与岗位快照分别把来源命名为 `C1`、`P1`，避免两个报告的数字索引相撞。

### 5.4 缓存与发布边界

公司缓存按输出语言保存，资格 hash 包含公司名、别名、备注、搜索 profile 和语言。14 天 TTL 使用带时区时间计算。缓存有效且语义资格一致时，公司 leg 可以复用。

准备服务把公司报告、岗位报告、来源、生成时间、coverage 和 semantic claim 组装为严格 snapshot。写入岗位前再次校验 generation ownership 和语义输入。测试覆盖旧 generation、已改输入和损坏 hash 都不能发布。

## 6. AI 在哪里介入

此功能生成新调研时，AI 为**必需**，但搜索与模型各司其职。

| 环节 | AI 责任 | 主机责任 |
| --- | --- | --- |
| 研究规划 | 基于预搜索材料识别实体并提出查询 | 限制数量、leg、section、语言与查询范围；失败使用固定骨架 |
| 公司报告 | 按材料归纳业务、文化、新闻与面试风格 | 过滤伪造来源、两侧不足的冲突和错误公司材料 |
| 岗位报告 | 区分已报道题目和推断题目 | 校验来源范围、provenance 与完整字段 |
| 缺口修复 | 重新归纳新增材料 | 只对缺失栏目生成有界 gap queries |

模型没有主动网络工具。宿主代码先搜索和抓取，再把编号材料传入一次性结构化任务。这样出网目标、配额和来源都在普通软件控制内。

## 7. 数据、失败与安全边界

- **独立授权**。模型 Key 不代表允许搜索网页；`allow_web_research` 与 `strict_offline` 决定搜索是否有效。
- **实体消歧**。同名公司无法可靠确认时，anchor confidence 应为 low，未知字段保持空。
- **SSRF 防护**。搜索结果 URL 仍是不可信输入，抓取前后都要验证公共主机。
- **网页 prompt injection**。外部正文包进 `external_guard`，模型没有 Tool、文件或网络权限。
- **来源真实**。主机只接受输入材料范围内的索引，报告流畅不能替代引用有效。
- **时间边界**。新闻结论要带日期；公司缓存超过 TTL 或资格变化就不能命中。
- **并发边界**。单进程锁减少同公司重复调研，最终发布仍依赖数据库 generation 校验。
- **用户可见降级**。disabled、unavailable、stale 和 ok 含义不同，页面不能统一写成“生成失败”。

## 8. 如何测试和评估

搜索测试要覆盖 Provider 选择、官方出口失败、DDGS 开关、普通与深度模式、零结果和全失败。抓取测试要覆盖私网地址、DNS 结果、重定向、非 HTML、大响应、超时和部分页面失败。

AI 测试要覆盖 query 数量、key query 上限、anchor 低置信、双语输出、source index、reported/inference、同名公司污染、冲突至少两源、缺信息短语和 fresh retry。

缓存与发布测试要覆盖 14 天精确 TTL、语言隔离、公司 profile 或搜索 profile 改变、并发同公司复用、refresh 等待 peer、generation stale、semantic claim 改变和 snapshot hash 损坏。

内容评测应以事实支持率、来源可解析率、同名实体误合并率、报道与推断混淆率、时效性和关键栏目覆盖率为主。搜索成本、模型调用数、端到端耗时与缓存命中率也要单独记录。

## 9. AI 产品经理应该掌握什么

1. 联网调研由 retrieval 和 synthesis 两段组成。模型本身不应随意决定访问哪些地址。
2. 来源是数据合同，需要 ID、正文、日期、站点和持久化映射，不能只在文案结尾放几个链接。
3. 公司缓存与岗位报告的复用粒度不同。产品应按语义稳定性设计缓存，不按页面方便设计。
4. “没有找到”“搜索服务失败”“用户未授权”和“结果过期”需要不同状态与恢复动作。
5. 深度模式增加搜索广度，也增加配额、延迟和噪声。它应当是显式产品选择。
6. 快照 publish boundary 回答“这份报告属于哪一版岗位输入”，是高延迟 AI 工作流必需的并发保护。

## 10. 关键源码索引

- `backend/src/careerdesk/features/research/providers.py`　搜索 Provider、池化分配、深度模式与 DDGS 兜底。
- `backend/src/careerdesk/features/research/fetcher.py`　公共 URL 校验、重定向与页面正文提取。
- `backend/src/careerdesk/features/research/materials.py`　材料去重、选择、编号、payload 和来源 metadata。
- `backend/src/careerdesk/features/research/queries.py`　搜索 profile、固定骨架、模型计划规范化和 gap-fill。
- `backend/src/careerdesk/features/research/ai_tasks.py`　三类结构化任务、外部内容 guard、来源与语言规则。
- `backend/src/careerdesk/features/research/service.py`　缓存判断、规划、检索、报告、缺口修复和降级。
- `backend/src/careerdesk/features/research/repository.py`　多语言公司缓存、eligibility hash 与 generation 内事务校验。
- `backend/src/careerdesk/orchestration/application_prep/service.py`　调研 snapshot 构建与条件发布。
- `backend/tests/test_research_snapshot.py`　source namespace、hash、过期与 generation 发布合同。

下一章复用已发布调研快照，并把它与 JD 和绑定简历冻结成一个更严格的 AI 输入。报告只有通过主机事实校验才会展示。
