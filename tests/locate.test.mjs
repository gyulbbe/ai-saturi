import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { countWords, likely, locate, reach, scan } from "../engine/index.mjs";
import { LANDS } from "../scripts/lib/models.mjs";

const { profile } = JSON.parse(readFileSync(new URL("../data/stats/desk.json", import.meta.url), "utf8"));
const places = [...LANDS.map((l) => l.id), "saram"];
const whose = (text) => locate(scan(text), countWords(text), profile, places);

const AI = "이 제품은 뛰어난 성능을 자랑합니다. 다만 예산에 따라 달라질 수 있으니 확인하는 것이 좋습니다. 깔끔한 디자인으로 부담 없이 활용하기 좋습니다.";
const SARAM = "지난주에 이사했는데 짐이 생각보다 많더라고요. 상자가 서른두 개 나왔고 기사님 두 분이 오셨는데 네 시간 걸렸어요. 냉장고가 현관을 못 지나가서 문짝을 떼었다 다시 달았거든요.";

test("AI 말투로 쓴 글은 길게 되풀이해도 사람 글로 보이지 않는다", () => {
  for (const times of [2, 5, 14, 40]) {
    const { best, weights } = whose(Array(times).fill(AI).join("\n\n"));
    assert.notEqual(best, "saram", `${times}번`);
    assert.ok(weights.saram < 0.01, `${times}번: 사람 쪽 무게 ${weights.saram}`);
  }
});
test("사람 글은 길어도 사람 글이다", () => {
  for (const times of [1, 5, 40]) assert.equal(whose(Array(times).fill(SARAM).join("\n\n")).best, "saram");
});
test("같은 말을 세 번 넘게 쓴 것은 증거를 더 보태지 않는다", () => {
  const gap = (n, words) => likely(n, 0.01, words) - likely(n, 0.0001, words);
  assert.ok(Math.abs(gap(3, 100) - gap(30, 1000)) < 1e-9);
});

const far = (text) => reach(scan(text), countWords(text), profile);
test("AI 말투를 한 곳 지울 때마다 뭍에 가까워진다", () => {
  let text = AI;
  let before = far(text);
  assert.ok(before > 150, `떠날 때 ${before}리`);
  for (const word of ["뛰어난 ", "다만 ", "부담 없이 ", "깔끔한 "]) {
    text = text.replace(word, "");
    const now = far(text);
    assert.ok(now < before, `‘${word}’를 지우니 ${before}리에서 ${now}리`);
    before = now;
  }
});
test("사전에 있는 말이 없으면 뭍에 닿는다", () => {
  assert.equal(far("어제는 비가 와서 집에 있었다."), 0);
  assert.ok(far(SARAM) < 60);
});
