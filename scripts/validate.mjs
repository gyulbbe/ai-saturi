// 보류 시험. 질문을 다섯 묶음으로 나눠 네 묶음으로 익히고 남은 한 묶음으로 맞혀 본다.
// 같은 질문의 답이 양쪽에 섞이지 않으므로 글감이 아니라 말투로 맞혀야 한다.
//   npm run validate -- --week 2026-12-20

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { WORDS } from "../engine/lexicon.mjs";
import { countWords } from "../engine/normalize.mjs";
import { scan } from "../engine/proofread.mjs";
import { LIVE, readAnswers, readHuman } from "./lib/corpus.mjs";

const SIZES = [40, 80, 160];
const index = new Map(WORDS.map((w, i) => [w.id, i]));
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const head = (text, size) => {
  const re = /\S+/g;
  for (let n = 0, m; (m = re.exec(text)); ) if (/[\p{L}\p{N}]/u.test(m[0]) && ++n === size) return text.slice(0, re.lastIndex);
  return null;
};
/** 앞머리만 보면 첫마디에 유리하므로 가운데서 잘라 낸다. */
const middle = (text, size) => {
  const total = countWords(text);
  if (total < size) return null;
  const skip = Math.floor((total - size) / 2);
  const start = skip ? head(text, skip)?.length ?? 0 : 0;
  return head(text.slice(start), size);
};
const vector = (text) => {
  const v = {};
  for (const hit of scan(text)) v[index.get(hit.id)] = (v[index.get(hit.id)] ?? 0) + 1;
  return { v, words: countWords(text) };
};

if (!isMainThread) {
  const { job, week, part, parts, shard } = workerData;
  const rows = [];
  if (job === "ai") {
    (await readAnswers(week)).forEach((doc, i) => {
      if (i % parts !== part || !LIVE.includes(doc.model)) return;
      rows.push({ who: doc.model, fold: hash(doc.slug) % 5, full: vector(doc.text), cuts: SIZES.map((s) => { const t = middle(doc.text, s); return t && vector(t); }) });
    });
  } else {
    let i = 0;
    for await (const piece of readHuman({ only: shard })) {
      if (i++ % 4) continue;
      rows.push({ who: "saram", advice: piece.advice, fold: hash(piece.host) % 5, full: vector(piece.text), cuts: SIZES.map((s) => { const t = middle(piece.text, s); return t && vector(t); }) });
    }
  }
  parentPort.postMessage(rows);
} else {
  const { values } = parseArgs({ options: { week: { type: "string", default: "2026-12-20" } } });
  const jobs = [...Array.from({ length: 6 }, (_, part) => ({ job: "ai", week: values.week, part, parts: 6 })), ...[0, 1, 2, 3].map((shard) => ({ job: "human", shard }))];
  const rows = (await Promise.all(jobs.map((data) => new Promise((ok, no) => new Worker(fileURLToPath(import.meta.url), { workerData: data }).once("message", ok).once("error", no))))).flat();
  const LANDS = [...LIVE, "saram"];

  const train = (fold) => {
    const model = Object.fromEntries(LANDS.map((l) => [l, { n: new Float64Array(WORDS.length), w: 0 }]));
    for (const r of rows) {
      if (r.fold === fold) continue;
      model[r.who].w += r.full.words;
      for (const i in r.full.v) model[r.who].n[i] += r.full.v[i];
    }
    const pooled = new Float64Array(WORDS.length);
    for (const l of LANDS) for (let i = 0; i < WORDS.length; i++) pooled[i] += model[l].n[i] / model[l].w / LANDS.length;
    return Object.fromEntries(LANDS.map((l) => [l, Float64Array.from(model[l].n, (n, i) => (n + pooled[i] * 2000 + 0.02) / (model[l].w + 2000))]));
  };
  /** 푸아송 로그 가능도. 한 글에서 같은 말이 되풀이되는 것은 세 번까지만 센다. */
  const score = (rate, { v, words }) => {
    let s = 0;
    for (let i = 0; i < WORDS.length; i++) s += Math.min(v[i] ?? 0, 3) * Math.log(rate[i]) - rate[i] * words;
    return s;
  };
  const models = [0, 1, 2, 3, 4].map(train);
  const result = { week: values.week, sizes: {} };
  const report = (label, pick, size) => {
    const seen = Object.fromEntries(LANDS.map((l) => [l, Object.fromEntries(LANDS.map((k) => [k, 0]))]));
    for (const r of rows) {
      const sample = pick(r);
      if (!sample) continue;
      const rates = models[r.fold];
      let best;
      let top = -Infinity;
      for (const l of LANDS) { const s = score(rates[l], sample); if (s > top) [top, best] = [s, l]; }
      seen[r.who][best]++;
    }
    const n = (l) => Object.values(seen[l]).reduce((a, b) => a + b, 0);
    const ai = LIVE.reduce((s, l) => s + seen[l][l], 0) / LIVE.reduce((s, l) => s + n(l), 0);
    console.log(`\n[${label}] AI 여섯 가운데 맞힌 비율 ${(ai * 100).toFixed(1)}%  사람 글을 AI 말로 잘못 짚은 비율 ${((1 - seen.saram.saram / n("saram")) * 100).toFixed(2)}%  AI 글을 사람 말로 놓친 비율 ${(LIVE.reduce((s, l) => s + seen[l].saram, 0) / LIVE.reduce((s, l) => s + n(l), 0) * 100).toFixed(2)}%`);
    const miss = LIVE.reduce((s, l) => s + seen[l].saram, 0) / LIVE.reduce((s, l) => s + n(l), 0);
    const pct = (x) => Number((x * 100).toFixed(1));
    result.sizes[size] = { right: pct(ai), falseAlarm: pct(1 - seen.saram.saram / n("saram")), miss: pct(miss), answers: LIVE.reduce((s, l) => s + n(l), 0), human: n("saram"), lands: Object.fromEntries(LIVE.map((l) => [l, pct(seen[l][l] / n(l))])) };
    for (const l of LANDS) console.log(l.padEnd(12), LANDS.map((k) => ((seen[l][k] / n(l)) * 100).toFixed(1).padStart(7)).join(""), `  n=${n(l)}`);
  };
  report("글 전체", (r) => r.full, "all");
  SIZES.forEach((s, i) => report(`가운데 ${s}어절만`, (r) => r.cuts[i], s));
  await writeFile(fileURLToPath(new URL("../data/stats/validate.json", import.meta.url)), JSON.stringify(result, null, 1) + "\n");
}
