// 교정지 화면이 브라우저에서 쓸 만큼만 추려 한 파일로 묶는다.

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HUMAN, WORDS } from "../engine/index.mjs";
import { LANDS } from "./lib/models.mjs";

const OUT = join(dirname(dirname(fileURLToPath(import.meta.url))), "data", "stats");
const load = async (name) => JSON.parse(await readFile(join(OUT, name), "utf8"));
const [latest, human, profile, map, { quotes }] = await Promise.all(["latest.json", "human.json", "profile.json", "map.json", "quotes.json"].map(load));
const lands = LANDS.map((l) => l.id);

const entry = (w) => ({
  share: lands.map((l) => latest.entries[w.id].share[l]),
  human: Math.max(human.entries[w.id].share, human.entries[w.id].adviceShare),
});
await writeFile(join(OUT, "desk.json"), JSON.stringify({
  week: latest.week,
  answers: latest.answers,
  words: Object.fromEntries(WORDS.map((w) => {
    const [q] = quotes[w.id] ?? [];
    return [w.id, { ...entry(w), grade: latest.entries[w.id].grade, ...(q && { quote: [q.land, q.text, q.from, q.to, q.slug, q.question] }) }];
  })),
  saram: Object.fromEntries(HUMAN.map((w) => [w.id, entry(w)])),
  curve: human.curve,
  profile: { ids: profile.ids, rates: Object.fromEntries([...lands, "saram"].map((l) => [l, { per10k: profile.rates[l].per10k }])) },
  anchors: Object.fromEntries([...lands.map((l) => [l, map.lands[l].at]), ["saram", map.saram.at]]),
  // 말투 거리 1 을 100리로 친다.
  ri: Object.fromEntries([...lands.map((l) => [l, Math.round(map.lands[l].toSaram * 100)]), ["saram", 0]]),
}) + "\n");
console.log("화면용 자료를 묶었다.");
