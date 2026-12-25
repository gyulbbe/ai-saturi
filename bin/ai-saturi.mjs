#!/usr/bin/env node
// 터미널에서 긋는 빨간 펜. 누리집과 같은 사전과 엔진을 쓰고, 글을 어디로도 보내지 않는다.

import { existsSync, readFileSync, statSync } from "node:fs";
import { parseArgs } from "node:util";
import { accent, fixes, hangulRatio, josa, locate, mend, query, rarity, reach, scan } from "../engine/index.mjs";
import { LANDS } from "../scripts/lib/models.mjs";

const HELP = `AI 사투리: 글에 밴 AI 말투에 빨간 줄을 긋는다.

  ai-saturi 글.md              줄 그은 자리와 고칠 말을 보인다
  ai-saturi --fix 글.md        바로 고칠 수 있는 말만 고쳐 내보낸다
  ai-saturi --json 글.md       결과를 JSON 으로 내보낸다
  ai-saturi --max 3 글.md      100어절에 빨간 줄이 3곳을 넘으면 1로 끝난다 (CI 에서 쓸 때)
  ai-saturi < 글.txt           파일 이름을 주지 않으면 표준 입력을 읽는다

다 쟀으면 0, --max 를 넘었으면 1, 재지 못했으면 2로 끝난다. 못 잰 까닭은 화면에 적는다.
사전 https://gyulbbe.github.io/ai-saturi/word/`;

/** 재지 못한 까닭을 적고 2로 끝낸다. 0으로 끝나면 CI 가 깨끗한 글로 안다. */
const stop = (...lines) => {
  console.error(lines.join("\n"));
  process.exit(2);
};

let args;
try {
  args = parseArgs({ allowPositionals: true, options: { fix: { type: "boolean" }, json: { type: "boolean" }, max: { type: "string" }, help: { type: "boolean", short: "h" } } });
} catch (error) {
  const option = /'(-[^' ]+)/.exec(error.message)?.[1];
  stop(option === "--max" ? "--max 에는 0 이상의 숫자를 적는다. 예: --max 3" : error.code === "ERR_PARSE_ARGS_UNKNOWN_OPTION" ? `모르는 옵션이다: ${option}. 쓰는 법은 --help 로 본다.` : error.message);
}
const { values, positionals } = args;
if (values.help || (!positionals.length && process.stdin.isTTY)) {
  console.log(HELP);
  process.exit(0);
}
if (values.max !== undefined && !/^\d+(?:\.\d+)?$/.test(values.max)) stop(`--max 에는 0 이상의 숫자를 적는다: ${values.max || "빈 값"}`);

/** 글을 읽는다. 읽지 못하면 까닭을 bad 에 담는다. UTF-8 이 아닌 글을 그냥 읽으면 한글이 깨져 줄이 하나도 그어지지 않는다. */
function open([name, from]) {
  if (from !== 0 && !existsSync(from)) return { name, bad: `파일이 없다: ${name}` };
  if (from !== 0 && statSync(from).isDirectory()) return { name, bad: `폴더는 읽지 못한다. 파일 이름을 적는다: ${name}` };
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(from));
  } catch (error) {
    return { name, bad: error.code === "ERR_ENCODING_INVALID_ENCODED_DATA" ? `UTF-8 글이 아니다. UTF-8로 저장한 뒤 다시 돌린다: ${name}` : `읽지 못했다: ${name} (${error.message})` };
  }
  return text.trim() ? { name, text: text.replace(/\r\n/g, "\n") } : { name, bad: `빈 글이다: ${name}` };
}
const sources = (positionals.length ? positionals.map((p) => [p, p]) : [["표준 입력", 0]]).map(open);
const bad = sources.filter((s) => s.bad);
if (bad.length) stop(...bad.map((s) => s.bad));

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

const drawn = (name) => (h) => desk.words[h.id].grade !== "none" && !isFrame(name, h);
const isRed = (name) => (h) => desk.words[h.id].grade === "red" && !isFrame(name, h);

/** 누리집처럼 20어절이 안 되는 글은 사람 말까지 몇 리인지 재지 않는다. */
const TINY = 20;
/** 줄이 없어도 깨끗하다고 말할 수 없는 글에 붙이는 말 */
const noteOn = (text, words) => {
  if (!words) return "잴 글이 없다. 코드와 머리말은 재지 않는다.";
  if (hangulRatio(text) < 0.3) return "한글이 거의 없다. 이 사전은 한국어 말투만 안다.";
  return words < TINY ? `${TINY}어절이 안 되는 글이라 사람 말까지 몇 리인지, 어느 AI 말씨인지는 말하지 않는다.` : null;
};

function read(name, text) {
  const hits = scan(prose(text)).filter(isRed(name));
  const { words, per100 } = accent(prose(text), hits.filter((h) => !h.entry.form));
  const known = scan(prose(text)).filter(drawn(name));
  const { best, sure } = locate(known, words, desk.profile, IDS);
  const ri = words < TINY ? null : hits.length ? reach(known, words, desk.profile) : 0;
  const marks = hits.map((h) => {
    const { share, human } = desk.words[h.id];
    const top = share.indexOf(Math.max(...share));
    const before = text.slice(0, h.from);
    const cures = fixes(text, h);
    // "있으니 참고하시기 바랍니다"를 "있습니다"로 고칠 때처럼 앞말까지 바뀌면 바뀌는 자리를 모두 보인다.
    const [first] = cures;
    const said = first?.kind === "바꾸기" ? text.slice(Math.min(first.from, h.from), Math.max(first.to, h.to)) : h.text;
    return {
      id: h.id, head: h.entry.head, text: h.text, said, line: before.split("\n").length, column: h.from - before.lastIndexOf("\n"),
      ai: { name: LANDS[top].name, share: share[top] }, human,
      fixes: cures.map((f) => (f.only ? `${f.label}(${f.only})` : f.label)), ask: h.entry.ask ?? query(text, h),
    };
  });
  return { name, words, red: hits.length, per100: Number(per100.toFixed(1)), rare: rarity(per100, desk.curve), land: hits.length && sure && best !== "saram" ? nameOf(best) : null, ri, note: noteOn(prose(text), words), marks };
}

if (values.fix) {
  process.stdout.write(sources.map(({ name, text }) => mend(text, isRed(name), prose).text).join("\n"));
  process.exit(0);
}
const results = sources.map(({ name, text }) => read(name, text));
if (values.json) console.log(JSON.stringify({ week: desk.week, source: "GenRank.com", results }, null, 2));
else {
  for (const r of results) {
    console.log(`${bold(r.name)}  ${r.words}어절에 빨간 줄 ${red(`${r.red}곳`)}${r.ri ? `, 사람 말까지 ${r.ri}리${r.land ? ` (${r.land} 말씨에 가깝다)` : ""}` : ""}`);
    for (const m of r.marks) {
      const cure = m.fixes.length ? `→ ${m.fixes.join(" / ")}` : m.ask;
      console.log(`  ${dim(`${m.line}:${m.column}`.padEnd(7))} ${red(m.said.replace(/\s+/g, " ").trim())}  ${cure}  ${dim(`${m.ai.name} ${per(m.ai.share)}편${m.human === null ? "" : `, 사람 ${per(m.human)}편`}`)}`);
    }
    if (r.note) console.log(dim(`  ${r.note}`));
    if (r.red) console.log(dim(r.rare < 1 ? "  사람 글 1,000편을 재도 빨간 줄이 이만큼 촘촘한 글은 한 편 있을까 말까 하다." : `  사람 글 1,000편을 재면 빨간 줄이 이만큼 촘촘한 글은 ${Math.round(r.rare)}편 나온다.`));
  }
  const [y, m, d] = desk.week.split("-").map(Number);
  console.log(dim(`숫자는 100편 가운데 몇 편. 비슷한 말까지 묶어 셌다. 출처: GenRank.com, ${y}년 ${m}월 ${d}일 주`));
}
if (values.max !== undefined) {
  const over = results.filter((r) => r.per100 > Number(values.max));
  if (over.length) {
    console.error(`100어절에 ${values.max}곳을 넘은 글: ${over.map((r) => `${r.name}${josa(r.name, "이")} ${r.per100}곳`).join(", ")}`);
    process.exit(1);
  }
}
