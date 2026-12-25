// 첫 화면의 맛보기 문제. 고르면 그 자리에서 매긴다. 이 스크립트가 없으면 보기가 듣기평가 쪽으로 이어진다.

import type { Exam } from "../lib/site";
import { mark } from "./ear";

const box = document.querySelector<HTMLElement>("[data-taste]")!;
const { item, names } = JSON.parse(box.querySelector("[data-item]")!.textContent!) as { item: Exam; names: Record<string, string> };
box.addEventListener("click", (e) => {
  const pick = (e.target as Element).closest<HTMLElement>("[data-pick][href]");
  if (!pick) return;
  e.preventDefault();
  box.querySelector("[data-verdict]")!.innerHTML = mark(item, names, pick.dataset.pick!, box.querySelectorAll<HTMLElement>("[data-pick]"), box.querySelector<HTMLElement>("[data-line]")!);
});
