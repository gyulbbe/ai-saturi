// 교정 장부를 그린다. 보기 장부는 서버에서, 내 장부는 브라우저에서 같은 함수로 그린다.

import { josa, WORDS } from "../../engine/index.mjs";
import { ask, isSign, said } from "./ask";
import { SAMPLES } from "./samples";
import { read, type Reading } from "./sheet";

type Word = { id: string; head: string; kind: string };
/** 붙인 글 한 편. 글은 적지 않는다. at 은 붙인 시각, ids 는 빨간 줄이 그어진 말, left 는 고친 뒤에 남은 빨간 줄이다. */
export type Page = { name: string; at?: string; words: number; red: number; left: number; ids: string[] };

/** 읽은 글을 장부의 한 쪽으로 줄인다. */
export const leafOf = (name: string, r: Reading): Page => ({ name, words: r.words, red: r.red, left: r.red, ids: [...new Set(r.marks.filter((m) => m.red).map((m) => m.id))] });
/** 내 글을 붙이기 전에 장부에 적어 보이는 글. 첫 화면의 예문을 모두 적는다. */
export const examples = () => SAMPLES.map((s) => leafOf(s.name, read(s.text)));

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const wordOf = new Map((WORDS as Word[]).map((w) => [w.id, w]));
const per100 = (p: Page) => (p.red / p.words) * 100;

/** 몇 편에 묻어 왔는지 센다. 잦은 말부터, 같으면 요즘 글에 나온 말부터 적는다. */
function tallied(pages: Page[]): { word: Word; pages: number }[] {
  const seen = new Map<string, { pages: number; last: number }>();
  pages.forEach((p, i) => p.ids.forEach((id) => seen.set(id, { pages: (seen.get(id)?.pages ?? 0) + 1, last: i })));
  return [...seen]
    .filter(([id]) => wordOf.has(id))
    .sort(([, a], [, b]) => b.pages - a.pages || b.last - a.last)
    .map(([id, s]) => ({ word: wordOf.get(id)!, pages: s.pages }));
}

/** 장부로 만든 부탁 문구. 자주 묻어 온 말부터 막는다. */
export function askFrom(pages: Page[], most = 16): string {
  const all = tallied(pages);
  const again = all.some((t) => t.pages > 1);
  const row = (t: (typeof all)[number]) => `${said(t.word)}${again ? ` (${t.pages}편)` : ""}`;
  return ask(
    `내 글${pages.length > 1 ? ` ${pages.length}편` : ""}에서 AI 말투로 잡힌 말이야.${again ? " 괄호 안은 몇 편에 나왔는지야." : ""}`,
    all.filter((t) => !isSign(t.word)).slice(0, most).map(row),
    all.filter((t) => isSign(t.word)).slice(0, 5).map(row),
    "아래 것은 쓰지 마. 날짜나 준비물처럼 줄줄이 적을 것은 줄만 바꿔 적어.",
  );
}

/** 다시 온 사람에게 자꾸 묻어 온 말을 한 줄로 알린다. 되풀이된 말이 없으면 빈 줄이다. */
export function reminder(pages: Page[]): string {
  const [most] = tallied(pages);
  if (!most || most.pages < 2) return "";
  const link = "hover:text-pen underline underline-offset-4";
  return `그동안 붙인 글 ${pages.length}편 가운데 ${most.pages}편에 <b class="text-pen font-semibold">‘${most.word.head}’</b>${josa(most.word.head, "이")} 묻어 왔다. <button type="button" data-do="ask" class="${link}">AI에게 이 말을 빼 달라고 할 부탁 문구 복사</button> <a href="#ledger" class="${link} ml-3 whitespace-nowrap">내 장부</a>`;
}

/** 바를 정(正) 자를 쓰는 차례. 한 편에 한 획씩 긋는다. */
const STROKES = ["M3 4.4C7 3.8 13 4 17 3.6", "M10.2 4.2C9.9 8 10.1 13 9.8 16.8", "M10 10.2C12 9.9 14 10 16 9.6", "M5.2 9.4C5 12 5.2 14.5 5 16.9", "M1.6 17.3C7 16.7 13 17.1 18.6 16.5"];
const count = (n: number) => Array.from({ length: Math.ceil(n / 5) }, (_, i) => `<svg viewBox="0 0 20 20" class="size-5" fill="none" stroke="var(--color-pen)" stroke-width="1.8" stroke-linecap="round"><path d="${STROKES.slice(0, n - i * 5).join("")}"/></svg>`).join("");

const SHOWN = 8;
const button = "border-ink hover:bg-blot min-h-11 border px-4 transition-colors";

/** own 은 내 글로 채운 장부인지. 아니면 보기 글로 채운 장부다. */
export function ledger(pages: Page[], own: boolean): string {
  const all = tallied(pages);
  const again = all.filter((t) => t.pages > 1);
  const list = again.length ? again : all;
  const top = list.slice(0, 5);
  const latest = pages.at(-1)!;
  const before = pages.at(-2);
  const rows = pages.slice(-SHOWN).reverse().map((p) => {
    const heads = p.ids.flatMap((id) => wordOf.get(id)?.head ?? []);
    const red = p.left < p.red ? `<s class="text-pencil decoration-pen">${p.red}곳</s> ${p.left}곳` : `${p.red}곳`;
    return `<tr class="border-hair border-b align-baseline"><th scope="row" class="py-3 pr-4 text-left font-normal whitespace-nowrap">${p.name}<span class="text-pencil block text-sm tabular-nums">${p.at ? `${p.at}, ` : ""}${p.words}어절</span></th><td class="py-3 pr-4 font-semibold whitespace-nowrap tabular-nums">${red}</td><td class="py-3 pr-4 text-[0.95rem] leading-6"><span class="line-clamp-2">${heads.join(" / ") || "없음"}</span></td></tr>`;
  });
  const title = pages.length < 2 ? "두 편부터 되풀이되는 말이 보인다" : again.length ? `${pages.length}편 가운데 ${again[0].pages}편에 ‘${again[0].word.head}’` : `${pages.length}편에 되풀이된 말은 없다`;
  const change = own && before ? `<p class="mt-3">100어절에 빨간 줄이 앞 글은 ${Math.round(per100(before))}곳, 이번 글은 ${Math.round(per100(latest))}곳이다.</p>` : "";
  return `
${own ? "" : `<p class="mt-1">아래는 첫 화면의 예문 ${pages.length}편으로 채워 본 것이다. 내 글을 붙이면 내 장부로 바뀐다.</p>`}
<div class="desk:grid-cols-[minmax(0,1fr)_25.5rem] mt-8 grid gap-x-14 gap-y-10">
  <div${own ? "" : ` class="max-desk:hidden"`}>
    <table class="border-ink w-full caption-bottom border-t-2">
      <caption class="text-pencil pt-3 text-left text-sm">${own ? `내 장부. 모두 ${pages.length}편${pages.length > SHOWN ? `이고 요즘 ${SHOWN}편만 보인다` : "이다"}. ` : ""}말은 사전에 올린 꼴로, 한 글에 거듭 나와도 한 번만 적는다.</caption>
      <thead class="sr-only"><tr><th scope="col">글과 어절 수</th><th scope="col">빨간 줄</th><th scope="col">묻어 온 말</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
    </table>
  </div>
  <div>
    <h3 class="border-ink border-t-2 pt-3 text-xl font-semibold">${title}</h3>
    ${change}
    <ol class="mt-3">${top.map((t) => `<li class="border-hair flex items-center gap-x-3 border-b py-2"><a class="hover:text-pen underline-offset-4 hover:underline" href="${base}/word/${t.word.id}/">${t.word.head}</a><span class="ml-auto flex gap-1" aria-hidden="true">${count(t.pages)}</span><span class="w-10 text-right tabular-nums">${t.pages}편</span></li>`).join("")}</ol>
    ${list.length > top.length ? `<p class="text-pencil mt-2 text-sm">${again.length ? "두 편 이상 묻어 온" : "묻어 온"} 말 ${list.length}가지 가운데 잦은 ${top.length}가지다.</p>` : ""}
    <div class="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
      ${all.length ? `<button type="button" data-do="ask" class="${button}">AI에게 붙일 부탁 문구 복사</button>` : ""}
      ${own ? `<button type="button" data-do="burn" class="hover:text-pen min-h-11 underline underline-offset-4">장부 지우기</button>` : ""}
    </div>
  </div>
</div>`;
}
