#!/usr/bin/env node
// 터미널에서 긋는 빨간 펜. 누리집과 같은 사전과 엔진을 쓰고, 글을 어디로도 보내지 않는다.

import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { accent, applyFix, fixes, josa, locate, rarity, scan } from "../engine/index.mjs";
import { LANDS } from "../scripts/lib/models.mjs";

const HELP = `AI 사투리: 글에 밴 AI 말투에 빨간 줄을 긋는다.

  ai-saturi 글.md              줄 그은 자리와 고칠 말을 보인다
  ai-saturi --fix 글.md        바로 고칠 수 있는 말만 고쳐 내보낸다
  ai-saturi --json 글.md       결과를 JSON 으로 내보낸다
  ai-saturi --max 3 글.md      100어절에 빨간 줄이 3곳을 넘으면 1로 끝난다 (CI 에서 쓸 때)
  ai-saturi < 글.txt           파일 이름을 주지 않으면 표준 입력을 읽는다

사전 https://gyulbbe.github.io/ai-saturi/word/`;

let args;
try {
  args = parseArgs({ allowPositionals: true, options: { fix: { type: "boolean" }, json: { type: "boolean" }, max: { type: "string" }, help: { type: "boolean", short: "h" } } });
} catch (error) {
  console.error(error.message);
  process.exit(2);
}
const { values, positionals } = args;
if (values.help || (!positionals.length && process.stdin.isTTY)) {
  console.log(HELP);
  process.exit(0);
}
const missing = positionals.filter((p) => !existsSync(p));
if (missing.length) {
  console.error(`파일이 없다: ${missing.join(", ")}`);
  process.exit(2);
}

const desk = JSON.parse(readFileSync(new URL("../data/stats/desk.json", import.meta.url), "utf8"));
const IDS = [...LANDS.map((l) => l.id), "saram"];
const nameOf = (id) => LANDS.find((l) => l.id === id)?.name ?? "사람";
const color = process.stdout.isTTY && !process.env.NO_COLOR;
const ink = (code) => (s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const [red, dim, bold] = [ink("31"), ink("2"), ink("1")];
const per = (n) => (n >= 10 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, ""));

/** 코드 블록과 머리말은 말투가 아니므로 같은 길이의 빈칸으로 덮어 자리를 지킨다. */
const blank = (s) => s.replace(/[^\n]/g, " ");
const prose = (text) => text.replace(/^---\n[\s\S]*?\n---(?=\n)/, blank).replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, blank).replace(/`[^`\n]+`/g, blank);

/** 마크다운 파일의 제목과 글머리표는 문서에 필요한 짜임이라 긋지 않는다. */
const isFrame = (name, h) => /\.(?:md|mdx|markdown)$/i.test(name) && (h.entry.kind === "짜임" || h.id === "saept");

function read(name, text) {
  const hits = scan(prose(text)).filter((h) => desk.words[h.id].grade === "red" && !isFrame(name, h));
  const { words, per100 } = accent(prose(text), hits);
  const { weights, best, sure } = locate(hits, words, desk.profile, IDS);
  const ri = hits.length ? Math.round(IDS.reduce((s, id) => s + weights[id] * desk.ri[id], 0)) : 0;
  const marks = hits.map((h) => {
    const { share, human } = desk.words[h.id];
    const top = share.indexOf(Math.max(...share));
    const before = text.slice(0, h.from);
    return {
      id: h.id, head: h.entry.head, text: h.text, line: before.split("\n").length, column: h.from - before.lastIndexOf("\n"),
      ai: { name: LANDS[top].name, share: share[top] }, human,
      fixes: fixes(text, h).filter((f) => !f.only).map((f) => f.label), ask: h.entry.ask ?? null,
    };
  });
  return { name, words, red: hits.length, per100: Number(per100.toFixed(1)), rare: rarity(per100, desk.curve), land: hits.length && sure && best !== "saram" ? nameOf(best) : null, ri, marks };
}

/** 묻지 않고 고칠 수 있는 말만 고친다. 겪은 일을 적어야 하는 자리와 문장째 빼는 일은 남겨 둔다. */
function mend(name, text) {
  for (let round = 0; round < 3; round++) {
    const ready = scan(prose(text)).filter((h) => desk.words[h.id].grade === "red" && !h.entry.pen && !isFrame(name, h)).map((h) => fixes(text, h)[0]).filter((f) => f && !f.only && f.kind !== "문장 빼기");
    if (!ready.length) break;
    for (const f of ready.reverse()) text = applyFix(text, f);
  }
  return text;
}

const sources = positionals.length ? positionals.map((p) => [p, readFileSync(p, "utf8")]) : [["표준 입력", readFileSync(0, "utf8")]];
const clean = sources.map(([name, text]) => [name, text.replace(/\r\n/g, "\n")]);
if (values.fix) {
  process.stdout.write(clean.map(([name, text]) => mend(name, text)).join("\n"));
  process.exit(0);
}
const results = clean.map(([name, text]) => read(name, text));
if (values.json) console.log(JSON.stringify({ week: desk.week, source: "GenRank.com", results }, null, 2));
else {
  for (const r of results) {
    console.log(`${bold(r.name)}  ${r.words}어절에 빨간 줄 ${red(`${r.red}곳`)}${r.red ? `, 뭍까지 ${r.ri}리${r.land ? ` (${r.land} 섬 말씨)` : ""}` : ""}`);
    for (const m of r.marks) {
      const cure = m.fixes.length ? `→ ${m.fixes.join(" / ")}` : m.ask ?? "";
      console.log(`  ${dim(`${m.line}:${m.column}`.padEnd(7))} ${red(m.text.replace(/\s+/g, " ").trim())}  ${cure}  ${dim(`${m.ai.name} ${per(m.ai.share)}편, 사람 ${per(m.human)}편`)}`);
    }
    if (r.red) console.log(dim(r.rare < 1 ? "  사람 글 1,000편을 재도 이만큼 짙은 글은 한 편 있을까 말까 하다." : `  사람 글 1,000편을 재면 이만큼 짙은 글은 ${Math.round(r.rare)}편 나온다.`));
  }
  const [y, m, d] = desk.week.split("-").map(Number);
  console.log(dim(`숫자는 100편 가운데 몇 편. 출처: GenRank.com, ${y}년 ${m}월 ${d}일 주`));
}
if (values.max !== undefined) {
  const over = results.filter((r) => r.per100 > Number(values.max));
  if (over.length) {
    console.error(`100어절에 ${values.max}곳을 넘은 글: ${over.map((r) => `${r.name}${josa(r.name, "이")} ${r.per100}곳`).join(", ")}`);
    process.exit(1);
  }
}
