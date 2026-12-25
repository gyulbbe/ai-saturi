// 교정지 화면이 브라우저에서 쓸 만큼만 추려 한 파일로 묶는다.

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HUMAN, RUMORS, WORDS } from "../engine/index.mjs";
import { LANDS } from "./lib/models.mjs";
import { rumorRows } from "./lib/rumors.mjs";
import { saramRows } from "./lib/saram.mjs";

const OUT = join(dirname(dirname(fileURLToPath(import.meta.url))), "data", "stats");
const load = async (name) => JSON.parse(await readFile(join(OUT, name), "utf8"));
const [latest, human, profile, map, { quotes }, cures, { forms }] = await Promise.all(["latest.json", "human.json", "profile.json", "map.json", "quotes.json", "cures.json", "forms.json"].map(load));
const lands = LANDS.map((l) => l.id);

const entry = (w) => ({
  share: lands.map((l) => latest.entries[w.id].share[l]),
  // 서식은 사람 글과 견줄 수 없다.
  human: w.form ? null : Math.max(human.entries[w.id].share, human.entries[w.id].adviceShare),
  // 글 길이를 맞추었을 때 가장 자주 쓰는 AI 와, 사람의 몇 배인지
  top: [lands.indexOf(latest.entries[w.id].top), latest.entries[w.id].times[latest.entries[w.id].top]],
});
await writeFile(join(OUT, "desk.json"), JSON.stringify({
  week: latest.week,
  answers: latest.answers,
  // 견준 사람 글이 몇 토막인지와, 그 가운데 AI 답처럼 추천·비교·구매를 다룬 토막
  human: [human.pieces, human.advicePieces],
  words: Object.fromEntries(WORDS.map((w) => {
    const [q] = quotes[w.id] ?? [];
    // also 는 표제어와 다른 말인데 함께 센 것. ‘체계적인’의 숫자에는 ‘안정적인’도 들어 있다.
    const also = forms[w.id]?.also;
    return [w.id, { ...entry(w), grade: latest.entries[w.id].grade, ...(also && { also }), ...(q && { quote: [q.land, q.text, q.from, q.to, q.slug, q.question] }) }];
  })),
  // 사람이 여섯 AI 어느 쪽보다 두 배 넘게 쓰는 말과, 가장 자주 쓰는 AI 가 답 100편에 몇 편에서 쓰는지
  saram: Object.fromEntries(saramRows(HUMAN, latest, human).filter((r) => r.times >= 2).map((r) => [r.id, r.share])),
  // AI 말투로 소문났지만 사람이 더 쓰는 말과, 몇 배인지
  free: Object.fromEntries(rumorRows(RUMORS, latest, human).filter((r) => r.side === "free").map((r) => [r.id, Number(r.ratio.toFixed(1))])),
  // 고칠 말 가운데 사람이 정말 더 쓰는 것. 1만 어절에 [AI, 사람]
  cures: cures.words,
  curve: human.curve,
  profile: { ids: profile.ids, rates: profile.scan },
  // 배를 띄울 바다. 가로는 뭍까지의 거리 그대로이고, 세로는 닮은 섬들의 높이를 섞는다. dock 은 뭍의 나루다.
  sea: { coast: map.coast, unit: map.unit, dock: map.saram.at, height: Object.fromEntries([...lands.map((l) => [l, map.lands[l].at[1]]), ["saram", map.saram.at[1]]]) },
  // 말투 거리 1 을 100리로 친다.
  ri: Object.fromEntries([...lands.map((l) => [l, Math.round(map.distance[l].saram * 100)]), ["saram", 0]]),
}) + "\n");
console.log("화면용 자료를 묶었다.");
