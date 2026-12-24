// 받아 둔 새 주의 답을 다시 세어 화면에 쓰는 자료를 모두 새로 만든다.
//
//   npm run refresh            새 주가 다 모였을 때만 센다
//   npm run refresh -- --all   같은 주라도 다시 센다 (사전을 고친 뒤)

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { weeksOnDisk } from "./lib/corpus.mjs";
import { ROOT } from "./lib/genrank.mjs";

const fresh = weeksOnDisk().at(-1);
const { week } = JSON.parse(readFileSync(join(ROOT, "data", "stats", "latest.json"), "utf8"));
if (!fresh || (fresh <= week && !process.argv.includes("--all"))) {
  console.log(`새로 셀 주가 없다. 지금 쓰는 자료는 ${week} 주다.`);
  process.exit(0);
}
// 뒤의 것이 앞의 결과를 쓰므로 차례대로 돌린다.
for (const step of ["stats", "map", "evidence", "cards", "cures", "desk", "moves"]) {
  const { status } = spawnSync(process.execPath, [join(ROOT, "scripts", `${step}.mjs`)], { stdio: "inherit" });
  if (status) process.exit(status);
}
console.log(`${week} 주에서 ${fresh} 주로 옮겼다.`);
