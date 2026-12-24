// 글이 어느 섬 말인지 가늠하고, 뭍(사람 말)에서 얼마나 먼지 잰다.

/** 나온 말은 세 번까지, 나오지 않은 말은 400어절까지만 증거로 친다. */
const [ENOUGH, FAR] = [3, 400];

/**
 * 한 어절에 rate 만큼 나오는 말이 words 어절에 n 번 나올 그럴듯함(푸아송 로그 가능도).
 * 같은 말을 되풀이하는 버릇에 휘둘리지 않게 세 번 값까지만 친다. 이때 횟수만 깎으면 긴 글이
 * 사람 글처럼 성겨 보이므로 글 길이도 같은 비율로 깎는다. 나오지 않은 말도 글이 길다고 끝없이
 * 쌓이면 나온 말을 덮어 버리므로 400어절 값에서 멈춘다.
 */
export const likely = (n, rate, words) => (n ? Math.min(1, ENOUGH / n) * (n * Math.log(rate) - rate * words) : -rate * Math.min(words, FAR));

const tallyOf = (hits) => {
  const count = new Map();
  for (const h of hits) count.set(h.id, (count.get(h.id) ?? 0) + 1);
  return count;
};

/**
 * 표제어마다 섬에서 나오는 빈도를 알고 있으므로, 이 글에 나온 것과 나오지 않은 것을 함께 놓고
 * 어느 섬에서 쓴 글이어야 가장 그럴듯한지 잰다.
 * @param {Array<{id:string}>} hits   scan() 의 결과
 * @param {number} words              어절 수
 * @param {{ids:string[], rates:Record<string,number[]>}} profile  표제어와, 섬마다 1만 어절에 몇 번 나오는지
 * @param {string[]} lands            견줄 섬. 마지막은 사람 땅("saram")
 * @returns {{weights:Record<string,number>, best:string, sure:boolean}}
 */
export function locate(hits, words, profile, lands) {
  const count = tallyOf(hits);
  const mean = profile.ids.map((_, i) => lands.reduce((s, l) => s + profile.rates[l][i], 0) / lands.length);
  const scores = lands.map((land) => {
    let s = 0;
    profile.ids.forEach((id, i) => {
      // 한 번도 안 나온 말을 "절대 안 쓴다"로 읽지 않도록 모두의 평균을 조금 섞는다. 얼마나 섞을지는 보류 시험으로 정했다.
      const rate = (profile.rates[land][i] * 0.98 + mean[i] * 0.02 + 0.02) / 1e4;
      s += likely(count.get(id) ?? 0, rate, words);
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

/** 글이 짧으면 한 번 나온 말도 아주 잦은 말로 보인다. 그래서 사람 글 50어절을 섞어 잰다. */
const BLEND = 50;

/**
 * 뭍까지의 거리. 섬 사이를 잴 때(scripts/lib/drift.mjs)처럼 100어절당 빈도의 제곱근을 견주되,
 * 사람보다 자주 쓴 말만 센다. 그래서 그 말을 하나 지울 때마다 뭍에 가까워진다.
 * 이렇게 재면 AI 답 한 편은 제 섬 언저리에 놓인다(scripts/validate.mjs).
 * @returns {number} 몇 리인지
 */
export function reach(hits, words, { ids, rates }) {
  let sum = 0;
  for (const [id, n] of tallyOf(hits)) {
    const i = ids.indexOf(id);
    if (i < 0) continue;
    const usual = rates.saram[i] / 100;
    const here = (n * 100 + BLEND * usual) / (words + BLEND);
    if (here > usual) sum += (Math.sqrt(here) - Math.sqrt(usual)) ** 2;
  }
  return Math.round(Math.sqrt(sum) * 100);
}
