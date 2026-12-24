// 고칠 말도 잰다. 빨간 줄 옆에 권하는 말(하지만, 정말, 제일)을 사람이 AI 보다 얼마나 더 쓰는지 세어 카드에 적는다.
// 권하는 말이 도리어 AI 가 더 쓰는 말이면 화면에 싣지 않고 터미널에 알린다. 그때는 사전의 fix 를 고친다.
//
//   npm run cures

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { countWords, fixes, scan } from "../engine/index.mjs";
import { LIVE, plain, readAnswers, readHuman, weeksOnDisk } from "./lib/corpus.mjs";
import { ROOT } from "./lib/genrank.mjs";

const OUT = join(ROOT, "data", "stats");
const { week, entries } = JSON.parse(await readFile(join(OUT, "latest.json"), "utf8"));
const answers = (await readAnswers(weeksOnDisk().at(-1))).filter((d) => LIVE.includes(d.model));

// 여러 자리에서 똑같이 권하는 말만 잴 수 있다. "예약하세요"처럼 자리마다 달라지는 말은 끝 모양으로 잰다.
const asked = new Map();
for (const { text } of answers.filter((_, i) => i % 5 === 0)) {
  for (const hit of scan(text).filter((h) => entries[h.id].grade !== "none")) {
    for (const fix of fixes(text, hit)) if (fix.kind === "바꾸기" && /^[가-힣]+(?: [가-힣]+)*$/.test(fix.label)) asked.set(fix.label, (asked.get(fix.label) ?? 0) + 1);
  }
}
const ENDINGS = [
  ["-야 합니다", /[가-힣]야 (?:합니다|해요|하므로|하며)(?![가-힣])/g],
  ["-면 됩니다", /[가-힣]면 (?:됩니다|돼요)(?![가-힣])/g],
  ["-세요", /[가-힣]세요(?![가-힣])/g],
  ["에 달렸습니다", /에 달렸(?:습니다|어요)(?![가-힣])/g],
  ["마다 다 다릅니다", /마다 다 (?:다르|다릅|달라)/g],
];
const probes = [
  ...[...asked].filter(([, n]) => n >= 8).map(([label, n]) => ({ label, n, re: new RegExp(`(?<![가-힣])${label}(?![가-힣])`, "g") })),
  ...ENDINGS.map(([label, re]) => ({ label, n: 0, re, ending: true })),
];

const tally = () => ({ words: 0, hits: probes.map(() => 0) });
const add = (t, text, words) => {
  t.words += words;
  probes.forEach(({ re }, i) => (t.hits[i] += text.match(re)?.length ?? 0));
};
const [ai, human, advice] = [tally(), tally(), tally()];
for (const { marked } of answers) {
  // 사람 글에서 다섯 어절이 안 되는 줄을 뺐으므로 AI 글에서도 똑같이 뺀다.
  const text = plain(marked).split("\n").filter((line) => countWords(line) >= 5).join("\n");
  add(ai, text, countWords(text));
}
for await (const piece of readHuman()) {
  add(human, piece.text, piece.words);
  if (piece.advice) add(advice, piece.text, piece.words);
}
const per10k = (t, i) => (t.hits[i] / t.words) * 1e4;
const rows = probes.map(({ label, n, ending }, i) => {
  // 사람 쪽은 글감이 비슷한 추천 글과 전체 가운데 적은 쪽을 쓴다. 사람이 더 쓴다는 말을 부풀리지 않으려는 것이다.
  const [a, h] = [per10k(ai, i), Math.min(per10k(human, i), per10k(advice, i))];
  return { label, n, ending, ai: a, saram: h, times: h / Math.max(a, 0.02) };
}).sort((a, b) => b.times - a.times);
const round = (n) => Number(n.toFixed(2));
const good = rows.filter((r) => r.times >= 1.5 && r.saram >= 0.2);
await writeFile(join(OUT, "cures.json"), JSON.stringify({ week, words: Object.fromEntries(good.map((r) => [r.label, [round(r.ai), round(r.saram)]])) }, null, 1) + "\n");
const show = (list) => list.map((r) => `${r.label} ${r.ai.toFixed(2)}→${r.saram.toFixed(2)}`).join(", ");
console.log(`사람이 더 쓰는 고칠 말 ${good.length}개: ${show(good)}`);
console.log(`비슷하게 쓰는 말: ${show(rows.filter((r) => !good.includes(r) && r.times >= 1 / 1.5))}`);
console.log(`AI 가 더 쓰는 말(고칠 말로 알맞은지 볼 것): ${show(rows.filter((r) => r.times < 1 / 1.5))}`);
