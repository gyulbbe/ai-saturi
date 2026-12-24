// AI 말투라는 소문이 도는 말을 사람 글과 견준다. 화면용 자료(desk.mjs)와 억울한 말 쪽(site.ts)이 같은 잣대를 쓴다.

import { LANDS } from "./models.mjs";

/** 이 배수는 넘어야 어느 한쪽이 더 쓴다고 말한다. */
const CLEAR = 1.5;

/**
 * 1만 어절에 몇 번 쓰는지로 견준다. AI 는 여섯 가운데 가장 자주 쓰는 쪽을, 사람은 글 전체와 추천 글을 따로 재어 둘 다 본다.
 * 둘 다 AI 보다 잦으면 free(누명), 둘 다 드물면 guilty(소문이 맞음), 그 밖에는 even 이다.
 * ratio 는 사람이 AI 의 몇 배로 쓰는지다. 사람 쪽 두 값 가운데 결론에 불리한 쪽으로 셈한다.
 */
export function rumorRows(rumors, latest, human) {
  return rumors
    .map((w) => {
      const { per10k } = latest.entries[w.id];
      const own = [human.entries[w.id].per10k, human.entries[w.id].advicePer10k];
      const [low, high] = [Math.min(...own), Math.max(...own)];
      const top = LANDS.reduce((a, b) => (per10k[b.id] > per10k[a.id] ? b : a)).id;
      // 거의 안 쓰는 말의 배수가 끝없이 커지지 않게 바닥을 둔다.
      const ai = Math.max(per10k[top], 0.05);
      const side = low >= ai * CLEAR ? "free" : ai >= high * CLEAR ? "guilty" : "even";
      return { ...w, top, ai: per10k[top], low, high, side, ratio: (side === "free" ? low : side === "guilty" ? high : Math.sqrt(low * high)) / ai, span: [low / ai, high / ai] };
    })
    .sort((a, b) => b.ratio - a.ratio);
}
