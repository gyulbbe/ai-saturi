// 대 보기. 서로 상관없는 물건 여섯을 물은 답에 어떤 말이 나왔는지 모아 둔다. 첫 화면이 붙인 글을 여기에 대 본다.
// 어절은 겹친 것을 하나로 합쳐 가나다순으로 늘어놓는다. 어느 답의 몇 번째 말인지는 남기지 않으므로 답 원문은 되살릴 수 없다.
//
//   npm run against

import { existsSync, readdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bare } from "../engine/against.mjs";
import { findAll, splitSentences, WORDS } from "../engine/index.mjs";
import { LIVE, quotableIn, readAnswers, weeksOnDisk } from "./lib/corpus.mjs";
import { ROOT } from "./lib/genrank.mjs";
import { tallyAgainst } from "./lib/tally.mjs";

/** of 는 GenRank 의 업종, near 는 이 말이 든 글을 그 물건에 대 보지 않게 막는 말이다. 게임 후기를 게임 답에 대 보면 겹치는 것이 당연하다. */
const THINGS = [
  { key: "game", name: "모바일 게임", of: "content-gaming-mobile", near: "게임" },
  { key: "trot", name: "트로트 가수", of: "content-music-trot", near: "트로트|가수|노래" },
  { key: "golf", name: "골프장", of: "places-golf-courses", near: "골프|라운딩" },
  { key: "sofa", name: "가구", of: "products-home-furniture", near: "가구|소파|침대|책상" },
  { key: "hill", name: "산", of: "places-travel-mountains", near: "등산|산행|등반" },
  { key: "rock", name: "록 밴드", of: "content-music-rock", near: "밴드|음악" },
];
/** 하루 한도에 걸려 답을 이만큼 못 받은 물건은 앞 주의 것을 그대로 쓴다. */
const ENOUGH = 18;

const FILE = join(ROOT, "data", "stats", "against.json");
const stats = JSON.parse(await readFile(join(ROOT, "data", "stats", "latest.json"), "utf8"));
const old = existsSync(FILE) ? JSON.parse(await readFile(FILE, "utf8")) : null;
const week = weeksOnDisk().at(-1);
const answers = (await readAnswers(week)).filter((d) => LIVE.includes(d.model));
const quotable = await quotableIn(week);

// 짜임과 기호는 어절이 아니라서 뺀다.
const heads = WORDS.filter((w) => stats.entries[w.id].grade !== "none" && w.kind !== "짜임" && w.kind !== "기호");
const used = new Map();
/** 이 말을 쓴 답 가운데 짧은 문장 하나. 같은 질문만 거듭 따오지 않는다. */
function quote(entry, docs) {
  let best;
  for (const doc of docs) for (const text of splitSentences(doc.text)) {
    if (!quotable(text, doc.slug)) continue;
    const [m] = findAll(entry, text);
    if (!m) continue;
    const from = m.index + (m[0].length - m[0].trimStart().length);
    const cost = Math.abs(text.length - 26) + (used.get(doc.slug) ?? 0) * 3 + (/[.!?]$/.test(text) ? 0 : 12);
    if (!best || cost < best.cost) best = { cost, slug: doc.slug, said: [doc.model, text, from, from + m[0].trim().length, doc.slug] };
  }
  if (best) used.set(best.slug, (used.get(best.slug) ?? 0) + 1);
  return best?.said;
}

const things = THINGS.map((thing) => {
  const docs = answers.filter((d) => d.category === thing.of);
  if (docs.length < ENOUGH) return old?.things.find((t) => t.key === thing.key);
  const said = heads.flatMap((entry) => {
    const own = docs.filter((d) => findAll(entry, d.text).length);
    return own.length ? [[entry.id, [own.length, ...(quote(entry, own) ?? [])]]] : [];
  });
  const questions = [...new Map(docs.map((d) => [d.slug, d.question]))].map(([slug, text]) => ({ slug, text }));
  return { ...thing, week, answers: docs.length, questions, words: [...new Set(docs.flatMap((d) => d.text.split(/\s+/).map(bare)))].filter(Boolean).sort(), said: Object.fromEntries(said) };
}).filter(Boolean);

const middle = (list) => Math.round(list.sort((a, b) => a - b)[list.length >> 1]);
const root = (thing) => thing.of.split("-")[0];
const kits = things.map(({ words, said }) => ({ words, said: Object.keys(said) }));
const ai = await tallyAgainst(kits, week);
// 사람 글은 저장소에 없다. 말뭉치가 없는 곳에서는 전에 잰 값과 그 주를 남긴다.
const corpus = join(ROOT, "data", "corpus", "mc4-ko");
const saram = existsSync(corpus) && readdirSync(corpus).length ? await tallyAgainst(kits) : null;
// 같은 갈래(놀거리, 갈 곳, 살 것)를 물은 답은 빼고 잰다.
const others = (thing, i) => ai.filter(([own]) => own !== root(thing)).map((row) => row[i + 1]);
const people = (_, i) => saram.map((row) => row[i + 1]);
things.forEach((thing, i) => {
  thing.ai = middle(others(thing, i));
  thing.saram = saram ? middle(people(thing, i)) : old.things.find((t) => t.key === thing.key).saram;
});
const measured = saram ? { saram: middle(things.flatMap(people)), pieces: saram.length, measured: week } : { saram: old.saram, pieces: old.pieces, measured: old.measured };
await writeFile(FILE, JSON.stringify({ week, ai: middle(things.flatMap(others)), ...measured, things }) + "\n");
console.log(things.map((t) => `${t.name}(답 ${t.answers}편, 어절 ${t.words.length}가지): 딴 것을 물은 AI 답 ${t.ai}, 사람 글 ${t.saram}`).join("\n"));
