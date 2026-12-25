// 집계. 받아 둔 답 원문에서 말투 통계만 뽑아 data/stats/ 에 남긴다. 원문은 저장소에 올리지 않는다.
//
//   npm run stats              AI 쪽을 다시 센다 (새 주를 받은 뒤)
//   npm run stats -- --human   사람 글 기준도 다시 센다 (사전을 고친 뒤, 말뭉치가 있을 때만)

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { HUMAN, RUMORS, WORDS } from "../engine/lexicon.mjs";
import { RAW, readJsonGz, ROOT } from "./lib/genrank.mjs";
import { LIVE as live, TURNS, weeksOnDisk } from "./lib/corpus.mjs";
import { ENTRIES, tallyEach, tallyHuman, tallyWeek } from "./lib/tally.mjs";
import { whoThen } from "./lib/turns.mjs";

const { values } = parseArgs({ options: { human: { type: "boolean", default: false } } });
const OUT = join(ROOT, "data", "stats");
await mkdir(OUT, { recursive: true });
const save = (name, data) => writeFile(join(OUT, name), JSON.stringify(data, null, 1) + "\n");
const load = async (name) => JSON.parse(await readFile(join(OUT, name), "utf8"));
const round = (n, d = 2) => Number(n.toFixed(d));
/** 말투 거리와 섬 짚기에 쓰는 표제어. 사람 글 말뭉치에서 지워진 서식은 뺀다. */
const SPOKEN = WORDS.filter((w) => !w.form);

let humanMarks = null;

// ── 사람 글 기준 ────────────────────────────────────────────────────
if (values.human) {
  if (!existsSync(join(ROOT, "data", "corpus", "mc4-ko"))) throw new Error("사람 글 말뭉치가 없다. README 의 ‘사람 글 기준’을 보고 먼저 받는다.");
  const { total, marks } = await tallyHuman();
  humanMarks = Object.values(marks).flat();
  await save("human.json", {
    source: "mC4 한국어판(ODC-BY). 2013~2020년 한국 누리집 글",
    pieces: total.all.docs, advicePieces: total.advice.docs, words: total.all.words,
    curve: [],
    entries: Object.fromEntries(ENTRIES.map((e, i) => [e.id, {
      share: round((total.all.df[i] / total.all.docs) * 100), adviceShare: round((total.advice.df[i] / total.advice.docs) * 100),
      per10k: round((total.all.tf[i] / total.all.words) * 1e4, 3), advicePer10k: round((total.advice.tf[i] / total.advice.words) * 1e4, 3),
    }])),
    scan: Object.fromEntries(SPOKEN.map((w) => [w.id, round((total.scan.tf[ENTRIES.indexOf(w)] / total.scan.words) * 1e4, 3)])),
  });
  console.log(`사람 글 ${total.all.docs}토막`);
}
const human = await load("human.json");

// ── 주마다 세기 ─────────────────────────────────────────────────────
// 원문은 받은 컴퓨터에만 있다. 원문이 없는 지난 주는 전에 세어 둔 숫자(weeks.json)를 그대로 쓴다.
const disk = weeksOnDisk();
if (!disk.length) throw new Error("받아 둔 답이 없다. npm run collect 를 먼저 돌린다.");
const latest = disk.at(-1);
const now = await tallyWeek(latest, 6);
const base = (id) => Math.max(human.entries[id].per10k, human.entries[id].advicePer10k, 0.02);
const spoken = new Set(SPOKEN.map((w) => w.id));
/** 억양. 100어절마다 빨간 줄이 몇 군데인가. 화면의 accent() 처럼 서식은 세지 않는다. */
const density = (pairs) => pairs.map(([ids, w]) => (ids.filter((id) => spoken.has(id) && entries[id].grade === "red").length / w) * 100).sort((a, b) => a - b);
const quantiles = (pairs) => {
  const v = density(pairs);
  return [0.1, 0.5, 0.9].map((q) => round(v[Math.floor(q * (v.length - 1))], 1));
};
const entries = {};
ENTRIES.forEach((e, i) => {
  const share = {}, per10k = {}, times = {};
  let docs = 0, hits = 0;
  for (const m of live) {
    const { full, fair } = now.total[m];
    share[m] = round((full.df[i] / full.docs) * 100, 1);
    per10k[m] = round((fair.tf[i] / fair.words) * 1e4, 2);
    times[m] = round(per10k[m] / base(e.id), 1);
    docs += full.docs;
    hits += full.df[i];
  }
  const top = live.reduce((a, b) => (times[b] > times[a] ? b : a));
  entries[e.id] = { share, per10k, times, top, answers: hits, of: docs };
});
/**
 * 5배 이상이면 빨간 줄, 3배 이상이면 연필 줄, 그 아래면 긋지 않는다. 답 100편에 2편도 안 나오는 말도 긋지 않는다.
 * 사람도 열 편에 한 편꼴로 쓰는 말은 배수가 커도 연필로만 긋는다. "상황에 따라"를 썼다고 AI 말투라고 할 수는 없다.
 * 서식은 사람 글과 견줄 수 없다. 붙여 넣은 글에 그대로 찍히면 흠이므로 자주 나오면 빨간 줄이다.
 */
const COMMON = 9.5;
for (const w of WORDS) {
  const e = entries[w.id];
  const common = !w.form && Math.max(human.entries[w.id].share, human.entries[w.id].adviceShare) >= COMMON;
  const strong = Math.max(...live.map((m) => (e.share[m] >= 2 ? (w.form ? Infinity : e.times[m]) : 0)));
  e.grade = strong >= 5 && !common ? "red" : strong >= 3 ? "pencil" : "none";
}
if (humanMarks) {
  // [억양, 사람 글 1,000편 가운데 이보다 짙은 글의 수]
  const v = density(humanMarks);
  human.curve = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10, 12, 15, 20].map((at) => [at, round((v.filter((d) => d > at).length / v.length) * 1000, 1)]);
  await save("human.json", human);
}
// 그 주에 GenRank 가 던진 질문 수와 그 가운데 우리가 받아 읽은 수. 하루 한도가 있어 다 받지는 못한다.
const { runs } = (await readJsonGz(join(RAW, "index", "runs.json.gz"))).body;
const asked = runs.find((r) => r.week_start === latest && r.scope === "national")?.questions_total ?? null;
const read = (await readdir(join(RAW, "results", latest))).length;
await save("latest.json", {
  week: latest,
  questions: { asked, read },
  answers: live.reduce((s, m) => s + now.total[m].full.docs, 0),
  lands: Object.fromEntries(live.map((m) => [m, { answers: now.total[m].full.docs, words: Math.round(now.total[m].full.words / now.total[m].full.docs), per100: quantiles(now.marks[m]) }])),
  entries,
});

// ── 여러 주 ─────────────────────────────────────────────────────────
// 주끼리, 세대끼리 견주려면 질문이 같아야 한다. 늘 던져 온 질문(패널)만, 질문마다 따로 센다.
const panel = JSON.parse(await readFile(join(ROOT, "data", "panel.json"), "utf8"));
const ids = [...WORDS, ...HUMAN].map((e) => e.id);
const before = existsSync(join(OUT, "weeks.json")) ? await load("weeks.json") : { ids: [], blank: {}, weeks: {} };
const history = {};
const blank = {};
/** 그 주를 잰 GenRank.com 방법론의 판. 두 주 사이에 판이 바뀌었으면 화면에서 밝힌다. */
const method = { ...before.method };
for (const w of [...new Set([...Object.keys(before.weeks), ...disk])].sort()) {
  if (disk.includes(w)) {
    const dir = join(RAW, "results", w);
    method[w] = (await readJsonGz(join(dir, (await readdir(dir)).find((f) => f.endsWith(".json.gz"))))).methodology_version;
    // 이름 차례로 적는다. 읽힌 차례대로 적으면 숫자가 같아도 파일이 바뀐다.
    history[w] = Object.fromEntries(Object.entries(await tallyEach(w, panel)).filter(([, rows]) => Object.keys(rows).length >= 20).sort(([a], [b]) => (a < b ? -1 : 1)));
    continue;
  }
  // 원문이 없는 주는 전에 센 것을 새 사전의 차례로 옮긴다. 새로 넣은 말은 셀 수 없으므로 세지 못했다고 적어 둔다.
  const moved = before.ids.map((id) => ids.indexOf(id));
  const carry = ([fair, full, ...counts]) => [fair, full, ...counts.flatMap((k, i) => (i % 2 === 0 && moved[k] >= 0 ? [moved[k], counts[i + 1]] : []))];
  history[w] = Object.fromEntries(Object.entries(before.weeks[w]).map(([model, rows]) => [whoThen(model, w, TURNS), Object.fromEntries(Object.entries(rows).map(([q, row]) => [q, carry(row)]))]));
  const lost = ids.filter((id) => !before.ids.includes(id) || before.blank[w]?.includes(id));
  if (lost.length) blank[w] = lost;
}
// 숫자를 보인 자리에서 그 질문으로 이을 수 있게 패널의 질문도 차례대로 적는다.
const { questions: titles } = await readJsonGz(join(RAW, "index", "questions.json.gz"));
const said = new Map(titles.map((q) => [q.slug, q.text]));
const lines = (map, write) => `{${Object.entries(map).map(([k, v]) => `\n${JSON.stringify(k)}:${write(v)}`).join(",")}}`;
await writeFile(join(OUT, "weeks.json"), `{"panel":${panel.length},"asked":${JSON.stringify(panel.map((slug) => [slug, said.get(slug)]))},"ids":${JSON.stringify(ids)},"blank":${JSON.stringify(blank)},"method":${JSON.stringify(method)},"weeks":${lines(history, (models) => lines(models, JSON.stringify))}}\n`);

// ── 섬마다 1만 어절에 몇 번 (지도와 말투 맞히기에 쓴다) ────────────────────
const rates = Object.fromEntries(live.map((m) => {
  const { fair } = now.total[m];
  return [m, { words: fair.words, per10k: SPOKEN.map((w) => round((fair.tf[ENTRIES.indexOf(w)] / fair.words) * 1e4, 2)) }];
}));
rates.saram = { words: human.words, per10k: SPOKEN.map((w) => round(Math.max(human.entries[w.id].per10k, human.entries[w.id].advicePer10k), 2)) };
// 붙여 넣은 글이 어느 섬 말인지 짚을 때는 교정기가 긋는 그대로 센 빈도를 쓴다.
const scan = Object.fromEntries(live.map((m) => [m, SPOKEN.map((w) => round((now.total[m].scan.tf[ENTRIES.indexOf(w)] / now.total[m].scan.words) * 1e4, 2))]));
scan.saram = SPOKEN.map((w) => human.scan[w.id]);
await save("profile.json", { week: latest, ids: SPOKEN.map((w) => w.id), rates, scan });
const count = (g) => WORDS.filter((w) => entries[w.id].grade === g).length;
console.log(`${latest} 주까지 ${Object.keys(history).length}개 주. 빨간 줄 ${count("red")}, 연필 줄 ${count("pencil")}, 긋지 않음 ${count("none")}: ${WORDS.filter((w) => entries[w.id].grade === "none").map((w) => w.head).join(", ")}`);
