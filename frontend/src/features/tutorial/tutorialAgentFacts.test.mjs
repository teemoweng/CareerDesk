import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const contentRoot = new URL("./content/", import.meta.url);

test("Agent assembly teaches the aggregate preference instruction budget", async () => {
  const article = await readFile(new URL("17-agent-assembly.md", contentRoot), "utf8");

  assert.match(article, /四个允许字段[^。]*key 与 value 合计最多 1000 字符/u);
  assert.doesNotMatch(article, /每项最多 1000 字符/u);
});

test("Tool and Skill teaching follows the resident catalog and runtime authority boundary", async () => {
  const article = await readFile(new URL("18-tools-skills.md", contentRoot), "utf8");

  assert.match(article, /名称与描述组成的轻量目录常驻 system prompt/u);
  assert.match(article, /Agent 可见的 Skill Tool 只有 `load_skill`/u);
  assert.doesNotMatch(article, /discover_skills/u);
  assert.match(article, /运行时 Tool 对象不声明 effect metadata/u);
  assert.match(article, /`TOOL_ACTION_EFFECTS`[^。]*测试审计清单/u);
});
