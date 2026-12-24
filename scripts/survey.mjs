// 사전을 다듬을 때 쓰는 표. 표제어마다 AI 여섯과 사람 글의 수치를 나란히 찍는다.
//   npm run survey -- --week 2026-12-20

import { parseArgs } from "node:util";
import { HUMAN, RUMORS, WORDS } from "../engine/lexicon.mjs";
import { LIVE } from "./lib/corpus.mjs";
import { ENTRIES, tallyHuman, tallyWeek } from "./lib/tally.mjs";

const { values } = parseArgs({ options: { week: { type: "string", default: "2026-12-20" } } });
const [ai, human] = await Promise.all([tallyWeek(values.week), tallyHuman()]);

const per10k = (b, i) => (b.tf[i] / b.words) * 1e4;
const share = (b, i) => (b.df[i] / b.docs) * 100;
console.log("AI", LIVE.map((m) => `${m} ${ai.total[m].full.docs}`).join(", "), "| 사람", human.total.all.docs, "추천·비교", human.total.advice.docs);
console.log("표제어".padEnd(20), LIVE.map((m) => m.slice(0, 8).padStart(9)).join(""), "  사람%  추천%   배수(가장 큰 AI)");
for (const [name, list] of [["AI 말", WORDS], ["사람 말", HUMAN], ["소문", RUMORS]]) {
  console.log(`\n[${name}]`);
  for (const entry of list) {
    const i = ENTRIES.indexOf(entry);
    const base = Math.max(per10k(human.total.all, i), per10k(human.total.advice, i), 0.02);
    const times = LIVE.map((m) => per10k(ai.total[m].fair, i) / base);
    const best = Math.max(...times);
    console.log(entry.head.slice(0, 18).padEnd(20), LIVE.map((m) => share(ai.total[m].full, i).toFixed(1).padStart(9)).join(""), share(human.total.all, i).toFixed(2).padStart(7), share(human.total.advice, i).toFixed(2).padStart(6), `  ×${best.toFixed(1)} ${LIVE[times.indexOf(best)]}  (가장 적은 AI ×${Math.min(...times).toFixed(2)})`);
  }
}
const quant = (pairs, q) => { const v = pairs.map(([n, w]) => (n / w) * 100).sort((a, b) => a - b); return v[Math.floor(q * (v.length - 1))].toFixed(1); };
console.log("\n100어절마다 걸린 자리 (10% / 가운데 / 90% / 99%)");
for (const m of LIVE) console.log(m.padEnd(12), [0.1, 0.5, 0.9, 0.99].map((q) => quant(ai.marks[m], q)).join("  "));
for (const k of ["other", "advice"]) console.log(("사람 " + k).padEnd(12), [0.1, 0.5, 0.9, 0.99].map((q) => quant(human.marks[k], q)).join("  "));
