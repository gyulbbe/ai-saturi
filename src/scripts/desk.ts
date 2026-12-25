// 교정 책상. 글을 고치는 일은 모두 이 기기 안에서 일어난다. 글을 보내는 곳은 없다.

import { pairUp } from "../../engine/elsewhere.mjs";
import { applyFix, between, mend, sentenceAt, track as follow } from "../../engine/index.mjs";
import { head, hold, proof, shelf, unpack, verdict, type Held, type Things } from "../lib/against";
import { align, bare, facing, NARROW, noteOf, origin as source, others, single, stacked, stageOf, stages, type Kit, type Pair, type Pairs, type Stage } from "../lib/elsewhere";
import { AGAIN, apart, LAST, PICTURE, SLOW, WORDS_EARLY, WORDS_LATE, WORDS_LOST } from "../lib/notices.mjs";
import { asked, SAMPLES, type Answer, type Sample } from "../lib/samples";
import { clip } from "./clip";
import * as ledger from "./ledger";
import { spread } from "./notes";
import { afloat, barTally, card, compared, evidence, finished, isRed, landName, limits, paint, rareness, read, spared, tally, tools, trail, whereabouts, type Hit, type Mark, type Reading, type Spot, type Step } from "../lib/sheet";
import type { Voyage } from "./picture";

type Moment = { text: string; origin: string; spots: Spot[]; kept: Set<string>; sample: Sample | null; start: Voyage; active: number; page: number; made: Pairs; front: string };
const DRAFT = "ai-saturi:draft";
/** 잘 안 될 때를 일부러 만들어 보는 주소(/?try=slow). ‘재는 법’ 쪽의 표가 여기로 잇는다. */
const trial = new URLSearchParams(location.search).get("try") ?? "";
const nap = (ms: number) => new Promise((done) => setTimeout(done, ms));

const el = <T extends Element = HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
const desk = el("desk");
const mirror = el("mirror");
const input = el<HTMLTextAreaElement>("input");
const panel = el("card");
const body = el("body");
const bar = el("bar");
const why = el("why");
const voyage = el<SVGElement>("voyage");
const boat = document.querySelector<SVGGElement>("[data-boat]")!;
const track = document.querySelector<SVGPathElement>("[data-track]")!;
const phone = matchMedia("(width < 64rem)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

let sample: Sample | null = SAMPLES[0];
let text = sample.text;
/** 붙인 그대로의 글. 이 자리에서 손으로 쓴 글이면 비어 있다. */
let origin = text;
/** 카드로 고친 자리. 손으로 친 글은 자국을 남기지 않는다. */
let spots: Spot[] = [];
/** 카드에 펴 놓은 고친 자리. 없으면 -1 */
let look = -1;
let kept = new Set<string>();
let now: Reading = read(text, kept);
/** AI 가 딴 물건 이야기에 쓴 문장들. 쪽을 다 연 뒤에 받아 온다. */
let kit: Kit | null = null;
/** 서버에서 첫 예문에 지어 둔 짝과, 맨 앞의 장면에 세운 줄과 문장들 */
const first = JSON.parse(el("pairs").textContent!) as { pairs: [string, Pair][]; front: string; them: Pair[] };
/** 빨간 줄마다 짝지은 문장. 받아 오기 전에는 첫 예문의 짝만 안다. */
let pairs: Pairs = new Map(first.pairs);
/** 문장을 못 받았는지. 이때는 딴 물건 이름 대신 고칠 말과 되묻는 말을 손글씨로 적는다. */
let missing = false;
/** 이 글에서 한 번 지은 짝. 고치고 되돌려도 줄 위의 손글씨가 바뀌지 않는다. */
let made: Pairs = new Map(pairs);
/** 맨 앞의 장면으로 세울 수 있는 줄들. 볼 만한 것이 앞이다. 문장을 받아 오기 전에는 서버에서 세운 줄 하나만 안다. */
const rank = (): Stage[] => {
  if (now.trouble) return [];
  if (kit) return stages(text, now.marks, pairs, kit);
  return sample === SAMPLES[0] ? now.marks.flatMap((m, i) => (m.word === first.front ? [stageOf(text, m, i, first.them)] : [])) : [];
};
let ranked = rank();
/** 장면에 세운 줄의 이름. 그 줄을 고칠 때까지 바꾸지 않는다. */
let front = first.front;
const stage = (): Stage | undefined => ranked.find(({ m }) => m.word === front) ?? ranked[0];
/** 글을 붙이면 먼저 펼 줄. 장면에 세운 줄이고, 없으면 첫 빨간 줄 */
const lead = () => stage()?.i ?? nextRed(0);
let active = lead();
/** 이 글이 처음 떠 있던 자리 */
const setOut = (r: Reading): Voyage => ({ land: r.sure && r.best !== "saram" ? landName(r.best) : "", red: r.red, words: r.words, ri: r.ri, at: r.at });
let start = setOut(now);
/** 장부에서 이 글을 적은 쪽. 보기 글과 짧은 글은 적지 않아 0 이다. */
let page = 0;
const past: Moment[] = [];
let typedAt = 0;
/** 다른 것을 물은 답들에 나온 말. 쪽을 다 연 뒤에 받아 온다. */
let things: Things | null = null;
/** 지금 글을 그 답들에 대 본 결과와, 지금 대 보는 답 */
let held: Held[] = [];
let which = "";
const against = () => held.find((h) => h.thing.key === which) ?? held[0];
/** 글을 새로 읽고, 줄마다 짝을 짓고, 대 볼 답들에도 대 본다. */
function reread() {
  now = read(text, kept);
  pairs = kit ? pairUp(text, now.marks, kit, made) : made;
  for (const [key, pair] of pairs) made.set(key, pair);
  ranked = rank();
  held = things && !now.trouble ? hold(text, now.hits, things) : [];
}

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
const spotAt = (i: number) => mirror.querySelector<HTMLElement>(`[data-s="${i}"]`);
/** 종이와 카드에서 글을 부르는 이름 */
const mine = () => sample?.title.join(" ") ?? "내 글";
/** 가져갈 만한 글인지. 붙인 그대로이거나 읽지 못한 글은 복사할 까닭이 없다. */
const changed = () => !now.trouble && text !== origin;
function answerFor(m: Mark | undefined): Answer | undefined {
  return m && sample?.answers.find((a) => {
    const at = text.indexOf(a.from);
    return at >= 0 && m.text.includes(a.ask) && m.from >= at && m.to <= at + a.from.length + 1;
  });
}

// ── 그리기 ──────────────────────────────────────────────────────────
let resting = 0;
/** typing 은 카드에 쓰던 문장이 있어 카드를 두는지, byHand 는 종이에 손으로 쓰는 중인지다. */
function draw({ typing = false, fresh = false, still = false, byHand = false } = {}) {
  if (!still) {
    mirror.classList.toggle("drawing", fresh);
    // 줄이 많아도 다 긋는 데 1.5초를 넘기지 않는다.
    mirror.style.setProperty("--step", `${Math.min(90, 1500 / Math.max(1, now.marks.length)).toFixed(1)}ms`);
    mirror.innerHTML = paint(text, now.marks, active, { spots, look, gone: against()?.gone, note: (m) => noteOf(m, missing && !pairs.size ? undefined : pairs) });
    drawAgainst();
    // 손으로 쓰는 동안에는 장면을 바꾸지 않고, 손을 멈추면 바꾼다.
    clearTimeout(resting);
    if (byHand) resting = window.setTimeout(drawScene, 700);
    else drawScene(fresh);
  }
  if (input.value !== text) input.value = text;
  settle();
  const blank = now.trouble === "empty";
  el("tally").innerHTML = tally(now);
  el("asked").textContent = asked(sample);
  el("trail").innerHTML = trail(spots);
  el("spared").innerHTML = [changed() ? "" : limits(now), spared(now)].filter(Boolean).join(" ");
  el("bar-tally").innerHTML = barTally(now);
  el("where").innerHTML = whereabouts(now, start);
  el("rare").textContent = rareness(now);
  const bulk = el<HTMLButtonElement>("bulk");
  bulk.hidden = now.ready < 2;
  bulk.textContent = `바로 고칠 ${now.ready}곳 한꺼번에 고치기`;
  el<HTMLButtonElement>("undo").disabled = past.length === 0;
  el<HTMLButtonElement>("copy").disabled = !changed();
  el("map-picture").hidden = !afloat(now, start);
  // 휴대폰 아래 막대. 고칠 것이 있으면 고치는 단추를, 다 고쳤으면 복사를, 빈 종이면 붙이기를 내민다.
  const few = el<HTMLButtonElement>("bar-bulk");
  few.hidden = now.ready < 2;
  few.textContent = `${now.ready}곳 바로 고치기`;
  el("bar-copy").hidden = !changed() || now.ready >= 2;
  el("bar-paste").hidden = !now.trouble;
  const go = el("bar-start");
  go.hidden = Boolean(now.trouble);
  go.textContent = !now.red ? (changed() ? "마치기" : "결과 보기") : now.ready >= 2 ? "하나씩 보기" : "고치기";
  document.querySelectorAll<HTMLElement>("[data-sample]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sample === sample?.id)));
  perch();
  if (page) ledger.keep(page, now);
  // 카드에 쌓은 문장은 자료를 받은 뒤에야 다시 그릴 수 있다. 그때까지는 서버에서 그린 그대로 둔다.
  if (!typing && !still) drawCard();
  sail();
  // 연습 주소에서 연 글은 쓰던 글을 밀어내지 않는다.
  if (!trial) try {
    if (sample) sessionStorage.removeItem(DRAFT);
    else sessionStorage.setItem(DRAFT, JSON.stringify({ text, origin, spots, kept: [...kept] }));
  } catch { /* 저장을 막아 둔 브라우저에서는 새로 고치면 글이 사라진다. */ }
}
/** 보내기 창을 열 수 있는 기기인지. 휴대폰이면 그림을 바로 보낸다. */
const SENDS = matchMedia("(pointer: coarse)").matches && "canShare" in navigator;
/** 장면 자리에 그려 둔 것. 서버에서 그린 그대로면 null 이다. */
let drawn: string | null = null;
/** 맨 앞의 장면. 새 글이 아니면 높이를 지켜 밑의 종이가 튀지 않게 한다. */
function drawScene(fresh = false) {
  const [place, one] = [el("scene"), stage()];
  // 문장을 받기 전에는 딴 데 쓴 말이 없는지, 아직 모르는지 가릴 수 없다.
  const html = now.trouble ? "" : one ? facing(text, one, mine(), { by: sample?.by, more: ranked.length > 1, send: SENDS }) : kit ? bare(now, changed()) : "";
  if (!html && !now.trouble && !missing) el("words").textContent ||= WORDS_EARLY;
  if (html === drawn) return;
  drawn = html;
  place.style.minHeight = fresh === true ? "" : `${place.offsetHeight}px`;
  put(place, html);
}
/** 종이 머리와 대 볼 답들, 그 근거. 낱말을 받기 전에는 제목만 적는다. */
function drawAgainst() {
  const one = against();
  // 너무 긴 글은 교정지 아래가 한참 멀어서 머리에도 적는다.
  put(el("title"), head(sample?.title ?? ["내", "글"], one, { by: sample?.by, trouble: now.trouble === "long" ? tally(now) : "" }));
  // 빈 종이거나 글감이 여섯 가지와 다 겹치면 대 볼 답이 없다.
  el("shelf").closest("section")!.hidden = !one;
  put(el("overlap"), one ? verdict(one) : "");
  put(el("shelf"), shelf(held, one?.thing.key ?? ""));
  el("keep-sheet").hidden = !one?.same;
  el("held").innerHTML = one ? proof(one, now) : "";
}
/** 글을 답에 대 보거나 떼어 낸다. 대 보는 동안에는 그 답에도 나온 말만 검게 남는다. */
const lay = (yes: boolean) => { desk.dataset.against = yes ? "on" : "off"; };
/** 대 본 결과를 알린다. */
function announce() {
  const one = against();
  if (one) say(one.same ? `${one.thing.name} 답에도 나온 ${one.same}어절만 검게 남겼다.` : apart(one.thing.name));
}
/** key 의 답에 대 본다. 종이가 화면 위로 나가 있으면 내려온다. */
function layOn(key: string) {
  which = key;
  lay(true);
  if (!things) say(WORDS_EARLY);
  else {
    draw();
    announce();
  }
  if (phone.matches) open(false);
  const { top } = el("sheet").getBoundingClientRect();
  if (top < 0) scrollBy({ top: top - 16, behavior: calm.matches ? "auto" : "smooth" });
}
/** ‘종이에서 보기’와 ‘원래대로’. 누른 단추는 숨으므로 자판으로 눌렀으면 짝이 되는 단추로 옮겨 준다. */
function flip(focus: boolean) {
  const on = desk.dataset.against !== "on";
  if (on) layOn(which);
  else {
    lay(false);
    say("");
  }
  if (focus) [...document.querySelectorAll<HTMLElement>("[data-title] [data-do=against],[data-overlap] [data-do=against]")].find((b) => b.offsetParent)?.focus({ preventScroll: true });
}
/** 다시 그려도 자판은 있던 단추에 그대로 둔다. */
function put(place: HTMLElement, html: string) {
  const at = [...place.querySelectorAll("button")].indexOf(document.activeElement as HTMLButtonElement);
  place.innerHTML = html;
  if (at >= 0) place.querySelectorAll("button")[at]?.focus({ preventScroll: true });
}
function drawCard() {
  el("heard").textContent = "";
  const m = look < 0 ? now.marks[active] : undefined;
  const pair = m && pairs.get(m.word);
  // 장면에 세운 줄이면 문장을 되풀이하지 않는다. 휴대폰에서는 장면이 화면 위로 나가 있으니 카드에도 하나를 적는다.
  const twin = !pair ? "" : phone.matches
    ? single(align(text, m, [pair], mine(), NARROW)[1], m.red)
    : m.word !== stage()?.m.word ? `${stacked(align(text, m, others(text, m, pair, kit), mine()), m.red)}<p class="text-pencil mt-1.5 text-sm">${source(pair)}</p>` : "";
  const main = look >= 0 ? compared(text, spots, look) : m ? card(now, active, answerFor(m), { again: page ? ledger.again(m.id) : "", paired: Boolean(pair), twin }) : done();
  body.innerHTML = main + tools(now, past.length > 0, changed());
  why.innerHTML = m ? evidence(now, active, Boolean(pair)) : "";
  why.hidden = !m;
  panel.dataset.done = String(!now.red);
  panel.scrollTop = 0;
}
/** 다 살핀 뒤의 카드. 도구가 넣은 말은 글쓴이의 말로 치지 않고, 같은 답에 다시 대 본 결과를 함께 적는다. */
function done(): string {
  const saram = now.saram.filter((s) => !spots.some((p) => !p.own && p.from < s.to && s.from < p.to));
  const one = against();
  const before = one && changed() && origin ? hold(origin, read(origin).hits, things!).find((h) => h.thing.key === one.thing.key) : undefined;
  return finished({ ...now, saram }, start, { changed: changed(), noted: page > 0, less: before && before.same > one!.same ? [one!.thing.name, before.same, one!.same] : undefined });
}
function sail() {
  document.querySelector("[data-boat-name]")!.textContent = sample ? "이 글" : "내 글";
  boat.style.transform = `translate(${now.at[0].toFixed(1)}px,${now.at[1].toFixed(1)}px)`;
  const sails = afloat(now, start);
  boat.style.opacity = voyage.parentElement!.style.opacity = sails ? "1" : "0";
  const gone = 1 - now.ri / Math.max(start.ri, now.ri, 1);
  voyage.style.left = `calc((100% - 1.5rem) * ${gone.toFixed(3)})`;
  el("left").textContent = !sails ? "" : now.ri ? `사람 말까지 ${now.ri}리` : "뭍에 닿았다";
  // 뱃길은 떠난 자리에서 지금 자리까지 활처럼 휜 한 줄이다.
  const [[ax, ay], [bx, by]] = [start.at, now.at];
  const far = Math.hypot(bx - ax, by - ay);
  track.setAttribute("d", far < 12 ? "" : `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${((ax + bx) / 2).toFixed(1)} ${(Math.min(ay, by) - far * 0.15).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`);
}

const settle = () => spread(mirror);
/** 화면 가운데까지 올라온 자리들 */
const inView = new Set<Element>();
/** 휴대폰 아래 막대는 교정지가 올라와 있는 동안에만 둔다. 내 글을 붙였으면 맨 앞의 장면에서도 두어, 고치러 가는 길을 잇는다. */
const perch = () => (bar.hidden = !(inView.has(el("sheet")) || (!sample && inView.has(el("front")))));

/** 고치는 자리와 카드가 함께 보이게 화면을 옮긴다. */
function reveal(node: HTMLElement | null) {
  const box = node?.getClientRects()[0];
  if (!box) return;
  const top = 70;
  const bottom = innerHeight - (phone.matches && panel.dataset.open === "true" ? panel.offsetHeight + 24 : 40);
  let by = box.top > top && box.bottom < bottom ? 0 : box.top - (top + (bottom - top) * 0.4);
  if (!phone.matches) {
    // 카드가 화면 아래로 잘리면 고치는 자리가 화면 위로 나가지 않는 만큼만 더 내린다.
    const seat = panel.getBoundingClientRect();
    by += Math.max(0, Math.min(seat.bottom - by - innerHeight + 16, seat.top - by - 16, box.top - by - top));
  }
  if (by) scrollBy({ top: by, behavior: calm.matches ? "auto" : "smooth" });
}
function open(yes: boolean) {
  panel.dataset.open = String(yes);
  panel.inert = phone.matches && !yes;
  bar.dataset.open = String(!yes);
}
/** 카드에서 가장 먼저 누를 만한 단추로 자판을 옮긴다. */
const enter = () => (panel.querySelector<HTMLElement>("[data-do=answer],[data-do=fix],[data-do=revert],[data-do=keep]") ?? body.querySelector("button"))?.focus({ preventScroll: true });
/** 종이에서 그 자리를 짚고 카드의 말을 바꾼다. */
function shine(i: number, at = -1) {
  [active, look] = [i, at];
  mirror.querySelectorAll<HTMLElement>("[data-i]").forEach((n) => n.classList.toggle("bg-blot", look < 0 && Number(n.dataset.i) === i));
  mirror.querySelectorAll<HTMLElement>("[data-s]").forEach((n) => n.classList.toggle("bg-blot", Number(n.dataset.s) === look));
  drawCard();
}
/** 줄 그은 자리(i)나 고친 자리(at)를 카드에 편다. */
function select(i: number, { focus = false, at = -1 } = {}) {
  input.blur();
  lay(false);
  shine(i, at);
  open(true);
  reveal(look < 0 ? markAt(i) : spotAt(look));
  if (focus) enter();
}
let hush = 0;
/**
 * 교정지 밑과 카드 머리에 같이 적는다. 교정지 밑이 화면에 있으면 카드 머리는 비운다.
 * 카드 머리에 보이는 글은 때가 지나도 두고, 카드가 바뀔 때 지운다. 저절로 지우면 아래 단추가 밀려 올라가 헛눌린다.
 */
function say(message: string) {
  const [under, atop] = [el("say"), el("heard")];
  under.textContent = atop.textContent = message;
  clearTimeout(hush);
  hush = window.setTimeout(() => {
    under.textContent = "";
    if (!atop.offsetParent) atop.textContent = "";
  }, 6000);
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
  past.push({ text, origin, spots, kept: new Set(kept), sample, start, active, page, made, front });
  if (past.length > 200) past.shift();
};
/** 고침을 차례로 넣고 다음 빨간 줄로 간다. 고친 자리를 따라가며 적어 둔다. own 은 글쓴이가 직접 쓴 말인지다. */
function change(steps: Step[], from: number, { focus = false, keep = "", own = false } = {}) {
  remember();
  if (keep) kept.add(keep);
  for (const one of steps) {
    spots = follow(spots, text, one).map((s: Spot) => ("own" in s ? s : { ...s, own }));
    text = applyFix(text, one);
  }
  look = -1;
  // 앞서 한 일의 알림은 숫자가 이제 맞지 않는다.
  say("");
  reread();
  active = nextRed(from);
  lay(false);
  draw();
  if (active >= 0) reveal(markAt(active));
  else {
    open(true);
    say(now.kept ? "빨간 줄을 다 살폈다." : `빨간 줄을 다 지웠다.${afloat(now, start) ? " 배가 뭍에 닿았다." : ""}`);
  }
  if (focus) enter();
}
function load(next: string, from: Sample | null, { again = false } = {}) {
  remember();
  sample = from;
  text = origin = next;
  [spots, look] = [[], -1];
  kept = new Set();
  made = new Map();
  front = "";
  reread();
  active = lead();
  lay(false);
  start = setOut(now);
  page = from ? 0 : again ? ledger.find(text) : ledger.turn(now);
  open(false);
  draw({ fresh: true });
  // 앞 글에서 몇 곳을 고쳤다는 알림이 새 글 밑에 남지 않게 한다.
  say("");
}
function undo() {
  const back = past.pop();
  if (!back) return;
  ({ text, origin, spots, kept, sample, start, active, page, made, front } = back);
  look = -1;
  reread();
  if (!now.marks[active]) active = nextRed(0);
  lay(false);
  draw();
  reveal(markAt(active));
  say(`되돌렸다.${now.red ? ` 빨간 줄이 ${now.red}곳이다.` : ""}`);
}
function bulk(focus: boolean) {
  const before = now.red;
  // 카드를 먼저 올려야 다음 줄이 카드에 가리지 않는 자리로 온다.
  open(true);
  change(mend(text, (hit: Hit) => isRed(hit, kept)).steps, 0, { focus });
  if (now.red) say(`${before - now.red}곳을 고쳤다. 남은 ${now.red}곳은 물음에 답해야 고칠 수 있다.`);
}

async function copy(button: HTMLElement) {
  // 이 자리에서 손으로 쓴 글도 다 고치고 복사할 때는 장부에 올린다. 붙인 글은 붙일 때 이미 올렸다.
  if (!page && !sample && !origin) page = ledger.turn(now);
  if (!(await clip(text))) {
    input.focus({ preventScroll: true });
    input.select();
    return say("브라우저가 복사를 막았다. 글을 골라 두었으니 직접 복사한다.");
  }
  reply(button, "복사했다");
  say("고친 글을 복사했다.");
}
/** 카드의 글칸에 쓰던 문장이 있는지. 이때 카드를 다시 그리면 쓰던 문장이 사라진다. */
const writing = () => [...panel.querySelectorAll<HTMLTextAreaElement>("#own,#more")].some((box) => box === document.activeElement || box.value !== box.defaultValue);
/**
 * 대 볼 답들에 나온 말을 받는다. 무엇을 붙였든 늘 같은 파일이라 글에 무엇이 있는지는 새어 나가지 않는다.
 * 늦거나 못 받으면 맨 앞의 장면 자리에 알린다.
 */
async function fetchWords() {
  const place = el("words");
  place.textContent = "";
  const tell = (html: string) => {
    place.innerHTML = html;
    if (trial) place.scrollIntoView({ block: "center" });
  };
  const late = setTimeout(() => tell(WORDS_LATE), SLOW);
  try {
    if (trial === "words-slow") await nap(8000);
    if (trial === "words-fail" && !("tried" in place.dataset)) throw new Error(trial);
    const bring = async (name: string) => {
      const got = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/${name}.json`, { signal: AbortSignal.timeout(LAST) });
      if (!got.ok) throw new Error(`HTTP ${got.status}`);
      return got.json();
    };
    const [said, words] = await Promise.all([bring("elsewhere"), bring("against")]);
    [kit, things, missing] = [said, unpack(words), false];
  } catch {
    clearTimeout(late);
    missing = true;
    if (!pairs.size) draw({ typing: writing() });
    else place.textContent = "";
    place.dataset.tried = "";
    tell(`${WORDS_LOST} <button type="button" data-do="words" class="hover:text-pen min-h-11 underline underline-offset-4">${AGAIN}</button>`);
    return;
  }
  clearTimeout(late);
  place.textContent = "";
  reread();
  // 처음 연 그대로면 서버에서 그린 것과 같아서 다시 그리지 않는다. 낱말이 오기 전에 대 보기를 눌러 두었으면 이제 대 본다.
  const waiting = desk.dataset.against === "on";
  if (waiting || past.length || sample !== SAMPLES[0] || text !== origin || which) draw({ typing: writing() });
  else drawCard();
  if (waiting) announce();
  if (trial === "apart" && held.length) {
    load(held[0].gone.map(([from, to]) => text.slice(from, to)).join(" "), null, { again: true });
    layOn("");
  }
}
/** 그림 그리는 코드도 한가할 때 미리 받아 둔다. 그 뒤로는 망이 끊겨도 대 보고 그림을 만든다. */
const painter = () => import("./picture").catch(() => null);
const idle = () => void Promise.all([fetchWords(), painter()]);
addEventListener("load", () => (globalThis.requestIdleCallback ? requestIdleCallback(idle, { timeout: 1500 }) : setTimeout(idle, 200)));
/** 지도나 맞댄 문장, 대 본 종이를 그림으로 만든다. */
async function picture(button: HTMLElement) {
  const got = await painter();
  const drawn = button.dataset.do === "scene"
    ? got?.saveScene(mine(), stage()!, align(text, stage()!.m, stage()!.them, mine(), got.SCENE), sample?.by)
    : button.dataset.do === "sheet"
      ? got?.saveSheet({ title: sample?.title ?? ["내", "글"], held: against()!, text, marks: now.marks })
      : got?.save(start, { red: now.red + now.kept, ri: now.ri });
  const told = drawn ? await drawn.catch(() => "이 브라우저에서는 그림을 만들지 못했다.") : PICTURE;
  if (told) reply(button, told.split(".")[0], got ? 2200 : 6000);
  say(told);
}
async function copyAsk(button: HTMLElement) {
  reply(button, (await clip(ledger.request())) ? "복사했다. 맡길 글 앞에 붙인다" : "브라우저가 복사를 막았다");
}
/** 되돌릴 수 없으니 한 번 더 누르게 한다. */
function burn(button: HTMLElement) {
  if (!button.dataset.word) return reply(button, "한 번 더 누르면 지운다", 4000);
  ledger.burn();
  page = 0;
  if (active < 0) drawCard();
}
/** 맨 앞의 장면을 화면 위에 보인다. 글을 붙이면 무엇이 나왔는지가 거기 적힌다. */
const crown = () => scrollBy({ top: el("front").getBoundingClientRect().top - 10, behavior: calm.matches ? "auto" : "smooth" });
/** 글을 막 붙였을 때 다음에 할 일을 알린다. */
const greet = () => say(now.trouble ? "" : now.red ? "붙여 넣었다. 빨간 줄을 누르면 고칠 말이 나온다." : "붙여 넣었다. 빨간 줄을 그을 데가 없다.");
async function paste() {
  let clip = "";
  let barred = false;
  try {
    clip = (await navigator.clipboard.readText()).trim();
  } catch {
    barred = true;
  }
  load(clip, null);
  crown();
  if (clip) greet();
  else {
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
/** 누른 조각을 카드에 편다. 고친 자리에 줄이 또 그어졌으면 줄이 먼저다. */
function pick(target: EventTarget | null, focus = false): boolean {
  const line = (target as Element).closest<HTMLElement>("[data-i]");
  const spot = (target as Element).closest<HTMLElement>("[data-s]");
  if (spot && (!line || !spot.textContent)) select(active, { focus, at: Number(spot.dataset.s) });
  else if (line) select(Number(line.dataset.i), { focus });
  return Boolean(line || spot);
}
mirror.addEventListener("click", (e) => {
  if (pick(e.target) || getSelection()?.toString()) return;
  edit(offsetAt(e.clientX, e.clientY));
});
mirror.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && pick(e.target, true)) e.preventDefault();
});
input.addEventListener("click", () => {
  if (input.selectionStart !== input.selectionEnd) return;
  const at = input.selectionStart;
  const i = now.marks.findIndex((m) => m.parts.some(([from, to]) => from < at && at < to));
  if (i >= 0) select(i);
});
input.addEventListener("input", (e) => {
  const before = text;
  const cut = between(before, input.value);
  const pasted = (e as InputEvent).inputType === "insertFromPaste" && input.value.length > 30;
  // 종이를 모두 골라 갈아 치웠거나 붙인 것이 글의 반을 넘으면 ‘내 글 붙이기’로 붙인 것처럼 새 글로 본다.
  const fresh = cut.insert !== "" && ((before.length > 30 && cut.to - cut.from >= before.length * 0.8) || ((pasted || !before) && cut.insert.length > input.value.length / 2));
  if (fresh || Date.now() - typedAt > 1200) remember();
  typedAt = Date.now();
  text = input.value;
  spots = follow(spots, before, { ...cut, quiet: true });
  look = -1;
  // 앞 글에서 그대로 두기로 한 말은 새 글로 이어지지 않는다.
  if (fresh || !text) [sample, page, origin, spots, kept, made, front] = [null, 0, fresh && pasted ? text : "", [], new Set(), new Map(), ""];
  reread();
  active = fresh ? lead() : nextRed(input.selectionStart);
  lay(false);
  if (fresh || now.red > start.red) start = setOut(now);
  if (fresh && pasted) page = ledger.turn(now);
  if (pasted) {
    input.blur();
    greet();
  } else say("");
  draw({ typing: !pasted && phone.matches, fresh: pasted, byHand: !pasted });
  if (pasted) crown();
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
      return change(fix.steps ?? [fix], fix.from, { focus });
    }
    case "answer": {
      const a = answerFor(m)!;
      const from = text.indexOf(a.from);
      return change([{ from, to: from + a.from.length, insert: a.to }], from, { focus, own: true });
    }
    case "keep": return change([], m.to, { focus, keep: m.key });
    case "revert": {
      const { from, to, was } = spots[look];
      return change([{ from, to, insert: was }], from, { focus });
    }
    case "write": {
      panel.querySelector<HTMLElement>("#write")!.hidden = false;
      button.hidden = true;
      return mark(panel.querySelector<HTMLTextAreaElement>("#own")!);
    }
    case "lay": return layOn(button.dataset.thing!);
    case "turn": return layOn(held[(held.indexOf(against()!) + 1) % held.length]?.thing.key ?? "");
    case "against": return flip(focus);
    case "words": return void fetchWords();
    case "other": {
      front = ranked[(ranked.indexOf(stage()!) + 1) % ranked.length].m.word;
      drawScene();
      return shine(stage()!.i);
    }
    case "prev": return step(-1);
    case "next": return step(1);
    case "close": {
      open(false);
      return focus ? markAt(active)?.focus({ preventScroll: true }) : undefined;
    }
    case "start": return select(active >= 0 ? active : nextRed(0));
    case "bulk": return bulk(focus);
    case "undo": return undo();
    case "copy": return void copy(button);
    case "paste": return void paste();
    case "ask": return void copyAsk(button);
    case "burn": return burn(button);
    case "picture":
    case "scene":
    case "sheet": return void picture(button);
    case "sample": {
      const next = SAMPLES.find((s) => s.id === button.dataset.sample)!;
      load(next.text, next);
      // 휴대폰에서는 예문 단추가 장면 밑에 있다. 바뀐 장면이 보이게 올라간다.
      return void (el("front").getBoundingClientRect().top < 0 && crown());
    }
  }
});
/** 문장 칸에서 줄 그은 말을 골라 둔다. 바로 치면 그 말만 바뀐다. */
function mark(box: HTMLTextAreaElement) {
  box.dataset.met = "";
  box.focus({ preventScroll: true });
  box.setSelectionRange(Number(box.dataset.from), Number(box.dataset.to));
  box.scrollIntoView({ block: "nearest", behavior: calm.matches ? "auto" : "smooth" });
}
panel.addEventListener("click", (e) => {
  const box = e.target as HTMLTextAreaElement;
  if (box.id === "own" && !("met" in box.dataset) && box.selectionStart === box.selectionEnd) mark(box);
});
panel.addEventListener("keydown", (e) => {
  const box = e.target as HTMLTextAreaElement;
  if (box.id !== "own" || e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  box.form!.requestSubmit();
});
panel.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const words = (new FormData(form).get("own") as string).trim();
  if (form.matches("[data-add]")) {
    const from = text.trimEnd().length;
    return words ? change([{ from, to: text.length, insert: ` ${words}` }], 0, { own: true }) : form.querySelector("input")!.focus();
  }
  const m = now.marks[active];
  let [from, to] = sentenceAt(text, m.from, m.to);
  if (words === text.slice(from, to)) return mark(form.querySelector("textarea")!);
  if (!words) while (text[to] === " ") to++;
  change([between(text, text.slice(0, from) + words + text.slice(to))], from, { own: true });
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
/** 쓰던 글이 남아 있으면 되살린다. 새로 고쳐도 떠난 자리와 고친 자리가 그대로 남는다. */
function restore(): boolean {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT) ?? "null");
    if (!saved?.text) return false;
    load(saved.origin || saved.text, null, { again: true });
    [text, origin, spots, kept] = [saved.text, saved.origin, saved.spots, new Set<string>(saved.kept)];
    reread();
    active = nextRed(0);
    past.length = 0;
    return true;
  } catch {
    return false; // 저장소를 막아 둔 브라우저
  }
}
async function boot() {
  if (trial === "slow") await nap(8000);
  const paper = trial && (await import("../lib/practice.mjs")).papers[trial];
  if (paper !== undefined && trial) load(paper, null, { again: true });
  open(false);
  // 줄은 서버에서 이미 그어 두었다. 긋고 있는 줄을 지우고 다시 긋지 않는다.
  draw({ still: sample === SAMPLES[0] && !restore() });
  if (paper !== undefined && trial) el(trial === "long" || trial === "apart" ? "title" : "tally").scrollIntoView({ block: "center" });
  document.documentElement.dataset.deskReady = "";
  if (SENDS && drawn === null) el("scene").querySelector("[data-do=scene]")!.textContent = "그림으로 보내기";
  el("wait").textContent = "";
  document.fonts.ready.then(settle);
  new ResizeObserver(settle).observe(mirror);
  // 교정지 밑의 단추와 알림이 화면 밖에 있으면 카드가 대신 보인다.
  new IntersectionObserver(([row]) => (panel.dataset.far = String(!row.isIntersecting))).observe(el("row"));
  const near = new IntersectionObserver((all) => {
    for (const { target, isIntersecting } of all) (isIntersecting ? inView.add(target) : inView.delete(target));
    perch();
  }, { rootMargin: "0px 0px -45% 0px" });
  for (const place of [el("sheet"), el("front")]) near.observe(place);
  phone.addEventListener("change", () => open(false));
}
// 못 받은 때를 연습하는 주소에서는 교정기를 켜지 않고, 정말 못 받았을 때와 같은 알림을 부른다.
if (trial === "fail") document.querySelector("script[type=module]")!.dispatchEvent(new Event("error"));
else void boot();
