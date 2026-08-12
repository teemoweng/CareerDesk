export type TutorialPhase = {
  id: string;
  order: number;
  titleZh: string;
  titleEn: string;
};

export const TUTORIAL_PHASES: readonly TutorialPhase[] = Object.freeze([
  Object.freeze({
    id: "phase-0",
    order: 0,
    titleZh: "先定义要解决的问题",
    titleEn: "Define the problem first",
  }),
  Object.freeze({
    id: "phase-1",
    order: 1,
    titleZh: "不依赖 AI 的本地可用 MVP",
    titleEn: "A useful local MVP without AI",
  }),
  Object.freeze({
    id: "phase-2",
    order: 2,
    titleZh: "建立可靠的 AI 能力",
    titleEn: "Build reliable AI capabilities",
  }),
  Object.freeze({
    id: "phase-3",
    order: 3,
    titleZh: "从 AI 功能升级到 Agent 产品",
    titleEn: "Grow AI features into an Agent product",
  }),
  Object.freeze({
    id: "phase-4",
    order: 4,
    titleZh: "让 Agent 拥有记忆与检索",
    titleEn: "Give the Agent memory and retrieval",
  }),
  Object.freeze({
    id: "phase-5",
    order: 5,
    titleZh: "构建完整的面试学习闭环",
    titleEn: "Complete the interview learning loop",
  }),
  Object.freeze({
    id: "phase-6",
    order: 6,
    titleZh: "把原型变成可交付软件",
    titleEn: "Turn the prototype into deliverable software",
  }),
  Object.freeze({
    id: "phase-7",
    order: 7,
    titleZh: "完成重构并开始定制",
    titleEn: "Finish the rebuild and start customizing",
  }),
]);
