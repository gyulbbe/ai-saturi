// 말투 거리. 지도가 섬 사이를 재는 자이고, 같은 이름의 AI 가 주마다 얼마나 옮겨 갔는지도 이것으로 잰다.

/**
 * 표제어마다 100어절당 빈도의 제곱근을 견준다(자주 쓰는 말 하나가 전체를 휘두르지 않게).
 * @param {{words:number, per10k:number[]}} a
 * @param {{words:number, per10k:number[]}} b
 * @returns {number} 1 이 100리다
 */
export function distance(a, b) {
  let sum = 0;
  a.per10k.forEach((x, i) => {
    const y = b.per10k[i];
    // 표본이 작아 생기는 흔들림(푸아송 분산)만큼 빼 준다.
    const noise = (x || y ? 0.25 : 0) * (100 / a.words + 100 / b.words);
    sum += (Math.sqrt(x / 100) - Math.sqrt(y / 100)) ** 2 - noise;
  });
  return Math.sqrt(Math.max(0, sum));
}

/** 한 주의 셈에서 표제어 빈도만 꺼낸다. 그 주에 세지 못한 말이 있으면 null */
export function rateOf(record, at) {
  const tf = at.map((i) => record.tf[i]);
  return tf.includes(null) ? null : { words: record.words, per10k: tf.map((n) => (n / record.words) * 1e4) };
}
/** 여러 주를 한데 모은 빈도 */
export function pool(records, at) {
  const words = records.reduce((s, r) => s + r.words, 0);
  return { words, per10k: at.map((i) => (records.reduce((s, r) => s + (r.tf[i] ?? 0), 0) / words) * 1e4) };
}

/** 한 번에 이만큼 넘게 움직이면 말투가 바뀌었다고 본다. 모델이 그대로인 주끼리는 100리를 넘은 적이 없다. */
export const JUMP = 1;

/**
 * 잰 주와 주 사이에 옮겨 간 거리. 같은 회사에서 이어 나온 모델은 한 줄로 놓는다.
 * @param {{ids:string[], weeks:Record<string, Record<string, {answers:number, words:number, tf:(number|null)[]}>>}} history
 * @param {string[]} models  먼저 나온 모델부터
 * @returns {{from:string, to:string, was:string, now:string, moved:number|null}[]}
 */
export function stepsOf(history, models, wordIds) {
  const at = wordIds.map((id) => history.ids.indexOf(id));
  const seen = Object.keys(history.weeks).flatMap((week) => {
    const id = models.findLast((m) => history.weeks[week][m]);
    return id ? [{ week, id, rate: rateOf(history.weeks[week][id], at) }] : [];
  });
  return seen.slice(1).map((b, i) => {
    const a = seen[i];
    return { from: a.week, to: b.week, was: a.id, now: b.id, moved: a.rate && b.rate ? distance(a.rate, b.rate) : null };
  });
}
