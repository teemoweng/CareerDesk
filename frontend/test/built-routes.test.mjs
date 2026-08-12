import assert from "node:assert/strict";
import { dirname, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { build } from "vite";

const UNSPLIT_INITIAL_JS_BYTES = 716_176;
// The bilingual shell adds both first-frame dictionaries while every feature dictionary stays deferred.
// Keep the initial graph at least 9% below the recorded unsplit baseline.
const MAX_INITIAL_JS_RATIO = 0.91;
const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const routePages = [
  ["grill", "GrillLabPage"],
  ["library", "LibraryPage"],
  ["settings", "SettingsPage"],
  ["timeline", "TimelinePage"],
  ["tutorial", "TutorialPage"],
];

const tutorialArticles = [
  ["00-how-to-use.md", "从一个用户问题出发，沿着前端、API、后端、数据与 AI 的真实边界"],
  ["09-resume-library.md", "把一份用户控制的文件，变成可核对、可更新、可绑定、可追踪的版本化文本资产"],
];

function normalizedModuleId(moduleId) {
  return normalize(moduleId.replace(/[?#].*$/, ""));
}

function ownedModule(chunks, modulePath) {
  const expected = normalize(modulePath);
  const matches = chunks.flatMap((chunk) =>
    Object.keys(chunk.modules)
      .filter((moduleId) => normalizedModuleId(moduleId) === expected)
      .map((moduleId) => ({ chunk, moduleId })));
  assert.equal(matches.length, 1, modulePath);
  return matches[0];
}

function ownerChunk(chunks, modulePath) {
  return ownedModule(chunks, modulePath).chunk;
}

function moduleHasQueryFlag(moduleId, flag) {
  const queryStart = moduleId.indexOf("?");
  if (queryStart < 0) return false;
  const fragmentStart = moduleId.indexOf("#", queryStart);
  const query = moduleId.slice(
    queryStart + 1,
    fragmentStart < 0 ? undefined : fragmentStart,
  );
  return new URLSearchParams(query).has(flag);
}

function staticClosure(entry, chunksByFileName) {
  const files = new Set();
  function visit(fileName) {
    if (files.has(fileName)) return;
    files.add(fileName);
    const chunk = chunksByFileName.get(fileName);
    assert.ok(chunk, `missing static chunk ${fileName}`);
    for (const imported of chunk.imports) visit(imported);
  }
  visit(entry.fileName);
  return files;
}

test("the production graph defers five route groups and tutorial articles from the initial graph", async (context) => {
  const result = await build({
    logLevel: "silent",
    build: { write: false, manifest: false },
  });
  const rollupOutputs = Array.isArray(result) ? result : [result];
  const outputs = rollupOutputs.flatMap((output) => output.output ?? []);
  const chunks = outputs.filter((output) => output.type === "chunk");
  const htmlAssets = outputs.filter(
    (output) => output.type === "asset" && output.fileName === "index.html",
  );
  assert.equal(htmlAssets.length, 1);
  assert.equal(typeof htmlAssets[0].source, "string");
  const html = htmlAssets[0].source;
  const entries = chunks.filter((chunk) => chunk.isEntry);
  assert.equal(entries.length, 1);
  const entry = entries[0];
  const chunksByFileName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const initialFiles = staticClosure(entry, chunksByFileName);
  const initialChunks = [...initialFiles].map((fileName) => chunksByFileName.get(fileName));
  const dynamicTargets = new Set(initialChunks.flatMap((chunk) => chunk.dynamicImports));

  const chatPath = resolve(frontendRoot, "src/features/chat/ChatPage.tsx");
  const chatChunk = ownerChunk(chunks, chatPath);
  assert.ok(initialFiles.has(chatChunk.fileName), "Chat must stay in the initial graph");

  const routeChunks = routePages.map(([feature, page]) => {
    const chunk = ownerChunk(
      chunks,
      resolve(frontendRoot, `src/features/${feature}/${page}.tsx`),
    );
    assert.equal(chunk.isDynamicEntry, true, `${page} must be a dynamic entry`);
    assert.ok(!initialFiles.has(chunk.fileName), `${page} leaked into the initial graph`);
    assert.ok(dynamicTargets.has(chunk.fileName), `${page} must be an initial dynamic target`);
    return chunk;
  });
  assert.equal(new Set(routeChunks.map((chunk) => chunk.fileName)).size, routePages.length);

  const completeGraphCode = chunks.map((chunk) => chunk.code).join("\n");
  const initialGraphCode = initialChunks.map((chunk) => chunk.code).join("\n");
  const articleChunks = tutorialArticles.map(([fileName, articleText]) => {
    const articlePath = resolve(frontendRoot, `src/features/tutorial/content/${fileName}`);
    const { chunk: articleChunk, moduleId } = ownedModule(
      chunks,
      articlePath,
    );
    assert.ok(
      moduleHasQueryFlag(moduleId, "raw"),
      `${fileName} must be bundled through a Vite raw import: ${moduleId}`,
    );
    assert.ok(
      completeGraphCode.includes(articleText),
      `${fileName} article text is missing from the complete built JS graph`,
    );
    assert.ok(
      !initialFiles.has(articleChunk.fileName),
      `${fileName} leaked into the initial graph`,
    );
    assert.ok(
      !initialGraphCode.includes(articleText),
      `${fileName} article text leaked into the initial graph`,
    );
    return articleChunk;
  });

  const labChunk = ownerChunk(
    chunks,
    resolve(frontendRoot, "src/features/grill/GrillLabPage.tsx"),
  );
  for (const [feature, page] of [["grill", "GrillPage"], ["questions", "QuestionsPage"]]) {
    assert.equal(
      ownerChunk(chunks, resolve(frontendRoot, `src/features/${feature}/${page}.tsx`)).fileName,
      labChunk.fileName,
      `${page} must ship inside the deferred lab group`,
    );
  }

  const entrySource = html.match(
    /<script\b[^>]*\bsrc=["']\/([^"']+\.js)["'][^>]*>/i,
  )?.[1];
  assert.equal(entrySource, entry.fileName);

  for (const chunk of new Set([...routeChunks, ...articleChunks])) {
    assert.ok(
      !html.includes(chunk.fileName),
      `${chunk.fileName} must not be preloaded or prefetched by index.html`,
    );
  }

  const initialGraphBytes = initialChunks.reduce(
    (total, chunk) => total + Buffer.byteLength(chunk.code),
    0,
  );
  const ratio = initialGraphBytes / UNSPLIT_INITIAL_JS_BYTES;
  assert.ok(
    ratio <= MAX_INITIAL_JS_RATIO,
    `initial JS graph regressed to ${(ratio * 100).toFixed(2)}% of the unsplit baseline`,
  );

  const deferredRouteBytes = routeChunks.reduce(
    (total, chunk) => total + Buffer.byteLength(chunk.code),
    0,
  );
  context.diagnostic(
    `initial JS graph: ${initialGraphBytes} B (${((1 - ratio) * 100).toFixed(2)}% smaller); `
    + `five deferred route groups: ${deferredRouteBytes} B`,
  );
});
