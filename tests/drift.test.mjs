import assert from "node:assert/strict";
import { test } from "node:test";
import { rateOf, shared, stepsOf, sumOf } from "../scripts/lib/drift.mjs";

// 줄마다 [견줄 때 쓰는 어절, 글 전체 어절, 표제어 자리, 번, …]
const [first, second] = [
  { a: [100, 120, 0, 2], b: [100, 100, 1, 1], c: [900, 900, 0, 90] },
  { a: [100, 110, 0, 1, 1, 1], b: [100, 100] },
];

test("두 주에 다 답한 질문만 고른다", () => assert.deepEqual([...shared(first, second)], ["a", "b"]));

test("고른 질문만 센다", () => {
  assert.deepEqual(sumOf([first], 2, shared(first, second)), { answers: 2, words: 200, length: 220, df: [1, 1], tf: [2, 1] });
  assert.deepEqual(rateOf([first], { ids: ["x", "y"] }, ["y", "x"], shared(first, second)), { words: 200, per10k: [50, 100] });
});

test("한 주에만 있는 질문은 거리를 바꾸지 않는다", () => {
  const weeks = (rows) => ({ ids: ["x", "y"], weeks: { w1: { m: rows }, w2: { m: second } } });
  const { c, ...without } = first;
  const [step] = stepsOf(weeks(first), ["m"], ["x", "y"]);
  assert.equal(step.asked, 2);
  assert.equal(step.moved, stepsOf(weeks(without), ["m"], ["x", "y"])[0].moved);
});

test("세지 못한 말이 있는 주는 견주지 않는다", () => {
  const history = { ids: ["x", "y"], blank: { w1: ["y"] }, weeks: { w1: { m: first }, w2: { m: second } } };
  assert.equal(stepsOf(history, ["m"], ["x", "y"])[0].moved, null);
  assert.notEqual(stepsOf(history, ["m"], ["x"])[0].moved, null);
});
