import { LANDS, RETIRED } from "../../scripts/lib/models.mjs";
import { renamed } from "../../scripts/lib/turns.mjs";
import turnsFile from "../../data/models.json";
import cardsFile from "../../data/stats/cards.json";
import crosscheckFile from "../../data/stats/crosscheck.json";
import fieldsFile from "../../data/stats/fields.json";
import humanFile from "../../data/stats/human.json";
import landsFile from "../../data/stats/lands.json";
import latestFile from "../../data/stats/latest.json";
import mapFile from "../../data/stats/map.json";
import movesFile from "../../data/stats/moves.json";
import statusFile from "../../data/status.json";
import quizFile from "../../data/stats/quiz.json";
import quotesFile from "../../data/stats/quotes.json";
import formsFile from "../../data/stats/forms.json";
import seenFile from "../../data/stats/seen.json";
import weeksFile from "../../data/stats/weeks.json";
import { HUMAN, josa, RUMORS, WORDS } from "../../engine/index.mjs";
import { shared, sumOf } from "../../scripts/lib/drift.mjs";
import { rumorRows } from "../../scripts/lib/rumors.mjs";
import { saramRows as compare } from "../../scripts/lib/saram.mjs";

export type LandId = "chatgpt" | "claude" | "gemini" | "google" | "naver-tab" | "naver-brief";
export type Land = { id: LandId; name: string; model: string; mark: string; particle: string };
export type Entry = { share: Record<LandId, number>; per10k: Record<LandId, number>; times: Record<LandId, number>; top: LandId; answers: number; of: number; grade?: "red" | "pencil" | "none" };
export type Quote = { land: LandId; text: string; from: number; to: number; slug: string; question: string };
export type Line = { text: string; slug: string; question: string; marks: [number, number][] };
export type Answer = { first: string; last: string | null; words: number; red: number };
export type Card = { slug: string; week: string; text: string; field: string | null; now: Partial<Record<LandId, Answer>>; old: Record<string, { week: string; first: string; words: number; red: number }> };
export type Quiz = { land: LandId; text: string; slug: string; question: string; tell: string; others: LandId[] };
export type Field = { key: string; name: string; week: string; questions: number; answers: number; per100: number; special: { id: string; share: number; lift: number }[]; common: { id: string; share: number }[]; said: (Quote & { id: string })[]; ask: { slug: string; text: string }[] };

/** 잰 주와 주 사이에 옮겨 간 거리. was 와 now 가 같으면 이름이 그대로인 구간이고, asked 는 두 주에 다 답이 있어 견준 질문 수다. */
export type Step = { from: string; to: string; was: string; now: string; asked: number; ri: number | null };
export type Shift = { id: string; before: number; after: number };
type Said = { text: string; marks: [number, number][] };
/** 이름은 그대로인데 말투가 크게 옮겨 간 때 */
export type Turn = { land: LandId; from: string; to: string; method: [string | null, string | null]; asked: number; ri: number; length: [number, number]; near: { id: string; before: number; after: number }; up: Shift[]; down: Shift[]; pairs: { slug: string; question: string; before: Said; after: Said }[] };

const models = renamed({ models: {}, lands: LANDS, retired: RETIRED }, turnsFile as []);
export const lands = models.lands as Land[];
export const retired = models.retired as { id: string; name: string; successor: LandId | null }[];
export const landOf = (id: string) => lands.find((l) => l.id === id)!;

export const words = WORDS;
export const saram = HUMAN;
export const rumors = RUMORS;
export const wordOf = (id: string) => [...WORDS, ...HUMAN, ...RUMORS].find((w) => w.id === id)!;
/** 그 말을 풀어 둔 자리. 사람 말에는 낱말 쪽이 없고 ‘사람 말’ 쪽의 한 자리가 있다. */
export const pageOf = (id: string) => to(HUMAN.some((w) => w.id === id) ? `/saram/#${id}` : `/word/${id}/`);

export const latest = latestFile as unknown as { week: string; questions: { asked: number | null; read: number }; answers: number; lands: Record<LandId, { answers: number; words: number; per100: number[] }>; entries: Record<string, Entry> };
export const human = humanFile as unknown as { source: string; pieces: number; advicePieces: number; words: number; curve: [number, number][]; entries: Record<string, { share: number; adviceShare: number; per10k: number; advicePer10k: number }> };
export const quotes = quotesFile.quotes as unknown as Record<string, Quote[]>;
/** 한 표제어로 함께 센 꼴. kinds 는 모두 몇 가지인지, top 은 [꼴, 그 꼴이 든 답의 수]를 잦은 차례로 적은 것이다. 한 꼴뿐인 말에는 없다. */
export const formsOf = (id: string) => (formsFile.forms as unknown as Record<string, { kinds: number; top: [string, number][]; also?: string[] }>)[id] ?? null;
/** 그 섬이 그 말을 쓴 답의 질문. 숫자를 누르면 GenRank.com 의 그 질문 쪽이 열린다. */
export function seenAt(id: string, land: string): { slug: string; question: string } | null {
  const slug = (seenFile.seen as Record<string, Record<string, string>>)[id]?.[land];
  return slug ? { slug, question: (seenFile.asked as Record<string, string>)[slug] } : null;
}
export const voices = landsFile.lands as unknown as Record<LandId, { open: Line[]; close: Line[] }>;
export const fields = fieldsFile.fields as unknown as Field[];
export const cards = cardsFile.cards as unknown as Card[];
export const quiz = quizFile.quiz as unknown as Quiz[];
/** 브라우저가 답을 매길 때 쓰는 꼴. head 는 답을 가르는 말, share 는 고를 수 있는 AI 가 저마다 그 말을 답 100편에 몇 편에서 쓰는지다. */
export type Exam = Quiz & { head: string; particle: string; share: Record<string, string> };
export function exam(q: Quiz): Exam {
  const { head } = wordOf(q.tell);
  const { share } = latest.entries[q.tell];
  return { ...q, head, particle: josa(head, "를"), share: Object.fromEntries([q.land, ...q.others].map((l) => [l, per(share[l])])) };
}
const history = weeksFile as unknown as { panel: number; asked: [slug: string, question: string][]; ids: string[]; weeks: Record<string, Record<string, Record<string, number[]>>> };
/** 늘 던져 온 질문(패널)의 답만 센 여러 주 */
export const weeks = Object.keys(history.weeks);
export const panelSize = history.panel;
export const chart = mapFile as unknown as { week: string; width: number; height: number; coast: number; unit: number; lands: Record<LandId, { at: [number, number]; shape: string }>; saram: { at: [number, number]; shape: string }; waves: string[]; distance: Record<string, Record<string, number>> };

export const moves = movesFile as unknown as { week: string; steps: Record<LandId, Step[]>; turns: Turn[] };
/** 이만큼 넘게 옮겨 가면 말투가 바뀌었다고 본다. */
export const JUMP = 100;
/** 무엇이 바뀌었는지 한 줄로. 답 길이가 크게 달라졌으면 그것을, 아니면 가장 크게 줄고 는 말을 적는다. 조각 안에서는 줄을 바꾸지 않는다. */
export function headline(t: Turn): string[] {
  const [was, now] = t.length;
  if (Math.abs(was - now) / Math.max(was, now) >= 0.3) return [`답이 ${was}어절에서`, `${now}어절로 ${now < was ? "짧아졌다" : "길어졌다"}`];
  // 기호와 짜임은 소리 내어 읽을 수 없어 뺀다.
  const first = (list: Shift[]) => list.map((s) => wordOf(s.id)).find((w) => !["짜임", "기호"].includes(w.kind))?.head;
  const [down, up] = [first(t.down), first(t.up)];
  return down && up ? [`${j(`‘${down}’`, "가")} 줄고`, `${j(`‘${up}’`, "가")} 늘었다`] : ["말투가", `${t.ri}리를 옮겨 갔다`];
}
/** 옛 모델까지 아우른 모델 이름 */
export const modelOf = (id: string) => retired.find((r) => r.id === id)?.name ?? landOf(id).model;
/** 사전 없이 어절 끝만으로 다시 잰 것. 많이 움직인 구간이 먼저다. */
export const crosscheck = crosscheckFile as { week: string; take: number; rows: { land: string; from: string; to: string; same: boolean; ri: number; ends: number }[] };

/** 새 주가 나왔는지 GenRank API 에 마지막으로 물은 날과 그 결과 */
export const status = statusFile as { checked: string; week: string; trouble: string };

/** 화면에 긋는 표제어만, 빨간 줄이 먼저 오게 */
export const drawn = words.filter((w) => latest.entries[w.id].grade !== "none");
const isForm = (id: string) => words.some((w) => w.id === id && w.form);
/** 사람 글 100편에 몇 편. 굵게나 글머리표 같은 서식은 말뭉치에서 지워지고 없어서 견줄 수 없으므로 null 이다. */
export const humanShare = (id: string) => (isForm(id) ? null : Math.max(human.entries[id].share, human.entries[id].adviceShare));

/** 사람 말을 여섯 AI 와 하나씩 견준 것. 글 길이를 맞춘 빈도로 줄 세운다. */
export const saramRows = compare(saram, latest, human) as ((typeof saram)[number] & { e: Entry; top: Land; share: number; human: number; times: number })[];
/** 사람이 여섯 AI 어느 쪽보다 두 배 넘게 쓰는 말 */
export const mute = saramRows.filter((r) => r.times >= 2);

/** AI 말투라는 소문이 도는 말을 재 본 것 */
export const trials = rumorRows(rumors, latest, human) as ((typeof rumors)[number] & { top: LandId; ai: number; low: number; high: number; side: "free" | "guilty" | "even"; ratio: number; span: [number, number] })[];

/** 같은 회사의 모델을 나온 차례로 늘어놓은 것. 옛 모델은 마지막으로 잰 주의 값을 쓴다. */
export const lines = (["chatgpt", "claude", "gemini"] as LandId[]).map((land) => {
  const models = [...retired.filter((r) => r.successor === land), { id: land as string, name: landOf(land).model }];
  const seen = models.flatMap((m) => {
    const week = weeks.findLast((w) => history.weeks[w][m.id]);
    return week ? [{ ...m, week, rows: history.weeks[week][m.id] }] : [];
  });
  // 모델마다 답을 못 받은 질문이 조금씩 달라서, 모두에 답이 있는 질문만 센다.
  const same = shared(...seen.map((m) => m.rows)) as Set<string>;
  /** 지금 모델이 그 말을 쓴 질문. 쓴 답이 없으면 견준 질문 가운데 첫 번째를 댄다. */
  const at = (id: string) => {
    const k = history.ids.indexOf(id);
    const used = [...same].find((q) => seen.at(-1)!.rows[q].some((n, i) => i > 1 && i % 2 === 0 && n === k));
    const [slug, question] = history.asked[Number(used ?? [...same][0])];
    return { slug, question };
  };
  return {
    land,
    asked: same.size,
    at,
    models: seen.map(({ rows, ...m }) => {
      const { answers, df } = sumOf([rows], history.ids.length, same);
      return { ...m, share: Object.fromEntries(history.ids.map((id, i) => [id, (df[i] / answers) * 100])) };
    }),
  };
});
/** 첫 세대에서 지금까지 가장 많이 늘거나 줄어든 말 */
export function drift(land: string, count = 1) {
  const line = lines.find((l) => l.land === land);
  if (!line || line.models.length < 2) return null;
  const [first, last] = [line.models[0], line.models.at(-1)!];
  const rows = words
    .filter((w) => w.kind !== "짜임" && w.kind !== "기호")
    .map((w) => ({ word: w, from: first.share[w.id], to: last.share[w.id], path: line.models.map((m) => m.share[w.id]) }))
    .sort((a, b) => b.to - b.from - (a.to - a.from));
  return { first, last, up: rows.slice(0, count), down: rows.slice(-count).reverse() };
}

/** 이 섬에서 유난히 자주 나오는 말. 다른 다섯 섬의 평균과 견준 배수에 흔한 정도를 곱해 줄 세운다. */
export function habits(land: LandId, count = 10) {
  const others = lands.filter((l) => l.id !== land);
  return drawn
    .filter((w) => latest.entries[w.id].grade === "red" && latest.entries[w.id].share[land] >= 5)
    .map((w) => {
      const e = latest.entries[w.id];
      const rest = others.reduce((s, l) => s + e.share[l.id], 0) / others.length;
      const lift = (e.per10k[land] + 1) / (others.reduce((s, l) => s + e.per10k[l.id], 0) / others.length + 1);
      return { word: w, share: e.share[land], rest, human: humanShare(w.id), score: Math.log2(lift) * Math.sqrt(e.share[land]) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}
/** 다른 다섯보다 유난히 자주 하는 말 몇. 서식은 빼고, ‘고르라면’과 ‘하나만 고르라면’처럼 하나가 다른 하나에 든 말은 앞엣것만 고른다. */
export function tics(land: LandId, count = 3) {
  const out: ReturnType<typeof habits> = [];
  for (const h of habits(land, Infinity)) {
    const { head, kind } = h.word;
    // 다른 섬이 더 자주 하는 말은 이 섬만의 버릇이 아니다.
    if (kind === "짜임" || kind === "기호" || lands.some((l) => latest.entries[h.word.id].share[l.id] > h.share) || out.some((x) => x.word.head.includes(head) || head.includes(x.word.head))) continue;
    if (out.push(h) === count) break;
  }
  return out;
}
/** 말투 거리를 '리'로 적은 것. 지도의 거리 1 이 100리다. */
export const ri = (a: string, b: string) => Math.round(chart.distance[a][b] * 100);
/** 사람 글 1,000편 가운데 100어절당 빨간 줄이 이보다 많은 글의 수 */
export const rareAt = (per100: number) => (human.curve.findLast(([at]) => at <= per100) ?? human.curve[0])[1];

// ── 주소 ────────────────────────────────────────────────────────────
const base = import.meta.env.BASE_URL.replace(/\/$/, "");
export const to = (path: string) => `${base}${path}`;
export * from "./links";

// ── 적기 ────────────────────────────────────────────────────────────
export const num = (n: number) => n.toLocaleString("ko-KR");
/** 낱말에 맞는 조사를 붙인다. j("네이버 AI탭", "가") → "네이버 AI탭이", j("‘또한’", "는") → "‘또한’은" */
export const j = (word: string, particle: string) => word + josa(word, particle);
export const per = (n: number) => (n >= 10 ? String(Math.round(n)) : n >= 1 ? n.toFixed(1).replace(/\.0$/, "") : n < 0.05 ? "0" : n.toFixed(1));
export const day = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${y}년 ${m}월 ${d}일`; };
export const shortDay = (iso: string) => { const [, m, d] = iso.split("-").map(Number); return `${m}.${d}`; };
/** 두 주 사이에 흐른 동안. 잇단 주면 ‘한 주’다. */
export const lapse = ({ from, to }: { from: string; to: string }) => { const n = Math.round((Date.parse(to) - Date.parse(from)) / 6048e5); return n === 1 ? "한 주" : `${n}주`; };
export const monthDay = (iso: string) => { const [, m, d] = iso.split("-").map(Number); return `${m}월 ${d}일`; };
/** 앞에 적은 날과 해가 다르면 해까지 적는다. */
export const dayAfter = (from: string, to: string) => (from.slice(0, 4) === to.slice(0, 4) ? monthDay(to) : day(to));

// ── 근거로 단 곳 ─────────────────────────────────────────────────────
import loopFile from "../../data/stats/loop.json";
type NaverId = "naver-brief" | "naver-tab";
/** 단 쪽의 갈래. own 은 바로 그 질문, question 은 다른 질문, entity 는 브랜드나 인물 하나, other 는 업종과 소식 쪽이다. */
export type Cited = "own" | "question" | "entity" | "other";
/** 답에 붙은 근거 주소에서 GenRank.com 을 센 것. same 은 잰 모든 주에 답이 있는 질문만 견준 것이고, said 는 [그 말이 나온 답, 모든 답]이다. based 는 어디든 근거가 붙은 답, named 는 본문에 GenRank 이름을 적은 답이다. */
export const loop = loopFile as unknown as {
  week: string;
  same: Record<NaverId | "copilot", { asked: number; weeks: [string, number][] }>;
  last: {
    lands: Record<NaverId, { kinds: Record<Cited, number>; hosts: [string, number][]; said: { id: string; cited: [number, number]; rest: [number, number] } }>;
    examples: { slug: string; question: string; land: NaverId; kind: Cited }[];
    quote: { slug: string; question: string; land: LandId; text: string } | null;
  };
  weeks: Record<string, Record<string, { answers: number; based: number; cited: number; named: number; panel: string }>>;
  panel: string[];
};
