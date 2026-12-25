import assert from "node:assert/strict";
import { test } from "node:test";
import { LANDS, LIVE, MODELS, RETIRED } from "../scripts/lib/corpus.mjs";
import { meet, renamed, whoThen } from "../scripts/lib/turns.mjs";

const NEW = "2026-12-27";
const models = { "openai/gpt-5.6-luna": { id: "gpt-5-6" }, "openai/gpt-6-luna": { id: "chatgpt" }, "serpapi/naver-ai-mode": { id: "naver-tab" } };
const lands = [{ id: "chatgpt", model: "GPT-6 Luna" }, { id: "naver-tab", model: "Naver AI Mode" }];
const names = [{ model_id: "openai/gpt-6.1-luna", name: "GPT-6.1 Luna" }];
const usual = { "openai/gpt-6-luna": 940, "serpapi/naver-ai-mode": 930 };
const met = (seen) => meet(NEW, seen, 950, models, lands, names);
const [turn] = met({ "openai/gpt-6.1-luna": 945, "serpapi/naver-ai-mode": 930 }).turns;

test("모델이 그대로면 아무것도 잇지 않는다", () => assert.deepEqual(met(usual), { turns: [], lost: [] }));

test("번호가 바뀌면 만든 회사를 보고 섬에 잇는다", () => {
  assert.deepEqual(turn, { land: "chatgpt", week: NEW, model_id: "openai/gpt-6.1-luna", name: "GPT-6.1 Luna", was: { model_id: "openai/gpt-6-luna", id: "gpt-6-luna", name: "GPT-6 Luna" } });
  // 바뀐 주에 옛 모델의 답이 조금 섞여 있어도 잇는다.
  assert.equal(met({ "openai/gpt-6.1-luna": 945, "openai/gpt-6-luna": 12, "serpapi/naver-ai-mode": 930 }).turns.length, 1);
  // GenRank 가 이름을 주지 않았으면 번호를 그대로 쓴다.
  assert.equal(met({ "openai/gpt-7": 945, "serpapi/naver-ai-mode": 930 }).turns[0].name, "gpt-7");
});

test("어느 섬인지 알 수 없으면 잇지 않고 알린다", () => {
  assert.deepEqual(met({ "openai/gpt-6-luna": 940, "serpapi/naver-ai-next": 930 }), { turns: [], lost: ["naver-tab"] });
  assert.deepEqual(met({ "openai/a": 940, "openai/b": 940, "serpapi/naver-ai-mode": 930 }), { turns: [], lost: ["chatgpt"] });
  assert.deepEqual(met({ "openai/a": 30, "serpapi/naver-ai-mode": 930 }), { turns: [], lost: ["chatgpt"] });
});

test("재던 모델 옆에 같은 회사의 다른 모델이 생겨도 바꾸지 않는다", () => assert.deepEqual(met({ ...usual, "openai/gpt-6-terra": 940 }), { turns: [], lost: [] }));

test("이은 뒤에는 새 번호가 섬이고 옛것은 옛 모델이다", () => {
  const now = renamed({ models, lands, retired: [] }, [turn]);
  assert.equal(now.models["openai/gpt-6.1-luna"].id, "chatgpt");
  assert.equal(now.models["openai/gpt-6-luna"].id, "gpt-6-luna");
  assert.equal(now.lands[0].model, "GPT-6.1 Luna");
  assert.deepEqual(now.retired, [{ id: "gpt-6-luna", name: "GPT-6 Luna", successor: "chatgpt" }]);
  assert.deepEqual(meet("2027-01-03", { "openai/gpt-6.1-luna": 940, "serpapi/naver-ai-mode": 930 }, 950, now.models, now.lands, names), { turns: [], lost: [] });
});

test("바뀌기 전 주에 섬 이름으로 적은 답은 옛 모델의 것이다", () => {
  const next = { ...turn, week: "2027-01-10", was: { ...turn.was, id: "gpt-6-1-luna" } };
  assert.equal(whoThen("chatgpt", "2026-12-20", [turn, next]), "gpt-6-luna");
  assert.equal(whoThen("chatgpt", NEW, [turn, next]), "gpt-6-1-luna");
  assert.equal(whoThen("chatgpt", "2027-01-10", [turn, next]), "chatgpt");
  assert.equal(whoThen("claude", "2026-12-20", [turn, next]), "claude");
});

test("섬마다 지금 재는 번호가 하나씩 있고, 옛 모델의 이름은 겹치지 않는다", () => {
  for (const land of LIVE) assert.equal(Object.values(MODELS).filter((m) => m.id === land).length, 1, land);
  assert.deepEqual(LANDS.map((l) => l.id), LIVE);
  assert.equal(new Set(RETIRED.map((r) => r.id)).size, RETIRED.length);
});
