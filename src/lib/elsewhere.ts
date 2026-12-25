// 딴 데서도 한 말을 그린다. 첫 화면 맨 앞에서 내 문장과 AI 의 문장을 맞댄 한 장, 빨간 줄 위의 손글씨(“앵무새에도 씀”), 카드에 쌓은 문장들이다.

import { alikes, joint, whole } from "../../engine/elsewhere.mjs";
import { josa } from "../../engine/index.mjs";
import { questionUrl } from "./links";
import { ANSWERS, day, esc, landAt, loud, WEEK, type Mark } from "./sheet";

/** 짝 하나. AI(land)가 question 에 답하며 쓴 문장 text 의 from~to 가 든 어절이 내 글과 글자까지 같다. times 는 그 어절이 그대로 나온 답이 몇 편인지다. */
export type Pair = { name: string; group: number; land: number; slug: string; question: string; text: string; from: number; to: number; times: number; score: number };
export type Pairs = Map<string, Pair>;
/** data/stats/elsewhere.json. topics 는 [물건, 질문 주소, 질문, 갈래], lines 는 [AI, topics 의 몇 번째, 문장] */
export type Kit = { week: string; answers: number; near: string[]; topics: [string, string, string, number][]; lines: [number, number, string][]; by: Record<string, [number, number, number, number][]> };

/** 줄 위에 적는 손글씨. 문장을 못 받아 짝이 없으면 고칠 말이나 되묻는 말을 적는다. */
export function noteOf(m: Mark, pairs?: Pairs): string {
  if (!pairs || m.quoted || m.count > 1) return m.pen;
  const pair = m.red && pairs.get(m.word);
  return pair ? `${pair.name}에도 씀` : "";
}

const LETTER = /[\p{L}\p{N}]/u;
/** 글의 폭. 한글 한 글자를 1 로 친다. */
const wide = (said: string) => [...said].reduce((sum, c) => sum + (/[가-힣]/.test(c) ? 1 : c === " " ? 0.3 : 0.6), 0);
/** 앞이나 뒤로 어절 단위로 room 만큼. 문장이 끝나거나 줄이 바뀌면 거기서 멈춘다. 빈칸과 문장 부호도 글에 있는 그대로 붙여 둔다. 둘째 값은 자리가 모자라 끊었는지다. */
function beside(text: string, at: number, step: -1 | 1, room: number): [string, boolean] {
  const line = (step < 0 ? text.slice(0, at).split("\n").at(-1)! : text.slice(at).split("\n")[0]).replace(/[*#]+/g, "");
  const chunks = line.match(step < 0 ? /\S+\s*/g : /\s*\S+/g) ?? [];
  if (step < 0) chunks.reverse();
  // 줄 그은 말에 바로 붙은 문장 부호와 토씨는 떼지 않는다.
  let out = chunks[0] && !(step < 0 ? /\s$/ : /^\s/).test(chunks[0]) ? chunks.shift()! : "";
  // “(안드로이드/아이폰)에”처럼 바로 붙은 토막이 줄보다 길면 줄 그은 말이 밀려 나간다. 그때는 문장 부호만 남긴다.
  if (wide(out) > Math.max(room, 2)) return [(step < 0 ? /[^\p{L}\p{N}]*$/u : /^[^\p{L}\p{N}]*/u).exec(out)![0], true];
  let left = room - wide(out);
  const over = (words: string) => /[.!?…]["'”’)\]]*\s*$/.test(words);
  if (step > 0 && over(out)) return [out, false];
  for (let held = ""; chunks.length; ) {
    // 물결이나 여는 괄호처럼 글자가 없는 토막은 그 너머의 어절과 함께 넣거나 함께 뺀다.
    const next = chunks.shift()!;
    held = step < 0 ? next + held : held + next;
    if (!LETTER.test(next)) continue;
    if (step < 0 && over(held)) break;
    if (wide(held) > left) return [step < 0 ? out.trimStart() : out, true];
    out = step < 0 ? held + out : out + held;
    left -= wide(held);
    if (step > 0 && over(held)) break;
    held = "";
  }
  return [step < 0 ? out.trimStart() : out, false];
}

/** 쌓은 줄 하나. said 는 모든 줄에 똑같이 든 말이고, before 와 after 는 그 앞뒤 말이다. cut 은 앞과 뒤가 문장 가운데서 끊겼는지다. */
export type Row = { name: string; pair?: Pair; before: string; said: string; after: string; cut: [boolean, boolean] };
/** 내 글과, 딴 물건을 물은 AI 의 문장들을 같은 말끼리 맞춘다. room 은 한 줄에 앉힐 폭이고, 주지 않으면 카드에서 왼쪽 이름을 빼고 남는 폭이다. */
export function align(text: string, { from, to }: { from: number; to: number }, others: Pair[], mine: string, room = 22.4 - 0.9 * Math.max(...others.map(({ name }) => wide(name)))): Row[] {
  const lines = [{ text, from, to }, ...others];
  const spans = joint(lines);
  const said = text.slice(...spans[0]);
  const rest = room - wide(said);
  const side = (step: -1 | 1, room: number) => lines.map((line, i) => beside(line.text, spans[i][step < 0 ? 0 : 1], step, room));
  const most = (sides: [string, boolean][]) => Math.max(...sides.map(([words]) => wide(words)));
  // 남는 폭은 앞뒤가 반씩 갖는다. 뒷말이 짧으면 앞말이, 앞말이 짧으면 뒷말이 더 갖는다.
  const before = side(-1, rest - most(side(1, rest / 2)));
  const after = side(1, rest - most(before));
  return lines.map((_, i) => ({ name: i ? others[i - 1].name : mine, pair: others[i - 1], before: before[i][0], said, after: after[i][0], cut: [before[i][1], after[i][1]] }));
}
/** 내 문장에 댈 AI 의 문장들. 종이에 이름을 적은 짝이 맨 앞이고, 다른 물건을 셋까지 댄다. 앞뒤 어절까지 똑같이 이어지는 문장이 여럿이면 그것끼리 모은다. */
export function others(text: string, m: { id: string; from: number; to: number }, pair: Pair, kit: Kit | null): Pair[] {
  const list = [pair, ...(kit ? alikes(text, m, kit) : [])].filter((one, i, all) => all.findIndex(({ name }) => name === one.name) === i);
  const [from, to] = whole(text, m.from, m.to);
  /** 짝을 이룬 둘이 앞뒤로 어디까지 똑같은지 */
  const reach = list.map((one) => {
    const [[a, b]] = joint([{ text, from, to }, one]);
    return [text.slice(a, from), text.slice(to, b)].map((said) => said.split(" ").length - 1);
  });
  let [best, worth] = [list.slice(0, 3), 0];
  for (let a = 0; a <= reach[0][0]; a++) for (let b = 0; b <= reach[0][1]; b++) {
    const them = list.filter((_, i) => reach[i][0] >= a && reach[i][1] >= b).slice(0, 3);
    const value = them.length * 2.5 + (a + b) * 2;
    if (value > worth) [best, worth] = [them, value];
  }
  return best;
}

/** 첫 화면 맨 앞에 세우는 장면. i 는 몇 번째 줄인지, them 은 거기 댈 AI 의 문장들, same 은 그 모두에 글자까지 똑같이 든 말이다. */
export type Stage = { i: number; m: Mark; them: Pair[]; same: string };
export const stageOf = (text: string, m: Mark, i: number, them: Pair[]): Stage => ({ i, m, them, same: text.slice(...joint([{ text, from: m.from, to: m.to }, ...them])[0]) });
/** “잘 맞을”, “알려”처럼 뒷말이 있어야 하는 꼴로 끝난 말 */
const CUT_SHORT = /(?:할|볼|될|드릴|맞을|있을|없을|받을| 수|알려)$/;
/** 줄마다 댈 문장을 고르고 볼 만한 차례로 세운다. 두 물건 넘게 댄 말이 먼저고, 똑같은 문장이 많고, 길게 이어지고, 그 말이 드물고, 뜻밖의 물건일수록 앞이다. */
export function stages(text: string, marks: Mark[], pairs: Pairs, kit: Kit): Stage[] {
  const all = marks.flatMap((m, i) => {
    const pair = m.red && !m.quoted ? pairs.get(m.word) : undefined;
    // 같은 말이 글에 거듭 나오면 처음 나온 데만 세운다.
    if (!pair || marks.findIndex(({ word }) => word === m.word) < i) return [];
    const stage = stageOf(text, m, i, others(text, m, pair, kit));
    const { them, same } = stage;
    // 답 다섯 편에만 나온 말이 세 물건에 똑같이 있으면, 천 편에 나온 말보다 놀랍다.
    const rare = Math.log2(kit.answers / them[0].times);
    const worth = them.length * 2.5 + (same.split(" ").length - 1) * 2 + rare / 2 + Math.min(wide(same), 9) / 3 + loud(m.id) / 3 - them.reduce((sum, { group }) => sum + group, 0) / them.length / 8 - i / 10;
    const [[from, to]] = joint([{ text, from: m.from, to: m.to }, ...them]);
    return [{ stage, worth, from, to }];
  }).sort((a, b) => Number(b.stage.them.length > 1) - Number(a.stage.them.length > 1) || b.worth - a.worth)
    // 이웃한 두 줄이 저마다 넓어져 같은 말이 되기도 한다. ‘다른 말로 보기’를 눌렀는데 같은 말이 또 나오지 않게 앞엣것만 둔다.
    .filter((one, k, sorted) => !sorted.slice(0, k).some((before) => before.stage.same === one.stage.same || (before.from <= one.to && one.from <= before.to && (before.from <= one.from ? one.to <= before.to : before.to <= one.to))))
    .map(({ stage }) => stage);
  // 사람도 곧잘 쓰는 말과 “잘 맞을 수”처럼 끊긴 말은 다른 말이 없을 때만 세운다.
  const only = (list: Stage[], good: (stage: Stage) => boolean) => (list.some(good) ? list.filter(good) : list);
  return only(only(all, ({ same }) => !CUT_SHORT.test(same)), ({ m }) => loud(m.id) > 0);
}

const link = "hover:text-pen underline underline-offset-4";
/** 컴퓨터의 카드에 쌓은 문장들. 왼쪽 이름은 종이의 손글씨와 같고, 누르면 GenRank.com 의 그 질문으로 간다. */
export function stacked(rows: Row[], red = true): string {
  const lines = rows.map(({ name, pair, before, said, after, cut }) => {
    const who = pair
      ? `<a href="${questionUrl(pair.slug)}" title="${esc(`${landAt(pair.land)}, ‘${pair.question}’에 한 답`)}" target="_blank" rel="noopener" class="font-pen text-pen decoration-hair hover:decoration-pen text-[1.6rem] leading-none underline underline-offset-4">${esc(name)}에도</a>`
      : `<b class="font-sans text-[0.95rem] font-semibold">${esc(name)}</b>`;
    return `<dt class="pr-4 whitespace-nowrap">${who}</dt><dd class="contents"><span class="overflow-hidden text-right whitespace-pre">${cut[0] ? "…" : ""}${esc(before)}</span><span class="overflow-hidden text-ellipsis whitespace-pre"><b class="${red ? "text-pen" : ""} font-bold">${esc(said)}</b>${esc(after)}${cut[1] ? "…" : ""}</span></dd>`;
  });
  return `<dl class="font-serif grid grid-cols-[auto_auto_1fr] items-baseline text-[1.0625rem] leading-[2.3rem]">${lines.join("")}</dl>`;
}
/** 휴대폰 카드에 적는 문장 하나. 고치는 단추가 카드 밖으로 밀리지 않게 두 줄로 줄인다. */
export function single({ name, pair, before, said, after, cut }: Row, red = true): string {
  const { slug, land, question } = pair!;
  return `<a href="${questionUrl(slug)}" target="_blank" rel="noopener" class="hover:text-pen block"><span class="flex items-baseline gap-x-4"><span class="font-pen text-pen text-[1.6rem] leading-none whitespace-nowrap">${esc(name)}에도</span><span class="text-pencil min-w-0 flex-1 truncate text-right text-sm underline underline-offset-4">${landAt(land)}, ‘${esc(question)}’</span></span><span class="font-serif block truncate text-[1.0625rem] leading-7 max-[22rem]:text-[0.95rem]">${cut[0] ? "…" : ""}${esc(before)}<b class="${red ? "text-pen" : ""} font-bold">${esc(said)}</b>${esc(after)}${cut[1] ? "…" : ""}</span></a>`;
}
/** 맨 앞 문장이 무엇을 물은 답에서 왔는지 */
export function origin({ name, land, slug, question }: Pair): string {
  const who = landAt(land);
  return `${esc(name)} 문장은 ${who}${josa(who, "가")} <a class="text-ink ${link}" href="${questionUrl(slug)}" target="_blank" rel="noopener">‘${esc(question)}’</a>에 한 답이다. 손글씨를 누르면 GenRank.com에서 그 질문을 본다.`;
}

/** 장면에서 문장 한 줄에 앉힐 폭. 컴퓨터에서는 왼쪽 이름이 길수록 줄고, 휴대폰에서는 이름이 윗줄에 따로 선다. */
const roomy = (them: Pair[]) => 40.5 - Math.max(...them.map(({ name }) => wide(name) + 2)) * 1.1;
/** 창 폭이 64~77rem 이면 문장이 앉을 자리가 이만큼 준다. */
const TIGHT = 10;
/** 휴대폰에서 문장 한 줄에 앉힐 폭 */
export const NARROW = 17.6;
/** 장면의 제목 */
export const claim = ({ same, them }: Stage, mine: string) => `${mine}에 쓴 ‘${same}’${josa(same, "를")} AI는 ${them.map(({ name }) => `${name}에도`).join(", ")} 썼다`;
/**
 * 첫 화면 맨 앞의 장면. 내 문장 밑에 AI 의 문장들을 같은 말끼리 맞추어 세운다.
 * by 는 내 글을 누가 썼는지, more 는 다른 말로도 세울 수 있는지, send 는 그림을 바로 보낼 수 있는 기기인지다.
 */
export function facing(text: string, stage: Stage, mine: string, { by = "", more = false, send = false } = {}): string {
  const { m, them, same } = stage;
  const [full, mid, slim] = [roomy(them), roomy(them) - TIGHT, NARROW].map((room) => align(text, m, them, mine, room));
  // 좁은 창과 휴대폰에서 넘치는 앞뒤 말은 접어 둔다. 붉은 말은 어느 폭에서도 잘리지 않는다.
  const spare = (words: string, narrow: string) => (words ? `<span class="${narrow}">${esc(words)}</span>` : "");
  const [IN_TIGHT, IN_PHONE] = ["max-[77rem]:hidden", "max-desk:hidden"];
  const half = "font-serif desk:text-[1.375rem] max-desk:leading-7 overflow-hidden text-[1.0625rem] text-ellipsis whitespace-pre max-[22rem]:text-[0.95rem]";
  // 문장 가운데서 끊은 데는 줄임표를 단다. 화면마다 끊는 데가 달라서 꾸밈으로만 찍는다.
  const dots = (side: 0 | 1, i: number) => [
    full[i].cut[side] && ["min-[77rem]:before:content-['…']", "min-[77rem]:after:content-['…']"][side],
    mid[i].cut[side] && ["desk:max-[77rem]:before:content-['…']", "desk:max-[77rem]:after:content-['…']"][side],
    slim[i].cut[side] && ["max-desk:before:content-['…']", "max-desk:after:content-['…']"][side],
  ].filter(Boolean).join(" ");
  const rows = full.map(({ name, pair, before, said, after }, i) => {
    // 폭이 줄수록 바깥쪽 말부터 접는다. 앞말은 왼쪽에서, 뒷말은 오른쪽에서 접힌다.
    const [front, inner] = [mid[i], slim[i]].map((row) => (before.endsWith(row.before) ? before.length - row.before.length : 0));
    const [back, outer] = [slim[i], mid[i]].map((row) => (after.startsWith(row.after) ? row.after.length : after.length));
    const who = pair
      ? `<span class="font-pen text-pen animate-jot desk:text-[2.25rem] text-[1.75rem] leading-none whitespace-nowrap" style="animation-delay:${(0.1 + i * 0.25).toFixed(2)}s">${esc(name)}에도</span>`
      : `<b class="font-semibold whitespace-nowrap">${esc(name)}</b>`;
    const from = pair
      ? `<a href="${questionUrl(pair.slug)}" target="_blank" rel="noopener" class="decoration-hair group-hover:text-pen underline underline-offset-4 after:absolute after:inset-0">${landAt(pair.land)}<span class="max-desk:sr-only">, ‘${esc(pair.question)}’</span></a>`
      : esc(by);
    return `<li data-quote class="group border-hair desk:min-h-14 desk:py-0 relative col-span-full grid grid-cols-subgrid items-baseline border-t pt-1.5 pb-1"><span class="max-desk:col-span-2 max-desk:h-8 desk:contents flex items-baseline justify-between"><span class="desk:self-center desk:pr-6">${who}</span><span class="text-pencil desk:order-last desk:self-center desk:pl-6 desk:w-58 max-desk:leading-none text-sm leading-5 text-pretty">${from}</span></span><span class="${half} ${dots(0, i)} desk:self-center text-right">${spare(before.slice(0, front), IN_TIGHT)}${spare(before.slice(front, inner), IN_PHONE)}${esc(before.slice(Math.max(front, inner)))}</span><span class="${half} ${dots(1, i)} desk:self-center"><b class="text-pen font-bold">${esc(said)}</b>${esc(after.slice(0, Math.min(back, outer)))}${spare(after.slice(back, outer), IN_PHONE)}${spare(after.slice(outer), IN_TIGHT)}</span></li>`;
  });
  // 따옴표와 조사가 갈라져 ‘를’만 다음 줄로 넘어가지 않게, 마지막 낱말과 조사는 한데 묶는다.
  const cutAt = same.lastIndexOf(" ") + 1;
  const told = `<span class="text-pen">‘${esc(same.slice(0, cutAt))}</span><span class="whitespace-nowrap"><span class="text-pen">${esc(same.slice(cutAt))}’</span>${josa(same, "를")}</span>`;
  const button = "text-ink hover:text-pen min-h-11 text-[0.95rem] whitespace-nowrap underline underline-offset-4";
  return `<h2 class="font-serif desk:text-[1.625rem] text-[1.3125rem] leading-[1.45] font-bold text-pretty">${esc(claim(stage, mine)).replace(`‘${esc(same)}’${josa(same, "를")}`, told)}</h2>
<ol class="border-hair desk:mt-3 desk:grid-cols-[auto_auto_1fr_auto] mt-2 grid grid-cols-[auto_1fr] border-b">${rows.join("")}</ol>
<div class="text-pencil mt-1 flex flex-wrap items-center gap-x-6 text-sm leading-6"><p class="desk:grow desk:basis-0">AI의 문장은 GenRank.com이 여섯 AI에게 묻고 받은 답 ${ANSWERS.toLocaleString("ko-KR")}편에서 그대로 옮겼다. 누르면 그 질문이 열린다. ${day(WEEK)} 주.</p>${more ? `<button type="button" data-do="other" class="${button}">다른 말로 보기</button>` : ""}<button type="button" data-do="scene" class="${button}">${send ? "그림으로 보내기" : "그림으로 저장"}</button></div>`;
}
/** 세울 장면이 없을 때 그 자리에 적는 말. red 는 남은 빨간 줄, kept 는 그대로 두기로 한 줄, mended 는 고친 글인지다. */
export function bare({ red, kept }: { red: number; kept: number }, mended: boolean): string {
  const [title, note] = red ? ["빨간 줄 그은 말을 AI가 딴 데 똑같이 쓴 문장은 찾지 못했다", `그래도 AI가 유난히 자주 쓰는 말이 ${red}곳이다. 종이의 빨간 줄을 누르면 고칠 말이 나온다.`]
    : kept ? [`빨간 줄 ${kept}곳은 그대로 두었다`, `${mended ? "나머지는 고쳤다. " : ""}AI가 유난히 자주 쓰는 말이라도 이 글에 꼭 맞으면 둔다.`]
    : mended ? ["이제 이 글에는 빨간 줄이 없다", "사전에 없는 상투어는 남아 있을 수 있다. 한 번 더 읽고 가져간다."]
    : ["이 글에는 빨간 줄을 그을 말이 없다", "사람이 썼다는 뜻은 아니다. 사전에 없는 상투어는 남아 있을 수 있다."];
  return `<h2 class="font-serif desk:text-[1.625rem] text-[1.3125rem] leading-[1.45] font-bold text-pretty">${title}</h2><p class="mt-1">${note}</p>`;
}
