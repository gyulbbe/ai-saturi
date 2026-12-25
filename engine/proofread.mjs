// 교정 엔진. 글을 받아 AI 말투가 있는 자리를 찾고, 고칠 말을 내고, 얼마나 짙은지 잰다.
// 브라우저와 Node 에서 똑같이 돌며, 글을 어디로도 보내지 않는다.

import { repairJosa, repairLead } from "./hangul.mjs";
import { CUT, DEGREE, DROP, HUMAN, WORDS } from "./lexicon.mjs";
import { countWords, flatten } from "./normalize.mjs";

const globals = new WeakMap();
const globalOf = (re) => {
  if (!globals.has(re)) globals.set(re, new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"));
  return globals.get(re);
};

/** 작품과 글, 법의 이름. 『다만 악에서 구하소서』의 "다만"은 글쓴이의 말투가 아니다. */
const NAME = /[『《「〈][^『』《》「」〈〉\n]{1,60}[』》」〉]/g;
let [seen, names] = ["", []];
const namesIn = (flat) => {
  if (seen !== flat) [seen, names] = [flat, Array.from(flat.matchAll(NAME), (m) => [m.index, m.index + m[0].length])];
  return names;
};

/** 한 표제어가 글에 나온 자리를 모두 찾는다. 이름 안에 든 말은 건너뛴다. */
export function findAll(entry, flat) {
  const re = globalOf(entry.find);
  re.lastIndex = 0;
  const hits = [];
  for (let m; (m = re.exec(flat)); ) {
    if (m[0] === "") {
      re.lastIndex++;
      continue;
    }
    if (namesIn(flat).some(([from, to]) => m.index >= from && m.index + m[0].length <= to)) continue;
    if (!entry.test || entry.test(m)) hits.push(m);
  }
  return hits;
}

const overlaps = (a, b) => a.parts.some(([from, to]) => b.parts.some(([start, end]) => from < end && start < to));
const size = (hit) => hit.parts.reduce((n, [from, to]) => n + to - from, 0);

/**
 * 글에서 AI 말투를 찾는다. 자리가 겹치면 긴 쪽을 남긴다.
 * parts 는 실제로 줄이 그어지는 조각이다. **굵게**는 별표 두 쌍만 차지해서 그 안의 말에도 따로 줄을 그을 수 있다.
 * @param {string} text
 * @param {{words?: Array}} [options] 쓸 표제어를 바꿀 때
 */
export function scan(text, { words = WORDS } = {}) {
  const flat = flatten(text);
  const found = [];
  for (const entry of words) {
    for (const m of findAll(entry, flat)) {
      const lead = m[0].length - m[0].trimStart().length;
      const body = m[0].trim();
      const from = m.index + lead;
      const to = from + body.length;
      const parts = entry.edge ? [[from, from + entry.edge], [to - entry.edge, to]] : [[from, to]];
      found.push({ entry, id: entry.id, from, to, parts, text: text.slice(from, to), m });
    }
  }
  found.sort((a, b) => size(b) - size(a) || a.from - b.from);
  const kept = [];
  for (const hit of found) if (!kept.some((k) => overlaps(hit, k))) kept.push(hit);
  return kept.sort((a, b) => a.from - b.from);
}

/** 글에 든 사람 말 */
export function scanHuman(text, { words = HUMAN } = {}) {
  const flat = flatten(text);
  return words.flatMap((entry) => findAll(entry, flat).map((m) => ({ entry, id: entry.id, from: m.index, to: m.index + m[0].length, text: text.slice(m.index, m.index + m[0].length) }))).sort((a, b) => a.from - b.from);
}

/** 그 자리가 든 문장의 처음과 끝. 줄이 바뀌면 문장도 끝난 것으로 본다. */
export function sentenceAt(text, from, to) {
  let start = from;
  while (start > 0 && !(text[start - 1] === "\n" || (/[.!?…]/.test(text[start - 1]) && /\s/.test(text[start] ?? "")))) start--;
  while (start < from && /\s/.test(text[start])) start++;
  let end = to;
  if (!/[.!?…]$/.test(text.slice(from, to))) while (end < text.length && text[end] !== "\n" && !(/[.!?…]/.test(text[end]) && /\s|$/.test(text[end + 1] ?? ""))) end++;
  while (end < text.length && /[.!?…"')\]]/.test(text[end])) end++;
  return [start, end];
}

/** 문장 앞쪽에 알릴 것이 적혀 있는지. 숫자가 있거나 말이 한 번 매듭지어져 있으면 그렇다고 본다. */
const FACT = /\d|[가-힣](?:며|(?<!드릴 테|드리)니까?|지만|는데)[,\s]|[가-힣][고서](?:,|\s+\S)|(?:않|없|있|많|적|좋)[아어][,\s]/;

const PAIRS = [["**", "**"], ["__", "__"], ['"', '"'], ["'", "'"], ["“", "”"], ["‘", "’"], ["(", ")"], ["[", "]"]];

/**
 * 뺄 자리를 다듬는다. 겹친 빈칸과 짝 없는 문장 부호, 속이 빈 따옴표, 이을 말이 없어진 "및"을 함께 빼고, 줄에 기호만 남으면 그 줄을 지운다.
 * 낱말 가운데를 잘라 조사만 남기게 되면 null 을 준다. "체크리스트를"에서 체크리스트만 뺄 수는 없다.
 */
function cutRange(text, from, to) {
  if (/[가-힣]/.test(text[to - 1]) && /[가-힣]/.test(text[to] ?? "")) return null;
  let [a, b] = [from, to];
  const mark = () => (b += /^(?:,| ?:)?/.exec(text.slice(b, b + 2))[0].length);
  mark();
  for (let pair; (pair = PAIRS.find(([open, close]) => text.slice(a - open.length, a) === open && text.startsWith(close, b))); mark()) [a, b] = [a - pair[0].length, b + pair[1].length];
  // "결과 요약 및 핵심 정리"에서 뒤쪽을 빼면 "및"이 홀로 남는다.
  if (/^\s*(?:$|[\n.!?)\]])/.test(text.slice(b, b + 4))) a -= / (?:및|그리고) $/.exec(text.slice(Math.max(0, a - 6), a))?.[0].trimStart().length ?? 0;
  while (text[b] === " " && (a === 0 || /[\s(["'“‘*#_>]/.test(text[a - 1]))) b++;
  if (text[a - 1] === " " && (b >= text.length || /[\s.,!?)\]”’]/.test(text[b]))) a--;
  const start = text.lastIndexOf("\n", a - 1) + 1;
  const end = text.indexOf("\n", b) < 0 ? text.length : text.indexOf("\n", b);
  if (/[\p{L}\p{N}]/u.test(text.slice(start, a).replace(/^\s*\d{1,2}[.)]\s*/, "") + text.slice(b, end))) return [a, b];
  if (end === text.length) return [Math.max(0, start - 1), end];
  b = end + 1;
  if (start === 0 || text.slice(start - 2, start) === "\n\n") while (text[b] === "\n") b++;
  return [start, b];
}

const bred = new Map();
/**
 * 고쳐 넣은 말이 그 자리에 없던 줄을 새로 부르는지. "확인하는 것이 좋습니다"를 "확인하세요"로 고치면 또 AI 말투가 된다.
 * 긴 말에 가려 있다가 드러난 줄은 세지 않는다. 글이 길어도 빠르도록 둘레 16자만 보고, 한 번 본 자리는 외워 둔다.
 */
function breeds(text, hit, fix) {
  const line = text.lastIndexOf("\n", fix.from - 1) + 1;
  const start = Math.max(line, fix.from - 16);
  // 가운데를 자른 자리를 문장 첫머리나 끝으로 잘못 보지 않게 글자 하나를 덧댄다.
  const before = (start > line ? "가" : "") + text.slice(start, fix.from);
  const old = text.slice(fix.from, fix.to);
  const after = text.slice(fix.to, fix.to + 16) + (/[^\n]/.test(text[fix.to + 16] ?? "\n") ? "가" : "");
  const key = [hit.id, before, old, after, fix.insert].join("\u0000");
  if (!bred.has(key)) {
    if (bred.size > 4000) bred.clear();
    const [from, to] = [before.length, before.length + fix.insert.length];
    const fresh = scan(before + fix.insert + after).filter((h) => h.from < to && h.to > from);
    const hidden = fresh.length ? new Set(scan(before + old + after, { words: WORDS.filter((w) => w.id !== hit.id) }).map((h) => h.id)) : null;
    bred.set(key, fresh.some((h) => !hidden.has(h.id)));
  }
  return bred.get(key);
}

/**
 * 고칠 말 목록. 저마다 바뀔 자리(from, to)와 넣을 말(insert)을 갖는다.
 * only 는 고침이 맞는 때를 적은 말이고, quiet 는 별표를 떼는 것처럼 자국을 남기지 않을 고침이다.
 * @returns {Array<{label:string, from:number, to:number, insert:string, only?:string, quiet?:boolean, kind:"바꾸기"|"빼기"|"문장 빼기"}>}
 */
export function fixes(text, hit) {
  if (hit.members?.length > 1) return together(text, hit);
  const out = [];
  const add = (fix) => out.some((f) => f.from === fix.from && f.to === fix.to && f.insert === fix.insert) || out.push(hit.entry.all ? { ...fix, quiet: true } : fix);
  for (const rule of hit.entry.fix ?? []) {
    let to = typeof rule === "function" ? rule(hit.m) : rule;
    let only, label;
    let [back, ahead] = [0, 0];
    if (to && typeof to === "object") ({ to, only, label, back = 0, ahead = 0 } = to);
    if (!to) continue;
    if (to === CUT || to === DROP) {
      if (to === CUT && hit.entry.kind === "꾸밈말") back += DEGREE.exec(text.slice(0, hit.from - back))?.[0].length ?? 0;
      const range = cutRange(text, ...(to === DROP ? sentenceAt(text, hit.from, hit.to) : [hit.from - back, hit.to + ahead]));
      // "펌은 3시간이 걸리니 여유 있게 오세요"를 문장째 빼면 앞에 적은 시간까지 사라진다.
      if (range && to === DROP && FACT.test(text.slice(range[0], hit.from))) only = "앞에 적은 말까지 지워도 될 때만";
      if (range) add({ kind: to === DROP ? "문장 빼기" : "빼기", label: label ?? (to === DROP ? "문장째 빼기" : "이 말 빼기"), from: range[0], to: range[1], insert: "", ...(only && { only }) });
    } else {
      const insert = to.replace(/\$(\d)/g, (_, n) => hit.m[n] ?? "");
      if (insert === hit.text) continue;
      const [particle, length] = /[가-힣]$/.test(insert) ? repairJosa(insert, text.slice(hit.to + ahead)) : ["", 0];
      let from = hit.from - back;
      let end = hit.to + ahead + length;
      // 문장 부호로 바꿀 때는 둘레의 빈칸까지 삼킨다. "가게 — 주인" → "가게, 주인"
      if (/^[,.: ]/.test(insert)) while (text[from - 1] === " ") from--;
      if (/\s$/.test(insert)) while (text[end] === " ") end++;
      const [lead, head] = repairLead(text.slice(0, from), hit.text, insert);
      const fix = { kind: label ? "빼기" : "바꾸기", label: label ?? (insert.trim() || insert), from: from - lead, to: end, insert: head + insert + particle, ...(only && { only }) };
      if (label || !breeds(text, hit, fix)) add(fix);
    }
  }
  return out;
}

/** 묶은 자리를 한 번에 고친다. 저마다 첫 번째로 권하는 고침을 뒤에서부터 넣어 한 덩이로 만든다. steps 는 그 낱낱의 고침이다. */
function together(text, { entry, members }) {
  const each = members.map((hit) => fixes(text, hit)[0]).filter((fix, i, all) => fix && fix.from >= (all[i - 1]?.to ?? 0));
  if (!each.length) return [];
  const [from, to] = [each[0].from, each.at(-1).to];
  let insert = text.slice(from, to);
  for (const fix of each.reverse()) insert = insert.slice(0, fix.from - from) + fix.insert + insert.slice(fix.to - from);
  const only = each.find((fix) => fix.only)?.only;
  return [{ kind: "빼기", label: entry.all, from, to, insert, steps: each, ...(only && { only }) }];
}

/**
 * 글머리표와 별표처럼 한 글에 몇십 번 나오는 서식은 한 자리로 묶는다. 하나씩 떼게 하면 교정이 아니라 청소가 된다.
 * 묶인 자리는 members 를 갖고, parts 에는 흩어진 조각이 모두 든다.
 */
export function bundle(hits) {
  const groups = new Map();
  return hits.flatMap((hit) => {
    if (!hit.entry.all) return [hit];
    const group = groups.get(hit.id);
    if (group) {
      group.members.push(hit);
      group.parts.push(...hit.parts);
      return [];
    }
    groups.set(hit.id, { ...hit, parts: [...hit.parts], members: [hit] });
    return [groups.get(hit.id)];
  });
}

export const applyFix = (text, fix) => text.slice(0, fix.from) + fix.insert + text.slice(fix.to);

/** 큰따옴표 안인지. 남의 말을 옮긴 것이면 글쓴이라도 함부로 고칠 수 없다. */
export function inQuote(text, { from, to, entry }) {
  if (entry.all) return false;
  const line = flatten(text.slice(text.lastIndexOf("\n", from - 1) + 1, from));
  const after = flatten(/^[^\n]*/.exec(text.slice(to))[0]);
  return line.split('"').length % 2 === 0 && after.includes('"');
}

/** 줄 그은 자리 위에 적을 짧은 물음. 바로 고칠 말이 없거나 글쓴이가 정해야 할 때 쓴다. */
export function query(text, hit) {
  const first = fixes(text, hit)[0]?.kind;
  return hit.entry.pen ?? (first === "문장 빼기" ? "문장째 뺄까?" : hit.entry.or ?? (first === "빼기" ? "뺄까?" : "어떻게?"));
}

/** 묻지 않고 해도 되는 고침. 겪은 일을 적을 자리, 조건이 붙은 고침, 문장째 빼는 일, 옮겨 적은 말은 글쓴이가 정한다. */
export function sureFix(text, hit) {
  const first = hit.entry.pen || inQuote(text, hit) ? null : fixes(text, hit)[0];
  return first && !first.only && first.kind !== "문장 빼기" ? first : null;
}

/**
 * 묻지 않고 해도 되는 고침을 한꺼번에 한다. 누리집의 단추와 명령줄의 --fix 가 함께 쓴다.
 * 뒤에서부터 고치고, 이미 고친 자리와 겹치는 고침은 다음 바퀴에 다시 찾아 고친다. **굵게** 안의 말이 그렇다.
 * @param {string} text
 * @param {(hit: object) => boolean} [accept] 고쳐도 되는 줄인지
 * @param {(text: string) => string} [view] 코드 블록처럼 재지 않을 곳을 같은 길이로 가린 글
 * @returns {{text: string, count: number, steps: Array}} steps 는 넣은 차례대로 적은 고침이다
 */
export function mend(text, accept = () => true, view = (t) => t) {
  const steps = [];
  for (let round = 0; round < 5; round++) {
    const todo = scan(view(text)).filter(accept).map((hit) => sureFix(text, hit)).filter(Boolean).sort((a, b) => b.from - a.from || b.to - a.to);
    if (!todo.length) break;
    let edge = Infinity;
    for (const fix of todo) {
      if (fix.to > edge) continue;
      text = applyFix(text, fix);
      edge = fix.from;
      steps.push(fix);
    }
  }
  return { text, count: steps.length, steps };
}

/** 앞 글과 뒤 글이 다른 데 하나. 낱말 가운데에서 끊지 않는다. */
export function between(before, after) {
  const most = Math.min(before.length, after.length);
  let [lead, tail] = [0, 0];
  while (lead < most && before[lead] === after[lead]) lead++;
  while (tail < most - lead && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
  while (lead > 0 && /\S/.test(before[lead - 1])) lead--;
  while (tail > 0 && /\S/.test(before[before.length - tail])) tail--;
  return { from: lead, to: before.length - tail, insert: after.slice(lead, after.length - tail) };
}

/**
 * 고친 자리를 따라간다. 자리 { from, to, was } 는 지금 글의 from~to 가 본디 was 였다는 뜻이다.
 * 고침 하나를 넣고 난 뒤의 자리들을 준다. 맞닿은 자리는 하나로 합치고, 본디 글로 돌아온 자리는 지운다.
 * @param {Array<{from:number, to:number, was:string}>} spots
 * @param {string} text 고침을 넣기 앞의 글
 * @param {{from:number, to:number, insert:string, quiet?:boolean}} fix
 */
export function track(spots, text, { from, to, insert, quiet = false }) {
  const shift = insert.length - (to - from);
  if (quiet) {
    // 별표나 우물 정자를 떼도 그 안의 글은 그대로 남는다. 남은 글을 찾아 그 안에 있던 자리를 함께 옮긴다.
    const core = insert.replace(/^\[|\]$/g, "");
    const at = core ? text.slice(from, to).indexOf(core) : -1;
    const inside = (p) => from + insert.indexOf(core) + Math.min(Math.max(p - from - at, 0), core.length);
    const move = (p, edge) => (p <= from ? p : p >= to ? p + shift : at < 0 ? edge : inside(p));
    return spots.map((spot) => ({ ...spot, from: move(spot.from, from), to: move(spot.to, from + insert.length) }));
  }
  const apart = [];
  const near = [];
  for (const spot of spots) {
    if (spot.to < from) apart.push(spot);
    else if (spot.from > to) apart.push({ ...spot, from: spot.from + shift, to: spot.to + shift });
    else near.push(spot);
  }
  const first = Math.min(from, ...near.map((spot) => spot.from));
  const last = Math.max(to, ...near.map((spot) => spot.to));
  let was = "";
  let at = first;
  for (const spot of near) {
    was += text.slice(at, spot.from) + spot.was;
    at = spot.to;
  }
  was += text.slice(at, last);
  const now = text.slice(first, from) + insert + text.slice(to, last);
  // 빈칸만 달라진 자리는 자국을 남기지 않는다.
  if (now.trim() !== was.trim()) apart.push({ from: first, to: last + shift, was });
  return apart.sort((a, b) => a.from - b.from);
}

/** 억양. 100어절마다 AI 말투가 몇 군데인지 센다. */
export function accent(text, hits = scan(text)) {
  const words = countWords(text);
  return { words, marks: hits.length, per100: words ? (hits.length / words) * 100 : 0 };
}

/** 사람 글 1,000편 가운데 이보다 짙은 글이 몇 편인지. curve 는 stats 의 백분위 표다. */
export function rarity(per100, curve) {
  let i = 0;
  while (i < curve.length && curve[i][0] <= per100) i++;
  return i === 0 ? 1000 : curve[i - 1][1];
}
