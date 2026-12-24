import assert from "node:assert/strict";
import { test } from "node:test";
import { eo, eu, josa, pastEnd, plainEnd, repairJosa, stemFromL, stemFromN, stemFromNeun, toneOf } from "../engine/hangul.mjs";

const table = (name, fn, rows) => test(name, () => { for (const [input, want] of rows) assert.equal(fn(input), want, `${input} → ${want}`); });

table("관형형 -는 에서 어간 찾기", stemFromNeun, [
  ["확인하는", "확인하"], ["고르는", "고르"], ["먹는", "먹"], ["듣는", "듣"], ["만드는", "만들"], ["곁들이는", "곁들이"], ["모으는", "모으"], ["보는", "보"], ["아는", "알"], ["사는", "사"], ["줄어드는", "줄어들"], ["챙기는", "챙기"], ["늘어나는", "늘어나"],
]);
table("관형형 -ㄹ 에서 어간 찾기", stemFromL, [
  ["살펴볼", "살펴보"], ["먹을", "먹"], ["들을", "듣"], ["지을", "짓"], ["도울", "돕"], ["만들", "만들"], ["즐길", "즐기"], ["고를", "고르"], ["갈", "가"], ["찾을", "찾"], ["확인할", "확인하"], ["배울", "배우"],
]);
table("꾸미는 -ㄴ 에서 어간 찾기", stemFromN, [["고소한", "고소하"], ["좋은", "좋"], ["가까운", "가깝"], ["큰", "크"], ["많은", "많"], ["다른", "다르"], ["긴", "길"]]);
table("-아/어", eo, [
  ["확인하", "확인해"], ["고르", "골라"], ["부르", "불러"], ["서두르", "서둘러"], ["따르", "따라"], ["들르", "들러"], ["먹", "먹어"], ["잡", "잡아"], ["듣", "들어"], ["돕", "도와"], ["줍", "주워"], ["입", "입어"], ["짓", "지어"], ["씻", "씻어"], ["낫", "나아"], ["보", "봐"], ["주", "줘"], ["마시", "마셔"], ["쓰", "써"], ["모으", "모아"], ["되", "돼"], ["쉬", "쉬어"], ["가", "가"], ["보내", "보내"], ["만들", "만들어"], ["알", "알아"], ["배우", "배워"], ["챙기", "챙겨"], ["담그", "담가"], ["있", "있어"],
]);
table("-(으)세요", (s) => eu(s, "세요"), [
  ["확인하", "확인하세요"], ["먹", "먹으세요"], ["만들", "만드세요"], ["듣", "들으세요"], ["돕", "도우세요"], ["짓", "지으세요"], ["씻", "씻으세요"], ["입", "입으세요"], ["고르", "고르세요"], ["찾", "찾으세요"],
]);
table("-(으)면", (s) => eu(s, "면"), [["만들", "만들면"], ["먹", "먹으면"], ["가", "가면"], ["듣", "들으면"], ["돕", "도우면"]]);
test("평서문 맺기", () => {
  assert.deepEqual([0, 1, 2].map((t) => plainEnd("즐기", t)), ["즐깁니다", "즐겨요", "즐긴다"]);
  assert.deepEqual([0, 1, 2].map((t) => plainEnd("먹", t)), ["먹습니다", "먹어요", "먹는다"]);
  assert.deepEqual([0, 1, 2].map((t) => plainEnd("만들", t)), ["만듭니다", "만들어요", "만든다"]);
  assert.deepEqual([0, 1, 2].map((t) => plainEnd("있", t)), ["있습니다", "있어요", "있다"]);
  assert.deepEqual([0, 1, 2].map((t) => pastEnd("정리하", t)), ["정리했습니다", "정리했어요", "정리했다"]);
  assert.deepEqual([0, 1, 2].map((t) => pastEnd("고르", t)), ["골랐습니다", "골랐어요", "골랐다"]);
  assert.equal(pastEnd("먹", 0), "먹었습니다");
  assert.equal(plainEnd("고소하", 2, true), "고소하다");
});
test("말높임과 조사", () => {
  assert.equal(toneOf("중요합니다."), 0);
  assert.equal(toneOf("좋아요!"), 1);
  assert.equal(toneOf("좋다"), 2);
  assert.equal(josa("값", "는"), "은");
  assert.equal(josa("서울", "으로"), "로");
  assert.equal(josa("길", "가"), "이");
  assert.equal(josa("4.5", "은"), "는");
  assert.equal(josa("‘또한’", "는"), "은");
  assert.equal(josa("‘그러나’", "을"), "를");
  assert.equal(josa("30", "을"), "을");
  assert.equal(josa("1", "으로"), "로");
  assert.deepEqual(repairJosa("값", "가 싸다"), ["이", 1]);
  assert.deepEqual(repairJosa("점", "는 많다"), ["은", 1]);
  assert.deepEqual(repairJosa("점", "가까이"), ["", 0]);
});
