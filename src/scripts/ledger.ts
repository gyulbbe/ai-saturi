// 내 교정 장부. 글은 남기지 않고 붙인 때와 길이, 그어진 말만 이 기기에 적는다.

import { askFrom, examples, leafOf, ledger, reminder, type Page } from "../lib/ledger";
import type { Reading } from "../lib/sheet";

/** signs 는 처음 붙인 글과 지금 글의 번호다. 고치던 글이나 고친 글을 다시 붙여도 같은 쪽에 적는다. */
type Leaf = Page & { signs: [number, number] };
const KEY = "ai-saturi:ledger";
const MOST = 50;
/** 이보다 짧은 글은 적지 않는다. */
const LEAST = 20;

const place = document.querySelector<HTMLElement>("[data-ledger]")!;
const greeting = document.querySelector<HTMLElement>("[data-again]")!;
const example = place.innerHTML;
let leaves: Leaf[] = [];

function pull() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    leaves = Array.isArray(saved) ? saved : [];
  } catch { /* 저장을 막아 둔 브라우저에서는 이 쪽을 닫을 때까지만 적어 둔다. */ }
}
function push() {
  leaves = leaves.slice(-MOST);
  try {
    if (leaves.length) localStorage.setItem(KEY, JSON.stringify(leaves));
    else localStorage.removeItem(KEY);
  } catch { /* 위와 같다. */ }
  show();
}
const show = () => { place.innerHTML = leaves.length ? ledger(leaves, true) : example; };

/** 같은 글인지 알아보는 번호. 이 번호로 글을 되살릴 수는 없다. */
function signOf(text: string): number {
  let sign = 2166136261;
  for (const c of text.replace(/\s+/g, "")) sign = Math.imul(sign ^ c.codePointAt(0)!, 16777619);
  return sign >>> 0;
}

/** 이미 적은 글이면 그 쪽의 번호를, 아니면 0 을 준다. */
export function find(text: string): number {
  pull();
  const sign = signOf(text);
  return leaves.find((l) => l.signs.includes(sign))?.signs[0] ?? 0;
}
/** 새로 붙인 글을 장부에 올리고 그 쪽의 번호를 준다. 이미 적은 글이면 그 쪽을 다시 편다. 짧아서 적지 않으면 0 이다. */
export function turn(r: Reading): number {
  if (r.trouble || r.words < LEAST) return 0;
  const old = find(r.text);
  if (old) return old;
  const sign = signOf(r.text);
  const now = new Date();
  const at = now.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
  leaves.push({ ...leafOf(`${now.getMonth() + 1}월 ${now.getDate()}일`, r), at, signs: [sign, sign] });
  push();
  return sign;
}

/** 고치는 동안 남은 빨간 줄을 고쳐 적는다. */
export function keep(page: number, r: Reading) {
  const leaf = leaves.find((l) => l.signs[0] === page);
  const sign = signOf(r.text);
  if (!leaf || r.trouble || (leaf.signs[1] === sign && leaf.left === r.red + r.kept)) return;
  leaf.signs[1] = sign;
  leaf.left = r.red + r.kept;
  push();
}

/** 이 말이 내 글에 되풀이되면 몇 편에 나왔는지 적는다. */
export function again(id: string): string {
  const pages = leaves.filter((l) => l.ids.includes(id)).length;
  return pages > 1 ? `그동안 붙인 내 글 ${leaves.length}편 가운데 ${pages}편에 나왔다.` : "";
}
export const request = () => askFrom(leaves.length ? leaves : examples());
export function burn() {
  leaves = [];
  greeting.replaceChildren();
  push();
}

pull();
if (leaves.length) show();
// 글을 붙이는 동안 교정지가 밀리지 않게 쪽을 열 때만 적는다.
greeting.innerHTML = reminder(leaves);
