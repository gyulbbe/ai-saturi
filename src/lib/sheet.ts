// 교정지를 그리는 함수들. 첫 화면은 서버에서, 고친 뒤에는 브라우저에서 같은 함수로 그린다.

import { accent, bundle, countWords, findAll, fixes, flatten, HUMAN, hangulRatio, inQuote, josa, locate, query, rarity, reach, RUMORS, scan, scanHuman, sentenceAt, sureFix } from "../../engine/index.mjs";
import { nameOf } from "../../engine/elsewhere.mjs";
import { LANDS } from "../../scripts/lib/models.mjs";
import deskFile from "../../data/stats/desk.json";
import { reach as usual } from "../../data/stats/validate.json";
import { questionUrl, reportUrl } from "./links";
import { clean, EMPTY, FOREIGN, long as tooLong, LONGEST } from "./notices.mjs";
import type { Answer } from "./samples";

export type LandId = "chatgpt" | "claude" | "gemini" | "google" | "naver-tab" | "naver-brief";
/** human 이 null 인 말은 사람 글과 견줄 수 없는 서식이다. top 은 글 길이를 맞추었을 때 가장 자주 쓰는 AI 와, 사람의 몇 배인지다. */
type Word = { share: number[]; human: number | null; top: [land: number, times: number]; grade: "red" | "pencil" | "none"; also?: string[]; quote?: [LandId, string, number, number, string, string] };
type Entry = { id: string; head: string; kind: string; mean: string; ask?: string; pen?: string; or?: string; pair?: string; form?: boolean; all?: string };
/** 글의 from~to 를 insert 로 바꾸는 일 하나. quiet 는 자국을 남기지 않는다. */
export type Step = { from: number; to: number; insert: string; quiet?: boolean };
export type Fix = Step & { kind: "바꾸기" | "빼기" | "문장 빼기"; label: string; only?: string; steps?: Step[] };
/** members 는 글머리표처럼 한 자리로 묶은 것들이다. */
export type Hit = { id: string; from: number; to: number; parts: [number, number][]; text: string; entry: Entry; members?: Hit[] };
/** key 는 그대로 둘 말을 알아보는 이름이고, word 는 토씨까지 붙은 어절로 지은 이름이라 AI 의 문장과 짝짓는 데 쓴다. */
export type Mark = Omit<Hit, "members"> & { key: string; word: string; count: number; red: boolean; quoted: boolean; fixes: Fix[]; how: "swap" | "cut" | "ask"; pen: string };
/** 글을 붙였을 때의 빨간 줄 수, 길이, 뭍까지의 거리 */
export type Outset = { red: number; words: number; ri: number };
/** 고친 자리. 지금 글의 from~to 가 본디 was 였다. own 은 글쓴이가 직접 쓴 말인지, 도구가 넣은 말인지를 가른다. */
export type Spot = { from: number; to: number; was: string; own?: boolean };
export type Reading = {
  text: string;
  words: number;
  /** 사전에 걸린 자리 모두. 겹쳐 묶거나 빼지 않았다. */
  hits: Hit[];
  /** 줄 그은 자리. 그대로 두기로 한 말은 빠진다. */
  marks: Mark[];
  /** 아직 손대지 않은 빨간 줄 */
  red: number;
  /** 그대로 두기로 한 빨간 줄. 줄은 지우지만 말투를 잴 때는 센다. */
  kept: number;
  pencil: number;
  /** 기계가 바로 고칠 수 있는 자리 */
  ready: number;
  per100: number;
  rare: number;
  weights: Record<string, number>;
  best: LandId | "saram";
  sure: boolean;
  at: [number, number];
  ri: number;
  /** 사람이 AI 보다 훨씬 자주 쓰는 말. said 는 글에 적힌 그대로다. */
  saram: { id: string; said: string; from: number; to: number }[];
  trouble: "" | "empty" | "foreign" | "long";
};

const desk = deskFile as unknown as {
  week: string;
  answers: number;
  /** 견준 사람 글과, 그 가운데 추천·비교·구매를 다룬 토막 */
  human: [all: number, advice: number];
  words: Record<string, Word>;
  /** 사람이 여섯 AI 보다 두 배 넘게 쓰는 말. 값은 가장 자주 쓰는 AI 가 답 100편에 몇 편에서 쓰는지다. */
  saram: Record<string, number>;
  /** AI 말투로 소문났지만 사람이 더 쓰는 말. 값은 사람이 몇 배로 쓰는지다. */
  free: Record<string, number>;
  /** 고칠 말 가운데 사람이 정말 더 쓰는 것. 1만 어절에 [AI, 사람] */
  cures: Record<string, [number, number]>;
  curve: [number, number][];
  profile: { ids: string[]; rates: Record<string, number[]> };
  sea: { coast: number; unit: number; dock: [number, number]; height: Record<string, number> };
  ri: Record<string, number>;
};
export const WEEK = desk.week;
export const ANSWERS = desk.answers;
const IDS = [...LANDS.map((l: { id: string }) => l.id), "saram"];
const [PIECES, ADVICE] = desk.human.map((n) => n.toLocaleString("ko-KR"));
export const landAt = (i: number): string => LANDS[i].name;
export const landName = (id: string) => LANDS.find((l: { id: string }) => l.id === id)?.name ?? "사람";
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const n1 = (n: number) => (n >= 10 ? String(Math.round(n)) : n >= 1 ? n.toFixed(1).replace(/\.0$/, "") : n.toFixed(1).replace(/^0\.0$/, "0"));
/** 배가 섬 가운데에서 위로, 아래로 이만큼 떨어지면 이름을 가리지 않는다. 섬과 섬 사이 물길이다. */
const [ABOVE, BELOW] = [42, 52];
/** 가장 먼 섬까지의 거리와, 그 바깥 바다의 너비 */
const FARTHEST = Math.max(...Object.values(desk.ri as Record<string, number>));
const OPEN = 40;
export const day = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${y}년 ${m}월 ${d}일`; };
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

const headOf = (id: string) => (HUMAN as Entry[]).find((w) => w.id === id)!.head;

/** 그대로 두기로 한 말을 알아보는 이름. 별표와 글머리표는 글에 있는 것을 모두 한 말로 친다. */
const keyOf = (hit: Hit) => `${hit.id}|${hit.entry.all ? "*" : hit.text}`;
const isRedWord = (hit: Hit) => desk.words[hit.id].grade === "red";
/** 빨간 줄을 그을 자리인지. kept 는 글쓴이가 살려 두기로 한 말이다. */
export const isRed = (hit: Hit, kept: ReadonlySet<string>) => isRedWord(hit) && !kept.has(keyOf(hit));

/** 사람 글 100편에 이만큼 나오면 사람도 곧잘 쓰는 말이다. */
export const COMMON = 3.5;
/** AI 가 여섯을 고루 보아 사람의 세 배 넘게 쓰는 말이면, 가장 자주 쓰는 AI 가 답 100편에 몇 편에서 쓰는지의 자릿수. 아니면 0 */
export function loud(id: string): number {
  const { share, human } = desk.words[id];
  const mean = share.reduce((sum, v) => sum + v, 0) / share.length;
  return human !== null && human < COMMON && mean >= human * 3 ? Math.log2(1 + Math.max(...share)) : 0;
}

const hitsIn = (text: string) => (scan(text) as Hit[]).filter((hit) => desk.words[hit.id].grade !== "none");
function markOf(text: string, hit: Hit): Mark {
  const list = fixes(text, hit) as Fix[];
  const sure = sureFix(text, hit) as Fix | null;
  const how = !sure ? "ask" : sure.kind === "바꾸기" ? "swap" : "cut";
  const count = hit.members?.length ?? 1;
  const quoted = inQuote(text, hit) as boolean;
  const pen = quoted ? "남의 말?" : hit.entry.pen ?? (count > 1 ? `${count}곳 모두` : how === "swap" ? sure!.label : how === "cut" ? "" : (query(text, hit) as string));
  return { id: hit.id, key: keyOf(hit), word: nameOf(text, hit), from: hit.from, to: hit.to, parts: hit.parts, text: hit.text, entry: hit.entry, count, red: isRedWord(hit), quoted, fixes: list, how, pen };
}
const marksIn = (text: string) => hitsIn(text).map((hit) => markOf(text, hit));

/** 배가 뜰 자리. 가로는 뭍까지의 거리 그대로이고(가장 먼 섬보다 멀면 테두리 앞에서 좁힌다), 섬 이름을 가리면 위나 아래 물길로 비킨다. */
function berth(ri: number, y: number): [number, number] {
  const { coast, unit, dock, height } = desk.sea;
  const seat = (far: number) => coast - (far / 100) * unit;
  const x = ri > FARTHEST ? seat(FARTHEST) - OPEN * (1 - Math.exp((FARTHEST - ri) / 50)) : Math.min(dock[0], seat(ri));
  const [top] = IDS
    .filter((id) => id !== "saram" && Math.abs(seat(desk.ri[id]) - x) < 72)
    .map((id) => ({ off: y - height[id], y: height[id] }))
    .filter(({ off }) => off > -ABOVE && off < BELOW)
    .sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
  return [x, top ? top.y + (top.off < 0 ? -ABOVE : BELOW) : y];
}

/** 글을 읽어 줄 그을 자리와 억양, 배가 뜰 자리를 낸다. */
export function read(text: string, kept: ReadonlySet<string> = new Set()): Reading {
  const long = text.length > LONGEST;
  // 그림 글자만 있는 글에는 고칠 말이 없다.
  const hits = long || !countWords(text) ? [] : hitsIn(text);
  const marks = (bundle(hits.filter((hit) => !kept.has(keyOf(hit)))) as Hit[]).map((hit) => markOf(text, hit));
  const red = marks.filter((m) => m.red);
  // 그대로 두기로 했다고 말투가 바뀌지는 않는다. 짙기와 자리는 둔 말까지 세어 잰다.
  const all = hits.filter(isRedWord);
  const { words, per100 } = accent(text, all.filter((hit) => !hit.entry.form));
  const { weights, best, sure } = locate(hits, words, desk.profile, IDS);
  const landed = all.length === 0;
  const ri = landed ? 0 : reach(hits, words, desk.profile);
  const saram = new Map((scanHuman(text) as Hit[]).filter((h) => h.id in desk.saram).map((h) => [h.id, h]));
  // 상품 글에는 긴 주소가 붙기도 한다. 주소는 빼고 한글이 얼마나 되는지 본다.
  const foreign = !words || hangulRatio(text.replace(/https?:\/\/\S+/g, "")) < 0.3;
  return {
    text,
    words,
    hits,
    marks,
    red: red.length,
    kept: bundle(all.filter((hit) => kept.has(keyOf(hit)))).length,
    pencil: marks.length - red.length,
    ready: red.filter((m) => m.how !== "ask").length,
    per100,
    rare: rarity(per100, desk.curve),
    weights,
    best: landed ? "saram" : best,
    sure,
    at: ri === 0 ? desk.sea.dock : berth(ri, IDS.reduce((y, id) => y + weights[id] * desk.sea.height[id], 0)),
    ri,
    // ‘마셨는데’에서 ‘셨는데’만 잘라 보이지 않게 어절째 적는다.
    saram: [...saram].map(([id, h]) => ({ id, said: tidy((/^[가-힣]/.test(h.text) ? text.slice(0, h.from).match(/[가-힣]*$/)![0] : "") + h.text), from: h.from, to: h.to })),
    trouble: long ? "long" : !text.trim() ? "empty" : foreign ? "foreign" : "",
  };
}

const HOW = {
  swap: "pen-strike pen-note",
  cut: "pen-strike pen-tail pen-note",
  ask: "pen-wave pen-note",
};
/** 교정지에서는 밑줄만 긋는다. 말을 가로질러 그으면 그 위의 손글씨가 고칠 말로 읽힌다. */
const UNDER = { swap: "pen-under pen-note", cut: "pen-under pen-note", ask: "pen-wave pen-note" };

/** 글에 조각을 끼운다. 한 자리가 여러 조각이면(굵은 글씨의 별표) 뒤 조각에는 돼지꼬리만 단다. plain 은 조각에 들 글을 적는 법이다. */
function weave(text: string, marks: Mark[], piece: (m: Mark, i: number, style: string, first: boolean) => string, plain = (from: number, to: number) => esc(text.slice(from, to)), how = HOW): string {
  const parts = marks.flatMap((m, i) => m.parts.map(([from, to], k) => ({ m, i, from, to, first: k === 0, last: k === m.parts.length - 1 }))).sort((a, b) => a.from - b.from);
  let html = "";
  let at = 0;
  for (const { m, i, from, to, first, last } of parts) {
    const style = !m.red ? "pencil-line" : last ? how[m.how] : how.swap.split(" ")[0];
    html += `${plain(at, from)}<span ${piece(m, i, style, first)}>${plain(from, to)}</span>`;
    at = to;
  }
  // 글 끝에서 뺀 자리까지 담으려고 한 글자를 더 준다.
  return html + plain(at, text.length + 1);
}

/** 고친 자리는 빨간 글씨로, 뺀 자리는 이음표로 보인다. 폭이 없는 표시라 글자가 밀리지 않는다. */
const traced = (text: string, spots: Spot[], look: number, gone: [number, number][]) => (from: number, to: number): string => {
  // 대 볼 때 흐려질 말을 조각으로 싼다. 모양은 책상의 data-against 가 바꾼다.
  const plain = (start: number, end: number) => {
    let out = "";
    for (const [a, b] of gone) {
      if (b <= start || a >= end) continue;
      out += `${esc(text.slice(start, Math.max(a, start)))}<span class="laid:gone transition-colors duration-500">${esc(text.slice(Math.max(a, start), Math.min(b, end)))}</span>`;
      start = Math.min(b, end);
    }
    return out + esc(text.slice(start, end));
  };
  let html = "";
  let at = from;
  spots.forEach((s, i) => {
    if (s.from >= to || (s.from === s.to ? s.from < from : s.to <= from)) return;
    const [a, b] = [Math.max(s.from, from), Math.min(s.to, to)];
    const name = a === b ? `뺀 자리. 앞 글 ${tidy(s.was)}` : `고친 자리 ${tidy(text.slice(s.from, s.to))}. 앞 글 ${tidy(s.was) || "없음"}`;
    html += `${plain(at, a)}<span data-s="${i}" ${a === s.from ? `role="button" tabindex="0" aria-label="${esc(name)}"` : ""} class="cursor-pointer rounded-sm ${a === b ? "pen-join" : "text-pen laid:text-ink"} ${i === look ? "bg-blot" : "hover:bg-blot/70"}">${plain(a, b)}</span>`;
    at = b;
  });
  return html + plain(at, to);
};

/** 거울 층의 글. 줄 그은 자리와 고친 자리마다 누를 수 있는 조각을 둔다. look 은 들여다보는 고친 자리이고, gone 은 대 볼 때 흐려질 말의 자리, note 는 줄 위에 적을 손글씨다. */
export function paint(text: string, marks: Mark[], active = -1, { spots = [] as Spot[], look = -1, gone = [] as [number, number][], note = (m: Mark) => m.pen } = {}): string {
  const html = weave(text, marks, (m, i, style, first) => {
    const [said, does] = [m.red ? note(m) : "", m.how === "swap" ? `고칠 말 ${m.pen}` : m.how === "cut" ? "빼도 되는 말" : m.pen];
    const label = m.red ? [tidy(m.text), said !== m.pen && said, does].filter(Boolean).join(". ") : `${tidy(m.text)}. 연필 줄`;
    const role = first ? `role="button" tabindex="0" ${said ? `data-pen="${esc(said)}"` : ""} aria-label="${esc(label)}"` : `aria-hidden="true"`;
    return `${role} data-i="${i}" style="--n:${i}" class="relative cursor-pointer rounded-sm transition-colors laid:before:hidden ${style} ${i === active && look < 0 ? "bg-blot" : "hover:bg-blot/70"}"`;
  }, traced(text, spots, look, gone), UNDER);
  return `${html}\u200b`;
}

/** 글 속에 섞어 보일 때 쓰는, 누를 수 없는 빨간 펜. only 를 주면 그 표제어만 긋는다. */
export function pen(text: string, only?: string): string {
  const marks = marksIn(text).filter((m) => (only ? m.id === only : m.red));
  return weave(text, marks, (m, _, style, first) => `${first && m.pen ? `data-pen="${esc(m.pen)}"` : ""} class="relative ${style}"`);
}
/** 낱말만 바꿔 쓴 문장을 바꾼 낱말(word), 교정지가 줄을 긋는 자리(red), 나머지로 나눈다. 빈칸 하나를 두고 이어진 줄은 한 줄로 잇는다. */
export function pieces(before: string, word: string, after: string): { kind: "word" | "red" | ""; text: string }[] {
  const text = [before, word, after].filter(Boolean).join(" ");
  const at = before && before.length + 1;
  const red = new Set(hitsIn(text).filter(isRedWord).flatMap((hit) => hit.parts).flatMap(([from, to]) => Array.from({ length: to - from }, (_, i) => from + i)));
  const out: ReturnType<typeof pieces> = [];
  [...text].forEach((c, i) => {
    const kind = i >= at && i < at + word.length ? "word" : red.has(i) || (c === " " && red.has(i - 1) && red.has(i + 1)) ? "red" : "";
    if (out.at(-1)?.kind === kind) out.at(-1)!.text += c;
    else out.push({ kind, text: c });
  });
  return out;
}
/** 고칠 말로 고친 글. 그 말이 거듭 나오면 모두 고친다. 늘 맞지는 않는 말이면 언제 그렇게 고치는지를 when 에 적는다. 글쓴이만 고칠 수 있으면 null */
export function mended(text: string, id: string): { after: string; when: string } | null {
  let [after, when] = [text, ""];
  for (let round = 0; round < 6; round++) {
    const list = (marksIn(after).find((x) => x.id === id)?.fixes ?? []).filter((f) => f.kind !== "문장 빼기");
    const fix = list.find((f) => !f.only) ?? list[0];
    if (!fix || (round && fix.only)) break;
    after = after.slice(0, fix.from) + fix.insert + after.slice(fix.to);
    when ||= fix.only ?? "";
  }
  return after === text ? null : { after, when };
}

/** 교정지 아래 한 줄 */
export function tally(r: Reading): string {
  if (r.trouble) return { empty: EMPTY, foreign: FOREIGN, long: tooLong(r.text.length) }[r.trouble];
  const words = `${r.words.toLocaleString("ko-KR")}어절`;
  const pencil = r.pencil ? `연필 줄 ${r.pencil}곳은 사람도 곧잘 쓰는 말이라 둬도 된다` : "";
  if (!r.red) return `${r.kept ? `${words}에 빨간 줄 ${r.kept}곳을 그대로 두었다` : clean(r.words)}${pencil && `. ${pencil}`}`;
  const ask = r.red - r.ready;
  // 줄의 모양이 뜻하는 바를 그 줄로 그어 보인다.
  const how = [r.ready && `<span class="pen-under">곧은 줄</span> ${r.ready}곳은 단추 하나로 고친다.`, ask && `<span class="pen-wave">물결 줄</span> ${ask}곳은 물음에 답해 고친다.`].filter(Boolean);
  return `${words}에 빨간 줄 <b class="text-pen font-semibold">${r.red}곳</b>${how.length === 2 ? `. ${how.map((line) => `<span class="inline-block">${line}</span>`).join(" ")}` : pencil && "."}${pencil && ` ${pencil}`}`;
}

/** 휴대폰 아래 막대에 적는 글. 고칠 단추가 옆에 있으니 몇 곳이 남았는지만 적는다. */
export function barTally(r: Reading): string {
  if (r.red) return `<small class="block text-sm leading-4">빨간 줄</small><b class="text-pen text-xl leading-6 font-semibold tabular-nums">${r.red}</b>곳`;
  return r.trouble ? { empty: "빈 종이", foreign: "한글이 거의 없다", long: "2만 자가 넘는다" }[r.trouble] : r.kept ? `${r.kept}곳을 두었다` : "빨간 줄 없음";
}

/** 고친 자리를 보는 법. 교정지 아래에 적는다. */
export const trail = (spots: Spot[]) => (spots.length ? `<span class="text-pen">빨간 글씨</span>는 고친 자리다. 누르면 앞 글을 보고 그 자리만 되돌린다.` : "");

/** 줄이 적은 글을 막 붙였을 때, 이 사전이 못 잡는 글을 밝힌다. */
export const limits = (r: Reading) => (!r.trouble && r.words >= SHORT && !r.kept && (!r.red || r.rare >= 100) ? "추천하는 답에서 센 사전이라 공문이나 보고서 투는 놓칠 수 있다." : "");

/** AI 말투로 소문났지만 사람이 더 쓰는 말이 글에 있으면, 왜 긋지 않았는지 적는다. */
export function spared(r: Reading, most = 3): string {
  if (r.trouble) return "";
  const flat = flatten(r.text);
  const found = (RUMORS as (Entry & { find: RegExp })[])
    .filter((w) => w.id in desk.free)
    .sort((a, b) => desk.free[b.id] - desk.free[a.id])
    .flatMap((w) => {
      const [m] = findAll(w, flat) as RegExpExecArray[];
      return m ? [{ said: /[가-힣]/.test(m[0]) ? tidy(m[0]) : w.head, times: n1(desk.free[w.id]) }] : [];
    });
  if (!found.length) return "";
  const list = found.slice(0, most);
  const names = list.map((w) => `‘${esc(w.said)}’${list.length > 1 ? `(${w.times}배)` : ""}`).join(", ");
  return `${names}에는 긋지 않았다. AI 말투라고들 하지만 재 보니 사람이 ${list.length > 1 ? "그만큼" : `${list[0].times}배`} 더 쓴다. <a class="text-ink hover:text-pen whitespace-nowrap underline underline-offset-4" href="${base}/innocent/">억울한 말 ${Object.keys(desk.free).length}가지</a>`;
}

/** 이보다 짧으면 사람 말투인지, 어느 섬 말씨인지 말하지 않는다. */
const SHORT = 40;
/** 이보다 짧으면 빨간 줄이 있어도 뭍까지 몇 리인지 재지 않는다. */
const TINY = 20;
/** 사람 글과 여섯 AI 의 답이 보통 떠 있는 자리(보류 시험의 가운데값) */
const tens = (n: number) => Math.round(n / 10) * 10;
const middles = LANDS.map((l: { id: string }) => usual[l.id as LandId][1]);
const [USUAL, NEAREST, FARMOST] = [usual.saram[1], Math.min(...middles), Math.max(...middles)].map(tens);
const least = (r: Reading, first: Outset) => (first.red || r.red || r.kept ? TINY : SHORT);
/** 배를 띄울 만큼 긴 글인지. 고치다가 짧아진 글은 붙였을 때의 길이로 본다. */
export const afloat = (r: Reading, first: Outset = r) => !r.trouble && Math.max(r.words, first.words) >= least(r, first);

/** 배가 지금 어디 떠 있는지 */
export function whereabouts(r: Reading, first: Outset = r): string {
  if (r.trouble) return "글을 붙이면 배가 뜬다.";
  if (!afloat(r, first)) return `배는 ${least(r, first)}어절이 넘어야 띄운다. 짧은 글은 말투를 재기 어렵다.`;
  if (!r.red && !r.kept) return `사람 말의 뭍에 닿았다. ${first.red ? "사전에 있는 AI 말투가 하나도 남지 않으면 닿은 것으로 친다." : "사전에 있는 AI 말투가 이 글에는 없다."}`;
  if (!r.ri) return "뭍에 닿아 있다. 남은 줄은 굵게나 글머리표 같은 서식이다. 서식은 사람 글과 견줄 수 없어서 거리에 넣지 않는다.";
  const far = `사람 말까지 <b class="font-semibold tabular-nums">${r.ri}리</b>. ‘리’는 말투가 얼마나 다른지 재려고 만든 눈금이다. 배는 보통 AI 답이면 ${NEAREST}~${FARMOST}리, 사람 글이면 ${USUAL}리쯤에 뜬다.`;
  if (r.words < SHORT) return `${far} ${SHORT}어절이 안 되는 글이라 어느 AI와 닮았는지는 말하지 않는다.`;
  if (r.best === "saram") return `${far} 여섯 AI보다 사람 말에 가깝다.`;
  const [a] = IDS.filter((id) => id !== "saram").sort((x, y) => r.weights[y] - r.weights[x]).map(landName);
  return `${far} ${r.sure ? `여섯 AI 가운데 ${a} 말씨에 가장 가깝다. 닮았다는 것이지 ${a}${josa(a, "가")} 썼다는 뜻은 아니다.` : "어느 AI의 말씨인지는 뚜렷하지 않다."}`;
}

/** 줄이 적은 글에 붙이는 말 */
const BLIND = "사람이 썼다는 뜻은 아니다.";

/** 견준 사람 글이 200어절 안팎이라, 이보다 짧은 글은 줄이 몇 곳만 있어도 촘촘해 보인다. */
const COMPARABLE = 100;
export function rareness(r: Reading): string {
  if (r.trouble || r.words < COMPARABLE || (!r.red && !r.kept)) return "";
  if (r.rare >= 200) return `사람이 쓴 글에도 이만큼은 흔히 나온다. 그래도 ${BLIND}`;
  return `빨간 줄이 이만큼 촘촘한 글은 사람 글 1,000편에 ${r.rare < 1 ? "한 편이 안 된다" : `${Math.round(r.rare)}편이다`}.`;
}

// ── 낱말 카드 ───────────────────────────────────────────────────────

type Bar = { name: string; value: number; me: boolean; at?: { slug: string; question: string } | null };
/** 여섯 AI 와 사람의 비율 막대. 숫자를 바로 옆에 적으므로 축과 범례가 없다. at 을 주면 숫자가 그 섬이 그렇게 답한 질문으로 이어진다. */
export function bars(share: number[], human: number | null, { wide = false, at = [] as Bar["at"][] } = {}): string {
  const rows: Bar[] = LANDS.map((l: { id: string; name: string }, i: number) => ({ name: l.name, value: share[i], me: false, at: at[i] })).sort((a: Bar, b: Bar) => b.value - a.value);
  if (human !== null) rows.push({ name: "사람 글", value: human, me: true });
  const top = Math.max(...rows.map((r) => r.value), 1);
  const number = (r: Bar) => (r.at ? `<a href="${questionUrl(r.at.slug)}" title="${esc(`${r.name}: ‘${r.at.question}’에 한 답`)}" class="decoration-hair hover:text-pen underline underline-offset-4">${n1(r.value)}</a>` : n1(r.value));
  return `<dl class="grid ${wide ? "grid-cols-[8.5rem_1fr]" : "grid-cols-[7.25rem_1fr]"} gap-x-3 text-sm leading-6">${rows
    .map(
      (r) => `<dt class="${r.me ? "border-hair mt-1.5 border-t pt-1.5 font-semibold" : ""} whitespace-nowrap">${r.name}</dt><dd class="flex items-center gap-2 ${r.me ? "border-hair mt-1.5 border-t pt-1.5" : ""}"><span class="h-2 rounded-r-xs ${r.me ? "bg-pen" : "bg-ink"}" style="width:calc((100% - 3.5rem)*${(r.value / top).toFixed(4)});min-width:${r.value ? 2 : 0}px"></span><span class="tabular-nums ${r.me ? "font-semibold" : ""}">${number(r)}</span></dd>`,
    )
    .join("")}</dl>`;
}

export const UNFAIR = "서식은 누리집 글을 글자로 옮길 때 지워져서 사람 글과 견주지 않았다";

/** 이런 말을 가장 자주 쓰는 AI 와 사람이 저마다 100편에 몇 편에서 쓰는지. 쌓은 문장 바로 밑에 적는다. */
function odds({ id }: Mark): string {
  const { share, human } = desk.words[id];
  if (human === null) return "";
  const most = Math.max(...share);
  const name = landAt(share.indexOf(most));
  const count = (n: number) => `<b class="font-semibold tabular-nums">${n1(n)}편</b>`;
  return `${name}${josa(name, "는")} 이런 말을 답 100편에 ${count(most)}꼴로 쓴다. ${human < 0.05 ? "사람 글에서는 거의 찾지 못했다." : human < 0.1 ? "사람 글에서는 100편에 0.1편도 안 된다." : `사람은 글 100편에 ${count(human)}꼴이다.`}`;
}

/** 사람의 몇 배로 쓰는지. 100배가 넘는 말은 사람 글에 몇 번 나오지 않은 것이라 끝자리까지 적지 않는다. */
export const folds = (times: number) => (times > 100 ? "사람의 100배가 넘는다" : `사람의 ${n1(times)}배다`);

/** 왜 그었는지. 카드 맨 아래에 놓인다. paired 면 AI 의 문장을 카드에 이미 쌓아 보였으니 따로 옮기지 않는다. */
export function evidence(r: Reading, active: number, paired = false): string {
  const m = r.marks[active];
  if (!m) return "";
  const { id } = m;
  const w = desk.words[id];
  const [who, times] = w.top;
  const name: string = LANDS[who].name;
  const lead = w.human === null ? `${UNFAIR}.` : w.human < 0.05 ? "사람 글에서는 거의 찾지 못했다." : `1만 어절에 몇 번 쓰는지로 다시 세면 ${name}${josa(name, "가")} 가장 심해서 ${folds(times)}.`;
  // 글에 있는 말과 사전에 올린 꼴이 다르거나, 사전이 다른 말까지 묶어 세었으면 무엇을 세었는지 밝힌다.
  const title = titleOf(m);
  const kin = title === m.entry.head ? (w.also ? `숫자는 ${w.also.map((s) => `‘${esc(s)}’`).join(", ")} 같은 말까지 함께 센 것이다. ` : "") : `‘${esc(title)}’${josa(title, "는")} 사전의 ‘${esc(m.entry.head)}’에 든다. 숫자는 그 갈래를 모두 센 것이다. `;
  const [land, text, from, to, slug, question] = w.quote ?? [];
  const quote = slug && !paired
    ? `<figure class="text-[0.95rem]"><blockquote class="font-serif leading-7">“${esc(text!.slice(0, from))}<mark class="pencil-line bg-transparent text-inherit">${esc(text!.slice(from, to))}</mark>${esc(text!.slice(to))}”</blockquote><figcaption class="text-pencil mt-1 text-sm">${landName(land!)}, ‘${esc(question!)}’에 한 답. <a class="text-ink hover:text-pen underline underline-offset-4" href="${questionUrl(slug)}" target="_blank" rel="noopener">GenRank.com에서 이 질문 보기</a></figcaption></figure>`
    : "";
  return `<h2 class="font-semibold">‘${esc(title)}’에 왜 줄을 그었나</h2><div class="mt-3 grid gap-x-12 gap-y-5 @xl:grid-cols-2"><div><h3 class="text-pencil mb-2 text-sm">답 100편 가운데 몇 편에 나오나</h3>${bars(w.share, w.human)}</div><div class="space-y-4">${quote}<p class="text-[0.95rem]">${kin}${lead} <a class="hover:text-pen underline underline-offset-4" href="${base}/word/${id}/">이 말의 낱말 쪽 보기</a></p><p class="text-[0.95rem]">멀쩡한 말인데 그었으면 <a class="hover:text-pen underline underline-offset-4" href="${esc(reportUrl(m.entry.head))}" target="_blank" rel="noopener">GitHub에 알린다</a>. 붙인 글은 딸려 가지 않는다.</p><p class="text-pencil text-sm">${w.human === null ? "" : `사람 글은 <a class="text-ink hover:text-pen underline underline-offset-4" href="${base}/method/#human">2013~2020년 누리집 글 ${PIECES}토막</a>이다. AI 답처럼 추천하고 비교하는 글 ${ADVICE}토막만 따로도 세어, 둘 가운데 큰 숫자를 적었다. `}AI 쪽은 ${day(desk.week)} 주, 여섯 AI의 답 ${desk.answers.toLocaleString("ko-KR")}편. ${slug ? `출처: <a class="text-ink hover:text-pen underline underline-offset-4" href="${questionUrl(slug)}" target="_blank" rel="noopener">GenRank.com ‘${esc(question!)}’</a> 등` : ""}</p></div></div>`;
}

const slip = "border-ink hover:bg-blot flex min-h-11 items-center gap-x-2 border px-3.5 py-1 text-left transition-colors";
const plain = "hover:text-pen min-h-11 underline underline-offset-4";

/** 권하는 말을 사람이 AI 보다 얼마나 더 쓰는지. 재어서 사람이 더 쓴다고 나온 말에만 적는다. */
function cure(label: string): string {
  const [ai, saram] = desk.cures[label] ?? [];
  if (!saram) return "";
  return ai! < 0.05 ? "AI는 거의 안 쓰는 말" : `사람이 ${n1(saram / ai!)}배 더 쓰는 말`;
}

/** 고칠 말이 적힌 쪽지. 손글씨는 AI 가 그 말을 또 쓴 데를 적는 글씨라, 고칠 말은 본문 글씨로 적는다. */
const slips = (m: Mark) => m.fixes.map((f, i) => {
  const note = f.only ?? (f.kind === "바꾸기" ? cure(f.label) : "");
  const label = f.kind === "바꾸기" ? `<span class="font-serif text-lg leading-8 font-semibold">${esc(f.label)}</span>` : f.label;
  return `<button type="button" data-do="fix" data-n="${i}" class="${slip} flex-wrap">${label}${note ? `<span class="text-pencil text-sm">${note}</span>` : ""}</button>`;
}).join("");

const SWAP = `<button form="write" class="${slip} font-semibold">이 문장으로 바꾸기</button>`;
/** 줄 그은 말이 든 문장을 통째로 고쳐 쓰는 칸. 처음 누르면 줄 그은 말이 골라져 있어 그 말만 바꿔 써도 된다. told 는 물음 바로 밑에 놓을 대답이다. */
function rewrite(r: Reading, m: Mark, open: boolean, told: string): string {
  const [from, to] = sentenceAt(r.text, m.from, m.to);
  const line = r.text.slice(from, to);
  const label = m.entry.ask ? `<label for="own" class="font-pen text-pen block text-[1.75rem] leading-8">${esc(m.entry.ask)}</label>` : `<label for="own">이 문장을 내 말로 다시 쓴다</label>`;
  return `<form id="write" class="mt-4" ${open ? "" : "hidden"}>
  ${label}${told}
  <textarea id="own" name="own" rows="${Math.min(6, Math.ceil(line.length / 22))}" autocomplete="off" spellcheck="false" enterkeyhint="done" data-from="${m.from - from}" data-to="${m.to - from}" class="border-ink focus:border-pen font-serif selection:bg-pen/20 field-sizing-content mt-1.5 block max-h-48 w-full resize-none border px-3 py-2 text-base leading-7 outline-none">${esc(line)}</textarea>
  ${open ? "" : `<div class="mt-2">${SWAP}</div>`}
</form>`;
}

/** 카드의 제목. 글에 있는 말 그대로 적고, 기호와 짜임과 긴 말은 사전에 올린 이름으로 부른다. */
function titleOf(m: Mark): string {
  const own = tidy(m.text);
  // "고려하"처럼 어절 가운데서 끊긴 말도 이름으로 부른다.
  return ["기호", "짜임"].includes(m.entry.kind) || own.length > 14 || /[가-힣]하$/.test(own) ? m.entry.head : own;
}

export const STEPS = `<button type="button" data-do="prev" aria-label="앞 자리" class="hover:text-pen grid size-10 place-items-center text-xl">←</button><button type="button" data-do="next" aria-label="다음 자리" class="hover:text-pen grid size-10 place-items-center text-xl">→</button>`;

/** again 은 이 말이 그동안 붙인 내 글에 몇 번 나왔는지 장부에서 찾은 말이고, paired 는 AI 가 딴 데 쓴 짝이 있는지, twin 은 그 문장들을 내 글과 쌓은 것이다. 맨 앞의 장면에 이미 세운 줄이면 쌓지 않는다. */
export function card(r: Reading, active: number, answer?: Answer, { again = "", paired = false, twin = "" } = {}): string {
  const m = r.marks[active];
  const red = r.marks.filter((x) => x.red);
  const order = m.red ? `<span class="tabular-nums">${red.indexOf(m) + 1} / ${red.length}</span>` : "연필 줄";
  const title = titleOf(m);
  // 물어봐야 고칠 수 있는 말이면 문장을 고쳐 쓰는 칸부터 편다. 글 전체에 흩어진 서식은 고쳐 쓸 문장이 없다.
  const asks = m.how === "ask" && m.count === 1;
  const later = m.count === 1 && !asks ? `<button type="button" data-do="write" class="${slip} border-hair">문장 고쳐 쓰기</button>` : "";
  const question = answer && !asks && m.entry.ask ? `<p class="font-pen text-pen mt-4 text-[1.75rem] leading-8">${esc(m.entry.ask)}</p>` : "";
  const told = answer ? `${question}<button type="button" data-do="answer" class="${slip} border-pen ${asks ? "mt-2 mb-2.5" : question ? "mt-1.5" : "mt-4"} w-full flex-wrap gap-x-3"><span class="text-pencil text-sm">예문이라 답을 지어 두었다</span><span class="font-serif text-lg leading-8 font-semibold">${esc(answer.to)}</span></button>` : "";
  const buttons = `<div class="${asks ? "mt-2" : "mt-4"} flex flex-wrap gap-2">${asks ? SWAP : ""}${slips(m)}<button type="button" data-do="keep" class="${slip} border-hair">그대로 두기</button>${later}</div>`;
  const form = m.count === 1 ? rewrite(r, m, asks, asks ? told : "") : "";
  return `
<header class="flex items-start gap-x-3">
  <div class="min-w-0 flex-1">
    <h2 class="font-serif ${title.length > 9 ? "text-xl" : "text-2xl"} leading-tight font-black">${esc(title)}</h2>
    <p class="text-pencil mt-0.5 text-sm">${title !== m.entry.head ? `‘${esc(m.entry.head)}’ 꼴` : m.entry.kind}${m.count > 1 ? `, 이 글에 ${m.count}곳` : ""}</p>
  </div>
  <p class="text-pencil pt-1.5 text-sm whitespace-nowrap">${order}</p>
  <span class="max-desk:hidden -mt-1 -mr-2 flex">${STEPS}</span>
</header>
${twin && `<div class="border-hair mt-3 border-b pb-3">${twin}</div>`}${paired ? `<p class="mt-3 leading-7">${odds(m)}</p>` : ""}
<p class="${paired ? "mt-1" : "mt-2"} leading-7">${m.red ? "" : "사람도 곧잘 쓰는 말이라 연필로만 그었다. "}${esc(m.entry.mean)}${m.quoted ? " 큰따옴표 안에 있으니 남의 말을 옮긴 것이면 그대로 둔다." : ""}</p>
${again && `<p class="text-pen mt-1"><a class="underline-offset-4 hover:underline" href="#ledger">${again}</a></p>`}
${asks ? form + buttons : told + buttons + form}`;
}

/** 고친 자리를 누르면 앞 글과 지금 글을 나란히 보인다. */
export function compared(text: string, spots: Spot[], look: number): string {
  const { from, to, was } = spots[look];
  const now = tidy(text.slice(from, to));
  const row = (name: string, words: string) => `<div class="flex gap-x-4 py-2"><dt class="text-pencil w-10 shrink-0 pt-0.5 text-sm">${name}</dt><dd class="font-serif min-w-0 text-lg leading-7">${words}</dd></div>`;
  return `
<header class="flex items-baseline justify-between gap-x-3">
  <h2 class="font-serif text-2xl leading-tight font-black">고친 자리</h2>
  <p class="text-pencil text-sm tabular-nums">${look + 1} / ${spots.length}</p>
</header>
<dl class="border-hair mt-3 border-y">${row("앞", tidy(was) ? `<s class="decoration-pen">${esc(tidy(was))}</s>` : "없던 말")}${row("지금", now ? `<span class="text-pen">${esc(now)}</span>` : "뺐다")}</dl>
<div class="mt-4 flex flex-wrap gap-2">
  <button type="button" data-do="revert" class="${slip} font-semibold">이 자리만 되돌리기</button>
  <button type="button" data-do="start" class="${slip} border-hair">고친 대로 두기</button>
</div>`;
}

/** 교정지 밑의 단추가 화면에 없을 때 카드 끝에서 대신하는 단추. 휴대폰에서는 늘 보인다. */
export function tools(r: Reading, undo: boolean, changed: boolean): string {
  const bulk = r.ready >= 2 ? `<button type="button" data-do="bulk" class="${slip}">바로 고칠 ${r.ready}곳 한꺼번에 고치기</button>` : "";
  const back = undo ? `<button type="button" data-do="undo" class="${plain}">되돌리기</button>` : "";
  const take = changed && r.red ? `<button type="button" data-do="copy" class="${plain}">복사</button>` : "";
  return bulk || back ? `<div class="border-hair desk:group-data-[far=true]/card:flex mt-5 hidden flex-wrap items-center gap-x-5 gap-y-2 border-t pt-3 max-desk:flex">${bulk}${back}${take}</div>` : "";
}

/** AI 가 답 100편에 한 편도 안 쓰는 사람 말. 첫 화면의 귀띔에 쓴다. */
const rarest = Object.entries(desk.saram).filter(([, share]) => share < 1).map(([id]) => id);

/** 겪은 일을 한 줄 보탤 만한 글인지. 공지나 메일에는 권하지 않는다. */
const isTale = (text: string) => /다녀|먹|마시|마셨|맛|카페|커피|식당|숙소|여행|영화|전시|공연|후기|써 ?[보봤]|사용해|샀|구매/.test(text) && !/고객|여러분|공지|영업시간|담당|회신|첨부|일정|회의|시안|문의|귀사|당사/.test(text);

/** 글을 다 살핀 뒤에 보이는 카드. changed 는 글이 달라졌는지, noted 는 장부에 적은 글인지, less 는 대 본 답과 겹치는 어절이 몇에서 몇으로 줄었는지다. */
export function finished(r: Reading, start: Outset, { changed = false, noted = false, less = undefined as [name: string, before: number, after: number] | undefined } = {}): string {
  const again = `<button type="button" data-do="paste" class="${changed ? slip : "bg-ink text-paper hover:bg-pen min-h-11 px-5 font-semibold transition-colors"}">${r.trouble ? "내 글 붙이기" : "다른 글 붙이기"}</button>`;
  if (r.trouble) return `<p class="font-serif text-xl leading-8">${tally(r)}</p><p class="text-pencil mt-3">후기, 공지, 상세페이지, 메일처럼 내 이름으로 낼 글이면 된다.</p><div class="mt-5">${again}</div>`;
  const [sails, tale] = [afloat(r, start), isTale(r.text)];
  const short = !sails && !start.red;
  const mended = Math.max(0, start.red - r.kept);
  const title = short ? "그을 데가 없다" : !start.red ? "빨간 줄이 없다" : mended ? "사전에 있는 말은 다 봤다" : "모두 그대로 두었다";
  const what = short
    ? `사전에 있는 AI 말투가 없다. ${r.words}어절뿐이라 사람이 쓴 말투인지는 말하지 못한다.`
    : !start.red
      ? `사전에 있는 AI 말투가 하나도 나오지 않았다. ${BLIND}`
      : r.kept
        ? `${mended ? `${mended}곳을 고치고 ${r.kept}곳은 그대로 두었다` : `빨간 줄 ${r.kept}곳을 고치지 않았다`}.${!sails ? "" : r.ri ? ` 사람 말까지 ${r.ri}리 남은 자리다.` : " 배는 뭍에 닿았다."} 내가 늘 쓰는 말이어서 두었으면 그걸로 됐다.`
        : `빨간 줄 ${start.red}곳을 ${sails ? `지우고 ${start.ri ? `${start.ri}리를 건너 ` : ""}뭍에 닿았다` : "지웠다"}. 사전에 없는 상투어는 남아 있을 수 있다. 가게나 회사 이름을 바꿔도 말이 되는 문장이 있으면 한 번 더 고친다.`;
  const heads = r.saram.slice(0, 6).map((s) => `<span class="whitespace-nowrap">‘${esc(s.said)}’</span>`).join(", ");
  const own = r.saram.length
    ? `사람이 AI보다 훨씬 자주 쓰는 말이 들어 있다: ${heads}${r.saram.length > 6 ? " …" : ""}.`
    : tale && `사람 냄새가 나는 말은 아직 없다. ${["deorago", "geureonde", "neyo", "amuteun"].filter((id) => rarest.includes(id)).slice(0, 2).map((id) => `<span class="whitespace-nowrap">‘${headOf(id)}’</span>`).join(", ")} 같은 말은 AI 답 100편에 한 편이 안 나온다.`;
  return `
${mended ? `<p class="text-pen border-pen animate-stamp font-serif float-right -mt-1 ml-4 flex size-20 -rotate-9 items-center justify-center rounded-full border-3 text-2xl leading-none font-black" aria-hidden="true">교료</p>` : ""}
<h2 class="font-serif text-2xl leading-tight font-black">${title}</h2>
<p class="mt-3">${what}</p>
${less ? `<p class="mt-3">${less[0]} 답에 다시 대 보니 겹치는 말이 ${less[1]}어절에서 <b class="text-pen font-semibold">${less[2]}어절</b>로 줄었다. <button type="button" data-do="against" class="hover:text-pen underline underline-offset-4">종이에서 보기</button></p>` : ""}
<div class="mt-5 flex flex-wrap gap-2">
  ${changed ? `<button type="button" data-do="copy" class="bg-ink text-paper hover:bg-pen min-h-11 px-5 font-semibold transition-colors">고친 글 복사</button>` : again}
  ${sails && start.ri > r.ri ? `<button type="button" data-do="picture" class="${slip}">뱃길 그림 저장</button>` : ""}
</div>
${own ? `<p class="mt-5">${own} <a class="hover:text-pen whitespace-nowrap underline underline-offset-4" href="${base}/saram/">AI가 좀처럼 안 하는 말</a></p>` : ""}
${tale ? `<form data-add class="mt-4">
  <label for="more">겪은 일을 한 줄 보탠다</label>
  <span class="border-ink mt-1 flex items-end border-b">
    <input id="more" name="own" autocomplete="off" enterkeyhint="done" placeholder="-더라고요, -던데요로 끝나는 문장" class="placeholder:text-pencil/80 min-w-0 flex-1 bg-transparent py-2 text-base outline-none" />
    <button class="hover:text-pen min-h-11 px-3 font-semibold">보태기</button>
  </span>
</form>` : ""}
${noted ? `<p class="mt-5"><a class="hover:text-pen underline underline-offset-4" href="#ledger">장부에 적었다. 그동안 내 글에 묻어 온 말 보기</a></p>` : ""}
<p class="text-pencil mt-4 text-sm">${day(desk.week)} 주의 답으로 센 사전이다. 쓸 만했다면 <a class="text-ink hover:text-pen underline underline-offset-4" href="https://github.com/gyulbbe/ai-saturi" target="_blank" rel="noopener">GitHub에 별</a>을 달아 둔다.</p>`;
}
