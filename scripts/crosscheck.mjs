// 대조 시험. 말투가 바뀐 때를 사전 없이 다시 재어 본다.
// 지도의 거리는 사전에 실린 말만 보므로, 사전을 만들 때 본 버릇에 치우쳤을 수 있다.
// 그래서 사람 글에서 가장 흔한 어절 끝 두 글자 1,000가지(-에서, -하고, -니다 …)의 빈도로 같은 것을 다시 잰다.
//
//   npm run crosscheck

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { plain, readAnswers, readHuman, weeksOnDisk } from "./lib/corpus.mjs";
import { distance, shared } from "./lib/drift.mjs";
import { ROOT } from "./lib/genrank.mjs";

const TAKE = 1000;
const load = async (...path) => JSON.parse(await readFile(join(ROOT, "data", ...path), "utf8"));
if (!existsSync(join(ROOT, "data", "corpus", "mc4-ko"))) throw new Error("사람 글 말뭉치가 없다. README 의 ‘사람 글 기준’을 보고 먼저 받는다.");
const [{ week, steps }, panel] = [await load("stats", "moves.json"), new Set(await load("panel.json"))];

const count = (bag, text) => {
  for (const word of text.split(/\s+/)) {
    const hangul = word.replace(/[^가-힣]/g, "");
    if (hangul.length < 3) continue;
    const end = hangul.slice(-2);
    bag.words++;
    bag.ends.set(end, (bag.ends.get(end) ?? 0) + 1);
  }
  return bag;
};
const empty = () => ({ words: 0, ends: new Map() });
const human = empty();
for await (const piece of readHuman()) count(human, piece.text);
const keys = [...human.ends].sort((a, b) => b[1] - a[1]).slice(0, TAKE).map(([end]) => end);

const bags = {};
for (const week of weeksOnDisk()) {
  for (const doc of await readAnswers(week)) if (panel.has(doc.slug)) (bags[`${week} ${doc.model}`] ??= {})[doc.slug] = count(empty(), plain(doc.marked));
}
/** 두 주에 다 답이 있는 질문만 모은 빈도 */
const rate = (own, same) => {
  const all = [...same].map((slug) => own[slug]);
  const words = all.reduce((s, bag) => s + bag.words, 0);
  return { words, per10k: keys.map((k) => (all.reduce((s, { ends }) => s + (ends.get(k) ?? 0), 0) / words) * 1e4) };
};
const rows = Object.entries(steps).flatMap(([land, list]) => list.flatMap((s) => {
  const [was, now] = [bags[`${s.from} ${s.was}`], bags[`${s.to} ${s.now}`]];
  if (!was || !now) return [];
  const same = shared(was, now);
  return [{ land, from: s.from, to: s.to, same: s.was === s.now, ri: s.ri, ends: Math.round(distance(rate(was, same), rate(now, same)) * 100) }];
}));
rows.sort((a, b) => b.ends - a.ends);
await writeFile(join(ROOT, "data", "stats", "crosscheck.json"), JSON.stringify({ week, take: TAKE, rows }, null, 1) + "\n");
for (const r of rows) console.log(`${r.same ? "이름 그대로" : "모델 바뀜  "} ${r.land.padEnd(12)} ${r.from} → ${r.to}  사전 ${String(r.ri).padStart(4)}리  어절 끝 ${String(r.ends).padStart(4)}`);
