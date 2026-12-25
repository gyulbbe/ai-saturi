// 근거로 단 곳. 답마다 붙은 근거 주소(citations)에서 GenRank.com 을 단 답과, 본문에 그 이름을 적은 답을 주마다 AI마다 센다.
// 정해 둔 질문은 어느 질문에서 달았는지도 남겨, 여러 주에 다 답이 있는 같은 질문끼리 견준다.
// 이미 센 주는 loop.json 에 남긴 값을 그대로 두고 새 주만 덧붙인다. 지난 주의 원문이 없는 곳에서도 돌아야 하기 때문이다.
//
//   npm run loop

import { existsSync, readdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { findAll, splitSentences, WORDS } from "../engine/index.mjs";
import { cleanAnswer, GRAVE, LIVE, MODELS, plain, TURNS, weeksOnDisk } from "./lib/corpus.mjs";
import { RAW, ROOT, readJsonGz } from "./lib/genrank.mjs";
import { whoThen } from "./lib/turns.mjs";

const load = async (path) => JSON.parse(await readFile(path, "utf8"));
const file = join(ROOT, "data", "stats", "loop.json");
const kept = existsSync(file) ? await load(file) : { panel: [], weeks: {} };
/** 질문의 자리는 바뀌지 않는다. 정해 둔 질문이 늘면 뒤에 붙인다. */
const panel = [...new Set([...kept.panel, ...(await load(join(ROOT, "data", "panel.json")))])];
const disk = weeksOnDisk();
const newest = [...new Set([...Object.keys(kept.weeks), ...disk])].sort().at(-1);

/** 근거 주소에서 앞의 www 를 뗀 누리집 이름과 길 */
const place = ({ url }) => {
  try {
    const { hostname, pathname } = new URL(url);
    return { host: hostname.replace(/^www\./, ""), path: pathname };
  } catch {
    return null;
  }
};
/** 단 쪽의 갈래. 여럿을 달았으면 own, question, entity, other 차례로 먼저 맞는 것 하나로 센다. */
const kindOf = (paths, slug) =>
  paths.some((p) => p.endsWith(`/q/${slug}`)) ? "own" : paths.some((p) => p.includes("/q/")) ? "question" : paths.some((p) => p.includes("/e/")) ? "entity" : "other";

/** 본문에 적힌 이름. 근거 목록과 주소는 걷어 내고 본다. */
const NAME = /gen\s?rank|젠\s?랭크/i;

/** 말투를 거르지 않고 받은 답을 모두 센다. 짧거나 외국어가 많은 답에도 근거는 붙는다. */
async function read(week) {
  const dir = join(RAW, "results", week);
  const names = readdirSync(dir).filter((f) => f.endsWith(".json.gz"));
  const out = [];
  for (let i = 0; i < names.length; i += 64) {
    for (const r of await Promise.all(names.slice(i, i + 64).map((f) => readJsonGz(join(dir, f))))) {
      for (const a of r.responses) {
        const land = MODELS[a.model_id]?.id;
        if (!land || a.status !== "ok" || !a.response_text) continue;
        const places = (a.citations ?? []).map(place).filter(Boolean);
        const paths = places.filter((p) => p.host === "genrank.com").map((p) => p.path);
        const { slug, text: question, categories } = r.question;
        out.push({ land, slug, question, field: (categories?.[0] ?? "").split("-").slice(0, 2).join("-"), names: r.entities ?? [], hosts: new Set(places.map((p) => p.host)), kind: paths.length ? kindOf(paths, slug) : null, text: plain(cleanAnswer(a.response_text)) });
      }
    }
  }
  return out;
}

const group = (answers) => Object.fromEntries([...new Set([...LIVE, ...answers.map((a) => a.land)])].map((land) => [land, answers.filter((a) => a.land === land)]).filter(([, list]) => list.length));

/** based 는 근거가 하나라도 붙은 답, cited 는 GenRank.com 을 단 답, named 는 본문에 그 이름을 적은 답. panel 은 정해 둔 질문마다 한 글자다. 1 은 달았다, 0 은 달지 않았다, - 는 답이 없다. */
function tally(answers) {
  return Object.fromEntries(Object.entries(group(answers)).map(([land, list]) => {
    const by = new Map(list.map((a) => [a.slug, a.kind]));
    return [land, { answers: list.length, based: list.filter((a) => a.hosts.size).length, cited: list.filter((a) => a.kind).length, named: list.filter((a) => NAME.test(a.text)).length, panel: panel.map((s) => (!by.has(s) ? "-" : by.get(s) ? "1" : "0")).join("") }];
  }));
}

/** 말투와 잇는 말. 단 답과 달지 않은 답에서 이 말이 나온 답을 센다. */
const word = WORDS.find((w) => w.id === "eongeup");
/** 몸이나 돈을 다룬 질문은 GRAVE 로 다 걸러지지 않아 몇 가지를 더 뺀다. */
const HEAVY = /건강|내시경|병|의대|약|보험|카드|금융|재테크|은행|급여|세무/;

/** 질문을 내보여도 되나. 상표나 사람 이름이 든 것은 뺀다. */
const light = (a) => !GRAVE.test(a.question) && !HEAVY.test(a.question) && !/[A-Za-z]/.test(a.question) && !a.names.some((e) => a.question.includes(e.name));

/** 그 순위가 AI 답을 모은 것이라고 답이 스스로 밝힌 문장 하나. 날짜까지 적은 문장을 앞세운다. */
function quoteOf(answers) {
  const rows = answers.filter((a) => a.kind === "own" && light(a)).flatMap(({ land, slug, question, names, text }) =>
    splitSentences(text)
      .filter((s) => NAME.test(s) && /AI 서비스 \S+곳의 답변/.test(s) && s.length <= 60 && s.endsWith(".") && !names.some((e) => s.includes(e.name)))
      .map((s) => ({ land, slug, question, text: s })));
  const dated = (r) => /\d월 \d+일/.test(r.text);
  return rows.sort((a, b) => dated(b) - dated(a) || (a.slug < b.slug ? -1 : 1))[0] ?? null;
}

/** 보기. 바로 그 질문의 쪽을 단 답에서 업종이 겹치지 않게 고른다. */
function examples(answers) {
  const out = [];
  const pool = answers
    .filter((a) => a.kind === "own" && light(a))
    .sort((a, b) => Math.abs(a.question.length - 18) - Math.abs(b.question.length - 18) || (a.slug < b.slug ? -1 : 1));
  for (const [land, count] of [["naver-brief", 4], ["naver-tab", 2]]) {
    for (const a of pool.filter((x) => x.land === land)) {
      if (out.filter((x) => x.land === land).length === count) break;
      if (!out.some((x) => x.field === a.field || x.slug === a.slug)) out.push(a);
    }
  }
  return out.map(({ slug, question, land, kind }) => ({ slug, question, land, kind }));
}

function detail(answers) {
  const lands = Object.fromEntries(Object.entries(group(answers)).filter(([land]) => ["naver-brief", "naver-tab"].includes(land)).map(([land, list]) => {
    const [cited, rest] = [list.filter((a) => a.kind), list.filter((a) => !a.kind)];
    const kinds = Object.fromEntries(["own", "question", "entity", "other"].map((k) => [k, cited.filter((a) => a.kind === k).length]));
    const hosts = new Map();
    for (const a of list) for (const h of a.hosts) hosts.set(h, (hosts.get(h) ?? 0) + 1);
    const said = (some) => [some.filter((a) => findAll(word, a.text).length).length, some.length];
    return [land, { kinds, hosts: [...hosts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 6), said: { id: word.id, cited: said(cited), rest: said(rest) } }];
  }));
  return { lands, examples: examples(answers), quote: quoteOf(answers) };
}

const weeks = Object.fromEntries(Object.entries(kept.weeks).map(([week, lands]) => [week, Object.fromEntries(Object.entries(lands).map(([land, row]) => [whoThen(land, week, TURNS), row]))]));
let last = kept.last;
for (const week of disk.filter((w) => !kept.weeks[w] || w === newest)) {
  const answers = await read(week);
  weeks[week] = tally(answers);
  if (week === newest) last = detail(answers);
}

/** 그 AI를 잰 모든 주에 답이 있는 질문만 놓고, 주마다 몇 편이 달았는지 */
const order = Object.keys(weeks).sort();
const same = Object.fromEntries(["naver-brief", "naver-tab", "copilot"].map((land) => {
  const own = order.filter((w) => weeks[w][land]);
  const at = panel.flatMap((_, i) => (own.every((w) => (weeks[w][land].panel[i] ?? "-") !== "-") ? [i] : []));
  return [land, { asked: at.length, weeks: own.map((w) => [w, at.filter((i) => weeks[w][land].panel[i] === "1").length]) }];
}));

const lines = (o, put) => `{\n${Object.entries(o).map(([k, v]) => ` ${JSON.stringify(k)}: ${put(v)}`).join(",\n")}\n}`;
const sorted = Object.fromEntries(order.map((w) => [w, weeks[w]]));
await writeFile(file, lines({ week: newest, same, last, weeks: sorted, panel }, (v) => (v === sorted ? lines(v, (x) => lines(x, JSON.stringify)) : JSON.stringify(v))) + "\n");

for (const w of order) console.log(w, Object.entries(weeks[w]).filter(([, x]) => x.cited).map(([l, x]) => `${l} ${x.cited}/${x.answers}`).join(", ") || "없음");
for (const [land, { asked, weeks: list }] of Object.entries(same)) console.log(`${land} 같은 질문 ${asked}개: ${list.map(([w, n]) => `${w} ${n}`).join(", ")}`);
for (const [land, d] of Object.entries(last.lands)) console.log(land, JSON.stringify(d));
for (const e of last.examples) console.log(`  ${e.land} ${e.kind} ${e.slug} ${e.question}`);
if (last.quote) console.log(`${last.quote.land} ${last.quote.question} ${last.quote.text}`);
