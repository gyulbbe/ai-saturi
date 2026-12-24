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
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Genrank, QuotaError, RAW, readJsonGz, ROOT, writeJsonGz } from "./lib/genrank.mjs";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    max: { type: "string", default: "100000" },
    size: { type: "string", default: "60" },
    weeks: { type: "string", default: "" },
    reserve: { type: "string", default: "0" },
    new: { type: "boolean", default: false },
  },
});

const api = new Genrank({ reserve: Number(values.reserve) });
const INDEX = join(RAW, "index");
const PANEL = join(ROOT, "data", "panel.json");
const resultPath = (week, slug) => join(RAW, "results", week, `${slug}.json.gz`);
const order = (text) => createHash("sha256").update(text).digest("hex");

async function collectIndex() {
  const runs = await api.get("/runs", { weeks: 26 }, { store: join(INDEX, "runs.json.gz") });
  await api.get("/models", {}, { store: join(INDEX, "models.json.gz") });
  const { categories } = await api.get("/categories", { limit: 1000 }, { store: join(INDEX, "categories.json.gz") });
  const week = latestWeek(runs);

  const questions = new Map();
  for (const root of categories.filter((c) => !c.parent_key && c.questions > 0)) {
    for (let offset = 0; ; offset += 200) {
      const store = join(INDEX, "questions", week, `${root.key}-${offset}.json.gz`);
      const page = await api.get(`/categories/${root.key}/questions`, { limit: 200, offset }, { store, final: true });
      for (const q of page.questions) {
        const seen = questions.get(q.slug);
        if (seen) seen.roots.push(root.key);
        else questions.set(q.slug, { slug: q.slug, text: q.text, intent: q.intent, topic: q.topic, status: q.status, first_measured_week: q.first_measured_week, weeks_measured: q.weeks_measured, roots: [root.key] });
      }
      if (offset + 200 >= page.total) break;
    }
  }
  const list = [...questions.values()];
  await writeJsonGz(join(INDEX, "questions.json.gz"), { week, questions: list });
  console.log(`질문 ${list.length}개, 카테고리 ${categories.length}개, 최근 주 ${week}`);
}

function latestWeek(runs) {
  return runs.runs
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

async function collectLatest(max) {
  const { week, questions } = await readJsonGz(join(INDEX, "questions.json.gz"));
  if (values.new) {
    // 원문이 남아 있지 않은 곳(GitHub Actions)에서 이미 센 주를 처음부터 다시 받지 않는다.
    const counted = JSON.parse(await readFile(join(ROOT, "data", "stats", "latest.json"), "utf8")).week;
    if (week <= counted) return console.log(`새 주가 아직 없다. ${counted} 주까지 세었다.`);
  }
  // 주끼리 견주는 패널부터 받고, 남는 몫으로 나머지를 받는다.
  const panel = new Set(existsSync(PANEL) ? JSON.parse(await readFile(PANEL, "utf8")) : []);
  const active = spread(questions.filter((q) => q.status === "active"));
  const todo = [...active.filter((q) => panel.has(q.slug)), ...active.filter((q) => !panel.has(q.slug))].filter((q) => !existsSync(resultPath(week, q.slug)));
  console.log(`${week} 주: 남은 질문 ${todo.length}개, 이번에 최대 ${Math.min(max, todo.length)}개`);
  let done = 0;
  while (done < Math.min(max, todo.length)) {
    const size = Math.min(50, max - done, api.left);
    if (size < 1) throw new QuotaError(`오늘 쓸 몫을 다 썼습니다 (남겨 둔 ${api.reserve}건 제외).`);
    const batch = todo.slice(done, done + size);
    const { results, missing } = await api.get("/questions/results", { slugs: batch.map((q) => q.slug).join(",") });
    for (const r of results) await writeJsonGz(resultPath(r.week_start, r.question.slug), r);
    done += batch.length;
    console.log(`  ${done}개 받음${missing?.length ? `, 없음 ${missing.length}` : ""} (오늘 남은 ${api.quota.day}, 이번 달 남은 ${api.quota.month})`);
  }
}

/** 첫 주부터 지금까지 줄곧 재 온 질문만 골라 지난 주의 답을 받는다. 질문이 같으므로 남는 차이는 모델의 말투다. */
async function collectPanel(size, weeks) {
  const { questions } = await readJsonGz(join(INDEX, "questions.json.gz"));
  const since = [...weeks].sort()[0];
  const steady = questions.filter((q) => q.status === "active" && q.first_measured_week && q.first_measured_week <= since);
  // 한 번 고른 패널은 바꾸지 않는다. 질문이 바뀌면 지난 주와 견줄 수 없다.
  const chosen = existsSync(PANEL) ? JSON.parse(await readFile(PANEL, "utf8")) : spread(steady).slice(0, size).map((q) => q.slug);
  if (!existsSync(PANEL)) await writeFile(PANEL, JSON.stringify(chosen, null, 1) + "\n");
  const panel = chosen.map((slug) => ({ slug }));
  console.log(`패널 ${panel.length}문항(${since} 이전부터 재 온 ${steady.length}개 가운데), 주 ${weeks.join(", ")}`);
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
    console.log(`  ${week}: ${got}개 받음, 기록 없음 ${none}개 (오늘 남은 ${api.quota.day})`);
  }
}

/** 화면에 보일 수집 결과. 새 주를 받지 못했으면 까닭을 적어 둔다. */
async function report(trouble = "") {
  const { week } = await readJsonGz(join(INDEX, "questions.json.gz")).catch(() => ({ week: null }));
  const checked = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  await writeFile(join(ROOT, "data", "status.json"), JSON.stringify({ checked, week, trouble }, null, 1) + "\n");
}

try {
  const command = positionals[0];
  if (command === "index") await collectIndex();
  else if (command === "latest") await collectLatest(Number(values.max));
  else if (command === "panel") await collectPanel(Number(values.size), values.weeks.split(",").filter(Boolean));
  else throw new Error("index, latest, panel 가운데 하나를 고르세요.");
  if (command !== "panel") await report();
} catch (error) {
  if (!(error instanceof QuotaError)) {
    await report(error.status ? `GenRank API 응답 ${error.status}` : "GenRank API에 닿지 못함");
    throw error;
  }
  console.log(error.message, "내일 같은 명령으로 이어 받으면 됩니다.");
}
console.log(`부른 횟수 ${api.calls}, 남은 한도: 오늘 ${api.quota.day}, 이번 달 ${api.quota.month}`);
