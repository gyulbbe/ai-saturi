// 사람 말을 여섯 AI 와 견준다. 화면용 자료(desk.mjs)와 사람 말 쪽(site.ts)이 같은 잣대를 쓴다.

import { LANDS } from "./models.mjs";

/**
 * times 는 1만 어절당 빈도로 사람이 가장 자주 쓰는 AI 의 몇 배인지, share 는 그 AI 가 답 100편에 몇 편에서 쓰는지다.
 * 많이 쓰는 차례로 줄 세워 돌려준다.
 */
export function saramRows(words, latest, human) {
  return words
    .map((w) => {
      const e = latest.entries[w.id];
      const own = human.entries[w.id];
      const top = LANDS.reduce((a, b) => (e.share[b.id] > e.share[a.id] ? b : a));
      const ai = Math.max(...LANDS.map((l) => e.per10k[l.id]), 0.02);
      return { ...w, e, top, share: e.share[top.id], human: Math.max(own.share, own.adviceShare), times: Math.max(own.per10k, own.advicePer10k) / ai };
    })
    .sort((a, b) => b.times - a.times);
}
