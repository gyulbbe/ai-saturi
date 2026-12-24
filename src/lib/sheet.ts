// 교정지를 그리는 함수들. 첫 화면은 서버에서, 고친 뒤에는 브라우저에서 같은 함수로 그린다.

import { accent, fixes, hangulRatio, josa, locate, rarity, scan, scanHuman } from "../../engine/index.mjs";
import { LANDS } from "../../scripts/lib/models.mjs";
import deskFile from "../../data/stats/desk.json";
import type { Answer } from "./samples";

type LandId = "chatgpt" | "claude" | "gemini" | "google" | "naver-tab" | "naver-brief";
type Word = { share: number[]; human: number; grade: "red" | "pencil" | "none"; quote?: [LandId, string, number, number, string, string] };
type Entry = { id: string; head: string; kind: string; mean: string; ask?: string; pen?: string; pair?: string };
export type Fix = { kind: "바꾸기" | "빼기" | "문장 빼기"; label: string; from: number; to: number; insert: string; only?: string };
export type Mark = { id: string; key: string; from: number; to: number; parts: [number, number][]; text: string; entry: Entry; red: boolean; fixes: Fix[]; how: "swap" | "cut" | "ask"; pen: string };
export type Reading = {
  text: string;
  words: number;
  marks: Mark[];
  red: number;
  /** 기계가 바로 고칠 수 있는 자리 */
  ready: number;
  per100: number;
  rare: number;
  weights: Record<string, number>;
  best: LandId | "saram";
  sure: boolean;
  at: [number, number];
  ri: number;
  saram: { id: string; head: string }[];
  trouble: "" | "empty" | "foreign" | "long";
};

const desk = deskFile as unknown as {
  week: string;
  answers: number;
  words: Record<string, Word>;
  saram: Record<string, { share: number[]; human: number }>;
  curve: [number, number][];
  profile: { ids: string[]; rates: Record<string, { per10k: number[] }> };
  anchors: Record<string, [number, number]>;
  ri: Record<string, number>;
};
export const WEEK = desk.week;
export const ANSWERS = desk.answers;
export const LONGEST = 20000;
const IDS = [...LANDS.map((l: { id: string }) => l.id), "saram"];
export const landName = (id: string) => LANDS.find((l: { id: string }) => l.id === id)?.name ?? "사람";
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const n1 = (n: number) => (n >= 10 ? String(Math.round(n)) : n >= 1 ? n.toFixed(1).replace(/\.0$/, "") : n > 0 && n < 0.1 ? "0.1 밑" : n.toFixed(1).replace(/^0\.0$/, "0"));
const day = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${y}년 ${m}월 ${d}일`; };
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** 줄 그을 자리. kept 는 글쓴이가 살려 두기로 한 말이다. */
function marksIn(text: string, kept: ReadonlySet<string> = new Set()): Mark[] {
  const hits = scan(text) as { id: string; from: number; to: number; parts: [number, number][]; text: string; entry: Entry }[];
  const marks: Mark[] = [];
  for (const hit of hits) {
    const { grade } = desk.words[hit.id];
    const key = `${hit.id}|${hit.text}`;
    if (grade === "none" || kept.has(key)) continue;
    const list = fixes(text, hit) as Fix[];
    const first = list[0];
    // 문장째 지우는 일은 기계가 정하지 않고 묻는다.
    const how = hit.entry.pen || !first || first.only || first.kind === "문장 빼기" ? "ask" : first.kind === "바꾸기" ? "swap" : "cut";
    const pen = hit.entry.pen ?? (how === "swap" ? first.label : how === "cut" ? "" : first?.kind === "문장 빼기" ? "꼭 할 말?" : "어떻게?");
    marks.push({ id: hit.id, key, from: hit.from, to: hit.to, parts: hit.parts, text: hit.text, entry: hit.entry, red: grade === "red", fixes: list, how, pen });
  }
  return marks;
}

/** 글을 읽어 줄 그을 자리와 억양, 배가 뜰 자리를 낸다. */
export function read(text: string, kept: ReadonlySet<string> = new Set()): Reading {
  const long = text.length > LONGEST;
  const marks = long ? [] : marksIn(text, kept);
  const red = marks.filter((m) => m.red);
  const { words, per100 } = accent(text, red);
  const { weights, best, sure } = locate(red, words, desk.profile, IDS);
  const landed = red.length === 0;
  const mix = (axis: 0 | 1) => IDS.reduce((s, id) => s + weights[id] * desk.anchors[id][axis], 0);
  const heads = new Map((scanHuman(text) as { id: string; entry: Entry }[]).map((h) => [h.id, h.entry.head]));
  return {
    text,
    words,
    marks,
    red: red.length,
    ready: red.filter((m) => m.how !== "ask").length,
    per100,
    rare: rarity(per100, desk.curve),
    weights,
    best: landed ? "saram" : best,
    sure,
    at: landed ? desk.anchors.saram : [mix(0), mix(1)],
    ri: landed ? 0 : Math.round(IDS.reduce((s, id) => s + weights[id] * desk.ri[id], 0)),
    saram: [...heads].map(([id, head]) => ({ id, head })),
    trouble: long ? "long" : words === 0 ? "empty" : hangulRatio(text) < 0.3 ? "foreign" : "",
  };
}

const HOW = {
  swap: "pen-strike pen-note",
  cut: "pen-strike pen-tail pen-note",
  ask: "pen-wave pen-note",
};

/** 글에 조각을 끼운다. 한 자리가 두 조각이면(굵은 글씨의 별표) 뒤 조각에는 돼지꼬리만 단다. */
function weave(text: string, marks: Mark[], piece: (m: Mark, i: number, style: string, first: boolean) => string): string {
  const parts = marks.flatMap((m, i) => m.parts.map(([from, to], k) => ({ m, i, from, to, first: k === 0, last: k === m.parts.length - 1 }))).sort((a, b) => a.from - b.from);
  let html = "";
  let at = 0;
  for (const { m, i, from, to, first, last } of parts) {
    const style = !m.red ? "pencil-line" : last ? HOW[m.how] : "pen-strike";
    html += `${esc(text.slice(at, from))}<span ${piece(m, i, style, first)}>${esc(text.slice(from, to))}</span>`;
    at = to;
  }
  return html + esc(text.slice(at));
}

/** 거울 층의 글. 줄 그은 자리마다 누를 수 있는 조각을 둔다. */
export function paint(text: string, marks: Mark[], active = -1): string {
  const html = weave(text, marks, (m, i, style, first) => {
    const label = m.red ? `${tidy(m.text)}. ${m.how === "swap" ? `고칠 말 ${m.pen}` : m.how === "cut" ? "빼도 되는 말" : m.pen}` : `${tidy(m.text)}. 연필 줄`;
    const role = first ? `role="button" tabindex="0" ${m.red && m.pen ? `data-pen="${esc(m.pen)}"` : ""} aria-label="${esc(label)}"` : `aria-hidden="true"`;
    return `${role} data-i="${i}" style="--n:${i}" class="relative cursor-pointer rounded-sm transition-colors ${style} ${i === active ? "bg-blot" : "hover:bg-blot/70"}"`;
  });
  return `${html}\u200b`;
}

/** 글 속에 섞어 보일 때 쓰는, 누를 수 없는 빨간 펜. only 를 주면 그 표제어만 긋는다. */
export function pen(text: string, only?: string): string {
  const marks = marksIn(text).filter((m) => (only ? m.id === only : m.red));
  return weave(text, marks, (m, _, style, first) => `${first && m.pen ? `data-pen="${esc(m.pen)}"` : ""} class="relative ${style}"`);
}
/** 첫 번째 고칠 말로 고친 글. 물어봐야 고칠 수 있으면 null */
export function mended(text: string, only: string): string | null {
  const m = marksIn(text).find((x) => x.id === only);
  const fix = m?.fixes.find((f) => !f.only && f.kind !== "문장 빼기");
  return fix ? text.slice(0, fix.from) + fix.insert + text.slice(fix.to) : null;
}

/** 교정지 아래 한 줄 */
export function tally(r: Reading): string {
  if (r.trouble === "empty") return "빈 종이다. 고칠 글을 붙이면 줄을 긋는다.";
  if (r.trouble === "foreign") return "한글이 거의 없다. 이 사전은 한국어 말투만 안다.";
  if (r.trouble === "long") return `글이 ${LONGEST.toLocaleString("ko-KR")}자를 넘는다. 나눠서 붙인다.`;
  const words = `${r.words.toLocaleString("ko-KR")}어절`;
  if (!r.red) return `${words}에 빨간 줄이 없다.`;
  const ask = r.red - r.ready;
  return `${words}에 빨간 줄 <b class="text-pen font-semibold">${r.red}곳</b>${r.ready && ask ? `. 바로 고칠 곳 ${r.ready}, 내가 답할 곳 ${ask}` : ""}`;
}

/** 배가 지금 어디 떠 있는지 */
export function whereabouts(r: Reading): string {
  if (r.trouble) return "글을 붙이면 배가 뜬다.";
  if (!r.red) return "뭍에 닿았다. AI 말투로 잰 말이 남아 있지 않다.";
  if (r.words < 40) return `뭍까지 ${r.ri}리. 40어절이 안 되는 글이라 어느 섬 말씨인지는 말하지 않는다.`;
  const [a, b] = IDS.filter((id) => id !== "saram").sort((x, y) => r.weights[y] - r.weights[x]);
  if (r.best === "saram") return `뭍이 보인다. ${r.ri}리 남았다.`;
  if (r.sure) return `<b class="font-semibold">${landName(a)} 섬</b> 말씨에 가장 가깝다. 뭍까지 ${r.ri}리.`;
  return `<b class="font-semibold">${landName(a)} 섬</b>${josa(landName(a) + " 섬", "와")} ${landName(b)} 섬 사이에 떠 있다. 뭍까지 ${r.ri}리.`;
}

export function rareness(r: Reading): string {
  if (r.trouble || !r.red) return "";
  if (r.rare >= 200) return "사람이 쓴 글에도 이만큼은 흔히 나온다.";
  if (r.rare < 1) return "사람 글 1,000편을 재도 이만큼 짙은 글은 한 편 있을까 말까 하다.";
  return `사람 글 1,000편을 재면 이만큼 짙은 글은 ${Math.round(r.rare)}편 나온다.`;
}

// ── 낱말 카드 ───────────────────────────────────────────────────────

/** 여섯 AI 와 사람의 비율 막대. 숫자를 바로 옆에 적으므로 축과 범례가 없다. */
export function bars(share: number[], human: number, { wide = false } = {}): string {
  const rows = LANDS.map((l: { id: string; name: string }, i: number) => ({ name: l.name, value: share[i], me: false })).sort((a: { value: number }, b: { value: number }) => b.value - a.value);
  rows.push({ name: "사람 글", value: human, me: true });
  const top = Math.max(...rows.map((r: { value: number }) => r.value), 1);
  return `<dl class="grid ${wide ? "grid-cols-[8.5rem_1fr]" : "grid-cols-[7.25rem_1fr]"} gap-x-3 text-sm leading-6">${rows
    .map(
      (r: { name: string; value: number; me: boolean }) => `<dt class="${r.me ? "border-hair mt-1.5 border-t pt-1.5 font-semibold" : ""} whitespace-nowrap">${r.name}</dt><dd class="flex items-center gap-2 ${r.me ? "border-hair mt-1.5 border-t pt-1.5" : ""}"><span class="h-2 rounded-r-xs ${r.me ? "bg-pen" : "bg-ink"}" style="width:calc((100% - 3.5rem)*${(r.value / top).toFixed(4)});min-width:2px"></span><span class="tabular-nums ${r.me ? "font-semibold" : ""}">${n1(r.value)}</span></dd>`,
    )
    .join("")}</dl>`;
}

export const questionUrl = (slug: string) => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;

/** 왜 그었는지. 넓은 화면에서는 교정지 아래, 휴대폰에서는 카드 안에 놓인다. */
export function evidence(r: Reading, active: number): string {
  const m = r.marks[active];
  if (!m) return "";
  const { id } = m;
  const w = desk.words[id];
  const top = Math.max(...w.share);
  const times = top / Math.max(w.human, 0.1);
  const lead = w.human < 0.05 ? "사람 글에서는 거의 찾지 못했다." : times >= 1.5 ? `가장 자주 쓰는 섬은 사람의 ${times >= 10 ? Math.round(times) : times.toFixed(1)}배로 쓴다.` : "";
  const [land, text, from, to, slug, question] = w.quote ?? [];
  const quote = slug
    ? `<figure class="text-[0.95rem]"><blockquote class="font-serif leading-7">“${esc(text!.slice(0, from))}<mark class="pencil-line bg-transparent text-inherit">${esc(text!.slice(from, to))}</mark>${esc(text!.slice(to))}”</blockquote><figcaption class="text-pencil mt-1 text-sm">${landName(land!)}, ‘${esc(question!)}’에 한 답. <a class="text-ink hover:text-pen underline underline-offset-4" href="${questionUrl(slug)}" target="_blank" rel="noopener">GenRank.com에서 이 질문 보기</a></figcaption></figure>`
    : "";
  return `<h2 class="font-semibold">‘${esc(m.entry.head)}’에 왜 줄을 그었나</h2><div class="mt-3 grid gap-x-12 gap-y-5 @xl:grid-cols-2"><div><h3 class="text-pencil mb-2 text-sm">답 100편 가운데 몇 편에 나오나</h3>${bars(w.share, w.human)}</div><div class="space-y-4">${quote}<p class="text-[0.95rem]">${lead} <a class="hover:text-pen underline underline-offset-4" href="${base}/word/${id}/">이 말의 낱말 쪽 보기</a></p><p class="text-pencil text-sm">${day(desk.week)} 주, 여섯 AI의 답 ${desk.answers.toLocaleString("ko-KR")}편. <span class="whitespace-nowrap">출처: <a class="text-ink hover:text-pen underline underline-offset-4" href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a></span></p></div></div>`;
}

const slip = "border-ink hover:bg-blot flex min-h-11 items-center border px-3.5 py-1 text-left transition-colors";

/** 고칠 말이 적힌 쪽지. 바꿀 말은 손글씨로 보인다. */
function slips(m: Mark, answer?: Answer): string {
  const out: string[] = [];
  if (answer) out.push(`<button type="button" data-do="answer" class="${slip} border-pen w-full flex-wrap gap-x-3"><span class="text-pencil text-sm">글쓴이의 대답</span><span class="font-pen text-pen text-[1.6rem] leading-8">${esc(answer.to)}</span></button>`);
  m.fixes.forEach((f, i) => {
    out.push(
      f.kind === "바꾸기"
        ? `<button type="button" data-do="fix" data-n="${i}" class="${slip} gap-2"><span class="font-pen text-pen text-[1.6rem] leading-8">${esc(f.label)}</span>${f.only ? `<span class="text-pencil text-sm">${f.only}</span>` : ""}</button>`
        : `<button type="button" data-do="fix" data-n="${i}" class="${slip}">${f.label}</button>`,
    );
  });
  return out.join("");
}

export const STEPS = `<button type="button" data-do="prev" aria-label="앞 자리" class="hover:text-pen grid size-10 place-items-center text-xl">←</button><button type="button" data-do="next" aria-label="다음 자리" class="hover:text-pen grid size-10 place-items-center text-xl">→</button>`;

export function card(r: Reading, active: number, answer?: Answer): string {
  const m = r.marks[active];
  const red = r.marks.filter((x) => x.red);
  const order = m.red ? `<span class="tabular-nums">${red.indexOf(m) + 1} / ${red.length}</span>` : "연필 줄";
  return `
<header class="flex items-baseline gap-x-3">
  <h2 class="font-serif text-2xl leading-tight font-black">${esc(m.entry.head)}</h2>
  <p class="text-pencil text-sm whitespace-nowrap">${m.entry.kind}</p>
  <p class="text-pencil ml-auto text-sm whitespace-nowrap">${order}</p>
  <span class="max-desk:hidden -my-2 -mr-2 flex">${STEPS}</span>
</header>
<p class="mt-2 leading-7">${m.red ? "" : "사람도 쓰는 말이라 연필로만 그었다. "}${esc(m.entry.mean)}</p>
<div class="mt-4 flex flex-wrap gap-2">${slips(m, answer)}<button type="button" data-do="keep" class="${slip} border-hair">그대로 두기</button></div>
<form data-write class="mt-4">
  <label class="text-[0.95rem]" for="own">${esc(m.entry.ask ?? "다른 말로 쓰면?")}</label>
  <span class="border-ink mt-1 flex items-end border-b">
    <input id="own" name="own" autocomplete="off" enterkeyhint="done" placeholder="‘${esc(tidy(m.text).slice(0, 14))}’ 자리에 쓸 말" class="placeholder:text-pencil/80 min-w-0 flex-1 bg-transparent py-2 text-base outline-none" />
    <button class="hover:text-pen min-h-11 px-3 font-semibold">넣기</button>
  </span>
</form>`;
}

/** 빨간 줄을 다 지운 뒤에 보이는 카드 */
export function finished(r: Reading, first: number): string {
  if (r.trouble) return `<p class="font-serif text-xl leading-8">${tally(r)}</p><p class="text-pencil mt-3">후기, 공지, 상세페이지, 메일처럼 내 이름으로 낼 글이면 된다.</p>`;
  const heads = r.saram.slice(0, 6).map((s) => `‘${esc(s.head)}’`).join(", ");
  const own = r.saram.length
    ? `<p class="mt-3">사람이 즐겨 쓰는 말은 ${r.saram.length}가지 들었다. ${heads}${r.saram.length > 6 ? " …" : ""}</p>`
    : `<p class="mt-3">겪은 티가 나는 말은 하나도 없다. AI는 겪은 일이 없어서 ‘-더라고요’를 쓰지 못한다.</p>`;
  return `
<p class="text-pen border-pen animate-stamp font-serif float-right -mt-1 ml-4 grid size-20 -rotate-9 place-items-center rounded-full border-3 text-2xl font-black" aria-hidden="true">교료</p>
<h2 class="font-serif text-2xl leading-tight font-black">${first ? "교정을 마쳤다" : "그을 데가 없다"}</h2>
<p class="mt-3">${first ? `빨간 줄 ${first}곳을 모두 지우고 뭍에 닿았다.` : "AI 말투로 잰 말이 하나도 나오지 않았다. AI가 쓴 글이 아니라는 뜻은 아니다."}</p>
${own}
<form data-add class="mt-4">
  <label for="more">후기라면 겪은 일 한 줄을 보탠다</label>
  <span class="border-ink mt-1 flex items-end border-b">
    <input id="more" name="own" autocomplete="off" enterkeyhint="done" placeholder="-더라고요, -던데요로 끝나는 문장" class="placeholder:text-pencil/80 min-w-0 flex-1 bg-transparent py-2 text-base outline-none" />
    <button class="hover:text-pen min-h-11 px-3 font-semibold">보태기</button>
  </span>
</form>
<div class="mt-6 flex flex-wrap gap-2">
  <button type="button" data-do="copy" class="bg-ink text-paper hover:bg-pen min-h-11 px-5 font-semibold transition-colors">고친 글 복사</button>
  ${first ? `<button type="button" data-do="picture" class="${slip}">뱃길 그림 저장</button>` : ""}
</div>
<p class="text-pencil mt-4 text-sm">사전은 매주 새 답으로 다시 센다. 쓸 만했다면 <a class="text-ink hover:text-pen underline underline-offset-4" href="https://github.com/gyulbbe/ai-saturi" target="_blank" rel="noopener">GitHub에 별</a>을 달아 둔다.</p>`;
}
