// 서로 다른 질문에 낱말만 바꾸고 나머지는 글자까지 같은 문장으로 한 답을 찾는다. 첫 화면과 AI마다의 쪽이 쓴다.
//
//   npm run blanks

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { scan } from "../engine/index.mjs";
import { best, blanks, kinds, spread, tail } from "./lib/blanks.mjs";
import { GRAVE, LIVE, quotableIn, readAnswers, weeksOnDisk } from "./lib/corpus.mjs";
import { ROOT } from "./lib/genrank.mjs";

/**
 * 첫 화면에 거는 문장. 가장 긴 낱말을 넣어도 넓은 화면과 공유 그림에서 한 줄에 들어가고, 여러 질문에 여러 낱말로 쓴 것만 건다.
 * 그 줄은 교정지가 긋는다. 바꾼 낱말을 뺀 글자의 red 만큼은 빨간 줄이 그어져야 AI 말투를 보이는 문장이다.
 */
const WALL = { letters: 39, words: 7, times: 8, kinds: 5, red: 0.7 };
/** AI마다의 쪽에 싣는 문장은 이만큼은 돌려 쓴 것이다. */
const TIMES = 5;

const stats = (name) => join(ROOT, "data", "stats", `${name}.json`);
const old = existsSync(stats("blanks")) ? JSON.parse(await readFile(stats("blanks"), "utf8")) : null;
const { entries } = JSON.parse(await readFile(stats("latest"), "utf8"));
const week = weeksOnDisk().at(-1);
const answers = await readAnswers(week);
const quotable = await quotableIn(week, { asked: true });
const asked = new Map(answers.map((d) => [d.slug, { question: d.question, root: d.root }]));

/** 보이는 줄 가운데 가장 긴 낱말을 넣은 문장 */
const full = ({ before, rows, after }) => [before, rows.map((r) => r.word).reduce((a, b) => (b.length > a.length ? b : a)), after].filter(Boolean).join(" ");
/** 바꾼 낱말을 뺀 글자 가운데 빨간 줄이 그어지는 만큼 */
function reddened(b) {
  const letters = (s) => s.replace(/[^\p{L}]/gu, "").length;
  const said = scan(full(b)).filter((hit) => entries[hit.id].grade === "red").map((hit) => hit.text).join("");
  return letters(said) / letters(b.before + b.after);
}
const row = ({ word, slug, question }) => [word, slug, question];
const key = ({ before, after, rows: [{ word }] }) => [before, tail(word), after].join("|");
const lands = {};
const walls = [];
for (const land of LIVE) {
  const own = answers.filter((d) => d.model === land);
  // 몇 번, 몇 가지 낱말로 썼는지는 답을 모두 놓고 센다. 몸과 돈이 걸린 질문이나 상표가 든 문장은 보이는 줄에서만 뺀다.
  const every = new Map(blanks(own, () => true).map((b) => [key(b), { times: b.rows.length, kinds: kinds(b.rows) }]));
  const list = blanks(own.filter((d) => !GRAVE.test(d.question)), quotable).map((b) => ({ ...every.get(key(b)), ...b, rows: spread(b.rows.map((r) => ({ ...r, ...asked.get(r.slug) }))) }));
  lands[land] = best(list.filter((b) => b.times >= TIMES), 4).map(({ before, after, times, rows }) => ({ before, after, times, rows: rows.slice(0, 5).map(row) }));
  for (const b of list) {
    const s = full(b);
    if (/[.!?]$/.test(s) && s.length <= WALL.letters && s.split(" ").length >= WALL.words && b.rows.length >= WALL.times && kinds(b.rows) >= WALL.kinds) walls.push({ land, week, of: own.length, ...b });
  }
}
walls.sort((a, b) => b.times - a.times || b.kinds - a.kinds);
const marked = (b) => reddened(b) >= WALL.red;
// 줄이 넉넉히 그어지는 문장이 없는 주에는 앞 주의 것을 그 날짜와 함께 그대로 둔다. 사전이 바뀌어 그 문장에도 줄이 모자라면 이번 주에 가장 잦은 것을 건다.
const past = old && marked({ ...old.wall, rows: old.wall.rows.map(([word]) => ({ word })) }) ? old.wall : null;
const pick = walls.find(marked) ?? (past ? null : walls[0]);
const wall = pick ? { land: pick.land, week, of: pick.of, times: pick.times, kinds: pick.kinds, before: pick.before, after: pick.after, rows: pick.rows.map(row) } : past;
if (!wall) throw new Error("첫 화면에 걸 문장이 없다.");
await writeFile(stats("blanks"), JSON.stringify({ week, wall, lands }) + "\n");
console.log(`${wall.land} ${wall.times}번(보이는 줄 ${wall.rows.length}, 낱말 ${wall.kinds}가지): ${wall.before} □ ${wall.after}`);
for (const land of LIVE) console.log(land, lands[land].map((b) => `${b.times}번 ${b.before} □ ${b.after}`.replace(/\s+/g, " ")).join(" / ") || "없음");
