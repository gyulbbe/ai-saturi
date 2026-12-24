// 부탁말 시험. 같은 메모 24편을 AI 에게 그냥 맡긴 글(plain)과 부탁말을 붙여 맡긴 글(asked)을 견준다.
// 글은 모두 data/polish/ 에 있다. 사전을 고칠 때마다 다시 잰다.
//
//   npm run polish

import { readdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { accent, countWords, locate, mend, rarity, scan, WORDS } from "../engine/index.mjs";
import { LANDS } from "./lib/models.mjs";

const DATA = join(dirname(dirname(fileURLToPath(import.meta.url))), "data");
const load = async (path) => JSON.parse(await readFile(join(DATA, path), "utf8"));
const [{ entries }, { curve }, profile, prompt] = await Promise.all([load("stats/latest.json"), load("stats/human.json"), load("stats/profile.json").then(({ ids, scan }) => ({ ids, rates: scan })), readFile(join(DATA, "polish", "prompt.txt"), "utf8")]);
/** 부탁말에 이름을 적어 막은 표제어. 적지 않은 말까지 줄었는지 따로 본다. */
const listed = new Set(WORDS.filter((w) => prompt.includes(`- "${w.head.replace(/-(?=[가-힣ㄱ-ㅎ])/g, "~")}"`) || prompt.includes(`- ${w.head.replace(/^- /, "")} (`)).map((w) => w.id));
const places = [...LANDS.map((l) => l.id), "saram"];
const memo = Object.fromEntries([...(await readFile(join(DATA, "polish", "memo.md"), "utf8")).matchAll(/^## (\w+) — 부탁: "(.+?)"\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)].map(([, id, ask, text]) => [id, { ask, memo: text.trim() }]));

const isRed = (h) => entries[h.id].grade === "red";
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const out = { memos: Object.keys(memo).length, listed: listed.size };
// mended 는 그냥 맡긴 글을 교정지의 ‘한꺼번에 고치기’만 눌러 고친 것이다.
for (const kind of ["plain", "mended", "asked"]) {
  const from = kind === "mended" ? "plain" : kind;
  const rows = await Promise.all(readdirSync(join(DATA, "polish", from)).filter((f) => f.endsWith(".txt")).map(async (file) => {
    const raw = (await readFile(join(DATA, "polish", from, file), "utf8")).trim();
    const text = kind === "mended" ? mend(raw, isRed).text : raw;
    const red = scan(text).filter(isRed);
    const { words, per100 } = accent(text, red);
    return { id: file.replace(".txt", ""), words, red: red.length, unlisted: red.filter((h) => !listed.has(h.id)).length, per100: Number(per100.toFixed(1)), rare: rarity(per100, curve), best: locate(red, words, profile, places).best };
  }));
  out[kind] = { per100: middle(rows.map((r) => r.per100)), words: middle(rows.map((r) => r.words)), clean: rows.filter((r) => r.red === 0).length, red: rows.reduce((s, r) => s + r.red, 0), unlisted: rows.reduce((s, r) => s + r.unlisted, 0), located: rows.filter((r) => r.best === "claude").length, rows };
}
out.memoWords = middle(Object.values(memo).map((m) => countWords(m.memo)));
await writeFile(join(DATA, "stats", "polish.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`메모 ${out.memos}편. 그냥 맡긴 글 100어절에 ${out.plain.per100}곳(${out.plain.words}어절), 부탁말을 붙인 글 ${out.asked.per100}곳(${out.asked.words}어절), 한꺼번에 고친 글 ${out.mended.per100}곳(${out.plain.red} → ${out.mended.red}), 한 줄도 안 그어진 글 ${out.plain.clean} → ${out.asked.clean}편, 부탁말에 없는 말 ${out.plain.unlisted} → ${out.asked.unlisted}곳(모두 ${out.plain.red} → ${out.asked.red}), 클로드로 짚은 글 ${out.plain.located}편`);
