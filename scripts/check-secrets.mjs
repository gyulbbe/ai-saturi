// API 키가 저장소나 배포물에 섞이지 않았는지 검사한다.
//
//   node scripts/check-secrets.mjs            추적 중인 파일과 dist/ 전체
//   node scripts/check-secrets.mjs --staged   커밋에 담길 내용만 (pre-commit)
//   node scripts/check-secrets.mjs --history  지난 커밋 전체 (pre-push, CI)
//
// 두 가지로 찾는다. 하나는 키 모양(grk_로 시작), 하나는 지금 쓰는 키의 실제 값이다.
// 실제 값은 이 프로세스 안에서만 견주고 화면에는 파일 이름과 줄 번호만 적는다.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const KEY_SHAPE = /grk_[A-Za-z0-9_-]{12,}/;
const mode = process.argv[2] ?? "--all";

const git = (...args) =>
  execFileSync("git", args, { cwd: ROOT, maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "ignore"] });

function liveKeys() {
  const keys = new Set();
  if (process.env.GENRANK_API_KEY) keys.add(process.env.GENRANK_API_KEY.trim());
  const envPath = join(ROOT, ".env");
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*GENRANK_API_KEY\s*=\s*(.*?)\s*$/);
      if (m) keys.add(m[1].replace(/^["']|["']$/g, ""));
    }
  }
  return [...keys].filter((k) => k.length >= 12);
}

const live = liveKeys();
const problems = [];

function inspect(name, text) {
  if (!KEY_SHAPE.test(text) && !live.some((k) => text.includes(k))) return;
  text.split("\n").forEach((line, i) => {
    if (KEY_SHAPE.test(line) || live.some((k) => line.includes(k))) problems.push(`${name}:${i + 1}`);
  });
}

const isEnvFile = (path) => /(^|\/)\.env(\.|$)/.test(path) && !path.endsWith(".env.example");

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

if (mode === "--staged") {
  const names = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").toString("utf8").split("\0").filter(Boolean);
  for (const name of names) {
    if (isEnvFile(name)) problems.push(`${name} (.env 파일은 커밋할 수 없음)`);
    else inspect(name, git("show", `:${name}`).toString("utf8"));
  }
} else if (mode === "--history") {
  let log = "";
  try {
    // 커밋이 아직 없으면 볼 것도 없다.
    if (Number(git("rev-list", "--all", "--count"))) log = git("log", "--all", "-p", "--no-color", "--format=commit %h").toString("utf8");
  } catch {
    console.error("지난 커밋을 읽지 못해 키 검사를 하지 못했다.");
    process.exit(1);
  }
  let commit = "";
  let file = "";
  for (const line of log.split("\n")) {
    if (line.startsWith("commit ")) commit = line.slice(7);
    else if (line.startsWith("+++ b/")) {
      file = line.slice(6);
      if (isEnvFile(file)) problems.push(`${commit} ${file} (.env 파일)`);
    } else if (line.startsWith("+") && (KEY_SHAPE.test(line) || live.some((k) => line.includes(k)))) problems.push(`${commit} ${file}`);
  }
} else {
  const names = git("ls-files", "-z").toString("utf8").split("\0").filter(Boolean);
  for (const name of names) {
    if (isEnvFile(name)) problems.push(`${name} (.env 파일이 저장소에 들어 있음)`);
    else if (existsSync(join(ROOT, name))) inspect(name, readFileSync(join(ROOT, name), "utf8"));
  }
  const dist = join(ROOT, "dist");
  if (existsSync(dist)) {
    for (const path of walk(dist)) inspect(relative(ROOT, path).split(sep).join("/"), readFileSync(path, "utf8"));
  }
}

if (problems.length) {
  console.error("API 키로 보이는 값이 있어 멈춥니다. 값은 화면에 적지 않습니다.");
  for (const p of [...new Set(problems)]) console.error("  " + p);
  process.exit(1);
}
console.log(`키 검사 통과 (${mode.slice(2)}, 실제 키와 대조 ${live.length ? "함" : "안 함: 키가 아직 없음"})`);
