// 표제어 후보를 캔다. AI 답에는 자주 나오는데 사람 글에는 드문 말을 찾아 큰 차례로 늘어놓는다.
//
//   npm run mine -- --week 2026-12-20 --top 80
//
// 한 어절부터 네 어절까지의 이어진 말과, 문장 끝 어절의 꼬리(맺음말)를 후보로 본다.
// 상표나 물건 이름은 한 분야에만 몰려 나오므로, 여러 분야에 고루 나온 말만 남긴다.

import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { splitSentences } from "../engine/normalize.mjs";
import { LIVE, readAnswers, readHuman } from "./lib/corpus.mjs";

const { values } = parseArgs({
  options: { week: { type: "string", default: "2026-12-20" }, top: { type: "string", default: "80" }, out: { type: "string" }, shards: { type: "string", default: "4" } },
});

const strip = (w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "").replace(/\d+/g, "0");

/** 글 한 편에 나온 후보를 한 번씩만 모은다. */
export function features(text) {
  const found = new Set();
  for (const sentence of splitSentences(text)) {
    const words = sentence.split(/\s+/).map(strip).filter(Boolean);
    for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= words.length; i++) found.add(words.slice(i, i + n).join(" "));
    const last = words.at(-1);
    if (last && /[가-힣]$/.test(last) && /[.!?]["')]*$/.test(sentence)) {
      for (let k = 2; k <= Math.min(6, last.length - 1); k++) found.add("~" + last.slice(-k));
    }
  }
  return found;
}

const answers = await readAnswers(values.week);
const total = Object.fromEntries(LIVE.map((m) => [m, 0]));
const seen = new Map();
for (const doc of answers) {
  if (!(doc.model in total)) continue;
  total[doc.model]++;
  for (const f of features(doc.text)) {
    let row = seen.get(f);
    if (!row) seen.set(f, (row = { count: Object.fromEntries(LIVE.map((m) => [m, 0])), roots: new Set() }));
    row.count[doc.model]++;
    row.roots.add(doc.root);
  }
}
for (const [f, row] of seen) if (row.roots.size < 6 || LIVE.every((m) => row.count[m] < total[m] * 0.02)) seen.delete(f);

const human = { all: 0, advice: 0, hits: new Map() };
for await (const piece of readHuman({ shards: Number(values.shards) })) {
  human.all++;
  if (piece.advice) human.advice++;
  for (const f of features(piece.text)) {
    if (!seen.has(f)) continue;
    const h = human.hits.get(f) ?? { all: 0, advice: 0 };
    h.all++;
    if (piece.advice) h.advice++;
    human.hits.set(f, h);
  }
}

const rows = [...seen].map(([f, { count, roots }]) => {
  const h = human.hits.get(f) ?? { all: 0, advice: 0 };
  // 두 기준 가운데 사람에게 유리한(더 높은) 쪽을 쓴다.
  const rate = Math.max((h.all + 0.5) / (human.all + 1), (h.advice + 0.5) / (human.advice + 1));
  return { f, roots: roots.size, ai: Object.fromEntries(LIVE.map((m) => [m, count[m] / total[m]])), human: rate, humanAll: h.all, humanAdvice: h.advice };
});
if (values.out) await writeFile(values.out, JSON.stringify({ total, human: { all: human.all, advice: human.advice }, rows }));
console.log("AI", total, "사람", human.all, "그중 추천·비교 글", human.advice, "후보", rows.length);
for (const m of LIVE) {
  console.log(`\n## ${m}`);
  const best = rows
    .filter((r) => r.ai[m] >= 0.03)
    .map((r) => ({ ...r, z: (r.ai[m] - r.human) / Math.sqrt((r.ai[m] * (1 - r.ai[m])) / total[m] + (r.human * (1 - r.human)) / human.advice), x: r.ai[m] / r.human }))
    .filter((r) => r.x >= 4)
    .sort((a, b) => b.z - a.z)
    .slice(0, Number(values.top));
  console.log(best.map((r) => `${r.f} ${(r.ai[m] * 100).toFixed(0)}%/${(r.human * 100).toFixed(1)}%`).join(" | "));
}
