// 낱말만 바꿔 쓴 문장. 나머지는 글자까지 같고 낱말 하나만 다른 문장을 찾는다.

import { splitSentences } from "../../engine/index.mjs";

const PAIRS = { 를: "을", 가: "이", 는: "은", 와: "과", 로: "으로" };
/** 낱말에 붙은 토씨. "앱을"과 "요금제를"은 같은 자리에 든 말이므로 받침에 따라 갈리는 꼴은 하나로 친다. */
export const tail = (word) => {
  const [josa] = word.match(/(?<=[가-힣])(?:으로|에서|까지|부터|[을를이가은는과와로에의도만])$/) ?? [""];
  return PAIRS[josa] ?? josa;
};
/** 문장 앞에 붙은 번호와 그림 글자, 끝의 쌍점은 말이 아니다. */
const bare = (s) => s.replace(/^(?:\d{1,2}[.)]\s+|[^\p{L}\p{N}“"‘'(]+)/u, "").replace(/\s*[:：]$/, "");

/**
 * @param {{ slug: string, text: string }[]} docs 한 AI 의 답
 * @param {(sentence: string, slug: string) => boolean} quotable 따와도 되는 문장인지
 * @param {{ least?: number, most?: number, times?: number }} [options] 문장의 어절 수와, 몇 번부터 셀지
 * @returns {{ before: string, after: string, rows: { word: string, slug: string }[] }[]} rows 는 질문마다 하나다
 */
export function blanks(docs, quotable, { least = 5, most = 16, times = 3 } = {}) {
  const found = new Map();
  for (const { slug, text } of docs) {
    for (const s of new Set(splitSentences(text).map(bare))) {
      const words = s.split(/\s+/);
      if (words.length < least || words.length > most || !quotable(s, slug)) continue;
      words.forEach((word, i) => {
        if (!/^[가-힣]{1,7}$/.test(word)) return;
        const [before, after] = [words.slice(0, i).join(" "), words.slice(i + 1).join(" ")];
        const key = `${before} □${tail(word)} ${after}`;
        if (!found.has(key)) found.set(key, { before, after, rows: [] });
        const { rows } = found.get(key);
        if (rows.at(-1)?.slug !== slug) rows.push({ word, slug });
      });
    }
  }
  return [...found.values()].filter(({ rows }) => rows.length >= times && kinds(rows) >= times);
}

/** 갈아 끼운 낱말이 몇 가지인지 */
export const kinds = (rows) => new Set(rows.map((r) => r.word)).size;
const score = ({ rows }) => rows.length * Math.min(8, kinds(rows));

/** 여러 번 돌려 쓴 차례로 most 개. 몇 마디만 다른 문장은 앞의 것 하나로 친다. */
export function best(list, most) {
  const out = [];
  const said = ({ before, after }) => `${before} ${after}`.trim().split(" ");
  for (const one of [...list].sort((a, b) => score(b) - score(a))) {
    const words = said(one);
    if (!out.some((o) => said(o).filter((w) => words.includes(w)).length >= words.length * 0.6)) out.push(one);
    if (out.length === most) break;
  }
  return out;
}

/** 무엇을 물었는지 드러나지 않는 낱말 */
const VAGUE = /^(?:곳|것|거|제품|상품|모델|서비스|작품|콘텐츠|브랜드|종류|방법|방식|옵션|업체|대안|선택지|후보|조합|툴|도구)[을를이가은는]?$/;
/**
 * 보이는 차례. 낱말이 앞에 나온 것과 다르고, 무엇을 물었는지 드러나고, 업종과 질문의 글감도 앞의 것과 다른 줄부터 온다.
 * 그다음은 폭이 네 글자에 가까운 낱말, 짧은 질문이 먼저다.
 */
export function spread(rows) {
  const left = [...rows];
  const out = [];
  const seen = (pick, r) => out.filter((o) => pick(o) === pick(r)).length;
  // "좋은, 추천해"처럼 여러 질문에 나오는 말은 글감이 아니다.
  const topics = ({ question }) => question.split(/\s+/).filter((w) => w.length > 1 && rows.filter((r) => r.question.includes(w)).length < 4);
  const shared = (r) => topics(r).filter((w) => out.some((o) => o.question.includes(w))).length;
  const order = (r) => [seen((x) => x.word, r), Number(VAGUE.test(r.word)), seen((x) => x.root, r), shared(r), Math.abs(r.word.length - 4), r.question.length];
  while (left.length) {
    const [[, next]] = left.map((r) => [order(r), r]).sort(([a, x], [b, y]) => a.reduce((d, n, i) => d || n - b[i], 0) || (x.slug < y.slug ? -1 : 1));
    out.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return out;
}
