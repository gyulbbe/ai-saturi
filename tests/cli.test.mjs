import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/ai-saturi.mjs", import.meta.url));
const run = (input, ...args) => spawnSync(process.execPath, [bin, ...args], { input, encoding: "utf8" });
const TEXT = "비 오는 날에 제격입니다. 다만 주차가 어려우니 버스를 타세요.\n핵심 부품만 바꿉니다.\n";

test("줄마다 고칠 말이나 물음을 보인다", () => {
  const { stdout, status } = run(TEXT, "--json");
  const [{ marks }] = JSON.parse(stdout).results;
  assert.equal(status, 0);
  assert.deepEqual(marks.map((m) => m.text), ["제격입니다", "다만", "핵심"]);
  for (const m of marks) assert.ok(m.fixes.length || m.ask, `${m.text}에 할 말이 없다`);
  assert.match(marks[2].fixes[0], /^중요한\(.+때만\)$/);
});

test("--fix 는 뜻이 그대로인 말만 고친다", () => {
  assert.equal(run(TEXT, "--fix").stdout.trim(), "비 오는 날에 제격입니다. 하지만 주차가 어려우니 버스를 타세요.\n핵심 부품만 바꿉니다.");
});

test("--max 를 넘으면 1로, 없는 파일이면 2로 끝난다", () => {
  assert.equal(run(TEXT, "--max", "3").status, 1);
  assert.equal(run("밥이 달다.\n", "--max", "3").status, 0);
  assert.equal(run("", "없는파일.md").status, 2);
});
