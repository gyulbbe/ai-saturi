// 대 보기. 붙인 글을 엉뚱한 것을 물은 AI 답에 대 본다. 첫 화면은 서버에서, 그 뒤로는 브라우저에서 같은 함수로 그린다.

import { eojeol, lay } from "../../engine/against.mjs";
import { josa } from "../../engine/index.mjs";
import { categoryUrl, questionUrl } from "./links";
import { apart } from "./notices.mjs";
import { esc, landName, type Hit, type LandId, type Reading } from "./sheet";

/** 그 표제어가 나온 답이 몇 편인지와, 거기서 딴 문장 하나(어느 AI, 문장, 말의 처음과 끝, 질문 주소) */
type Said = [times: number, land?: LandId, text?: string, from?: number, to?: number, slug?: string];
/** of 는 GenRank.com 의 업종이고, near 는 이 말이 든 글을 그 물건에 대 보지 않게 막는 말이다. ai 와 saram 은 100어절에 몇 어절이 겹치는지다. */
export type Thing = { key: string; name: string; of: string; near: string; week: string; answers: number; questions: { slug: string; text: string }[]; ai: number; saram: number; said: Record<string, Said> };
type Common = { week: string; ai: number; saram: number; pieces: number; measured: string };
export type Counted = Common & { things: (Thing & { words: string[] })[] };
/** 브라우저가 받는 꼴. 어절을 어느 물건의 답에 나왔는지(비트)로 묶어 한 번만 적는다. */
export type Packed = Common & { things: Thing[]; words: Record<string, string> };
export type Things = Common & { things: Thing[]; words: Map<string, number> };
/** 물건 하나에 대 본 결과. gone 은 이 글에만 있는 말의 자리다. */
export type Held = { thing: Thing; words: number; same: number; gone: [number, number][] };

export function pack({ things, ...common }: Counted): Packed {
  const bits = new Map<string, number>();
  things.forEach(({ words }, i) => words.forEach((w) => bits.set(w, (bits.get(w) ?? 0) | (1 << i))));
  const groups: Record<string, string[]> = {};
  for (const [w, bit] of bits) (groups[bit] ??= []).push(w);
  return { ...common, things: things.map(({ words, ...thing }) => thing), words: Object.fromEntries(Object.entries(groups).map(([bit, list]) => [bit, list.sort().join(" ")])) };
}
export const unpack = ({ words, ...rest }: Packed): Things => ({ ...rest, words: new Map(Object.entries(words).flatMap(([bit, list]) => list.split(" ").map((w) => [w, Number(bit)] as const))) });

/** 글을 물건마다 대 본다. 글감이 같은 물건은 뺀다. 게임 후기가 게임 답과 겹치는 것은 당연하다. */
export function hold(text: string, hits: Hit[], { things, words }: Things): Held[] {
  const list = eojeol(text, hits);
  return things.flatMap((thing, i) => {
    if (new RegExp(thing.near).test(text)) return [];
    const known = (w: { said: string; heads: string[] }) => ((words.get(w.said) ?? 0) & (1 << i)) > 0 || w.heads.some((id) => id in thing.said);
    return [{ thing, ...lay(list, known) }];
  });
}

const link = "hover:text-pen underline underline-offset-4";

/** 종이 머리. 대 보는 동안에는 제목의 앞말을 긋고 그 위에 물건 이름을 손글씨로 적는다. by 는 보기 글이면 누가 쓴 글인지, trouble 은 대 보지 못한 까닭이다. */
export function head(title: [string, string], held?: Held, { by = "", trouble = "" } = {}): string {
  const [first, kind] = title;
  const name = held && `<span class="relative inline-block"><del class="no-underline laid:pen-strike laid:animate-ink">${first}</del><ins class="font-pen text-pen laid:animate-jot whole:hidden absolute bottom-[74%] left-[0.05em] origin-bottom-left -rotate-2 text-[1.35em] leading-none font-normal whitespace-nowrap no-underline">${held.thing.name}</ins></span>`;
  const buttons = held && held.same > 0 ? `<button type="button" data-do="turn" class="${link} whole:hidden min-h-11">다른 답<span class="max-sm:hidden">에 대 보기</span></button><button type="button" data-do="against" class="${link} min-h-11"><span class="whole:hidden">다 보기</span><span class="laid:hidden">겹친 말만 보기</span></button>` : "";
  return `<div class="flex items-end gap-x-4 print:block"><h2 class="font-serif desk:text-[1.75rem] mr-auto text-2xl leading-11 font-black">${name ?? first} ${kind}</h2><span class="flex gap-x-4 text-[0.95rem] whitespace-nowrap print:hidden">${buttons}</span></div>${trouble ? `<p class="text-pen text-[0.95rem] leading-6">${trouble}</p>` : sum(title, held, by)}`;
}
/** 무슨 글의 몇 어절이 딴것을 추천한 답에도 나오는지 한 줄로. 물건 이름은 GenRank.com 의 업종 쪽으로 이어진다. */
function sum([first, kind]: [string, string], held: Held | undefined, by: string): string {
  // 넓은 화면에서는 종이 위의 단추 줄에 누가 쓴 글인지 적혀 있다.
  const what = by ? `<span class="desk:hidden">${by} </span>${first} ${kind}` : `${first} ${kind}`;
  if (!held) return by && `<p class="desk:hidden text-[0.95rem] leading-6">${what}</p>`;
  const { thing, words, same } = held;
  const line = same
    ? `${what}${by && "인데"} ${words}어절 가운데 <b class="text-pen font-semibold">${same}어절</b>이 <a class="${link}" href="${categoryUrl(thing.of)}" target="_blank" rel="noopener">${thing.name}${josa(thing.name, "을")} 추천한 AI 답 ${thing.answers}편</a>에도 나온다. <span class="whole:invisible whitespace-nowrap">검은 글자가 그 말이다.</span>`
    : apart(thing.name);
  return `<p class="text-[0.95rem] leading-6">${line}</p>`;
}

/** 대 볼 답을 고르는 줄. 숫자는 그 답에도 나온 어절 수다. which 는 지금 대 보는 물건이다. */
export const shelf = (held: Held[], which: string) => held.map(({ thing: { key, name }, same }) => `<button type="button" data-do="lay" data-thing="${key}" aria-pressed="${key === which}" class="aria-pressed:border-pen hover:border-ink min-h-11 border-b-2 border-transparent whitespace-nowrap">${name} <span class="text-pencil tabular-nums">${same}</span></button>`).join("");

/** 겹치는 말이 많은지 견주어 보는 자. 사람 글과 AI 답이 보통 어디쯤인지 눈금으로 적고, 이 글의 자리는 빨간 펜으로 짚는다. */
function ruler(mine: number, { name, ai, saram }: Thing): string {
  // 두 눈금이 가까워도 이름이 겹치지 않게 사람 글은 왼쪽으로, AI 답은 오른쪽으로 적는다.
  const tick = (at: number, whose: string, side: string) => `<span class="absolute top-0 ${side}" style="left:${at}%"><span class="bg-ink absolute h-5 w-px"></span><span class="absolute top-5.5 whitespace-nowrap">${whose} ${at}</span></span>`;
  return `<div class="relative mt-9 h-12 text-sm leading-5" role="img" aria-label="100어절 가운데 ${name} 답과 겹치는 어절. 사람 글 ${saram}, 딴것을 물은 AI 답 ${ai}, 이 글 ${mine}">
  <span class="border-ink absolute inset-x-0 top-0 h-2.5 border-t bg-[repeating-linear-gradient(90deg,var(--color-ink)_0_1px,transparent_1px_10%)]"></span><span class="bg-ink absolute top-0 right-0 h-2.5 w-px"></span>
  ${tick(saram, "사람 글", "*:last:-right-2")}${tick(ai, "AI 답", "*:last:-left-2")}
  <span class="text-pen absolute bottom-full flex -translate-x-1/2 flex-col items-center" style="left:${mine}%"><b class="font-semibold whitespace-nowrap">이 글 ${mine}</b><span class="bg-pen h-2.5 w-0.5"></span></span>
</div>`;
}

/** 이 글에 있는 말을 그 물건의 답이 어떻게 썼는지. 글에 나온 차례로 셋까지, 되도록 다른 질문에서 고른다. */
function echoes({ thing }: Held, { marks }: Reading) {
  const list = [...new Set(marks.map((m) => m.id))].flatMap((id) => {
    const [, land, text, from, to, slug] = thing.said[id] ?? [];
    return slug ? [{ land: land!, text: text!, from: from!, to: to!, slug }] : [];
  });
  const fresh = list.filter((q, i) => list.findIndex((x) => x.slug === q.slug) === i);
  return [...fresh, ...list.filter((q) => !fresh.includes(q))].slice(0, 3);
}

/** 이보다 짧은 글은 사람 글, AI 답과 견주지 않는다. */
const TINY = 20;
/** 대 본 결과의 근거. 겹치는 말이 많은지를 자로 보이고, 그 답에서 같은 말을 쓴 문장을 옮긴다. */
export function proof(held: Held, r: Reading): string {
  const { thing, words, same } = held;
  const mine = Math.round((same / words) * 100);
  const question = (slug: string) => thing.questions.find((q) => q.slug === slug)!.text;
  const quotes = echoes(held, r).map((q) => `<li class="border-hair border-b py-2.5"><blockquote class="font-serif leading-7">“${esc(q.text.slice(0, q.from))}<mark class="pencil-line bg-transparent font-semibold text-inherit">${esc(q.text.slice(q.from, q.to))}</mark>${esc(q.text.slice(q.to))}”</blockquote><p class="text-pencil text-sm">${landName(q.land)}, <a class="text-ink ${link}" href="${questionUrl(q.slug)}" target="_blank" rel="noopener">‘${esc(question(q.slug))}’</a></p></li>`).join("");
  const much = words < TINY ? "" : `<div><h3 class="text-pencil text-sm">100어절 가운데 몇 어절이 ${thing.name} 답과 겹치나</h3>${ruler(mine, thing)}<p class="mt-3 text-[0.95rem]">딴것을 물은 AI 답을 여기에 대 보면 ${thing.ai}어절이 겹치고, 사람이 쓴 글은 ${thing.saram}어절이 겹친다. 이 글은 ${mine}어절이다.</p></div>`;
  return much || quotes ? `<div class="grid gap-x-12 gap-y-6 @xl:grid-cols-2">${much}${quotes ? `<div><h3 class="text-pencil text-sm">${thing.name} 답에 나온 같은 말</h3><ul>${quotes}</ul></div>` : ""}</div>` : "";
}
