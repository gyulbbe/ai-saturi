// 받아 둔 새 주의 답을 다시 세어 화면에 쓰는 자료를 모두 새로 만든다.
//
//   npm run refresh            새 주가 다 모였을 때만 센다
//   npm run refresh -- --all   같은 주라도 다시 센다 (사전을 고친 뒤)

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LANDS, MODELS, TURNS, weeksOnDisk } from "./lib/corpus.mjs";
import { RAW, readJsonGz, ROOT } from "./lib/genrank.mjs";
import { meet } from "./lib/turns.mjs";

const fresh = weeksOnDisk().at(-1);
const { week } = JSON.parse(readFileSync(join(ROOT, "data", "stats", "latest.json"), "utf8"));
if (!fresh || (fresh <= week && !process.argv.includes("--all"))) {
  console.log(`새로 셀 주가 없다. 지금 쓰는 자료는 ${week} 주다.`);
  process.exit(0);
}

// 재는 모델이 새것으로 바뀌었으면 세기 전에 섬을 잇는다.
const dir = join(RAW, "results", fresh);
const files = readdirSync(dir);
const seen = {};
for (let i = 0; i < files.length; i += 64) {
  for (const { responses } of await Promise.all(files.slice(i, i + 64).map((f) => readJsonGz(join(dir, f))))) {
    for (const a of responses) if (a.status === "ok" && a.response_text) seen[a.model_id] = (seen[a.model_id] ?? 0) + 1;
  }
}
const list = join(RAW, "index", "models.json.gz");
const { turns, lost } = meet(fresh, seen, files.length, MODELS, LANDS, existsSync(list) ? (await readJsonGz(list)).body.models ?? [] : []);
const strangers = Object.keys(seen).filter((number) => !MODELS[number] && !turns.some((t) => t.model_id === number));
if (strangers.length) console.log(`처음 보는 모델: ${strangers.map((number) => `${number} ${seen[number]}편`).join(", ")}`);
if (lost.length) {
  // 섬 하나가 빈 채로 세면 숫자가 모두 흔들린다. 지난 주의 숫자를 그대로 두고 까닭만 적는다.
  const file = join(ROOT, "data", "status.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), trouble: "MODEL" }, null, 1) + "\n");
  console.log(`${fresh} 주에는 ${lost.join(", ")}의 답이 없다. scripts/lib/corpus.mjs 와 models.mjs 에 새 모델을 이은 뒤 다시 돌린다.`);
  process.exit(0);
}
if (turns.length) {
  writeFileSync(join(ROOT, "data", "models.json"), JSON.stringify([...TURNS, ...turns], null, 1) + "\n");
  for (const t of turns) console.log(`재는 모델이 바뀌었다: ${t.was.name} → ${t.name}. ${t.land} 섬에 잇는다.`);
}

// 뒤의 것이 앞의 결과를 쓰므로 차례대로 돌린다.
for (const step of ["stats", "map", "evidence", "cards", "cures", "desk", "moves", "loop", "against", "elsewhere", "polish", "blanks"]) {
  const { status } = spawnSync(process.execPath, [join(ROOT, "scripts", `${step}.mjs`)], { stdio: "inherit" });
  if (status) process.exit(status);
}
console.log(`${week} 주에서 ${fresh} 주로 옮겼다.`);
