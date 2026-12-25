import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { alike, alikes, joint, nameOf, pairUp, whole } from "../engine/elsewhere.mjs";
import { scan } from "../engine/index.mjs";

const json = (name) => JSON.parse(readFileSync(new URL(`../data/stats/${name}.json`, import.meta.url), "utf8"));
const kit = json("elsewhere");
const { words } = json("desk");
const cafe = readFileSync(new URL("../data/written/11.txt", import.meta.url), "utf8").split("\n\n---")[0];
/** 화면이 넘기는 것과 같은 꼴. 긋지 않는 말은 뺀다. */
const marksIn = (text) => scan(text).filter((h) => words[h.id].grade !== "none");
/** 손으로 지은 문장으로 꾸린 작은 자료. 다음 주에 답이 바뀌어도 시험이 흔들리지 않는다. */
const made = (...rows) => {
  const by = {};
  rows.forEach(([, text], line) => scan(text).forEach((h) => (by[h.id] ??= []).push([line, h.from, h.to, 1])));
  return { near: ["□"], topics: rows.map(([name], i) => [name, `q-${i}`, `${name} 추천해 줘`, 0]), lines: rows.map(([, text], i) => [0, i, text]), by };
};
/** 짝의 문장에 내 글의 어절이 토씨까지 그대로 들어 있는지 */
const same = (text, m, pair) => assert.equal(pair.text.slice(...whole(pair.text, pair.from, pair.to)), text.slice(...whole(text, m.from, m.to)));
const at = (text, word) => [text.indexOf(word), text.indexOf(word) + word.length];

test("앞뒤 말까지 글자가 이어지는 만큼 닮았다고 친다", () => {
  const [a, b] = ["매장이 조용한 편이라 책을 읽었다", "소리도 조용한 편이라 아파트에서도 키운다"];
  assert.equal(alike(a, ...at(a, "조용한 편이라"), b, ...at(b, "조용한 편이라")), 6);
  const c = "소리가 조용한 편이라 책을 읽을 때도 좋다";
  // ‘책을’은 통째로 같으니 두 글자를 다 치고, 뒤에서 갈라지는 ‘읽었다’와 ‘읽을’은 한 글자를 셋에 하나로 친다.
  assert.equal(alike(a, ...at(a, "조용한 편이라"), c, ...at(c, "조용한 편이라")), 8 + 1 / 3);
});
test("갈래만 같고 글자가 다르면 같은 말이라고 하지 않는다", () => {
  const text = "의자가 좁은 편이고 매장은 조용한 편이라 책을 읽었다.";
  const marks = marksIn(text);
  assert.equal(marks.length, 2);
  const few = made(["책상", "높이가 낮은 편이고 다리가 튼튼하다"], ["앵무새", "소리도 조용한 편이라 아파트에서 키운다"], ["선풍기", "바람 소리가 조용한 편이다"]);
  assert.deepEqual(marks.map((mark) => alikes(text, mark, few).map(({ name }) => name)), [[], ["앵무새"]]);
  for (const mark of marks) for (const pair of alikes(text, mark, kit)) same(text, mark, pair);
});
test("줄 그은 말이 어절 가운데서 끝나면 어절을 통째로 견준다", () => {
  const text = "값이 비싼 편이니까, 둘이 나눠 먹는다.";
  assert.equal(text.slice(...whole(text, text.indexOf("비싼"), text.indexOf("니까"))), "비싼 편이니까");
  assert.equal(text.slice(...whole(text, text.indexOf("편이니까"), text.indexOf("둘이"))), "편이니까");
});
test("카페 후기의 줄마다 카페와 상관없는 물건을 물은 답이 짝이 된다", () => {
  const marks = marksIn(cafe);
  const pairs = pairUp(cafe, marks, kit);
  assert.ok(pairs.size >= 1);
  for (const { name, question } of pairs.values()) assert.doesNotMatch(`${name} ${question}`, /카페|커피|디저트|맛집|빵/);
  assert.equal(new Set([...pairs.values()].map((p) => p.name)).size, pairs.size);
  for (const m of marks) if (pairs.has(nameOf(cafe, m))) {
    const { text, from, to } = pairs.get(nameOf(cafe, m));
    assert.ok(scan(text).some((h) => h.id === m.id && h.from === from && h.to === to), `${m.text} ↔ ${text}`);
  }
});
test("한 곳을 고쳐도 다른 줄의 짝은 그대로다", () => {
  const before = pairUp(cafe, marksIn(cafe), kit);
  const mended = cafe.replace("찾는다면", "찾다가");
  const after = pairUp(mended, marksIn(mended), kit, before);
  for (const [key, pair] of after) if (before.has(key)) assert.equal(pair, before.get(key));
});
test("토씨만 다른 같은 말이 두 번 나와도, AI가 쓰지 않은 말을 AI의 문장에 끼우지 않는다", () => {
  const text = "기타를 배운 지 두 달 됐다. 초보자도 칠 수 있는 곡이 많다. 초보자가 고를 줄은 얇은 것이 낫다.";
  const marks = marksIn(text).filter((m) => m.text.includes("초보자"));
  assert.equal(marks.length, 2);
  const few = made(["수족관", "초보자가 키우기 쉬운 물고기다"], ["화분", "초보자도 키우기 쉬운 식물이다"]);
  const pairs = pairUp(text, marksIn(text), few);
  assert.deepEqual(marks.map((m) => pairs.get(nameOf(text, m)).name), ["화분", "수족관"]);
  for (const m of marks) same(text, m, pairs.get(nameOf(text, m)));
  // 손으로 토씨만 고치면 앞서 지은 짝은 버린다.
  const mended = text.replace("초보자가 고를", "초보자는 고를");
  const after = pairUp(mended, marksIn(mended), few, pairs);
  assert.deepEqual([...after.values()].map(({ name }) => name), ["화분"]);
});
test("여러 문장에 똑같이 이어지는 어절까지 품되, 앞뒤에 기대는 말은 끝에 남기지 않는다", () => {
  const joined = (word, ...texts) => {
    const spans = joint(texts.map((text) => ({ text, from: text.indexOf(word), to: text.indexOf(word) + word.length })));
    const said = spans.map(([from, to], i) => texts[i].slice(from, to));
    assert.equal(new Set(said).size, 1, said.join(" / "));
    return said[0];
  };
  assert.equal(joined("편이라", "매장이 조용한 편이라 책을 읽었다", "소리가 조용한 편이라 밤에도 켠다"), "조용한 편이라");
  assert.equal(joined("다만", "사진이 좋다. 다만 이 전시는 비싸다", "가볍다. 다만 이 제품은 크다"), "다만");
  assert.equal(joined("알려 주시면", "날짜를 알려 주시면 더 좋다", "나이를 알려 주시면 더 빠르다"), "알려 주시면");
  assert.equal(joined("확인하세요", "방문 전에 확인하세요", "구매 전에 확인하세요"), "확인하세요");
  assert.equal(joined("추천합니다", "사진을 찍고 싶을 때 추천합니다", "혼자 쉬고 싶을 때 추천합니다"), "추천합니다");
  assert.equal(joined("수 있습니다", "비가 올 때는 줄이 있을 수 있습니다", "주말에는 품절이 있을 수 있습니다"), "있을 수 있습니다");
});
test("괄호를 닫고 붙인 토씨는 앞말로 치지 않고, 한 줄에 앉지 않을 만큼 길게 잇지 않는다", () => {
  const at = (text, word) => ({ text, from: text.indexOf(word), to: text.indexOf(word) + word.length });
  const said = (word, ...texts) => { const [[from, to]] = joint(texts.map((text) => at(text, word))); return texts[0].slice(from, to); };
  assert.equal(said("알려주시면", "수업(하타, 빈야사 등)를 알려주시면 더 구체적으로 써요", "기기(안드로이드/아이폰)를 알려주시면 더 구체적으로 골라요"), "알려주시면 더 구체적으로");
  assert.equal(said("알려주시면", "'집'을 알려주시면 좋다", "'차'을 알려주시면 싸다"), "알려주시면");
  assert.equal(said("인원", "인원 1~2명이 온다", "인원 1~2시간이 는다"), "인원");
  const long = "후보를 좁히려면 아래 정보를 알려주세요 그러면 더 딱 맞게 골라 드리겠습니다";
  assert.ok(said("알려주세요", `가 ${long}`, `나 ${long}`).replaceAll(" ", "").length <= 17);
});
test("글에 이름이 나온 물건은 짝에서 뺀다", () => {
  const text = "앵무새는 조용한 편이라 키우기 쉬워요.";
  for (const mark of marksIn(text)) assert.ok(alikes(text, mark, kit).every(({ name }) => name !== "앵무새"));
});
test("짝이 하나도 없는 글이면 빈 채로 돌려준다", () => {
  assert.equal(pairUp("어제 동생이랑 김장을 했다.", [], kit).size, 0);
});
test("담아 둔 문장은 60자를 넘지 않고, 어느 질문에 한 답인지 저마다 적혀 있다", () => {
  for (const [land, topic, text] of kit.lines) {
    assert.ok([...text].length <= 60, text);
    assert.ok(land >= 0 && land < 6);
    const [name, slug, question] = kit.topics[topic];
    assert.ok(name && question);
    assert.match(slug, /^[a-z0-9-]+$/);
  }
  assert.equal(new Set(kit.topics.map(([, slug]) => slug)).size, kit.topics.length);
});
test("담아 둔 자리는 엔진이 다시 읽어도 같은 말이다", () => {
  const found = kit.lines.map(([, , text]) => new Set(scan(text).map((h) => `${h.id}|${h.from}|${h.to}`)));
  for (const [id, places] of Object.entries(kit.by)) for (const [line, from, to] of places) assert.ok(found[line].has(`${id}|${from}|${to}`), `${id}: ${kit.lines[line][2]}`);
});
