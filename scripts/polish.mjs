// 부탁 문구 시험. 같은 메모 24편을 AI 에게 그냥 맡긴 글(plain)과 부탁 문구를 붙여 맡긴 글(asked)을 견준다.
// 글은 모두 data/polish/ 에 있다. 사전을 고칠 때마다 다시 잰다.
//
//   npm run polish

import { readdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { eojeol, lay } from "../engine/against.mjs";
import { bundle, countWords, locate, mend, scan, WORDS } from "../engine/index.mjs";
import { LANDS } from "./lib/models.mjs";

const DATA = join(dirname(dirname(fileURLToPath(import.meta.url))), "data");
const load = async (path) => JSON.parse(await readFile(join(DATA, path), "utf8"));
const [{ entries }, profile, prompt] = await Promise.all([load("stats/latest.json"), load("stats/profile.json").then(({ ids, scan }) => ({ ids, rates: scan })), readFile(join(DATA, "polish", "prompt.txt"), "utf8")]);
/** 시험한 뒤에 사전의 이름을 바꾼 표제어. 시험에 쓴 부탁 문구(prompt.txt)에는 옛 이름이 적혀 있다. */
const WAS = { useon: "-이 우선이라면" };
/** 부탁 문구에 이름을 적어 막은 표제어. 적지 않은 말까지 줄었는지 따로 본다. */
const listed = new Set(WORDS.filter((w) => prompt.includes(`- "${(WAS[w.id] ?? w.head).replace(/-(?=[가-힣ㄱ-ㅎ])/g, "~")}"`) || prompt.includes(`- ${w.head.replace(/^- /, "")} (`)).map((w) => w.id));
const places = [...LANDS.map((l) => l.id), "saram"];
const memo = Object.fromEntries([...(await readFile(join(DATA, "polish", "memo.md"), "utf8")).matchAll(/^## (\w+) — 부탁: "(.+?)"\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)].map(([, id, ask, text]) => [id, { ask, memo: text.trim() }]));

/** 첫 화면에서 처음 대 보는 물건을 물은 답과 100어절에 몇 어절이나 겹치는지 */
const { things: [thing] } = await load("stats/against.json");
const known = new Set(thing.words);
const overlap = (text) => {
  const { words, same } = lay(eojeol(text, scan(text)), (w) => known.has(w.said) || w.heads.some((id) => id in thing.said));
  return Math.round((same / words) * 100);
};
const isRed = (h) => entries[h.id].grade === "red";
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const out = { memos: Object.keys(memo).length, listed: listed.size };
// mended 는 그냥 맡긴 글을 교정지의 ‘한꺼번에 고치기’만 눌러 고친 것이다.
for (const kind of ["plain", "mended", "asked"]) {
  const from = kind === "mended" ? "plain" : kind;
  const rows = await Promise.all(readdirSync(join(DATA, "polish", from)).filter((f) => f.endsWith(".txt")).map(async (file) => {
    const raw = (await readFile(join(DATA, "polish", from, file), "utf8")).trim();
    const text = kind === "mended" ? mend(raw, isRed).text : raw;
    const hits = scan(text).filter(isRed);
    // 교정지처럼, 한 글에 여러 번 나온 굵은 글씨나 글머리표는 한 곳으로 묶어 센다.
    const red = bundle(hits);
    const words = countWords(text);
    return { id: file.replace(".txt", ""), words, red: red.length, unlisted: red.filter((h) => !listed.has(h.id)).length, per100: Number(((red.length / words) * 100).toFixed(1)), same: overlap(text), best: locate(hits, words, profile, places).best };
  }));
  const same = rows.map((r) => r.same);
  out[kind] = { per100: middle(rows.map((r) => r.per100)), same: [Math.min(...same), middle(same), Math.max(...same)], words: middle(rows.map((r) => r.words)), clean: rows.filter((r) => r.red === 0).length, red: rows.reduce((s, r) => s + r.red, 0), unlisted: rows.reduce((s, r) => s + r.unlisted, 0), located: rows.filter((r) => r.best === "claude").length, rows };
}
out.memoWords = middle(Object.values(memo).map((m) => countWords(m.memo)));
await writeFile(join(DATA, "stats", "polish.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`메모 ${out.memos}편. 그냥 맡긴 글 100어절에 ${out.plain.per100}곳(${out.plain.words}어절), 부탁 문구를 붙인 글 ${out.asked.per100}곳(${out.asked.words}어절), 한꺼번에 고친 글 ${out.mended.per100}곳(${out.plain.red} → ${out.mended.red}), 한 줄도 안 그어진 글 ${out.plain.clean} → ${out.asked.clean}편, 부탁 문구에 없는 말 ${out.plain.unlisted} → ${out.asked.unlisted}곳(모두 ${out.plain.red} → ${out.asked.red}), 클로드로 짚은 글 ${out.plain.located}편`);
