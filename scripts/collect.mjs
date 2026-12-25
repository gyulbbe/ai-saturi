// GenRank API 에서 말투 자료를 받아 data/raw/ 에 보관한다.
//
//   npm run collect -- index                 주차, 모델, 카테고리, 질문 목록
//   npm run collect -- latest --max 900      가장 최근에 끝난 주의 답 원문 (한 번에 50문항)
//   npm run collect -- latest --new          아직 세지 않은 새 주일 때만 받는다
//   npm run collect -- panel --size 60 --weeks 2026-10-25,2026-11-29
//                                            같은 질문을 지난 주까지 거슬러 받기
//
// 이미 받은 것은 다시 부르지 않으므로 한도가 차서 멈춰도 다음 날 같은 명령으로 이어 받는다.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, realpathSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ApiError, Genrank, QuotaError, readJsonGz, ROOT, writeJsonGz } from "./lib/genrank.mjs";

const COMMANDS = ["index", "latest", "panel"];
const OPTIONS = {
  max: { type: "string", default: "100000" },
  size: { type: "string", default: "60" },
  weeks: { type: "string", default: "" },
  reserve: { type: "string", default: "0" },
  new: { type: "boolean", default: false },
};
/** 새 주를 세는 데 드는 질문 수. corpus.mjs 의 weeksOnDisk 와 같아야 한다. */
export const ENOUGH = 400;
const order = (text) => createHash("sha256").update(text).digest("hex");

async function collectIndex({ api, INDEX, log }) {
  const runs = await api.get("/runs", { weeks: 26 }, { store: join(INDEX, "runs.json.gz") });
  await api.get("/models", {}, { store: join(INDEX, "models.json.gz") });
  const { categories = [] } = await api.get("/categories", { limit: 1000 }, { store: join(INDEX, "categories.json.gz") });
  const week = latestWeek(runs);
  if (!week) throw new ApiError(0, "EMPTY", "끝난 주가 하나도 없다: /runs");

  const questions = new Map();
  for (const root of categories.filter((c) => !c.parent_key && c.questions > 0)) {
    for (let offset = 0; ; offset += 200) {
      const store = join(INDEX, "questions", week, `${root.key}-${offset}.json.gz`);
      const page = await api.get(`/categories/${root.key}/questions`, { limit: 200, offset }, { store, final: true });
      for (const q of page.questions ?? []) {
        const seen = questions.get(q.slug);
        if (seen) seen.roots.push(root.key);
        else questions.set(q.slug, { slug: q.slug, text: q.text, intent: q.intent, topic: q.topic, status: q.status, first_measured_week: q.first_measured_week, weeks_measured: q.weeks_measured, roots: [root.key] });
      }
      if (!(offset + 200 < page.total)) break; // total 이 빠진 답에도 멈춘다
    }
  }
  const list = [...questions.values()];
  if (!list.length) {
    // 질문 목록은 한 번 받으면 다시 부르지 않으므로, 빈 것을 남겨 두면 다음에도 비어 있다.
    await rm(join(INDEX, "questions", week), { recursive: true, force: true });
    throw new ApiError(0, "EMPTY", `${week} 주의 질문 목록이 비었다`);
  }
  await writeJsonGz(join(INDEX, "questions.json.gz"), { week, questions: list });
  log(`질문 ${list.length}개, 카테고리 ${categories.length}개, 최근 주 ${week}`);
}

function latestWeek(runs) {
  return (runs.runs ?? [])
    .filter((r) => r.status === "completed" && r.questions_total > 1000)
    .map((r) => r.week_start)
    .sort()
    .at(-1);
}

/** 큰 카테고리마다 한 문항씩 번갈아 고른다. 순서는 슬러그 해시로 정해 언제 돌려도 같다. */
function spread(questions) {
  const byRoot = new Map();
  for (const q of [...questions].sort((a, b) => (order(a.slug) < order(b.slug) ? -1 : 1))) {
    const root = q.roots[0];
    if (!byRoot.has(root)) byRoot.set(root, []);
    byRoot.get(root).push(q);
  }
  const lanes = [...byRoot.keys()].sort().map((k) => byRoot.get(k));
  const out = [];
  for (let i = 0; out.length < questions.length; i++) for (const lane of lanes) if (lane[i]) out.push(lane[i]);
  return out;
}

/** 답이 하나라도 글로 와 있는지. 글이 없는 것까지 보관하면 새 주를 셀 만큼 모인 줄 안다. */
const usable = (result) => result.responses?.some((a) => a.status === "ok" && a.response_text);

async function collectLatest({ api, INDEX, PANEL, STATS, resultPath, log }, max, onlyNew) {
  const { week, questions } = await readJsonGz(join(INDEX, "questions.json.gz"));
  if (onlyNew) {
    // 원문이 남아 있지 않은 곳(GitHub Actions)에서 이미 센 주를 처음부터 다시 받지 않는다.
    const counted = JSON.parse(await readFile(join(STATS, "latest.json"), "utf8")).week;
    if (week <= counted) return log(`새 주가 아직 없다. ${counted} 주까지 세었다.`);
  }
  // 주끼리 견주는 패널부터 받고, 남는 몫으로 나머지를 받는다.
  const panel = new Set(existsSync(PANEL) ? JSON.parse(await readFile(PANEL, "utf8")) : []);
  const active = spread(questions.filter((q) => q.status === "active"));
  const todo = [...active.filter((q) => panel.has(q.slug)), ...active.filter((q) => !panel.has(q.slug))].filter((q) => !existsSync(resultPath(week, q.slug)));
  log(`${week} 주: 남은 질문 ${todo.length}개, 이번에 최대 ${Math.min(max, todo.length)}개`);
  let done = 0;
  let got = 0;
  while (done < Math.min(max, todo.length)) {
    const size = Math.min(50, max - done, api.left);
    if (size < 1) throw new QuotaError(`오늘 쓸 몫을 다 썼습니다 (남겨 둔 ${api.reserve}건 제외).`);
    const batch = todo.slice(done, done + size);
    const { results, missing } = await api.get("/questions/results", { slugs: batch.map((q) => q.slug).join(",") });
    for (const r of (results ?? []).filter(usable)) {
      await writeJsonGz(resultPath(r.week_start, r.question.slug), r);
      got++;
    }
    done += batch.length;
    const newer = (results ?? []).find((r) => r.week_start > week)?.week_start;
    if (newer) return log(`받는 사이에 ${newer} 주가 나왔다. npm run collect -- index 를 먼저 돌리면 그 주의 질문을 이어 받는다.`);
    log(`  ${done}개 물어 ${got}개 받음${missing?.length ? `, 없음 ${missing.length}` : ""} (오늘 남은 ${api.quota.day}, 이번 달 남은 ${api.quota.month})`);
  }
  if (done && !got) throw new ApiError(0, "EMPTY", `${week} 주의 질문 ${done}개를 물었는데 쓸 답이 하나도 없다`);
}

/** 첫 주부터 지금까지 줄곧 재 온 질문만 골라 지난 주의 답을 받는다. 질문이 같으므로 남는 차이는 모델의 말투다. */
async function collectPanel({ api, INDEX, PANEL, resultPath, log }, size, weeks) {
  const { questions } = await readJsonGz(join(INDEX, "questions.json.gz"));
  const since = [...weeks].sort()[0];
  const steady = questions.filter((q) => q.status === "active" && q.first_measured_week && q.first_measured_week <= since);
  // 한 번 고른 패널은 바꾸지 않는다. 질문이 바뀌면 지난 주와 견줄 수 없다.
  const chosen = existsSync(PANEL) ? JSON.parse(await readFile(PANEL, "utf8")) : spread(steady).slice(0, size).map((q) => q.slug);
  if (!existsSync(PANEL)) await writeFile(PANEL, JSON.stringify(chosen, null, 1) + "\n");
  const panel = chosen.map((slug) => ({ slug }));
  log(`패널 ${panel.length}문항(${since} 이전부터 재 온 ${steady.length}개 가운데), 주 ${weeks.join(", ")}`);
  for (const week of weeks) {
    let got = 0;
    let none = 0;
    for (const q of panel) {
      const store = resultPath(week, q.slug);
      if (existsSync(store)) continue;
      if (api.left < 1) throw new QuotaError(`오늘 쓸 몫을 다 썼습니다 (남겨 둔 ${api.reserve}건 제외).`);
      try {
        await writeJsonGz(store, await api.get(`/questions/${q.slug}/results`, { week }));
        got++;
      } catch (error) {
        if (error instanceof QuotaError || error.status !== 404) throw error;
        none++;
      }
    }
    log(`  ${week}: ${got}개 받음, 기록 없음 ${none}개 (오늘 남은 ${api.quota.day})`);
  }
}

/** 화면에 알릴 까닭의 이름(src/lib/notices.mjs 의 TROUBLES). 키가 없거나 파일을 못 읽은 것은 GenRank API 탓이 아니라서 빈 글이다. */
export function troubleOf(error) {
  if (error instanceof QuotaError) return "QUOTA";
  if (error instanceof ApiError) return error.status ? `HTTP ${error.status}` : error.code;
  return "";
}

/** 받다가 멈췄어도 새 주를 셀 만큼은 모였는지 */
async function enough({ INDEX, resultPath }) {
  const { week } = await readJsonGz(join(INDEX, "questions.json.gz"));
  const dir = dirname(resultPath(week, ""));
  return existsSync(dir) && readdirSync(dir).length >= ENOUGH;
}

/** 화면에 보일 수집 결과. 새 주를 받지 못했으면 까닭을 적어 둔다. 목록을 못 읽으면 주는 앞에 적어 둔 것을 지킨다. */
async function report({ INDEX, STATUS }, trouble = "") {
  const before = existsSync(STATUS) ? JSON.parse(await readFile(STATUS, "utf8")) : { week: null };
  const { week } = await readJsonGz(join(INDEX, "questions.json.gz")).catch(() => before);
  const checked = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  await writeFile(STATUS, JSON.stringify({ checked, week, trouble }, null, 1) + "\n");
}

/**
 * @param {string[]} args  명령과 옵션
 * @param {object} options  root: 자료를 둘 폴더, 나머지(key, fetch, sleep)는 Genrank 에 그대로 넘긴다. 시험할 때만 준다.
 * @returns {Promise<number>} 종료 코드
 */
export async function run(args, { root = ROOT, log = console.log, ...options } = {}) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: OPTIONS });
  const command = positionals[0];
  if (!COMMANDS.includes(command)) {
    log(`${COMMANDS.join(", ")} 가운데 하나를 고르세요.`);
    return 2;
  }
  const data = join(root, "data");
  const api = new Genrank({ reserve: Number(values.reserve), log, ...options });
  const job = {
    api,
    log,
    INDEX: join(data, "raw", "index"),
    PANEL: join(data, "panel.json"),
    STATS: join(data, "stats"),
    STATUS: join(data, "status.json"),
    resultPath: (week, slug) => join(data, "raw", "results", week, `${slug}.json.gz`),
  };
  let code = 0;
  try {
    if (command === "index") await collectIndex(job);
    else if (command === "latest") await collectLatest(job, Number(values.max), values.new);
    else await collectPanel(job, Number(values.size), values.weeks.split(",").filter(Boolean));
    // 패널은 지난 주를 거슬러 받는 것이라 새 주를 받았는지와 상관없다.
    if (command !== "panel") await report(job);
  } catch (error) {
    const trouble = troubleOf(error);
    const counted = command === "latest" && trouble !== "" && (await enough(job));
    if (command !== "panel" && trouble) await report(job, counted ? "" : trouble);
    if (trouble === "QUOTA") log(error.message, "내일 같은 명령으로 이어 받으면 됩니다.");
    // 셀 만큼 받은 뒤에 남은 질문이 비어 있는 것은 잘못이 아니다.
    else if (trouble === "EMPTY" && counted) log(error.message);
    else throw error;
    // 목록을 다 받지 못했으면 && 로 이어 둔 latest 가 돌지 않게 한다. 돌면 적어 둔 까닭이 지워진다.
    if (command === "index") code = 1;
  }
  log(`부른 횟수 ${api.calls}, 남은 한도: 오늘 ${api.quota.day}, 이번 달 ${api.quota.month}`);
  return code;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await run(process.argv.slice(2));
