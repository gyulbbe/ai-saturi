import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { best, blanks, spread, tail } from "../scripts/lib/blanks.mjs";

const doc = (slug, text) => ({ slug, text });
const ask = (word) => `더 딱 맞는 ${word} 골라드릴 수 있도록 아래 내용을 알려주시겠어요?`;
const any = () => true;

test("낱말만 다르고 나머지가 글자까지 같은 문장을 질문마다 한 번 센다", () => {
  const found = blanks([doc("a", `앱은 많습니다. ${ask("앱을")}`), doc("b", `${ask("요금제를")} ${ask("요금제를")}`), doc("c", ask("책을")), doc("d", "더 딱 맞는 책을 고르세요.")], any);
  assert.equal(found.length, 1);
  assert.equal(found[0].before, "더 딱 맞는");
  assert.equal(found[0].after, "골라드릴 수 있도록 아래 내용을 알려주시겠어요?");
  assert.deepEqual(found[0].rows, [{ word: "앱을", slug: "a" }, { word: "요금제를", slug: "b" }, { word: "책을", slug: "c" }]);
});

test("받침에 따라 갈리는 토씨는 같은 자리로 치고, 다른 토씨는 가른다", () => {
  assert.equal(tail("앱을"), tail("요금제를"));
  assert.equal(tail("제품으로"), tail("서비스로"));
  assert.notEqual(tail("앱을"), tail("앱에"));
  assert.equal(tail("앱"), "");
  assert.equal(blanks([doc("a", ask("앱을")), doc("b", ask("책을")), doc("c", ask("앱에"))], any).length, 0);
});

test("같은 낱말만 되풀이한 문장과 따오면 안 되는 문장은 뺀다", () => {
  assert.equal(blanks(["a", "b", "c", "d"].map((slug) => doc(slug, ask("앱을"))), any).length, 0);
  const docs = [doc("a", ask("앱을")), doc("b", ask("책을")), doc("c", ask("게임을")), doc("d", ask("요금제를"))];
  assert.equal(blanks(docs, any)[0].rows.length, 4);
  assert.equal(blanks(docs, (s, slug) => slug !== "d")[0].rows.length, 3);
});

test("번호와 그림 글자, 끝의 쌍점이 달라도 같은 문장이다", () => {
  const [one] = blanks([doc("a", "1. 앱을 고를 때 꼭 확인할 점"), doc("b", "💡 책을 고를 때 꼭 확인할 점:"), doc("c", "게임을 고를 때 꼭 확인할 점")], any);
  assert.deepEqual(one.rows.map((r) => r.word), ["앱을", "책을", "게임을"]);
});

test("몇 마디만 다른 문장은 많이 쓴 것 하나로 친다", () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => ({ word: `말${"가나다라마바사아"[i]}`, slug: String(i) }));
  const list = [{ before: "", after: "고를 때 확인할 점", rows: rows(4) }, { before: "", after: "고를 때 꼭 확인할 점", rows: rows(6) }, { before: "기타 추천", after: "및 정보", rows: rows(3) }];
  assert.deepEqual(best(list, 5).map((b) => b.rows.length), [6, 3]);
});

test("낱말과 업종이 다르고 무엇을 물었는지 드러나는 줄이 앞에 온다", () => {
  const row = (word, root, question) => ({ word, root, question, slug: question });
  const out = spread([row("앱을", "software", "영어 공부 앱 추천해 줘"), row("앱을", "software", "명상 앱 추천해 줘"), row("제품을", "products", "캐리어 추천해 줘"), row("요금제를", "services", "알뜰폰 어디가 좋아?"), row("팟캐스트를", "content", "영어 듣기 좋은 팟캐스트 추천해 줘")]);
  assert.equal(out.length, 5);
  assert.deepEqual(new Set(out.slice(0, 3).map((r) => r.word)), new Set(["요금제를", "팟캐스트를", "앱을"]));
  assert.equal(out.find((r) => r.word === "앱을").question, "명상 앱 추천해 줘");
  assert.equal(out[3].word, "제품을");
});

test("첫 화면에 건 문장은 줄마다 다른 질문이고, 센 횟수보다 줄이 많지 않다", async () => {
  const { wall, lands } = JSON.parse(await readFile(new URL("../data/stats/blanks.json", import.meta.url), "utf8"));
  assert.ok(wall.rows.length >= 8 && wall.times >= wall.rows.length && wall.of > wall.times);
  assert.equal(new Set(wall.rows.map(([, slug]) => slug)).size, wall.rows.length);
  assert.ok(new Set(wall.rows.slice(0, 5).map(([word]) => word)).size === 5, "처음 보이는 다섯 줄은 낱말이 모두 다르다");
  for (const list of Object.values(lands)) for (const b of list) assert.ok(b.times >= b.rows.length);
});
