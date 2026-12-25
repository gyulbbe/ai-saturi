// 표제어마다 몇 편에 나왔는지, 1만 어절에 몇 번 나왔는지 센다. 일꾼 스레드로 나눠 돌린다.

import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { eojeol, lay } from "../../engine/against.mjs";
import { HUMAN, RUMORS, WORDS } from "../../engine/lexicon.mjs";
import { countWords } from "../../engine/normalize.mjs";
import { findAll, scan } from "../../engine/proofread.mjs";
import { LIVE, plain, readAnswers, readHuman } from "./corpus.mjs";

export const ENTRIES = [...WORDS, ...HUMAN, ...RUMORS];
const STRUCTURE = new Set(["짜임", "기호"]);

/** 사람 글에서 다섯 어절이 안 되는 줄을 뺐으므로, 배수를 견줄 때는 AI 글에서도 똑같이 뺀다. */
const longLines = (text) => text.split("\n").filter((line) => countWords(line) >= 5).join("\n");
const unbold = (text) => text.replace(/\*\*|__|`/g, "").replace(/^\s*#{1,6}\s*/gm, "");

/** 답 한 편을 세 가지로 본다. raw 는 마크다운 그대로, lined 는 별표만 뗀 것, text 는 말만 남긴 것이다. */
const whole = (doc) => ({ raw: doc.marked, lined: unbold(doc.marked), text: doc.text });
const fairly = (doc) => {
  const lined = longLines(unbold(doc.marked));
  return { raw: longLines(doc.marked), lined, text: plain(lined) };
};
const hitsOf = (entry, views) => findAll(entry, entry.markup ? views.raw : STRUCTURE.has(entry.kind) ? views.lined : views.text).length;

function tallyDoc(bucket, views, words) {
  bucket.docs++;
  bucket.words += words;
  ENTRIES.forEach((entry, i) => {
    const hits = hitsOf(entry, views);
    if (!hits) return;
    bucket.df[i]++;
    bucket.tf[i] += hits;
  });
}
/** 이 글에 그어질 자리의 표제어들. 빨간 줄만 셀지는 부르는 쪽에서 정한다. */
const idsIn = (text) => scan(text).map((hit) => hit.id);
const at = new Map(ENTRIES.map((e, i) => [e.id, i]));
/** 교정기가 보는 그대로 센다. 겹친 자리는 긴 쪽 하나만 남으므로 표제어마다 따로 센 것보다 적다. */
function tallyScan(bucket, ids, words) {
  bucket.docs++;
  bucket.words += words;
  for (const id of new Set(ids)) bucket.df[at.get(id)]++;
  for (const id of ids) bucket.tf[at.get(id)]++;
}
const empty = () => ({ docs: 0, words: 0, df: new Array(ENTRIES.length).fill(0), tf: new Array(ENTRIES.length).fill(0) });

/** 이보다 짧은 글은 어절 몇 개에 비율이 흔들려서 대 보지 않는다. */
const LEAST = 40;

async function work({ job, week, shard, part, parts, slugs, things }) {
  const out = {};
  const marks = {};
  if (job === "ai") {
    (await readAnswers(week)).forEach((doc, i) => {
      if (i % parts !== part) return;
      const own = (out[doc.model] ??= { full: empty(), fair: empty(), scan: empty() });
      tallyScan(own.scan, idsIn(doc.text), doc.words);
      tallyDoc(own.full, whole(doc), doc.words);
      const fair = fairly(doc);
      tallyDoc(own.fair, fair, countWords(fair.text));
      (marks[doc.model] ??= []).push([idsIn(fair.text), countWords(fair.text)]);
    });
  } else if (job === "each") {
    (await readAnswers(week)).filter((doc) => slugs.includes(doc.slug)).forEach((doc, i) => {
      if (i % parts !== part) return;
      const [all, fair] = [whole(doc), fairly(doc)];
      const counts = [...WORDS, ...HUMAN].flatMap((entry, k) => {
        const [seen, times] = [hitsOf(entry, all), hitsOf(entry, fair)];
        return seen || times ? [k, times] : [];
      });
      (out[doc.model] ??= {})[slugs.indexOf(doc.slug)] = [countWords(fair.text), doc.words, ...counts];
    });
  } else if (job === "against") {
    const kits = things.map(({ words, said }) => ({ words: new Set(words), said: new Set(said) }));
    const texts = shard === undefined ? (await readAnswers(week)).filter((d) => LIVE.includes(d.model)) : readHuman({ only: shard });
    let i = 0;
    for await (const { text, words, root = "" } of texts) {
      if (i++ % parts !== part || words < LEAST) continue;
      const list = eojeol(text, scan(text));
      (out.rows ??= []).push([root, ...kits.map((t) => (lay(list, (w) => t.words.has(w.said) || w.heads.some((id) => t.said.has(id))).same / list.length) * 100)]);
    }
  } else {
    let i = 0;
    for await (const piece of readHuman({ only: shard })) {
      if (i++ % parts !== part) continue;
      const views = { raw: piece.text, lined: piece.text, text: piece.text };
      tallyDoc((out.all ??= empty()), views, piece.words);
      if (piece.advice) tallyDoc((out.advice ??= empty()), views, piece.words);
      const ids = idsIn(piece.text);
      tallyScan((out.scan ??= empty()), ids, piece.words);
      (marks[piece.advice ? "advice" : "other"] ??= []).push([ids, piece.words]);
    }
  }
  return { out, marks };
}

if (!isMainThread) parentPort.postMessage(await work(workerData));

const add = (a, b) => {
  a.docs += b.docs;
  a.words += b.words;
  b.df.forEach((n, i) => (a.df[i] += n));
  b.tf.forEach((n, i) => (a.tf[i] += n));
};

async function run(jobs) {
  const results = [];
  const queue = [...jobs];
  const lanes = Math.max(2, Math.min(10, availableParallelism() - 4));
  await Promise.all(
    Array.from({ length: Math.min(lanes, jobs.length) }, async () => {
      while (queue.length) {
        const data = queue.shift();
        results.push(
          await new Promise((resolve, reject) => {
            const worker = new Worker(fileURLToPath(import.meta.url), { workerData: data });
            worker.once("message", resolve).once("error", reject);
          }),
        );
      }
    }),
  );
  return results;
}

/**
 * 고른 질문의 답을 한 편씩 따로 센다. 주끼리 견줄 때 두 주에 다 있는 질문만 고를 수 있게 한다.
 * @returns {Promise<Record<string, Record<number, number[]>>>} 모델 → 질문 자리 → [견줄 때 쓰는 어절, 글 전체 어절, 표제어 자리, 번, 표제어 자리, 번, …]
 */
export async function tallyEach(week, slugs, parts = 4) {
  const total = {};
  for (const { out } of await run(Array.from({ length: parts }, (_, part) => ({ job: "each", week, part, parts, slugs })))) for (const model in out) Object.assign((total[model] ??= {}), out[model]);
  return total;
}

export async function tallyWeek(week, parts = 4) {
  const total = {};
  const marks = {};
  for (const { out, marks: m } of await run(Array.from({ length: parts }, (_, part) => ({ job: "ai", week, part, parts })))) {
    for (const [model, views] of Object.entries(out)) {
      total[model] ??= { full: empty(), fair: empty(), scan: empty() };
      for (const k in views) add(total[model][k], views[k]);
    }
    for (const k in m) (marks[k] ??= []).push(...m[k]);
  }
  return { total, marks };
}

/**
 * 글마다 물건마다, 그 물건을 물은 답에도 나온 어절이 100개 가운데 몇인지 잰다. week 를 주면 그 주의 답을, 안 주면 사람 글을 잰다.
 * @param {{ words: string[], said: string[] }[]} things 물건마다 그 답에 나온 어절과 표제어
 * @returns {Promise<[root: string, ...shares: number[]][]>}
 */
export async function tallyAgainst(things, week, shards = 4, parts = week ? 6 : 3) {
  const jobs = (week ? [undefined] : Array.from({ length: shards }, (_, i) => i)).flatMap((shard) => Array.from({ length: parts }, (_, part) => ({ job: "against", week, shard, part, parts, things })));
  return (await run(jobs)).flatMap(({ out }) => out.rows ?? []);
}

export async function tallyHuman(shards = 4, parts = 2) {
  const total = { all: empty(), advice: empty(), scan: empty() };
  const marks = {};
  const jobs = [];
  for (let shard = 0; shard < shards; shard++) for (let part = 0; part < parts; part++) jobs.push({ job: "human", shard, part, parts });
  for (const { out, marks: m } of await run(jobs)) {
    for (const k in out) add(total[k], out[k]);
    for (const k in m) (marks[k] ??= []).push(...m[k]);
  }
  return { total, marks };
}
