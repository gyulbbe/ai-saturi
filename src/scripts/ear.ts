// 듣기평가의 답 매기기. 듣기평가 쪽과 첫 화면의 맛보기 문제가 함께 쓴다.

import { josa } from "../../engine/index.mjs";
import { questionUrl } from "../lib/links";
import { pen } from "../lib/sheet";
import type { Exam } from "../lib/site";
import { spread } from "./notes";

const link = "hover:text-pen underline underline-offset-4";
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const stroke = (path: string) => `<svg viewBox="0 0 40 40" class="absolute -inset-2.5 size-11" fill="none" stroke="var(--color-pen)" stroke-width="2.4" stroke-linecap="round"><path d="${path}" /></svg>`;
const RING = stroke("M27 6C15 1 4 10 5 21s13 17 23 11 9-22-3-27");
const SLASH = stroke("M31 6C24 14 16 24 8 35");

/**
 * 답안지에 빨간 색연필로 매긴다. 맞은 번호에 동그라미, 잘못 고른 번호에 빗금을 치고, 저마다 그 말을 얼마나 쓰는지 옆에 적는다.
 * picks 는 번호를 첫 자식으로 둔 보기들, line 은 문제의 문장이다. 돌려주는 것은 풀이다.
 */
export function mark(item: Exam, names: Record<string, string>, picked: string, picks: Iterable<HTMLElement>, line: HTMLElement): string {
  for (const node of picks) {
    const land = node.dataset.pick!;
    const good = land === item.land;
    if (node instanceof HTMLButtonElement) node.disabled = true;
    else node.removeAttribute("href");
    if (good || land === picked) node.firstElementChild!.insertAdjacentHTML("beforeend", good ? RING : SLASH);
    node.classList.toggle("font-semibold", good);
    node.insertAdjacentHTML("beforeend", `<span class="ml-auto text-[0.95rem] tabular-nums ${good ? "text-pen" : "text-pencil"}">100편에 ${item.share[land]}편</span>`);
  }
  line.innerHTML = pen(item.text);
  spread(line);
  const who = names[item.land];
  return `<p class="font-pen text-pen text-4xl leading-10">${picked === item.land ? "맞았다" : `${who}의 말이다`}</p>
<p class="mt-1">‘<a class="${link}" href="${base}/word/${item.tell}/">${item.head}</a>’${item.particle} ${who}${josa(who, "는")} 답 100편 가운데 ${item.share[item.land]}편에서 쓴다. 보기 옆의 숫자는 저마다 이 말을 쓰는 만큼이다. <a class="${link} whitespace-nowrap" href="${questionUrl(item.slug)}" target="_blank" rel="noopener">GenRank.com에서 원문 보기</a></p>`;
}
