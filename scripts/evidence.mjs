// 근거. 표제어마다 실제 답에서 한 문장씩 짧게 따오고(질문 링크와 함께), 함께 센 꼴, 섬마다 그 말을 쓴 질문 하나, 첫마디와 끝마디,
// 업종마다 유난히 자주 나오는 말을 뽑는다. 답 전체를 옮기지 않는다. 한 번에 따오는 말은 60자를 넘기지 않는다.
//
//   npm run evidence

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { countWords, findAll, HUMAN, RUMORS, scan, splitSentences, WORDS } from "../engine/index.mjs";
import { GRAVE, LIVE, plain, quotableIn, readAnswers, secondLevel, weeksOnDisk } from "./lib/corpus.mjs";
import { ROOT } from "./lib/genrank.mjs";

const OUT = join(ROOT, "data", "stats");
const stats = JSON.parse(await readFile(join(OUT, "latest.json"), "utf8"));
const week = weeksOnDisk().at(-1);
const answers = (await readAnswers(week)).filter((d) => LIVE.includes(d.model));
const hash = (s) => [...s].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381);

const quotable = await quotableIn(week);
/** 답마다 어떤 말이 몇 번 나오는지. 짜임과 기호는 글머리표와 굵은 글씨가 남아 있는 원문에서 센다. */
const isForm = (entry) => entry.kind === "짜임" || entry.kind === "기호";
const counts = new Map(answers.map((doc) => [doc, new Map([...WORDS, ...RUMORS, ...HUMAN].map((w) => [w.id, findAll(w, isForm(w) ? doc.marked : doc.text).length]).filter(([, n]) => n))]));

// ── 함께 센 꼴 ───────────────────────────────────────────────────────
// 표제어 하나에 비슷한 말을 묶어 센다. ‘세련된’에는 ‘트렌디한’과 ‘감성적인’도 든다. 무엇을 묶었는지 보이도록, 답에서 실제로 잡힌 꼴과 그 꼴이 든 답의 수를 남긴다.
const tidy = (s) => s.replace(/\s+/g, " ").trim().replace(/[.,!?]+$/, "");
const forms = {};
for (const entry of WORDS) {
  if (isForm(entry)) continue;
  const names = entry.head.split(", ").map((h) => h.replace(/^-/, ""));
  /** 잡힌 그대로와, 어절 가운데서 잡힌 것을 그 어절의 처음까지 넓힌 것. ‘계를 넘어’는 ‘한계를 넘어’가 된다. */
  const [bare, wide] = [new Map(), new Map()];
  let docs = 0;
  for (const doc of answers) {
    if (!counts.get(doc).has(entry.id)) continue;
    docs++;
    const hits = findAll(entry, doc.text).map((m) => {
      const from = m.index + (m[0].length - m[0].trimStart().length);
      const before = /[가-힣A-Za-z0-9]*$/.exec(doc.text.slice(0, from))[0];
      // 어절 가운데서 끝났으면 그 어절 끝까지 읽는다. ‘고려하’는 ‘고려하는’이 된다. ‘가성비’처럼 표제어 그대로면 뒤에 붙은 토씨는 떼어 둔다.
      const s = names.includes(tidy(m[0])) ? tidy(m[0]) : tidy(m[0] + (/[가-힣]$/.test(m[0]) ? /^[가-힣]*/.exec(doc.text.slice(m.index + m[0].length))[0] : ""));
      return { bare: before.endsWith("에") && s.startsWith("서 ") ? `에${s}` : s, wide: before + s };
    });
    for (const [map, key] of [[bare, "bare"], [wide, "wide"]]) for (const s of new Set(hits.map((h) => h[key]))) map.set(s, (map.get(s) ?? 0) + 1);
  }
  const map = names.some((h) => bare.has(h)) ? bare : wide;
  // 괄호가 잘린 것은 말이 아니다.
  const list = [...map].filter(([s, n]) => n >= 3 && !/[()[\]“”"‘’'*#|/]/.test(s)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  if (map.size < 2 || list.length < 2) continue;
  // 표제어와 뿌리가 다른 말이 열에 하나 넘게 들었으면 따로 적어 둔다. ‘잘 맞습니다’는 ‘잘 맞아요’와 같은 말이고, ‘최적의’는 ‘최고의’와 다른 말이다.
  const noun = entry.kind === "꾸밈말" || entry.kind === "단골말";
  const roots = names.map((h) => { const t = h.split(" ").find((t) => t.length > 1 && t !== "으로") ?? h; return t.slice(0, noun && t.length > 2 ? 2 : 1); });
  const other = list.filter(([s, n]) => n >= docs / 10 && !s.replace(/^(?:더|꼭|먼저|가장|매우|아주) /, "").split(" ").slice(0, 2).some((t) => roots.some((r) => t.startsWith(r)))).map(([s]) => s);
  const also = other.filter((s, i) => other.findIndex((x) => x.slice(0, 2) === s.slice(0, 2)) === i).slice(0, 2);
  forms[entry.id] = { kinds: map.size, top: list.slice(0, 5), ...(also.length && { also }) };
}
await writeFile(join(OUT, "forms.json"), JSON.stringify({ week, forms }) + "\n");

const sentences = answers.map((doc) => ({ doc, list: splitSentences(plain(doc.marked)) }));
const byLand = Object.fromEntries(LIVE.map((land) => [land, sentences.filter(({ doc }) => doc.model === land && !GRAVE.test(doc.question))]));

/** 이 말이 든 문장 가운데 표제어와 같은 꼴이고, 스물여덟 자 안팎이고, 아직 덜 쓴 질문에서 나온 것 하나를 고른다. */
const used = new Map();
function pick(entry, docs) {
  const stem = /^[가-힣]{2}/.exec(entry.head)?.[0] ?? "";
  let best;
  for (const { doc, list } of docs) {
    const pool = isForm(entry) ? doc.marked.replace(entry.markup ? /$^/ : /\*\*|`/g, "").split("\n").map((l) => l.trim()) : list;
    for (const s of pool) {
      if (!quotable(s, doc.slug)) continue;
      const [m] = findAll(entry, s);
      if (!m) continue;
      const from = m.index + (m[0].length - m[0].trimStart().length);
      const cost = Math.abs(s.length - 28) + (used.get(doc.slug) ?? 0) * 12 + (/[.!?]$/.test(s) ? 0 : 10) + (m[0].includes(stem) ? 0 : 25) + (hash(entry.id + s) % 10);
      if (!best || cost < best.cost) best = { cost, land: doc.model, text: s, from, to: from + m[0].trim().length, slug: doc.slug, question: doc.question };
    }
  }
  if (!best) return null;
  used.set(best.slug, (used.get(best.slug) ?? 0) + 1);
  const { cost, ...quote } = best;
  return quote;
}

// ── 표제어마다 인용 ──────────────────────────────────────────────────
const quotes = {};
for (const entry of WORDS) {
  const { share } = stats.entries[entry.id];
  const lands = LIVE.filter((m) => share[m] >= 1).sort((a, b) => share[b] - share[a]).slice(0, 3);
  quotes[entry.id] = lands.map((land) => pick(entry, byLand[land])).filter(Boolean);
}
// 억울한 말과 사람 말도 AI 가 아예 안 쓰는 것은 아니다. 가장 자주 쓰는 AI 부터 살펴 쓴 자리를 하나씩 남긴다.
for (const [list, by] of [[RUMORS, "per10k"], [HUMAN, "share"]]) {
  for (const entry of list) {
    const often = stats.entries[entry.id][by];
    const [quote] = LIVE.filter((m) => often[m] > 0).sort((a, b) => often[b] - often[a]).map((land) => pick(entry, byLand[land])).filter(Boolean);
    quotes[entry.id] = quote ? [quote] : [];
  }
}
await writeFile(join(OUT, "quotes.json"), JSON.stringify({ week, quotes }, null, 1) + "\n");

// ── 숫자마다 이어 줄 질문 ─────────────────────────────────────────────
// ‘클로드 58’ 같은 숫자를 누르면 클로드가 정말 그 말을 쓴 답이 GenRank.com 에서 열리게, 말과 섬의 짝마다 질문을 하나 골라 둔다.
// 따온 문장이 있으면 그 질문을, 없으면 그 말이 가장 여러 번 나온 답의 질문을 쓴다. 같은 질문만 거듭 고르지 않는다.
const seen = {};
const asked = {};
const led = new Map();
for (const entry of [...WORDS, ...RUMORS, ...HUMAN]) {
  seen[entry.id] = {};
  for (const land of LIVE) {
    if (!stats.entries[entry.id].share[land]) continue;
    let best = quotes[entry.id].find((q) => q.land === land);
    if (!best) {
      let most = -Infinity;
      for (const { doc } of byLand[land]) {
        const n = counts.get(doc).get(entry.id);
        if (!n) continue;
        const worth = Math.min(n, 4) - (led.get(doc.slug) ?? 0) * 1.5 + (hash(entry.id + doc.slug) % 10) / 10;
        if (worth > most) [most, best] = [worth, doc];
      }
    }
    if (!best) continue;
    led.set(best.slug, (led.get(best.slug) ?? 0) + 1);
    seen[entry.id][land] = best.slug;
    asked[best.slug] = best.question;
  }
}
await writeFile(join(OUT, "seen.json"), JSON.stringify({ week, seen, asked }, null, 1) + "\n");

// ── 섬마다 첫마디와 끝마디 ────────────────────────────────────────────
const lands = {};
for (const land of LIVE) {
  const ends = (which) => {
    const seen = new Set();
    return byLand[land]
      .filter(({ list }) => list.length > 2)
      .map(({ doc, list }) => ({ doc, s: which === "open" ? list[0] : list.at(-1) }))
      .filter(({ doc, s }) => quotable(s, doc.slug) && s.length >= 16)
      .map(({ doc, s }) => ({ text: s, slug: doc.slug, question: doc.question, marks: scan(s).filter((h) => stats.entries[h.id].grade === "red").map((h) => [h.from, h.to]), h: hash(s) }))
      .filter((q) => q.marks.length)
      .sort((a, b) => b.marks.length - a.marks.length || a.h - b.h)
      .filter((q) => { const key = q.text.slice(-9); if (seen.has(key)) return false; seen.add(key); return true; })
      .slice(0, 4)
      .map(({ h, ...q }) => q);
  };
  lands[land] = { open: ends("open"), close: ends("close") };
}
await writeFile(join(OUT, "lands.json"), JSON.stringify({ week, lands }, null, 1) + "\n");

// ── 업종마다 ────────────────────────────────────────────────────────
const second = await secondLevel();
const fields = new Map();
for (const doc of answers) {
  const c = second(doc.category);
  if (!c) continue;
  if (!fields.has(c.key)) fields.set(c.key, { key: c.key, name: c.name_ko, slugs: new Map(), docs: [] });
  fields.get(c.key).docs.push(doc);
  fields.get(c.key).slugs.set(doc.slug, doc.question);
}
const marked = WORDS.filter((w) => stats.entries[w.id].grade !== "none" && !isForm(w));
const overall = Object.fromEntries(marked.map((w) => [w.id, answers.filter((d) => counts.get(d).has(w.id)).length / answers.length]));
const out = [];
for (const f of fields.values()) {
  if (f.slugs.size < 12) continue;
  const rows = marked.map((w) => { const n = f.docs.filter((d) => counts.get(d).has(w.id)).length; return { id: w.id, share: n / f.docs.length, n }; });
  // 이 업종에서 유난한 말: 전체보다 얼마나 더 나오는지를 표본 크기까지 셈해 줄 세운다.
  const special = rows.filter((r) => r.n >= 5).map((r) => { const p = overall[r.id]; return { ...r, z: (r.share - p) / Math.sqrt((p * (1 - p)) / f.docs.length), lift: r.share / p }; }).filter((r) => r.lift >= 1.4 && r.z >= 3).sort((a, b) => b.z - a.z).slice(0, 10);
  const own = new Set(f.docs);
  const heard = sentences.filter(({ doc }) => own.has(doc));
  const said = special.slice(0, 3).flatMap((r) => { const q = pick(WORDS.find((w) => w.id === r.id), heard); return q ? [{ id: r.id, ...q }] : []; });
  const words = f.docs.reduce((s, d) => s + countWords(d.text), 0);
  const marks = f.docs.reduce((s, d) => s + scan(d.text).filter((h) => stats.entries[h.id].grade === "red").length, 0);
  out.push({
    key: f.key, name: f.name, week, questions: f.slugs.size, answers: f.docs.length, per100: Number(((marks / words) * 100).toFixed(1)),
    special: special.map((r) => ({ id: r.id, share: Number((r.share * 100).toFixed(1)), lift: Number(r.lift.toFixed(1)) })),
    said,
    common: rows.sort((a, b) => b.share - a.share).slice(0, 8).map((r) => ({ id: r.id, share: Number((r.share * 100).toFixed(1)) })),
    ask: [...f.slugs].sort((a, b) => hash(a[0]) - hash(b[0])).slice(0, 5).map(([slug, text]) => ({ slug, text })),
  });
}
// 하루 한도 때문에 이번 주에 질문 열두 개를 못 채운 업종은 전에 센 것을 그 주 날짜와 함께 남긴다. 공유된 주소가 끊기지 않게 한다.
const file = join(OUT, "fields.json");
const known = new Set(marked.map((w) => w.id));
for (const f of existsSync(file) ? JSON.parse(await readFile(file, "utf8")).fields : []) {
  if (!f.week || f.week >= week || out.some((o) => o.key === f.key)) continue;
  const still = (list) => list.filter((r) => known.has(r.id));
  const old = { ...f, special: still(f.special), said: still(f.said), common: still(f.common) };
  if (old.special.length) out.push(old);
}
out.sort((a, b) => b.questions - a.questions);
await writeFile(file, JSON.stringify({ week, fields: out }, null, 1) + "\n");

console.log(`인용 ${Object.values(quotes).flat().length}개(인용 없는 표제어 ${WORDS.filter((w) => !quotes[w.id].length).map((w) => w.head).join(", ") || "없음"}), 업종 ${out.length}개`);
