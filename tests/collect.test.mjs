import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { ENOUGH, run, troubleOf } from "../scripts/collect.mjs";
import { weeksOnDisk } from "../scripts/lib/corpus.mjs";
import { ApiError, writeJsonGz } from "../scripts/lib/genrank.mjs";
import { TROUBLES } from "../src/lib/notices.mjs";

// 진짜 API 와 data/ 는 건드리지 않는다. 가짜 fetch 를 끼우고 임시 폴더에 적는다.
const KEY = "test-key-not-real";
const [OLD, NEW] = ["2026-12-20", "2026-12-27"];
const top = mkdtempSync(join(tmpdir(), "ai-saturi-collect-"));
after(() => rmSync(top, { recursive: true, force: true }));

let root;
beforeEach(() => {
  root = mkdtempSync(join(top, "root-"));
  mkdirSync(join(root, "data", "stats"), { recursive: true });
  writeFileSync(join(root, "data", "stats", "latest.json"), JSON.stringify({ week: OLD }));
  writeFileSync(join(root, "data", "status.json"), JSON.stringify({ checked: OLD, week: OLD, trouble: "" }));
});

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const answer = (slug, text = "답이다.") => ({ question: { slug }, week_start: NEW, entities: [], responses: [{ model_id: "openai/gpt-6-luna", status: text ? "ok" : "error", response_text: text }] });
const slugs = (count) => Array.from({ length: count }, (_, i) => `q${i}`);
/** 잘 되는 API. 질문이 60개 있고 물은 것마다 답을 준다. */
const fine = (url) => {
  if (url.pathname.endsWith("/runs")) return json({ runs: [{ status: "completed", questions_total: 2000, week_start: NEW }] });
  if (url.pathname.endsWith("/models")) return json({});
  if (url.pathname.endsWith("/categories")) return json({ categories: [{ key: "a", parent_key: null, questions: 60 }] });
  if (url.pathname.endsWith("/a/questions")) return json({ total: 60, questions: slugs(60).map((slug) => ({ slug, status: "active" })) });
  return json({ results: url.searchParams.get("slugs").split(",").map((slug) => answer(slug)) });
};
const refuse = (name) => () => { throw Object.assign(new Error(name), { name }); };
const quota = () => json({ code: "QUOTA_EXCEEDED", remaining: { day: 0, month: 10 } }, 429);
/** 가짜 API 로 한 번 돌린다. 쉬는 시간은 적어 두기만 한다. */
async function collect(fetch, ...args) {
  const said = [];
  const naps = [];
  let calls = 0;
  const out = await run(args, { root, key: KEY, log: (...words) => said.push(words.join(" ")), sleep: async (ms) => void naps.push(ms), fetch: async (url, init) => (calls++, fetch(url, init)) }).then((code) => ({ code }), (error) => ({ error }));
  const text = readFileSync(join(root, "data", "status.json"), "utf8");
  assert.ok(![text, ...said, String(out.error?.stack)].some((s) => s.includes(KEY)), "키가 글에 섞였다");
  return { ...out, said, naps, calls, status: JSON.parse(text) };
}
const store = (week, names) => Promise.all(names.map((slug) => writeJsonGz(join(root, "data", "raw", "results", week, `${slug}.json.gz`), answer(slug))));
const list = (count = 60) => writeJsonGz(join(root, "data", "raw", "index", "questions.json.gz"), { week: NEW, questions: slugs(count).map((slug) => ({ slug, status: "active", roots: ["a"], first_measured_week: OLD })) });
const saved = () => { const dir = join(root, "data", "raw", "results", NEW); return existsSync(dir) ? readdirSync(dir).length : 0; };

test("잘 받으면 새 주를 적고 까닭은 비운다", async () => {
  const index = await collect(fine, "index");
  assert.equal(index.code, 0);
  assert.equal(index.status.week, NEW);
  const latest = await collect(fine, "latest", "--new");
  assert.equal(latest.code, 0);
  assert.equal(latest.status.trouble, "");
  assert.match(latest.status.checked, /^\d{4}-\d\d-\d\d$/);
  assert.equal(saved(), 60);
});

const broken = [
  ["503", () => json({ code: "UNAVAILABLE" }, 503), "HTTP 503", 6],
  ["키를 받아 주지 않음", () => json({ code: "UNAUTHORIZED" }, 401), "HTTP 401", 1],
  ["시간 초과", refuse("TimeoutError"), "TIMEOUT", 5],
  ["끊김", refuse("TypeError"), "NETWORK", 5],
];
for (const [name, fetch, trouble, calls] of broken) {
  test(`${name}: 목록을 못 받으면 까닭을 적고 앞에 적힌 주를 지킨다`, async () => {
    const got = await collect(fetch, "index");
    assert.ok(got.error instanceof ApiError);
    assert.deepEqual([got.status.week, got.status.trouble, got.calls], [OLD, trouble, calls]);
  });
  test(`${name}: 답을 못 받으면 까닭을 적는다`, async () => {
    await list();
    const got = await collect(fetch, "latest", "--new");
    assert.ok(got.error instanceof ApiError);
    assert.deepEqual([got.status.week, got.status.trouble], [NEW, trouble]);
  });
}

test("다시 부르는 횟수와 쉬는 시간은 정해 둔 대로다", async () => {
  assert.deepEqual((await collect(refuse("TimeoutError"), "index")).naps, [4000, 8000, 16000, 32000]);
  assert.deepEqual((await collect(() => json({}, 503), "index")).naps, [3000, 6000, 12000, 24000, 48000]);
});

test("답을 읽다가 시간이 넘어도 시간 초과다", async () => {
  const body = () => new ReadableStream({ pull: (c) => c.error(new DOMException("늦다", "TimeoutError")) });
  assert.equal((await collect(() => new Response(body()), "index")).status.trouble, "TIMEOUT");
});

test("JSON 이 아닌 답은 앞부분을 오류 글에 옮기지 않는다", async () => {
  const { error, status } = await collect(() => new Response("<p>비밀 답</p>"), "index");
  assert.equal(status.trouble, "HTTP 200");
  assert.doesNotMatch(error.stack, /비밀/);
});

test("한도에 걸리면 까닭을 적고, 목록을 받던 중이면 뒤의 명령을 막는다", async () => {
  const index = await collect(quota, "index");
  assert.deepEqual([index.code, index.status.week, index.status.trouble], [1, OLD, "QUOTA"]);
  await list();
  const latest = await collect(quota, "latest", "--new");
  assert.deepEqual([latest.code, latest.status.week, latest.status.trouble], [0, NEW, "QUOTA"]);
});

test("멈췄어도 새 주를 셀 만큼 받았으면 까닭을 적지 않는다", async () => {
  await list(ENOUGH + 60);
  await store(NEW, slugs(ENOUGH - 1));
  assert.equal((await collect(quota, "latest")).status.trouble, "QUOTA");
  await store(NEW, slugs(ENOUGH));
  assert.equal((await collect(quota, "latest")).status.trouble, "");
  const empty = await collect(() => json({ results: [] }), "latest");
  assert.deepEqual([empty.code, empty.status.trouble], [0, ""]);
  const down = await collect(() => json({}, 503), "latest");
  assert.ok(down.error);
  assert.equal(down.status.trouble, "");
});

test("셀 만큼이라는 수는 세는 쪽과 같다", () => assert.ok(String(weeksOnDisk).includes(`least = ${ENOUGH})`)));

test("받는 사이에 새 주가 나오면 멈추고 목록부터 다시 받으라고 한다", async () => {
  await writeJsonGz(join(root, "data", "raw", "index", "questions.json.gz"), { week: OLD, questions: slugs(120).map((slug) => ({ slug, status: "active", roots: ["a"], first_measured_week: OLD })) });
  const out = await collect(fine, "latest");
  assert.equal(out.calls, 1);
  assert.ok(out.said.some((s) => s.includes(`${NEW} 주가 나왔다`)));
  assert.equal(saved(), 50);
});

test("답이 비었거나 모두 못 쓰는 답이면 EMPTY 를 적고 보관하지 않는다", async () => {
  await list();
  for (const reply of [() => json({ results: [] }), () => json({}), (url) => json({ results: url.searchParams.get("slugs").split(",").map((s) => answer(s, "")) })]) {
    const got = await collect(reply, "latest", "--new");
    assert.equal(got.error?.code, "EMPTY");
    assert.equal(got.status.trouble, "EMPTY");
    assert.equal(saved(), 0);
  }
});

test("빈 목록은 EMPTY 이고 다음에 다시 부를 수 있다", async () => {
  assert.equal((await collect((url) => (url.pathname.endsWith("/runs") ? json({ runs: [] }) : fine(url)), "index")).status.trouble, "EMPTY");
  assert.equal((await collect((url) => (url.pathname.endsWith("/questions") ? json({ total: 0, questions: [] }) : fine(url)), "index")).status.trouble, "EMPTY");
  for (const end of ["/categories", "/questions"]) {
    const got = await collect((url) => (url.pathname.endsWith(end) ? json({}) : fine(url)), "index");
    assert.deepEqual([got.status.trouble, got.calls <= 4], ["EMPTY", true], end);
  }
  assert.equal((await collect(fine, "index")).status.trouble, "");
});

test("지난 주를 거슬러 받다 멈춘 것은 새 주의 까닭으로 적지 않는다", async () => {
  await list();
  assert.ok((await collect(() => json({}, 503), "panel", "--weeks", OLD)).error);
  const { status } = await collect(quota, "panel", "--weeks", OLD);
  assert.deepEqual(status, { checked: OLD, week: OLD, trouble: "" });
});

test("API 탓이 아닌 오류는 적지 않고 던진다", async () => {
  const before = readFileSync(join(root, "data", "status.json"), "utf8");
  assert.equal((await collect(fine, "latest")).error?.code, "ENOENT");
  await assert.rejects(run(["index"], { root, key: " ", fetch: fine, log() {} }), /GENRANK_API_KEY/);
  assert.equal(readFileSync(join(root, "data", "status.json"), "utf8"), before);
});

test("명령 이름이 틀리면 종료 코드 2 로 끝내고 아무것도 부르지 않는다", async () => {
  for (const args of [[], ["lastest"]]) {
    const { code, calls, status } = await collect(fine, ...args);
    assert.deepEqual([code, calls, status.checked], [2, 0, OLD]);
  }
  const real = fileURLToPath(new URL("../data/status.json", import.meta.url));
  const before = readFileSync(real, "utf8");
  const { status, stdout } = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/collect.mjs", import.meta.url)), "lastest"], { encoding: "utf8", env: { ...process.env, GENRANK_API_KEY: "" } });
  assert.equal(status, 2);
  assert.match(stdout, /index, latest, panel/);
  assert.equal(readFileSync(real, "utf8"), before);
});

test("적는 이름은 모두 화면에 띄울 말이 있다", () => {
  for (const error of [new ApiError(0, "TIMEOUT"), new ApiError(0, "NETWORK"), new ApiError(0, "EMPTY"), new ApiError(503, "X")]) assert.ok(TROUBLES.includes(troubleOf(error).split(" ")[0]));
  assert.equal(troubleOf(new TypeError("x")), "");
});
