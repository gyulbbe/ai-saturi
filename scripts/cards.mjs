// 조사지와 퀴즈. 같은 질문에 여섯 섬이 한 첫마디를 나란히 놓고, 한 문장만 듣고 섬을 맞히는 문제를 고른다.
// 답 전체를 옮기지 않는다. 한 번에 따오는 말은 60자를 넘기지 않는다.
//
//   npm run cards

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bundle, countWords, scan, splitSentences } from "../engine/index.mjs";
import { GRAVE, LIVE, quotableIn, readAnswers, RETIRED, secondLevel, TURNS, weeksOnDisk } from "./lib/corpus.mjs";
import { ROOT } from "./lib/genrank.mjs";
import { whoThen } from "./lib/turns.mjs";

const OUT = join(ROOT, "data", "stats");
const load = async (path) => JSON.parse(await readFile(path, "utf8"));
const [stats, profile, panel] = await Promise.all([join(OUT, "latest.json"), join(OUT, "profile.json"), join(ROOT, "data", "panel.json")].map(load));
const weeks = weeksOnDisk();
const week = weeks.at(-1);
const [quotable, second, everyone] = await Promise.all([quotableIn(week), secondLevel(), readAnswers(week)]);
const answers = everyone.filter((d) => LIVE.includes(d.model)).map((doc) => ({ doc, list: splitSentences(doc.text) }));
const hash = (s) => [...s].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381);
const clip = (s) => (s.length <= 60 ? s : s.slice(0, 58).replace(/\s+\S*$/, "") + " …");
/** 맺는 말. 되묻는 항목을 늘어놓고 끝난 답은 그 앞의 마지막 문장을 적는다. */
const ENDS = /(?:[.!?…]|[다요죠까])["'”’)]*(?:\s*[^\s가-힣A-Za-z0-9)]+)?$/;
const lastOf = (list) => clip(list.slice(2).findLast((s) => ENDS.test(s)) ?? "") || null;
/** 교정지가 화면에 세는 수와 같게, 번호와 이름표처럼 거듭 나오는 서식은 한 곳으로 친다. */
const reds = (text) => bundle(scan(text)).filter((h) => stats.entries[h.id].grade === "red").length;

// ── 조사지 ──────────────────────────────────────────────────────────
const file = join(OUT, "cards.json");
const kept = new Map(existsSync(file) ? (await load(file)).cards.map((c) => [c.slug, c]) : []);
const inPanel = new Set(panel);
/** 전에 적은 조사지에서 옛 모델의 첫마디만 추린다. 그 뒤에 모델이 바뀌었으면 그때의 답도 옛 모델의 것이다. */
const oldOf = (card) => ({ ...card?.old, ...Object.fromEntries(Object.entries(card?.now ?? {}).flatMap(([land, { first, words, red }]) => (whoThen(land, card.week, TURNS) === land ? [] : [[whoThen(land, card.week, TURNS), { week: card.week, first, words, red }]]))) });
const cards = new Map();
for (const { doc, list } of answers) {
  if (!inPanel.has(doc.slug) || !list.length) continue;
  if (!cards.has(doc.slug)) cards.set(doc.slug, { slug: doc.slug, week, text: doc.question, field: second(doc.category)?.key ?? null, now: {}, old: oldOf(kept.get(doc.slug)) });
  cards.get(doc.slug).now[doc.model] = { first: clip(list[0]), last: lastOf(list), words: doc.words, red: reds(doc.text) };
}
// 옛 모델은 마지막으로 잰 주의 첫마디만 남긴다. 원문이 없는 주는 전에 뽑아 둔 것을 그대로 쓴다.
const ancestors = new Set(RETIRED.filter((r) => ["chatgpt", "claude", "gemini"].includes(r.successor)).map((r) => r.id));
const past = await Promise.all(weeks.slice(0, -1).map((w) => readAnswers(w)));
const lastOld = new Map();
for (const doc of past.flat()) if (ancestors.has(doc.model) && cards.has(doc.slug)) lastOld.set(`${doc.slug} ${doc.model}`, doc);
for (const doc of lastOld.values()) cards.get(doc.slug).old[doc.model] = { week: doc.week, first: clip(splitSentences(doc.text)[0]), words: doc.words, red: reds(doc.text) };
const full = [...cards.values()].filter((c) => Object.keys(c.now).length >= 5);
// 이번 주에 답이 모자란 질문은 전에 적은 조사지를 그 주 날짜와 함께 남긴다. 공유된 주소가 끊기지 않게 한다.
const older = [...kept.values()].filter((c) => c.week && c.week < week && !full.some((x) => x.slug === c.slug));
const list = [...full, ...older].sort((a, b) => a.text.localeCompare(b.text, "ko"));
await writeFile(file, JSON.stringify({ week, cards: list }) + "\n");

// ── 퀴즈 ────────────────────────────────────────────────────────
// 문장 하나에 든 말만으로 어느 섬 말일 가능성이 높은지 재고, 뚜렷한 것만 문제로 낸다.
const at = new Map(profile.ids.map((id, i) => [id, i]));
const rate = (land, id) => (profile.rates[land].per10k[at.get(id)] + 0.5) / 1e4;
const spoken = new Set(["맺음말", "첫마디", "끝인사", "이음말", "꾸밈말", "단골말"]);
const pool = [];
for (const { doc, list: sentences } of answers) {
  if (GRAVE.test(doc.question)) continue;
  for (const s of new Set(sentences)) {
    if (s.length < 22 || !/[.!?]$/.test(s) || !quotable(s, doc.slug)) continue;
    const hits = scan(s).filter((h) => stats.entries[h.id].grade !== "none" && spoken.has(h.entry.kind));
    const ids = [...new Set(hits.map((h) => h.id))];
    if (ids.length < 2) continue;
    const words = countWords(s);
    const score = Object.fromEntries(LIVE.map((l) => [l, ids.reduce((t, id) => t + Math.log(rate(l, id)), 0) - ids.reduce((t, id) => t + rate(l, id) * words, 0)]));
    const top = Math.max(...Object.values(score));
    const sum = LIVE.reduce((t, l) => t + Math.exp(score[l] - top), 0);
    const sure = Math.exp(score[doc.model] - top) / sum;
    if (sure < 0.6) continue;
    const others = LIVE.filter((l) => l !== doc.model).sort((a, b) => score[a] - score[b]);
    // 정답을 가장 잘 알려 주는 말
    const tell = ids.map((id) => ({ id, lift: rate(doc.model, id) / (others.reduce((t, l) => t + rate(l, id), 0) / others.length) })).sort((a, b) => b.lift - a.lift)[0].id;
    pool.push({ land: doc.model, text: s, slug: doc.slug, question: doc.question, tell, others: others.slice(0, 3), sure, h: hash(s) });
  }
}
const quiz = [];
const used = new Set();
for (const land of LIVE) {
  const told = new Map();
  let n = 0;
  for (const { sure, h, ...q } of pool.filter((q) => q.land === land).sort((a, b) => b.sure - a.sure || a.h - b.h)) {
    // 같은 말, 같은 질문, 같은 끝맺음으로 문제를 되풀이하지 않는다.
    const tail = q.text.slice(-14);
    if ((told.get(q.tell) ?? 0) >= 3 || used.has(q.slug) || used.has(tail) || n >= 12) continue;
    told.set(q.tell, (told.get(q.tell) ?? 0) + 1);
    used.add(q.slug).add(tail);
    quiz.push(q);
    n++;
  }
}
await writeFile(join(OUT, "quiz.json"), JSON.stringify({ week, quiz }, null, 1) + "\n");
console.log(`조사지 ${list.length}장${older.length ? `(지난 주 것 ${older.length}장)` : ""}, 퀴즈 ${LIVE.map((l) => `${l} ${quiz.filter((q) => q.land === l).length}`).join(", ")}`);
