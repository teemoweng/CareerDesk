export type TutorialChapterKind = "product" | "foundation" | "engineering";
export type TutorialAiRole = "none" | "optional" | "required";

export type TutorialFlowStep = {
  id: "user" | "frontend" | "api" | "backend" | "ai";
  titleZh: string;
  titleEn: string;
  responsibilityZh: string;
  responsibilityEn: string;
  sourceRefs: readonly string[];
};

export type TutorialChapter = {
  slug: string;
  order: number;
  phaseId: string;
  kind: TutorialChapterKind;
  aiRole: TutorialAiRole;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  tags: readonly string[];
  dependencies: readonly string[];
  implementationFlow: readonly TutorialFlowStep[];
  sourceRefs: readonly string[];
};

const HOW_TO_USE_SOURCE_REFS = Object.freeze([
  "README.md",
  "docs/superpowers/specs/2026-08-12-feature-driven-tutorial-design.md",
]);

const USER_PROBLEM_SOURCE_REFS = Object.freeze([
  "README.md",
  "frontend/src/i18n/resources.ts",
]);

const PRD_MVP_SOURCE_REFS = Object.freeze([
  "README.md",
  "frontend/src/app/App.tsx",
  "backend/src/careerdesk/bootstrap/app.py",
]);

const FEATURE_MAP_SOURCE_REFS = Object.freeze([
  "frontend/src/app/routePaths.ts",
  "backend/src/careerdesk/bootstrap/app.py",
  "backend/src/careerdesk/platform/database/schema.py",
  "backend/src/careerdesk/features/research/service.py",
  "backend/src/careerdesk/orchestration/application_prep/adaptation_workflow.py",
  "backend/src/careerdesk/orchestration/interview_generation/workflow.py",
  "backend/src/careerdesk/agentic/agents/career_assistant/factory.py",
  "backend/src/careerdesk/agentic/agents/career_assistant/toolset.py",
]);

const RESUME_LIBRARY_SOURCE_REFS = Object.freeze([
  "frontend/src/features/library/LibraryPage.tsx",
  "backend/src/careerdesk/features/resumes/api.py",
  "backend/src/careerdesk/features/resumes/jobs.py",
  "backend/src/careerdesk/features/resumes/service.py",
  "backend/src/careerdesk/features/resumes/ai_tasks.py",
  "backend/src/careerdesk/platform/storage/documents.py",
]);

export const TUTORIAL_CHAPTERS: readonly TutorialChapter[] = Object.freeze([
  Object.freeze({
    slug: "00-how-to-use",
    order: 0,
    phaseId: "phase-0",
    kind: "product",
    aiRole: "none",
    titleZh: "如何使用这套教程",
    titleEn: "How to use this tutorial",
    summaryZh: "沿功能闭环阅读源码，区分教学性重构与源码事实，并判断模型是否介入。",
    summaryEn: "Follow each feature from user problem to evidence and decide whether a model belongs in the loop.",
    tags: Object.freeze([
      "阅读方法",
      "功能闭环",
      "模型是否介入",
      "source evidence",
      "product reconstruction",
    ]),
    dependencies: Object.freeze([]),
    implementationFlow: Object.freeze([
      Object.freeze({
        id: "user",
        titleZh: "学习者",
        titleEn: "Learner",
        responsibilityZh: "从用户问题开始，按功能闭环阅读每一章。",
        responsibilityEn: "Start with the user problem and read each chapter as a complete feature loop.",
        sourceRefs: HOW_TO_USE_SOURCE_REFS,
      }),
      Object.freeze({
        id: "frontend",
        titleZh: "教程阅读器",
        titleEn: "Tutorial reader",
        responsibilityZh: "用路线图、搜索和源码索引连接产品判断与实现证据。",
        responsibilityEn: "Connect product decisions to implementation evidence through the roadmap, search, and source index.",
        sourceRefs: HOW_TO_USE_SOURCE_REFS,
      }),
      Object.freeze({
        id: "ai",
        titleZh: "AI 判断",
        titleEn: "AI decision",
        responsibilityZh: "解释模型不介入、可选或必需的原因；教程本身不调用模型。",
        responsibilityEn: "Explain why a model is absent, optional, or required; the tutorial itself never calls one.",
        sourceRefs: HOW_TO_USE_SOURCE_REFS,
      }),
    ]),
    sourceRefs: HOW_TO_USE_SOURCE_REFS,
  }),
  Object.freeze({
    slug: "01-user-problem",
    order: 1,
    phaseId: "phase-0",
    kind: "product",
    aiRole: "none",
    titleZh: "从求职混乱到产品机会",
    titleEn: "From job-search chaos to product opportunity",
    summaryZh: "从分散的投递、材料、准备任务与情绪负担中，重构目标用户、核心场景和价值主张。",
    summaryEn: "Reconstruct the target user, core situations, and value proposition from fragmented applications, materials, preparation, and emotional load.",
    tags: Object.freeze([
      "目标用户",
      "用户问题",
      "求职工作台",
      "job seeker",
      "product opportunity",
      "value proposition",
    ]),
    dependencies: Object.freeze(["00-how-to-use"]),
    implementationFlow: Object.freeze([
      Object.freeze({
        id: "user",
        titleZh: "求职者的碎片化任务",
        titleEn: "Fragmented job-search work",
        responsibilityZh: "在表格、招聘平台、文件和临时笔记之间维护投递、材料、准备与复盘。",
        responsibilityEn: "Maintain applications, documents, preparation, and reviews across spreadsheets, job sites, files, and ad hoc notes.",
        sourceRefs: USER_PROBLEM_SOURCE_REFS,
      }),
      Object.freeze({
        id: "frontend",
        titleZh: "可见的统一工作台",
        titleEn: "Visible unified workspace",
        responsibilityZh: "把求职助手、进展、简历、练习与设置组织成可以持续使用的产品入口。",
        responsibilityEn: "Organize the assistant, application progress, resumes, practice, and settings into a workspace that can be used continuously.",
        sourceRefs: Object.freeze(["frontend/src/i18n/resources.ts"]),
      }),
      Object.freeze({
        id: "backend",
        titleZh: "产品机会边界",
        titleEn: "Opportunity boundary",
        responsibilityZh: "本章只定义问题与价值假设；具体服务和数据机制由后续章节逐项验证。",
        responsibilityEn: "This chapter defines the problem and value hypotheses; later chapters verify services and data mechanisms feature by feature.",
        sourceRefs: Object.freeze(["README.md"]),
      }),
      Object.freeze({
        id: "ai",
        titleZh: "暂不引入模型",
        titleEn: "No model yet",
        responsibilityZh: "用户研究和问题定义先由证据与产品判断完成，不用模型替代需求判断。",
        responsibilityEn: "Use evidence and product judgment to define the problem instead of outsourcing the need to a model.",
        sourceRefs: USER_PROBLEM_SOURCE_REFS,
      }),
    ]),
    sourceRefs: USER_PROBLEM_SOURCE_REFS,
  }),
  Object.freeze({
    slug: "02-prd-mvp",
    order: 2,
    phaseId: "phase-0",
    kind: "product",
    aiRole: "optional",
    titleZh: "整体 PRD 与 MVP 边界",
    titleEn: "Product requirements and MVP boundary",
    summaryZh: "把产品机会收敛为本地优先的求职工作台：先交付无模型可用的追踪闭环，再按语义价值加入 AI。",
    summaryEn: "Narrow the opportunity into a local-first career workspace: deliver a tracker that works without a model, then add AI where semantics justify it.",
    tags: Object.freeze([
      "PRD",
      "MVP",
      "非目标",
      "本地优先",
      "local-first",
      "AI necessity",
    ]),
    dependencies: Object.freeze(["01-user-problem"]),
    implementationFlow: Object.freeze([
      Object.freeze({
        id: "user",
        titleZh: "先完成基础求职闭环",
        titleEn: "Complete the basic job-search loop first",
        responsibilityZh: "不配置模型也能记录岗位、维护进展和管理本机数据；高级语义任务按需启用。",
        responsibilityEn: "Track roles, maintain progress, and manage local data without a model; enable advanced semantic tasks only when needed.",
        sourceRefs: Object.freeze(["README.md"]),
      }),
      Object.freeze({
        id: "frontend",
        titleZh: "MVP 的产品表面",
        titleEn: "MVP product surface",
        responsibilityZh: "应用外壳并列提供求职助手、求职进展、实验功能、教程、简历库与设置入口。",
        responsibilityEn: "The app shell exposes the assistant, application tracker, lab, tutorial, resume library, and settings as distinct product areas.",
        sourceRefs: Object.freeze(["frontend/src/app/App.tsx"]),
      }),
      Object.freeze({
        id: "api",
        titleZh: "统一服务入口",
        titleEn: "Unified service entry",
        responsibilityZh: "FastAPI 组合业务路由、错误处理、安全中间件、健康检查与静态前端托管。",
        responsibilityEn: "FastAPI composes business routes, error handling, security middleware, health checks, and static frontend hosting.",
        sourceRefs: Object.freeze(["backend/src/careerdesk/bootstrap/app.py"]),
      }),
      Object.freeze({
        id: "backend",
        titleZh: "确定性能力优先",
        titleEn: "Deterministic capabilities first",
        responsibilityZh: "岗位、简历与设置等业务仍由普通接口和持久化逻辑承载，模型不是产品启动条件。",
        responsibilityEn: "Ordinary APIs and persistence own roles, resumes, and settings; a configured model is not a prerequisite for the product to start.",
        sourceRefs: PRD_MVP_SOURCE_REFS,
      }),
      Object.freeze({
        id: "ai",
        titleZh: "按任务选择 AI",
        titleEn: "Select AI by task",
        responsibilityZh: "语义理解、生成与对话可以使用模型，但核心追踪工作流必须提供无模型路径。",
        responsibilityEn: "Semantic understanding, generation, and chat may use a model, while core tracking must retain a no-model path.",
        sourceRefs: PRD_MVP_SOURCE_REFS,
      }),
    ]),
    sourceRefs: PRD_MVP_SOURCE_REFS,
  }),
  Object.freeze({
    slug: "03-feature-map",
    order: 3,
    phaseId: "phase-0",
    kind: "foundation",
    aiRole: "optional",
    titleZh: "功能地图与系统骨架",
    titleEn: "Feature map and system skeleton",
    summaryZh: "用一张依赖地图连接设置与数据、简历与岗位、AI 工作流、Agent、记忆检索和桌面交付。",
    summaryEn: "Connect settings and data, resumes and roles, AI workflows, the Agent, memory and retrieval, and desktop delivery in one dependency map.",
    tags: Object.freeze([
      "功能地图",
      "系统骨架",
      "依赖关系",
      "feature map",
      "architecture",
      "product roadmap",
    ]),
    dependencies: Object.freeze(["02-prd-mvp"]),
    implementationFlow: Object.freeze([
      Object.freeze({
        id: "user",
        titleZh: "连续的用户旅程",
        titleEn: "Continuous user journey",
        responsibilityZh: "从配置和录入可信材料开始，逐步获得准备、助手、记忆与练习能力。",
        responsibilityEn: "Start with configuration and trustworthy inputs, then gain preparation, assistant, memory, and practice capabilities.",
        sourceRefs: Object.freeze(["frontend/src/app/routePaths.ts"]),
      }),
      Object.freeze({
        id: "frontend",
        titleZh: "页面与路由骨架",
        titleEn: "Page and route skeleton",
        responsibilityZh: "稳定路径连接助手、进展、题库兼容入口、简历、设置、实验室和教程。",
        responsibilityEn: "Stable paths connect the assistant, tracker, legacy question entry, resumes, settings, lab, and tutorial.",
        sourceRefs: Object.freeze(["frontend/src/app/routePaths.ts"]),
      }),
      Object.freeze({
        id: "api",
        titleZh: "业务能力装配",
        titleEn: "Business capability composition",
        responsibilityZh: "组合助手、岗位、求职准备、题集、练习、偏好、简历、复盘、维护与设置路由。",
        responsibilityEn: "Compose assistant, application, preparation, question-set, practice, preference, resume, review, maintenance, and settings routes.",
        sourceRefs: Object.freeze(["backend/src/careerdesk/bootstrap/app.py"]),
      }),
      Object.freeze({
        id: "backend",
        titleZh: "权威数据骨架",
        titleEn: "Authoritative data skeleton",
        responsibilityZh: "SQLite 表、约束、索引和触发器保存跨功能状态，并在启动时校验物理结构。",
        responsibilityEn: "SQLite tables, constraints, indexes, and triggers persist cross-feature state and verify physical shape at startup.",
        sourceRefs: Object.freeze(["backend/src/careerdesk/platform/database/schema.py"]),
      }),
      Object.freeze({
        id: "ai",
        titleZh: "分支输入与按需复用",
        titleEn: "Branch inputs and optional reuse",
        responsibilityZh: "各 AI 分支独立校验硬输入：调研不依赖简历，其硬输入是公司与岗位；适配与定制题集用 JD 和绑定简历，基础题集用简历；Agent 核心工具不依赖准备产物，研究快照与对话历史只在可用时复用。",
        responsibilityEn: "Each AI branch validates its own hard inputs: research uses a company and role without a resume; adaptation and custom questions use a JD and bound resume; basic questions use a resume. Core Agent tools need no prep artifacts, while research snapshots and conversation history are reused only when available.",
        sourceRefs: FEATURE_MAP_SOURCE_REFS,
      }),
    ]),
    sourceRefs: FEATURE_MAP_SOURCE_REFS,
  }),
  Object.freeze({
    slug: "09-resume-library",
    order: 9,
    phaseId: "phase-1",
    kind: "product",
    aiRole: "optional",
    titleZh: "简历库：上传并解析",
    titleEn: "Resume library: upload and parse",
    summaryZh: "上传 PDF、DOCX、Markdown 或文本简历，本地提取正文并可选用模型补充语义标注。",
    summaryEn: "Upload PDF, DOCX, Markdown, or text resumes, extract local text, and optionally add model annotations.",
    tags: Object.freeze([
      "简历库",
      "上传并解析",
      "resume library",
      "Markdown",
      "MarkItDown",
      "background jobs",
    ]),
    dependencies: Object.freeze(["00-how-to-use"]),
    implementationFlow: Object.freeze([
      Object.freeze({
        id: "user",
        titleZh: "用户上传",
        titleEn: "User upload",
        responsibilityZh: "选择文件和版本名，并查看解析、失败、更新与归档状态。",
        responsibilityEn: "Choose a file and version name, then review parsing, failure, update, and archive states.",
        sourceRefs: Object.freeze(["frontend/src/features/library/LibraryPage.tsx"]),
      }),
      Object.freeze({
        id: "frontend",
        titleZh: "简历库界面",
        titleEn: "Resume library UI",
        responsibilityZh: "提交文件、轮询后台任务，并展示提取内容与状态反馈。",
        responsibilityEn: "Submit files, poll background jobs, and present extracted content and status feedback.",
        sourceRefs: Object.freeze(["frontend/src/features/library/LibraryPage.tsx"]),
      }),
      Object.freeze({
        id: "api",
        titleZh: "简历 API",
        titleEn: "Resume API",
        responsibilityZh: "校验上传边界，创建后台任务并提供简历与任务状态接口。",
        responsibilityEn: "Validate upload boundaries, create background jobs, and expose resume and job status endpoints.",
        sourceRefs: Object.freeze(["backend/src/careerdesk/features/resumes/api.py"]),
      }),
      Object.freeze({
        id: "backend",
        titleZh: "提取与保存",
        titleEn: "Extract and persist",
        responsibilityZh: "在本地提取文档文本，运行后台流程并保存版本化简历。",
        responsibilityEn: "Extract document text locally, run the background workflow, and persist the versioned resume.",
        sourceRefs: Object.freeze([
          "backend/src/careerdesk/features/resumes/jobs.py",
          "backend/src/careerdesk/features/resumes/service.py",
          "backend/src/careerdesk/platform/storage/documents.py",
        ]),
      }),
      Object.freeze({
        id: "ai",
        titleZh: "可选语义标注",
        titleEn: "Optional semantic annotation",
        responsibilityZh: "模型可补充岗位族与知识点标注；失败时仍保留已经提取的文本。",
        responsibilityEn: "A model may add job-family and knowledge-point annotations; extracted text remains usable if annotation fails.",
        sourceRefs: Object.freeze([
          "backend/src/careerdesk/features/resumes/ai_tasks.py",
          "backend/src/careerdesk/features/resumes/service.py",
        ]),
      }),
    ]),
    sourceRefs: RESUME_LIBRARY_SOURCE_REFS,
  }),
]);
