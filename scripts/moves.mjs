// 말투가 바뀐 때. 이름은 그대로인데 잰 주와 주 사이에 말투가 크게 옮겨 간 AI 를 찾는다.
// 부쩍 는 말과 줄어든 말, 답 길이, 그때까지 가장 닮았던 이웃과 벌어진 거리, 같은 질문에 한 답의 앞뒤를 남긴다.
// 답 전체를 옮기지 않는다. 한 번에 따오는 말은 60자를 넘기지 않는다.
//
//   npm run moves

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { findAll, HUMAN, splitSentences, WORDS } from "../engine/index.mjs";
import { LANDS, plain, quotableIn, readAnswers, RETIRED, weeksOnDisk } from "./lib/corpus.mjs";
import { distance, JUMP, rateOf, shared, stepsOf, sumOf } from "./lib/drift.mjs";
import { ROOT } from "./lib/genrank.mjs";

const OUT = join(ROOT, "data", "stats");
const load = async (path) => JSON.parse(await readFile(path, "utf8"));
const [history, panel] = await Promise.all([join(OUT, "weeks.json"), join(ROOT, "data", "panel.json")].map(load));
const file = join(OUT, "moves.json");
const kept = existsSync(file) ? (await load(file)).turns : [];
const weeks = Object.keys(history.weeks);
/** 말투 거리는 지도와 같은 자로 잰다. 서식은 빼고 말만 본다. */
const spoken = WORDS.filter((w) => !w.form).map((w) => w.id);
const ri = (d) => (d === null ? null : Math.round(d * 100));
const round = (n) => Number(n.toFixed(1));
const entry = Object.fromEntries([...WORDS, ...HUMAN].map((w) => [w.id, w]));

/** 이름을 이어받은 옛 모델까지 한 줄로 놓는다. 검색 결과에 붙는 답은 제품 이름이 같은 주만 견준다. */
const chain = (land) => [...(["chatgpt", "claude", "gemini"].includes(land) ? RETIRED.filter((r) => r.successor === land).map((r) => r.id) : []), land];
const steps = Object.fromEntries(LANDS.map(({ id }) => [id, stepsOf(history, chain(id), spoken)]));

/** 바뀌기 전과 뒤에 가장 크게 달라진 말. 표본의 흔들림으로 볼 수 없는 것만(표준편차의 네 배) 고른다. */
function changed(before, after, same) {
  const [a, b] = [before, after].map((list) => sumOf(list, history.ids.length, same));
  const rows = history.ids.map((id, i) => {
    const [x, y] = [a, b].map((s) => (s.tf[i] / s.words) * 1e4);
    // 답이 반으로 짧아지면 한 편에 쓴 수가 그대로여도 1만 어절에 나온 수는 두 배가 된다. 한 편으로 세어도 같은 쪽으로 움직인 말만 남긴다.
    const [p, q] = [a, b].map((s) => s.tf[i] / s.answers);
    return { id, before: round(x), after: round(y), z: (2 * (Math.sqrt(y) - Math.sqrt(x))) / Math.sqrt(1e4 / a.words + 1e4 / b.words), too: y > x ? q > 1.3 * p : p > 1.3 * q };
  }).filter((r) => r.too && Math.abs(r.z) >= 4 && Math.max(r.before, r.after) >= 2 * Math.min(r.before, r.after));
  const strip = ({ z, too, ...r }) => r;
  return {
    up: rows.filter((r) => r.z > 0).sort((p, q) => q.z - p.z).slice(0, 8).map(strip),
    down: rows.filter((r) => r.z < 0).sort((p, q) => p.z - q.z).slice(0, 8).map(strip),
  };
}

/** 따온 한 문장만 보고 따라 하면 탈이 날 수 있는 글감은 본보기로 쓰지 않는다. */
const RISKY = /암호화폐|코인|투자|주식|대출|보험|증권|카드|약|영양제|병원|치료|수술|다이어트/;

/** 같은 질문에 바뀌기 전과 뒤에 한 말. 줄어든 말이 든 문장과 는 말이 든 문장 가운데 하는 이야기가 가장 겹치는 둘을 짝짓는다. */
async function pairs(land, from, to, { up, down }) {
  const inPanel = new Set(panel);
  const quotes = (list) => list.map((r) => entry[r.id]).filter((e) => e.kind !== "짜임" && !e.form);
  const collect = async (week, list, others) => {
    const quotable = await quotableIn(week);
    const found = new Map();
    for (const doc of await readAnswers(week)) {
      if (doc.model !== land || !inPanel.has(doc.slug) || RISKY.test(doc.question)) continue;
      const lines = splitSentences(plain(doc.marked)).flatMap((text) => {
        if (text.length < 18 || !/[.!?]$/.test(text) || !quotable(text, doc.slug)) return [];
        // 괄호가 잘린 토막은 문장이 아니다.
        if (text.split("(").length !== text.split(")").length) return [];
        // 앞에 붙은 이름표가 상표나 사람 이름일 수 있다. 표제어인 이름표(‘특징:’)만 남긴다.
        const label = text.match(/^[^:]{1,20}:/)?.[0];
        if (label && !list.some((e) => findAll(e, label).length)) return [];
        // 반대쪽 말이 함께 든 문장은 바뀐 것을 보여 주지 못한다.
        if (others.some((e) => findAll(e, text).length)) return [];
        const hits = list.flatMap((e, rank) => findAll(e, text).map((m) => ({ id: e.id, rank, from: m.index + (m[0].length - m[0].trimStart().length), to: m.index + m[0].trimEnd().length }))).sort((p, q) => p.from - q.from);
        const ids = [...new Set(hits.map((h) => h.id))];
        const stems = new Set((text.match(/[가-힣]{2,}/g) ?? []).map((w) => w.slice(0, 2)));
        return hits.length ? [{ text, ids, stems, marks: hits.map((h) => [h.from, h.to]), score: ids.length * 3 - Math.abs(text.length - 36) / 8 }] : [];
      });
      if (lines.length) found.set(doc.slug, { question: doc.question, lines });
    }
    return found;
  };
  const [gone, come] = [down, up].map(quotes);
  const [was, now] = [await collect(from, gone, come), await collect(to, come, gone)];
  const rows = [...now].flatMap(([slug, { question, lines }]) => (was.get(slug)?.lines ?? []).flatMap((b) => lines.map((a) => ({ slug, question, b, a, score: a.score + b.score + 4 * [...a.stems].filter((w) => b.stems.has(w)).length }))));
  rows.sort((p, q) => q.score - p.score || (p.slug < q.slug ? -1 : 1));
  const out = [];
  const seen = new Set();
  for (const { slug, question, a, b } of rows) {
    const fresh = [...a.ids, ...b.ids].filter((id) => !seen.has(id));
    // 질문마다 한 짝, 짝마다 새로 보이는 말이 하나는 있어야 한다.
    if (out.some((p) => p.slug === slug) || !fresh.length) continue;
    [...a.ids, ...b.ids].forEach((id) => seen.add(id));
    out.push({ slug, question, before: { text: b.text, marks: b.marks }, after: { text: a.text, marks: a.marks } });
    if (out.length === 3) break;
  }
  return out;
}

const disk = new Set(weeksOnDisk());
const turns = [];
for (const { id: land } of LANDS) {
  const own = steps[land].filter((s) => s.was === s.now && s.now === land);
  const jumps = own.flatMap((s, i) => (s.moved >= JUMP ? [i] : []));
  for (const [k, i] of jumps.entries()) {
    const { from, to, moved } = own[i];
    const start = k ? own[jumps[k - 1]].to : own[0].from;
    const end = k + 1 < jumps.length ? own[jumps[k + 1]].from : own.at(-1).to;
    const span = (a, b) => weeks.filter((w) => w >= a && w <= b && history.weeks[w][land]).map((w) => history.weeks[w][land]);
    // 앞뒤 어느 주를 모으든 바뀌기 직전 주와 바뀐 주에 다 답이 있는 질문만 센다.
    const same = shared(history.weeks[from][land], history.weeks[to][land]);
    const [before, after] = [span(start, from), span(to, end)];
    // 말의 빈도는 바뀌기 전과 뒤의 모든 주를 모아 세고, 답 길이는 바뀐 두 주만으로 잰다.
    const length = [from, to].map((w) => sumOf([history.weeks[w][land]], history.ids.length, same)).map((s) => Math.round(s.length / s.answers));
    // 바뀌기 직전 주에 가장 가까웠던 이웃과, 바뀐 뒤 그 이웃까지의 거리
    const to_ = (week, other) => {
      const [own, near] = [history.weeks[week][land], history.weeks[week][other]];
      const both = shared(own, near);
      return distance(rateOf([own], history, spoken, both), rateOf([near], history, spoken, both));
    };
    const others = Object.keys(history.weeks[from]).filter((m) => m !== land && history.weeks[to][m]);
    const near = others.reduce((a, b) => (to_(from, b) < to_(from, a) ? b : a));
    const words = changed(before, after, same);
    const old = kept.find((t) => t.land === land && t.to === to);
    turns.push({ land, from, to, method: [from, to].map((w) => history.method?.[w] ?? null), asked: same.size, ri: ri(moved), length, near: { id: near, before: ri(to_(from, near)), after: ri(to_(to, near)) }, ...words, pairs: disk.has(from) && disk.has(to) ? await pairs(land, from, to, words) : old?.pairs ?? [] });
  }
}
turns.sort((a, b) => (a.to < b.to ? 1 : a.to > b.to ? -1 : b.ri - a.ri));
await writeFile(file, JSON.stringify({ week: weeks.at(-1), steps: Object.fromEntries(Object.entries(steps).map(([l, s]) => [l, s.map(({ moved, ...x }) => ({ ...x, ri: ri(moved) }))])), turns }, null, 1) + "\n");
for (const t of turns) console.log(`${t.land} ${t.from} → ${t.to} 같은 질문 ${t.asked}개, ${t.ri}리, 답 길이 ${t.length.join(" → ")}, 이웃 ${t.near.id} ${t.near.before} → ${t.near.after}\n  는 말 ${t.up.map((r) => `${entry[r.id].head} ${r.before}→${r.after}`).join(", ")}\n  준 말 ${t.down.map((r) => `${entry[r.id].head} ${r.before}→${r.after}`).join(", ")}\n  ${t.pairs.map((p) => `${p.question}\n    전: ${p.before.text}\n    뒤: ${p.after.text}`).join("\n  ")}`);
