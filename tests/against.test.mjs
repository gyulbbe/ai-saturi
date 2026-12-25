import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bare, eojeol, lay } from "../engine/against.mjs";
import { scan } from "../engine/index.mjs";

const against = JSON.parse(readFileSync(new URL("../data/stats/against.json", import.meta.url), "utf8"));

test("어절 앞뒤의 문장 부호만 뗀다", () => {
  assert.equal(bare("“좋습니다.”"), "좋습니다");
  assert.equal(bare("(커피)와"), "커피)와");
  assert.equal(bare("**카페**"), "카페");
  assert.equal(bare("—"), "");
});

test("부호만 있는 어절은 세지 않고, 사전의 말이 걸린 어절에는 표제어를 적는다", () => {
  const text = "가볍게 즐기기 좋습니다 — 정말";
  const list = eojeol(text, scan(text));
  assert.deepEqual(list.map((w) => w.said), ["가볍게", "즐기기", "좋습니다", "정말"]);
  assert.deepEqual(list.map((w) => w.heads.includes("gi-joeun")), [false, true, true, false]);
  for (const { from, to, said } of list) assert.ok(text.slice(from, to).includes(said));
});

test("끝이 달라도 표제어가 같으면 같은 말로 친다", () => {
  const text = "들르기 좋은 카페";
  const known = new Set(eojeol("즐기기 좋습니다", scan("즐기기 좋습니다")).flatMap((w) => w.heads));
  const { words, same, gone } = lay(eojeol(text, scan(text)), (w) => w.heads.some((id) => known.has(id)));
  assert.deepEqual([words, same], [3, 2]);
  assert.deepEqual(gone.map(([from, to]) => text.slice(from, to)), ["카페"]);
});

test("이 글에만 있는 말이 잇달아 있으면 하나로 묶는다", () => {
  const text = "어제 간 카페 다만 비쌌다";
  const { words, same, gone } = lay(eojeol(text, []), (w) => w.said === "다만");
  assert.deepEqual([words, same], [5, 1]);
  assert.deepEqual(gone.map(([from, to]) => text.slice(from, to)), ["어제 간 카페", "비쌌다"]);
});

test("빈 글은 0어절이다", () => {
  assert.deepEqual(lay(eojeol("", []), () => true), { words: 0, same: 0, gone: [] });
});

test("대 볼 답은 여섯 가지이고, 답 원문을 되살릴 수 없게 어절을 가나다순으로만 적는다", () => {
  assert.equal(against.things.length, 6);
  for (const t of against.things) {
    assert.ok(t.answers >= 18, `${t.name}: 답 ${t.answers}편`);
    assert.deepEqual(t.words, [...new Set(t.words)].sort(), `${t.name}: 어절이 겹치거나 차례가 있다`);
    assert.ok(t.ai > t.saram, `${t.name}: AI 답 ${t.ai}, 사람 글 ${t.saram}`);
    assert.ok(new RegExp(t.near).test(`${t.near.split("|")[0]} 후기`));
    for (const [times, , said, from, to, slug] of Object.values(t.said)) {
      assert.ok(times > 0);
      if (!said) continue;
      assert.ok(said.length <= 60, said);
      assert.ok(from < to && to <= said.length, said);
      assert.ok(t.questions.some((q) => q.slug === slug), slug);
    }
  }
});
