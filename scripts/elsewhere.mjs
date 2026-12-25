// 딴 데서도 한 말. 줄이 걸리는 말마다, AI 가 서로 다른 물건을 물은 질문에 그 말을 쓴 문장을 골라 둔다.
// 교정지는 붙인 글의 빨간 줄마다 여기서 앞뒤 말까지 가장 닮은 문장을 찾아 “앵무새에도”라고 적는다.
//
//   npm run elsewhere

import { readdirSync, readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bare } from "../engine/against.mjs";
import { alike } from "../engine/elsewhere.mjs";
import { scan, splitSentences, WORDS } from "../engine/index.mjs";
import { GRAVE, LIVE, plain, quotableIn, readAnswers, weeksOnDisk } from "./lib/corpus.mjs";
import { ROOT } from "./lib/genrank.mjs";
import { NEAR, topicOf } from "./lib/topics.mjs";

/** 담아 둘 문장 수. 첫 화면을 다 연 뒤에 받는 파일이라 120KB 안팎이면 된다. */
const MOST = Number(process.argv[2] ?? 2000);

const stats = JSON.parse(await readFile(join(ROOT, "data", "stats", "latest.json"), "utf8"));
const week = weeksOnDisk().at(-1);
const answers = (await readAnswers(week)).filter((d) => LIVE.includes(d.model));
const quotable = await quotableIn(week, { asked: true });
// 짜임과 기호는 말이 아니라서 딴 물건 이름을 적을 자리가 없다.
const heads = new Set(WORDS.filter((w) => stats.entries[w.id].grade !== "none" && w.kind !== "짜임" && w.kind !== "기호").map((w) => w.id));
const hitsIn = (text) => scan(text).filter((h) => heads.has(h.id));

/** 줄 그은 말이 든 어절과, 앞뒤로 한두 어절까지 이은 묶음. 붙인 글과 어디까지 똑같은지를 이 묶음으로 가늠한다. */
function around({ id, from, to }, text) {
  const words = [...text.matchAll(/\S+/g)].map(({ 0: w, index }) => ({ said: bare(w), from: index, to: index + w.length, end: /[.,!?:;…]$/.test(w) }));
  const first = words.findIndex((w) => w.to > from);
  let last = first;
  while (words[last + 1]?.from < to) last++;
  const say = (a, b) => words.slice(a, b + 1).map((w) => w.said).join(" ");
  // 맨 앞이 줄 그은 말이 든 어절 그대로다.
  const out = [[say(first, last), 1]];
  if (first > 0 && !words[first - 1].end) out.push([`${say(first - 1, first - 1)} <${say(first, last)}`, 0.35]);
  if (first > 1 && !words[first - 1].end && !words[first - 2].end) out.push([`${say(first - 2, first - 1)} <${say(first, last)}`, 0.5]);
  if (words[last + 1] && !words[last].end) out.push([`${say(first, last)}> ${words[last + 1].said}`, 0.35]);
  return out.map(([said, weight]) => ({ key: `${id}|${said}`, weight }));
}

/** 묶음마다 그 묶음이 나온 답의 수 */
const often = new Map();
/** 따올 수 있는 문장 */
const pool = [];
const seen = new Set();
for (const doc of answers) {
  const topic = GRAVE.test(doc.question) ? null : topicOf(doc.question);
  const met = new Set();
  for (const text of splitSentences(plain(doc.marked))) {
    const hits = hitsIn(text);
    if (!hits.length) continue;
    const runs = hits.flatMap((h) => around(h, text));
    for (const { key } of runs) met.add(key);
    if (!topic || text.length < 14 || !quotable(text, doc.slug) || seen.has(text)) continue;
    seen.add(text);
    pool.push({ text, topic, land: LIVE.indexOf(doc.model), slug: doc.slug, question: doc.question, hits, runs });
  }
  for (const key of met) often.set(key, (often.get(key) ?? 0) + 1);
}

const chosen = new Set();
const have = new Map();
/** 물건마다 따온 횟수. 한 물건만 거듭 나오지 않게 한다. */
const led = new Map();
function take(line) {
  if (chosen.has(line)) return;
  chosen.add(line);
  led.set(line.topic.name, (led.get(line.topic.name) ?? 0) + 1);
  for (const { key } of line.runs) (have.get(key) ?? have.set(key, []).get(key)).push(line.topic);
}

// 먼저 AI 에게 정말 받은 글 56편에 걸리는 말의 짝부터 담는다. 사람들이 붙일 글과 가장 가까운 글이다.
// 말마다 줄 그은 어절이 글자까지 똑같은 문장을, 앞뒤 말까지 닮은 것부터 서로 다른 물건으로 셋까지 담는다.
const dirs = [join(ROOT, "data", "written"), join(ROOT, "data", "polish", "plain")];
const papers = dirs.flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith(".txt")).map((f) => readFileSync(join(dir, f), "utf8")));
for (const paper of papers) {
  const near = NEAR.map((words) => new RegExp(words).test(paper));
  for (const hit of hitsIn(paper)) {
    const [{ key }] = around(hit, paper);
    const found = pool.flatMap((line) => (near[line.topic.group] || paper.includes(line.topic.name) || !line.runs.some((run) => run.weight === 1 && run.key === key) ? [] : line.hits.filter(({ id }) => id === hit.id).map(({ from, to }) => ({
      line,
      score: alike(paper, hit.from, hit.to, line.text, from, to) - line.topic.group / 40 - (led.get(line.topic.name) ?? 0) * 0.2 - Math.abs(line.text.length - 32) * 0.02,
    })))).sort((a, b) => b.score - a.score);
    const names = new Set();
    for (const { line } of found) {
      if (names.size === 3) break;
      if (names.has(line.topic.name)) continue;
      names.add(line.topic.name);
      take(line);
    }
  }
}
const known = chosen.size;

// 나머지는 답에 잦은 꼴부터 채운다. 한 꼴에 서로 다른 물건을 셋까지 담고, 셋이 넘으면 값을 크게 낮춘다. 내 문장 하나 밑에 셋을 쌓아 보이려는 것이다.
const FADE = [1, 0.85, 0.7, 0.12, 0.04];
/** 이 꼴에 이 물건을 더 담을 값 */
const fresh = (key, topic) => {
  const had = have.get(key) ?? [];
  return had.some(({ name }) => name === topic.name) ? 0.03 : FADE[Math.min(had.length, 4)] * (had.some(({ group }) => group === topic.group) ? 0.6 : 1);
};
const value = ({ runs, text, topic }) => runs.reduce((sum, { key, weight }) => sum + (often.get(key) < (weight < 1 ? 3 : 2) ? 0 : weight * often.get(key) ** 0.4 * fresh(key, topic)), 0)
  / (0.75 + Math.abs(text.length - 28) / 45 + (/[.!?]$/.test(text) ? 0 : 0.3) + (led.get(topic.name) ?? 0) * 0.02 + topic.group * 0.01);
const queue = pool.filter((line) => !chosen.has(line)).map((line) => ({ line, worth: value(line) })).sort((a, b) => b.worth - a.worth);
while (chosen.size < MOST && queue.length) {
  // 하나를 담으면 다른 문장의 값은 내려가기만 한다. 맨 앞의 것만 다시 재어 여전히 맨 앞이면 담는다.
  const [top] = queue.splice(0, 1);
  top.worth = value(top.line);
  if (top.worth >= (queue[0]?.worth ?? 0)) take(top.line);
  else queue.splice(queue.findIndex((q) => q.worth < top.worth) >>> 0, 0, top);
}

const topics = [];
const by = {};
const lines = [...chosen].map(({ text, topic, land, slug, question, hits }, i) => {
  let t = topics.findIndex((x) => x[1] === slug);
  if (t < 0) t = topics.push([topic.name, slug, question, topic.group]) - 1;
  // 끝의 숫자는 그 어절이 글자까지 그대로 나온 답이 몇 편인지다.
  for (const hit of hits) (by[hit.id] ??= []).push([i, hit.from, hit.to, often.get(around(hit, text)[0].key)]);
  return [land, t, text];
});
await writeFile(join(ROOT, "data", "stats", "elsewhere.json"), JSON.stringify({ week, answers: answers.length, near: NEAR, topics, lines, by }) + "\n");
console.log(`따올 수 있는 문장 ${pool.length}개 가운데 ${lines.length}개(받은 글의 짝 ${known}개), 질문 ${topics.length}개, 물건 ${new Set(topics.map(([name]) => name)).size}가지. 짝이 없는 말: ${[...heads].filter((id) => !by[id]).map((id) => WORDS.find((w) => w.id === id).head).join(", ") || "없음"}`);
