// 교정 책상. 글을 고치는 일은 모두 이 기기 안에서 일어난다. 글을 보내는 곳은 없다.

import { applyFix, mend } from "../../engine/index.mjs";
import { SAMPLES, type Answer, type Sample } from "../lib/samples";
import * as ledger from "./ledger";
import { spread } from "./notes";
import { card, evidence, finished, isRed, landName, paint, rareness, read, tally, tools, tooShort, whereabouts, type Hit, type Mark, type Reading } from "../lib/sheet";
import type { Voyage } from "./picture";

type Moment = { text: string; kept: Set<string>; sample: Sample | null; start: Voyage; active: number; page: number };
const DRAFT = "ai-saturi:draft";

const el = <T extends Element = HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
const mirror = el("mirror");
const input = el<HTMLTextAreaElement>("input");
const panel = el("card");
const body = el("body");
const bar = el("bar");
const why = el("why");
const home = why.parentElement!;
const voyage = el<SVGElement>("voyage");
const boat = document.querySelector<SVGGElement>("[data-boat]")!;
const track = document.querySelector<SVGPathElement>("[data-track]")!;
const phone = matchMedia("(width < 64rem)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

let sample: Sample | null = SAMPLES[0];
let text = sample.text;
let kept = new Set<string>();
let now: Reading = read(text, kept);
let active = nextRed(0);
/** 이 글이 처음 떠 있던 자리 */
const setOut = (r: Reading): Voyage => ({ land: r.sure && r.best !== "saram" ? landName(r.best) : "", red: r.red, ri: r.ri, at: r.at });
let start = setOut(now);
/** 장부에서 이 글을 적은 쪽. 보기 글과 짧은 글은 적지 않아 0 이다. */
let page = 0;
const past: Moment[] = [];
let typedAt = 0;

// ── 고르기 ──────────────────────────────────────────────────────────
/** from 자리 뒤에 있는 첫 빨간 줄. 없으면 처음부터 다시 찾는다. */
function nextRed(from: number): number {
  const after = now.marks.findIndex((m) => m.red && m.from >= from);
  return after >= 0 ? after : now.marks.findIndex((m) => m.red);
}
function step(by: 1 | -1) {
  const reds = now.marks.flatMap((m, i) => (m.red ? [i] : []));
  if (!reds.length) return;
  const here = reds.indexOf(active);
  select(here < 0 ? nextRed(now.marks[active]?.from ?? 0) : reds[(here + by + reds.length) % reds.length]);
}
const markAt = (i: number) => mirror.querySelector<HTMLElement>(`[data-i="${i}"]`);
function answerFor(m: Mark | undefined): Answer | undefined {
  return m && sample?.answers.find((a) => {
    const at = text.indexOf(a.from);
    return at >= 0 && m.text.includes(a.ask) && m.from >= at && m.to <= at + a.from.length + 1;
  });
}

// ── 그리기 ──────────────────────────────────────────────────────────
function draw({ typing = false, fresh = false, still = false } = {}) {
  if (!still) {
    mirror.classList.toggle("drawing", fresh);
    // 줄이 많아도 다 긋는 데 1.5초를 넘기지 않는다.
    mirror.style.setProperty("--step", `${Math.min(90, 1500 / Math.max(1, now.marks.length)).toFixed(1)}ms`);
    mirror.innerHTML = paint(text, now.marks, active);
  }
  if (input.value !== text) input.value = text;
  settle();
  const blank = now.trouble === "empty";
  el("tally").innerHTML = tally(now);
  el("bar-tally").innerHTML = now.red ? `<span class="max-[22rem]:hidden">빨간 줄 </span><b class="text-pen text-xl font-semibold tabular-nums">${now.red}</b>곳` : now.trouble ? "" : now.kept ? `${now.kept}곳을 두었다` : "빨간 줄 없음";
  el("where").innerHTML = whereabouts(now, start.red);
  el("rare").textContent = rareness(now);
  const bulk = el<HTMLButtonElement>("bulk");
  bulk.hidden = now.ready < 2;
  bulk.textContent = `바로 고칠 ${now.ready}곳 한꺼번에 고치기`;
  el<HTMLButtonElement>("undo").disabled = past.length === 0;
  el<HTMLButtonElement>("copy").disabled = blank;
  // 휴대폰 아래 막대. 고칠 것이 있으면 고치는 단추를, 다 고쳤으면 복사를, 빈 종이면 붙이기를 내민다.
  const few = el<HTMLButtonElement>("bar-bulk");
  few.hidden = now.ready < 2;
  few.textContent = `${now.ready}곳 한꺼번에`;
  el("bar-copy").hidden = blank || now.ready >= 2;
  el("bar-paste").hidden = !blank;
  const go = el("bar-start");
  go.hidden = blank;
  go.textContent = !now.red ? "마치기" : now.ready >= 2 ? "하나씩" : "고치기";
  document.querySelectorAll<HTMLElement>("[data-sample]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sample === sample?.id)));
  if (page) ledger.keep(page, now);
  if (!typing) drawCard();
  sail();
  try {
    if (sample) sessionStorage.removeItem(DRAFT);
    else sessionStorage.setItem(DRAFT, text);
  } catch { /* 저장을 막아 둔 브라우저에서는 새로 고치면 글이 사라진다. */ }
}
function drawCard() {
  const m = now.marks[active];
  body.innerHTML = (m ? card(now, active, answerFor(m), page ? ledger.again(m.id) : "") : finished(now, start, page > 0)) + tools(now, past.length > 0);
  why.innerHTML = evidence(now, active);
  why.hidden = !m;
  panel.scrollTop = 0;
}
/** 근거는 교정지 바로 아래에 놓는다. 휴대폰이거나 글이 길어 멀어질 때는 카드 안으로 옮긴다. */
const seat = () => {
  const place = phone.matches || el("sheet").offsetHeight > innerHeight * 0.75 ? panel : home;
  if (why.parentElement !== place) place.append(why);
};
function sail() {
  boat.style.transform = `translate(${now.at[0].toFixed(1)}px,${now.at[1].toFixed(1)}px)`;
  boat.style.opacity = now.trouble || tooShort(now, start.red) ? "0" : "1";
  const gone = 1 - now.ri / Math.max(start.ri, now.ri, 1);
  voyage.style.left = `calc((100% - 1.5rem) * ${gone.toFixed(3)})`;
  el("left").textContent = now.trouble || tooShort(now, start.red) ? "" : now.ri ? `뭍까지 ${now.ri}리` : "뭍에 닿았다";
  // 뱃길은 떠난 자리에서 지금 자리까지 활처럼 휜 한 줄이다.
  const [[ax, ay], [bx, by]] = [start.at, now.at];
  const far = Math.hypot(bx - ax, by - ay);
  track.setAttribute("d", far < 12 ? "" : `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${((ax + bx) / 2).toFixed(1)} ${(Math.min(ay, by) - far * 0.15).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`);
}

const settle = () => {
  spread(mirror);
  seat();
};

/** 줄 그은 자리가 카드에 가리지 않게 화면을 옮긴다. */
function reveal(i: number) {
  const box = markAt(i)?.getClientRects()[0];
  if (!box) return;
  const top = 70;
  const bottom = innerHeight - (phone.matches && panel.dataset.open === "true" ? panel.offsetHeight + 24 : 40);
  if (box.top > top && box.bottom < bottom) return;
  scrollBy({ top: box.top - (top + (bottom - top) * 0.4), behavior: calm.matches ? "auto" : "smooth" });
}
function open(yes: boolean) {
  panel.dataset.open = String(yes);
  panel.inert = phone.matches && !yes;
  bar.dataset.open = String(!yes);
}
function select(i: number, { focus = false } = {}) {
  input.blur();
  active = i;
  mirror.querySelectorAll<HTMLElement>("[data-i]").forEach((n) => n.classList.toggle("bg-blot", Number(n.dataset.i) === i));
  drawCard();
  open(true);
  reveal(i);
  if (focus) panel.querySelector<HTMLElement>("[data-do=answer],[data-do=fix],[data-do=keep]")?.focus({ preventScroll: true });
}
let hush = 0;
/** 교정지 밑과 카드 머리에 같이 적는다. 휴대폰에서는 둘 가운데 하나만 보인다. */
function say(message: string) {
  const places = [el("say"), el("heard")];
  places.forEach((p) => (p.textContent = message));
  clearTimeout(hush);
  hush = window.setTimeout(() => places.forEach((p) => (p.textContent = "")), 6000);
}
/** 누른 단추에서 바로 답한다. 알림이 화면 밖에 있어도 무슨 일이 났는지 안다. */
function reply(button: HTMLElement | null, message: string, stay = 2200) {
  if (!button || button.dataset.word) return;
  button.dataset.word = button.textContent!;
  button.textContent = message;
  setTimeout(() => {
    button.textContent = button.dataset.word!;
    delete button.dataset.word;
  }, stay);
}

// ── 고치기 ──────────────────────────────────────────────────────────
const remember = () => {
  past.push({ text, kept: new Set(kept), sample, start, active, page });
  if (past.length > 200) past.shift();
};
/** 글을 바꾸고 다음 빨간 줄로 간다. */
function change(next: string, from: number, { focus = false, keep = "" } = {}) {
  remember();
  if (keep) kept.add(keep);
  text = next;
  now = read(text, kept);
  active = nextRed(from);
  draw();
  if (active >= 0) {
    reveal(active);
    if (focus) panel.querySelector<HTMLElement>("[data-do=answer],[data-do=fix],[data-do=keep]")?.focus({ preventScroll: true });
  } else {
    open(true);
    say(now.kept ? "빨간 줄을 다 살폈다." : "빨간 줄을 다 지웠다. 배가 뭍에 닿았다.");
  }
}
function load(next: string, from: Sample | null, { again = false } = {}) {
  remember();
  sample = from;
  text = next;
  kept = new Set();
  now = read(text, kept);
  active = nextRed(0);
  start = setOut(now);
  page = from ? 0 : again ? ledger.find(text) : ledger.turn(now);
  open(false);
  draw({ fresh: true });
}
function undo() {
  const back = past.pop();
  if (!back) return;
  ({ text, kept, sample, start, active, page } = back);
  now = read(text, kept);
  if (!now.marks[active]) active = nextRed(0);
  draw();
  if (active >= 0) reveal(active);
}
function bulk() {
  const before = now.red;
  // 카드를 먼저 올려야 다음 줄이 카드에 가리지 않는 자리로 온다.
  open(true);
  change(mend(text, (hit: Hit) => isRed(hit, kept)).text, 0);
  if (!now.red) return;
  say(`${before - now.red}곳을 고쳤다. 남은 ${now.red}곳은 물음에 답해야 고칠 수 있다.`);
}

async function copy(button: HTMLElement) {
  // 이 자리에서 손으로 쓴 글도 다 고치고 복사할 때는 장부에 올린다.
  if (!page && !sample) page = ledger.turn(now);
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    input.focus({ preventScroll: true });
    input.select();
    if (!document.execCommand("copy")) return say("브라우저가 복사를 막았다. 글을 골라 두었으니 직접 복사한다.");
  }
  reply(button, "복사했다");
  say("고친 글을 복사했다.");
}
async function copyAsk(button: HTMLElement) {
  try {
    await navigator.clipboard.writeText(ledger.request());
    reply(button, "복사했다. 맡길 글 앞에 붙인다");
  } catch {
    reply(button, "브라우저가 복사를 막았다");
  }
}
/** 되돌릴 수 없으니 한 번 더 누르게 한다. */
function burn(button: HTMLElement) {
  if (!button.dataset.word) return reply(button, "한 번 더 누르면 지운다", 4000);
  ledger.burn();
  page = 0;
  if (active < 0) drawCard();
}
async function paste() {
  let clip = "";
  let barred = false;
  try {
    clip = (await navigator.clipboard.readText()).trim();
  } catch {
    barred = true;
  }
  load(clip, null);
  if (clip) {
    say(now.trouble ? "" : now.red ? "붙여 넣었다. 빨간 줄을 누르면 고칠 말이 나온다." : "붙여 넣었다. 빨간 줄을 그을 데가 없다.");
    scrollTo({ top: el("sheet").getBoundingClientRect().top + scrollY - 80, behavior: calm.matches ? "auto" : "smooth" });
  } else {
    // 클립보드를 못 읽으면 빈 종이를 내주고 손으로 붙이게 한다.
    edit(0);
    const how = phone.matches ? "빈 종이를 길게 눌러 붙인다." : "빈 종이에 Ctrl+V로 붙인다.";
    say(`${barred ? "브라우저가 복사해 둔 글을 읽지 못하게 막았다." : "복사해 둔 글이 없다."} ${how}`);
  }
}

// ── 손으로 쓰기 ──────────────────────────────────────────────────────
function edit(at: number) {
  if (phone.matches) open(false);
  input.focus({ preventScroll: true });
  input.setSelectionRange(at, at);
}
/** 누른 점이 글의 몇 번째 글자인지 */
function offsetAt(x: number, y: number): number {
  const spot = document.caretPositionFromPoint?.(x, y);
  const range = spot ? null : document.caretRangeFromPoint?.(x, y);
  const node = spot?.offsetNode ?? range?.startContainer;
  const inner = spot?.offset ?? range?.startOffset ?? 0;
  if (!node || !mirror.contains(node)) return text.length;
  const walker = document.createTreeWalker(mirror, NodeFilter.SHOW_TEXT);
  let total = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n === node) return Math.min(text.length, total + inner);
    total += n.textContent!.length;
  }
  return text.length;
}
mirror.addEventListener("click", (e) => {
  const hit = (e.target as Element).closest<HTMLElement>("[data-i]");
  if (hit) return select(Number(hit.dataset.i));
  if (getSelection()?.toString()) return;
  edit(offsetAt(e.clientX, e.clientY));
});
mirror.addEventListener("keydown", (e) => {
  const hit = (e.target as Element).closest<HTMLElement>("[data-i]");
  if (hit && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    select(Number(hit.dataset.i), { focus: true });
  }
});
input.addEventListener("click", () => {
  if (input.selectionStart !== input.selectionEnd) return;
  const at = input.selectionStart;
  const i = now.marks.findIndex((m) => m.parts.some(([from, to]) => from < at && at < to));
  if (i >= 0) select(i);
});
input.addEventListener("input", (e) => {
  if (Date.now() - typedAt > 1200) remember();
  typedAt = Date.now();
  text = input.value;
  if (!text) [sample, page] = [null, 0];
  now = read(text, kept);
  active = nextRed(input.selectionStart);
  if (now.red > start.red) start = setOut(now);
  const pasted = (e as InputEvent).inputType === "insertFromPaste" && text.length > 30;
  if (pasted) {
    if (text.length - (past.at(-1)?.text.length ?? 0) > text.length / 2) [sample, start, page] = [null, setOut(now), ledger.turn(now)];
    input.blur();
  }
  draw({ typing: !pasted && phone.matches, fresh: pasted });
});

document.addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLElement>("[data-do]");
  if (!button) return;
  const m = now.marks[active];
  // 자판으로 누른 단추라면 다음 카드에서도 자판으로 이어 가게 한다.
  const focus = e.detail === 0;
  switch (button.dataset.do) {
    case "fix": {
      const fix = m.fixes[Number(button.dataset.n)];
      return change(applyFix(text, fix), fix.from, { focus });
    }
    case "answer": {
      const a = answerFor(m)!;
      const at = text.indexOf(a.from);
      return change(text.slice(0, at) + a.to + text.slice(at + a.from.length), at, { focus });
    }
    case "keep": return change(text, m.to, { focus, keep: m.key });
    case "prev": return step(-1);
    case "next": return step(1);
    case "close": return open(false);
    case "start": return select(active >= 0 ? active : nextRed(0));
    case "bulk": return bulk();
    case "undo": return undo();
    case "copy": return void copy(button);
    case "paste": return void paste();
    case "ask": return void copyAsk(button);
    case "burn": return burn(button);
    case "picture": return void import("./picture").then((p) => p.save(start, { red: now.red + now.kept, ri: now.ri })).then(say, () => say("그림을 만들지 못했다. 다른 브라우저에서 다시 해 본다."));
    case "sample": {
      const next = SAMPLES.find((s) => s.id === button.dataset.sample)!;
      return load(next.text, next);
    }
  }
});
panel.addEventListener("input", (e) => {
  const box = e.target as HTMLInputElement;
  if (box.id === "own") panel.querySelector("[data-blank]")!.textContent = box.value;
});
panel.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const words = (new FormData(form).get("own") as string).trim();
  if (!words) return form.querySelector("input")!.focus();
  if (form.matches("[data-add]")) return change(`${text.trimEnd()} ${words}`, 0);
  const m = now.marks[active];
  change(text.slice(0, m.from) + words + text.slice(m.to), m.from + words.length);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (document.activeElement === input) return input.blur();
    if (panel.contains(document.activeElement)) markAt(active)?.focus({ preventScroll: true });
    if (phone.matches) open(false);
  }
  const inDesk = document.activeElement === document.body || el("sheet").contains(document.activeElement) || panel.contains(document.activeElement);
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && inDesk && !(document.activeElement as HTMLElement)?.matches("#own,#more") && past.length) {
    e.preventDefault();
    undo();
  }
});

// ── 첫 화면 ─────────────────────────────────────────────────────────
let saved: string | null = null;
try {
  saved = sessionStorage.getItem(DRAFT);
} catch { /* 저장소를 막아 둔 브라우저 */ }
if (saved) {
  load(saved, null, { again: true });
  past.length = 0;
}
open(false);
// 줄은 서버에서 이미 그어 두었다. 긋고 있는 줄을 지우고 다시 긋지 않는다.
draw({ still: true });
document.documentElement.dataset.deskReady = "";
document.fonts.ready.then(settle);
new ResizeObserver(settle).observe(mirror);
// 휴대폰 아래 막대는 교정지와 지도를 보는 동안에만 둔다.
new IntersectionObserver(([desk]) => (bar.hidden = !desk.isIntersecting)).observe(el("desk"));
phone.addEventListener("change", () => {
  seat();
  open(false);
});
