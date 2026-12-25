import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const bin = fileURLToPath(new URL("../bin/ai-saturi.mjs", import.meta.url));
const run = (input, ...args) => spawnSync(process.execPath, [bin, ...args], { input, encoding: "utf8" });
const dir = mkdtempSync(join(tmpdir(), "ai-saturi-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const file = (name, body) => {
  writeFileSync(join(dir, name), body);
  return join(dir, name);
};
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

/** 재지 못했으면 2로 끝나고, 표준 출력에는 아무것도 내보내지 않는다. */
const refused = ({ status, stdout, stderr }, said) => {
  assert.equal(status, 2, stderr);
  assert.equal(stdout, "");
  assert.match(stderr, said);
  assert.doesNotMatch(stderr, /\n\s+at /);
};
test("--max 에 숫자가 아닌 값을 주면 재지 않는다", () => {
  for (const value of ["--max=abc", "--max=-1", "--max=", "--max=3곳"]) refused(run(TEXT, value), /^--max 에는 0 이상의 숫자를 적는다: /);
  refused(run(TEXT, "--max"), /0 이상의 숫자를 적는다/);
  refused(run(TEXT, "--max", "-1"), /0 이상의 숫자를 적는다/);
  refused(run(TEXT, "--maximum"), /^모르는 옵션이다: --maximum\./);
  assert.equal(run("밥이 달다.\n", "--max", "0").status, 0);
  assert.equal(run(TEXT, "--max", "2.5").status, 1);
});
test("폴더와 없는 파일을 가려 말한다", () => {
  refused(run("", dir), /^폴더는 읽지 못한다/);
  refused(run("", dir, "없는파일.md"), /폴더는 읽지 못한다[^\n]*\n파일이 없다: 없는파일\.md/);
});
test("UTF-8 이 아닌 글은 재지도 고치지도 않는다", () => {
  // CP949 로 적은 "다만 좁다."
  const old = Buffer.from([0xb4, 0xd9, 0xb8, 0xb8, 0x20, 0xc1, 0xbc, 0xb4, 0xd9, 0x2e]);
  for (const args of [[], ["--fix"], ["--json"]]) {
    refused(run("", ...args, file("옛글.txt", old)), /^UTF-8 글이 아니다/);
    refused(run(old, ...args), /^UTF-8 글이 아니다[^\n]*표준 입력/);
  }
  assert.equal(run("", "--fix", file("bom.txt", "\uFEFF다만, 좁습니다.\n")).stdout, "하지만 좁습니다.\n");
});
test("빈 글은 깨끗한 글로 치지 않는다", () => {
  refused(run("", file("빈글.md", "")), /^빈 글이다/);
  refused(run(" \n\n", "--fix"), /^빈 글이다: 표준 입력/);
  assert.match(run("The bread is good.\n").stdout, /한글이 거의 없다/);
  assert.match(run("", file("코드.md", "```\nls\n```\n")).stdout, /잴 글이 없다/);
});
test("20어절이 안 되면 거리와 섬을 말하지 않는다", () => {
  const short = run(TEXT);
  assert.equal(short.status, 0);
  assert.match(short.stdout, /20어절이 안 되는 글이라/);
  assert.doesNotMatch(short.stdout, /까지 \d+리/);
  const [{ ri, land }] = JSON.parse(run(TEXT, "--json").stdout).results;
  assert.deepEqual([ri, land], [null, null]);
  // 스무 어절이면 잰다.
  const [long] = JSON.parse(run(`${"밥 ".repeat(18)}매우 달다.\n`, "--json").stdout).results;
  assert.equal(long.words, 20);
  assert.ok(long.ri > 0);
  assert.equal(long.note, null);
});
