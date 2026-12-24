// 교정 엔진. 글을 받아 AI 말투가 있는 자리를 찾고, 고칠 말을 내고, 얼마나 짙은지 잰다.
// 브라우저와 Node 에서 똑같이 돌며, 글을 어디로도 보내지 않는다.

import { repairJosa } from "./hangul.mjs";
import { CUT, DROP, HUMAN, WORDS } from "./lexicon.mjs";
import { countWords, flatten } from "./normalize.mjs";

const globals = new WeakMap();
const globalOf = (re) => {
  if (!globals.has(re)) globals.set(re, new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"));
  return globals.get(re);
};

/** 한 표제어가 글에 나온 자리를 모두 찾는다. */
export function findAll(entry, flat) {
  const re = globalOf(entry.find);
  re.lastIndex = 0;
  const hits = [];
  for (let m; (m = re.exec(flat)); ) {
    if (m[0] === "") {
      re.lastIndex++;
      continue;
    }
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

function sentenceAt(text, from, to) {
  let start = from;
  while (start > 0 && !(text[start - 1] === "\n" || (/[.!?…]/.test(text[start - 1]) && /\s/.test(text[start] ?? "")))) start--;
  while (start < from && /\s/.test(text[start])) start++;
  let end = to;
  if (!/[.!?…]$/.test(text.slice(from, to))) while (end < text.length && text[end] !== "\n" && !(/[.!?…]/.test(text[end]) && /\s|$/.test(text[end + 1] ?? ""))) end++;
  while (end < text.length && /[.!?…"')\]]/.test(text[end])) end++;
  return [start, end];
}

/** 고친 뒤 남는 겹친 빈칸과 짝 없는 문장 부호를 다듬는다. */
function cutRange(text, from, to) {
  let a = from;
  let b = to;
  if (/^[,:]/.test(text.slice(b))) b++;
  while (text[b] === " " && (a === 0 || /[\s(]/.test(text[a - 1]))) b++;
  if (a > 0 && text[a - 1] === " " && (b >= text.length || /[\s.,!?)]/.test(text[b]))) a--;
  return [a, b];
}

const bred = new Map();
/**
 * 고쳐 넣은 말이 그 자리에 없던 줄을 새로 부르는지. "확인하는 것이 좋습니다"를 "확인하세요"로 고치면 또 AI 말투가 된다.
 * 긴 말에 가려 있다가 드러난 줄은 세지 않는다. 글이 길어도 빠르도록 둘레 16자만 보고, 한 번 본 자리는 외워 둔다.
 */
function breeds(text, hit, fix) {
  const before = text.slice(Math.max(0, fix.from - 16), fix.from);
  const old = text.slice(fix.from, fix.to);
  const after = text.slice(fix.to, fix.to + 16);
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
 * @returns {Array<{label:string, from:number, to:number, insert:string, only?:string, kind:"바꾸기"|"빼기"|"문장 빼기"}>}
 */
export function fixes(text, hit) {
  const out = [];
  for (const rule of hit.entry.fix ?? []) {
    let to = typeof rule === "function" ? rule(hit.m) : rule;
    let only, label;
    if (to && typeof to === "object") ({ to, only, label } = to);
    if (!to) continue;
    if (to === CUT) {
      const [from, end] = cutRange(text, hit.from, hit.to);
      out.push({ kind: "빼기", label: label ?? "이 말 빼기", from, to: end, insert: "" });
    } else if (to === DROP) {
      const [from, end] = cutRange(text, ...sentenceAt(text, hit.from, hit.to));
      out.push({ kind: "문장 빼기", label: "문장째 빼기", from, to: end, insert: "" });
    } else {
      const insert = to.replace(/\$(\d)/g, (_, n) => hit.m[n] ?? "");
      if (insert === hit.text) continue;
      const [particle, length] = /[가-힣]$/.test(insert) ? repairJosa(insert, text.slice(hit.to)) : ["", 0];
      let from = hit.from;
      let end = hit.to + length;
      // 문장 부호로 바꿀 때는 둘레의 빈칸까지 삼킨다. "가게 — 주인" → "가게, 주인"
      if (/^[,.]/.test(insert)) while (text[from - 1] === " ") from--;
      if (/\s$/.test(insert)) while (text[end] === " ") end++;
      const fix = { kind: label ? "빼기" : "바꾸기", label: label ?? (insert.trim() || insert), from, to: end, insert: insert + particle, ...(only && { only }) };
      if (label || !breeds(text, hit, fix)) out.push(fix);
    }
  }
  return out;
}

export const applyFix = (text, fix) => text.slice(0, fix.from) + fix.insert + text.slice(fix.to);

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
