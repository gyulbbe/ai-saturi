import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { WORDS } from "../engine/index.mjs";

const load = (name) => JSON.parse(readFileSync(new URL(`../data/stats/${name}.json`, import.meta.url), "utf8"));
const { week, forms } = load("forms");
const latest = load("latest");
const { words: desk } = load("desk");

test("함께 센 꼴은 지금 보이는 주의 답에서 셌고, 사전에 있는 말에만 있다", () => {
  assert.equal(week, latest.week);
  for (const id of Object.keys(forms)) assert.ok(WORDS.some((w) => w.id === id), id);
});

test("꼴은 잦은 차례로 적고, 편수는 그 표제어가 나온 답보다 많지 않다", () => {
  for (const [id, { kinds, top }] of Object.entries(forms)) {
    const docs = Object.entries(latest.lands).reduce((sum, [land, { answers }]) => sum + Math.round((latest.entries[id].share[land] / 100) * answers), 0);
    assert.ok(top.length >= 2 && top.length <= kinds, id);
    for (const [i, [form, n]] of top.entries()) {
      assert.ok(n >= 3 && n <= docs + 6, `${id} ${form} ${n} > ${docs}`);
      assert.ok(i === 0 || n <= top[i - 1][1], `${id} 의 차례`);
      assert.doesNotMatch(form, /[()[\]“”"*#|]/, `${id}: ${form}`);
    }
  }
});

test("카드에 밝히는 다른 말은 함께 센 꼴에서 왔고 표제어 그대로가 아니다", () => {
  for (const w of Object.keys(desk)) {
    const { also } = desk[w];
    assert.deepEqual(also, forms[w]?.also, w);
    for (const s of also ?? []) assert.ok(!WORDS.find((x) => x.id === w).head.split(", ").includes(s), `${w}: ${s}`);
  }
});
