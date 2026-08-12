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
