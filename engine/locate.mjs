// 글이 어느 섬 말인지 가늠한다. 표제어마다 섬에서 나오는 빈도(rates)를 알고 있으므로,
// 이 글에 나온 것과 나오지 않은 것을 함께 놓고 어느 섬에서 쓴 글이어야 가장 그럴듯한지 잰다.

const REPEAT = 3; // 같은 말을 되풀이해도 세 번까지만 센다.

/**
 * @param {Array<{id:string}>} hits   scan() 의 결과
 * @param {number} words              어절 수
 * @param {{ids:string[], rates:Record<string,{per10k:number[]}>}} profile
 * @param {string[]} lands            견줄 섬. 마지막은 사람 땅("saram")
 * @returns {{weights:Record<string,number>, best:string, sure:boolean}}
 */
export function locate(hits, words, profile, lands) {
  const count = new Map();
  for (const h of hits) count.set(h.id, Math.min(REPEAT, (count.get(h.id) ?? 0) + 1));
  const mean = profile.ids.map((_, i) => lands.reduce((s, l) => s + profile.rates[l].per10k[i], 0) / lands.length);
  const scores = lands.map((land) => {
    let s = 0;
    profile.ids.forEach((id, i) => {
      // 한 번도 안 나온 말을 "절대 안 쓴다"로 읽지 않도록 여섯 섬 평균을 조금 섞는다.
      const rate = (profile.rates[land].per10k[i] * 0.95 + mean[i] * 0.05 + 0.02) / 1e4;
      s += (count.get(id) ?? 0) * Math.log(rate) - rate * words;
    });
    return s;
  });
  const top = Math.max(...scores);
  // 짧은 글에서 한 섬으로 쏠리지 않게 증거를 누그러뜨린다.
  const soft = scores.map((s) => Math.exp((s - top) / 2.5));
  const sum = soft.reduce((a, b) => a + b, 0);
  const weights = Object.fromEntries(lands.map((l, i) => [l, soft[i] / sum]));
  const best = lands[scores.indexOf(top)];
  return { weights, best, sure: words >= 40 && weights[best] >= 0.5 };
}
