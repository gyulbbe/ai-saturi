import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFix, fixes, HUMAN, RUMORS, scan, WORDS } from "../engine/index.mjs";

/** 첫 번째로 권하는 고침을 적용한 글 */
const fixed = (text, id, nth = 0) => {
  const hit = scan(text).find((h) => h.id === id);
  assert.ok(hit, `“${text}”에서 ${id} 를 찾지 못했다. 찾은 것: ${scan(text).map((h) => h.id)}`);
  return applyFix(text, fixes(text, hit)[nth]);
};
const cases = [
  ["jungyo", "예산을 먼저 정하는 것이 중요합니다.", "예산을 먼저 정해야 합니다."],
  ["jungyo", "먼저 저울로 재는 게 중요해요.", "먼저 저울로 재야 해요."],
  ["jossumnida", "직접 만드는 것이 좋습니다.", "직접 만드세요."],
  ["jossumnida", "여유 있게 주문하시는 것이 좋습니다.", "여유 있게 주문하세요."],
  ["jossumnida", "물을 자주 마시는 것이 좋습니다.", "물을 자주 마시세요."],
  ["jossumnida", "먼저 들어 보는 게 좋다.", "먼저 들어 보자."],
  ["pyeoni", "미리 고르는 편이 좋아요.", "미리 고르세요."],
  ["dallajil", "가격은 지역에 따라 다를 수 있습니다.", "가격은 지역마다 다릅니다."],
  ["dallajil", "시기에 따라 달라질 수 있으니 물어보세요.", "시기마다 다르니 물어보세요."],
  ["dallajimnida", "맛은 원두에 따라 달라져요.", "맛은 원두마다 달라요."],
  ["kkophimnida", "연남동에서 가장 오래된 빵집으로 꼽힙니다.", "연남동에서 가장 오래된 빵집입니다."],
  ["kkophimnida", "단골 많은 빵집으로 알려져 있어요.", "단골 많은 빵집이에요."],
  ["teukjing-imnida", "끝맛이 고소한 것이 특징입니다.", "끝맛이 고소합니다."],
  ["jeokhap", "처음 쓰는 사람에게 적합한 제품", "처음 쓰는 사람에게 맞는 제품"],
  ["jarang", "넓은 주차장을 자랑합니다.", "넓은 주차장이 좋습니다."],
  ["jegong", "무료 음료를 제공합니다.", "무료 음료가 있습니다."],
  ["daman", "맛있다. 다만 자리가 좁다.", "맛있다. 그런데 자리가 좁다."],
  ["daepyojeogin", "동네의 대표적인 빵집입니다.", "동네의 빵집입니다."],
  ["dayanghan", "다양한 빵이 있다.", "여러 빵이 있다."],
  ["jeongnihae-deurim", "연말 일정을 안내해 드립니다.", "연말 일정을 안내합니다."],
  ["allyeojusimyeon", "빵이 맛있어요. 예산을 알려주시면 더 골라볼게요.", "빵이 맛있어요."],
  ["jul-pyo", "작은 가게 — 주인이 혼자 한다.", "작은 가게, 주인이 혼자 한다."],
  ["gaunjeom", "맛·향이 좋다.", "맛과 향이 좋다."],
  ["gaunjeom", "영유아·초등·부모님 모두 간다.", "영유아, 초등, 부모님 모두 간다."],
  ["byeol-pyo", "여기는 **정말** 좁다.", "여기는 정말 좁다."],
  ["sieneun", "구매 시에는 영수증을 챙긴다.", "살 때는 영수증을 챙긴다."],
  ["seonho", "단맛을 선호하는 사람", "단맛을 좋아하는 사람"],
  ["piryo", "예약이 필요합니다.", "예약해야 합니다."],
  ["hana-imnida", "서울의 오래된 빵집 중 하나입니다.", "서울의 오래된 빵집입니다."],
  ["pyeonimnida", "국물이 짠 편입니다.", "국물이 짠 것 같습니다."],
  ["pyeonimnida", "자리가 좁은 편이라 서서 마셨다.", "자리가 좁아서 서서 마셨다."],
  ["pyeonimnida", "소리가 큰 편이고 무겁다.", "소리가 크고 무겁다."],
  ["pyeonimnida", "값이 비싼 편이니 나눠 먹는다.", "값이 비싸니 나눠 먹는다."],
  ["pyeonimnida", "일찍 닫는 편인데 오늘은 열었다.", "일찍 닫는데 오늘은 열었다."],
  ["geotdo-bangbeop", "네 시 넘어서 가는 것도 방법이에요.", "네 시 넘어서 가세요."],
  ["goryeo", "이동 시간도 고려해야 합니다.", "이동 시간도 생각해야 합니다."],
  ["e-matchwo", "취향에 맞춰 고른다.", "취향대로 고른다."],
  ["yereul", "예를 들어 국수를 먹는다.", "국수를 먹는다."],
];
for (const [id, before, after] of cases) test(`${id}: ${before}`, () => assert.equal(fixed(before, id), after));

test("사람이 흔히 쓰는 안내문에는 이름표 줄을 긋지 않는다", () => {
  assert.deepEqual(scan("- 휴무일: 12월 31일(목)\n주소: 서울 마포구 연남동\n영업시간: 11:00~20:00").filter((h) => h.id === "label"), []);
});
test("겪은 말로 쓴 글에는 긋지 않는다", () => {
  const text = "어제 친구랑 갔는데 줄이 진짜 길더라고요. 그런데 회전이 빨라서 이십 분쯤 섰나. 국물이 좀 짜긴 했는데 밥 말아 먹으니까 괜찮네요. 아무튼 또 갈 것 같아요.";
  assert.deepEqual(scan(text).map((h) => h.text), []);
});
test("겹친 자리는 긴 쪽 하나만 남긴다", () => {
  const hits = scan("조용한 곳을 찾는 분께 추천합니다.");
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, "bunkke-chucheon");
});
test("굵은 글씨 안의 말에도 따로 줄을 긋는다", () => {
  const text = "**실패 없는 가방**을 샀다.";
  const hits = scan(text);
  assert.deepEqual(hits.map((h) => h.id), ["byeol-pyo", "silpae"]);
  assert.deepEqual(hits[0].parts, [[0, 2], [10, 12]]);
  assert.equal(applyFix(text, fixes(text, hits[0])[0]), "실패 없는 가방을 샀다.");
});
test("굽은 따옴표와 특수 빈칸이 있어도 자리가 어긋나지 않는다", () => {
  const text = "“대표적인\u00a0카페”";
  const [hit] = scan(text);
  assert.equal(text.slice(hit.from, hit.to), "대표적인");
});
test("표제어 이름은 겹치지 않는다", () => {
  for (const list of [WORDS, HUMAN, RUMORS]) assert.equal(new Set(list.map((w) => w.id)).size, list.length);
  assert.deepEqual(WORDS.filter((w) => !w.mean || !w.kind || !(w.fix || w.ask)).map((w) => w.id), []);
});

test("고칠 말이 새 AI 말투를 부르면 권하지 않는다", () => {
  for (const text of ["영업시간을 확인하는 것이 좋습니다.", "성분을 확인하는 게 중요해요.", "원단을 직접 만져 볼 만합니다."]) {
    for (const hit of scan(text)) {
      for (const fix of fixes(text, hit).filter((f) => f.kind === "바꾸기")) {
        const after = scan(applyFix(text, fix)).map((h) => h.id);
        assert.deepEqual(after.filter((id) => id === hit.id || id === "hwakin-haseyo"), [], `${hit.text} → ${fix.label}`);
      }
    }
  }
});
