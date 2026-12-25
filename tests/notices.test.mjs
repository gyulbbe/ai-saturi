import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { scan } from "../engine/index.mjs";
import * as notices from "../src/lib/notices.mjs";
import { papers } from "../src/lib/practice.mjs";

const { cases, coming, failed, stale, TROUBLES, why } = notices;
const status = { checked: "2026-12-28", week: "2026-12-20", trouble: "" };
const list = cases(status, "2026-12-20");

test("때마다 이름과 뜨는 말이 다르다", () => {
  for (const key of ["id", "said", "when"]) assert.equal(new Set(list.map((c) => c[key])).size, list.length, `${key} 가 겹친다`);
  for (const c of list) assert.match(c.id, /^[a-z-]+$/);
});

test("README의 표에는 화면에 뜨는 말이 그대로 있다", () => {
  // 날짜는 새 주를 받을 때마다 바뀌므로 빼고 견준다. 새 주를 못 받았을 때는 앞뒤 말이 같아서, 표에는 까닭만 적고 앞뒤는 표 위에 한 번 적었다.
  const undated = (s) => s.replace(/\d{4}년 \d{1,2}월 \d{1,2}일/g, "그날");
  const readme = undated(readFileSync(new URL("../README.md", import.meta.url), "utf8"));
  const [head, tail] = ["그날에 새 주의 답을 받지 못했다.", "그래서 그날 주의 숫자를 보인다."];
  assert.ok(readme.includes(`“${head}”`) && readme.includes(`“${tail}”`));
  const api = undated(list.find((c) => c.id === "api").said);
  assert.ok(api.startsWith(head) && api.endsWith(tail));
  for (const c of list) {
    const said = undated(c.said).replace(/^그날에 새 주의 답을 (?:받지|받았지만 세지) 못했다\. /, "").replace(` ${tail}`, "");
    assert.ok(readme.includes(`| \`${c.id}\` | ${undated(c.when)} | ${said} |`), `${c.id}: ${said}`);
  }
});

test("연습 글은 저마다 그때를 만든다", () => {
  assert.equal(papers.empty.trim(), "");
  assert.doesNotMatch(papers.foreign, /[가-힣]/);
  assert.ok(papers.long.length > notices.LONGEST);
  assert.deepEqual(scan(papers.clean).map((h) => h.text), []);
  assert.ok(papers.clean.length > 100);
});

test("수집이 남기는 까닭마다 쪽 맨 위에 뜨는 연습 주소가 있다", () => {
  assert.deepEqual(list.filter((c) => c.where === "쪽 맨 위").map((c) => c.id), ["api", "timeout", "network", "key", "quota", "none", "model", "stale"]);
});

test("까닭마다 다른 말을 주고, 모르는 이름은 그대로 보인다", () => {
  const codes = TROUBLES.map((t) => (t === "HTTP" ? "HTTP 503" : t));
  const said = [...codes, "HTTP 401"].map(why);
  assert.equal(new Set(said).size, said.length);
  for (const code of codes) assert.notEqual(why(code), code);
  assert.equal(why("모르는 까닭"), "모르는 까닭");
});

test("못 받은 날과 지금 보이는 주를 함께 적는다", () => {
  const said = failed({ ...status, trouble: "HTTP 503" }, "2026-12-20");
  assert.match(said, /2026년 12월 28일/);
  assert.match(said, /2026년 12월 20일 주/);
  assert.match(said, /503/);
});

test("알리는 말에는 빨간 줄이 그어지지 않는다", () => {
  const all = [
    ...Object.values(notices).filter((v) => typeof v === "string"),
    ...list.flatMap((c) => [c.kind, c.when, c.where, c.said]),
    ...[...TROUBLES, "HTTP 401"].map((trouble) => failed({ ...status, trouble }, "2026-12-20")),
    coming("2026-12-27", "2026-12-20"),
    stale("2026-12-20"),
  ];
  for (const text of all) assert.deepEqual(scan(text).map((h) => h.text), [], text);
});
