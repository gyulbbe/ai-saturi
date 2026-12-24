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

/**
 * 한 주에 한 모델이 한 답을 질문마다 따로 센 것. 줄마다 [견줄 때 쓰는 어절, 글 전체 어절, 표제어 자리, 번, 표제어 자리, 번, …] 이다.
 * @typedef {Record<string, number[]>} Rows
 */

/** 모두에 답이 있는 질문. 주마다 답을 못 받은 질문이 조금씩 다르므로, 견줄 때는 이것만 센다. */
export const shared = (...all) => new Set(Object.keys(all[0]).filter((q) => all.every((rows) => q in rows)));

/**
 * 질문마다 센 것을 한데 모은다.
 * @param {Rows[]} list
 * @param {number} size 표제어 수
 * @param {Set<string>} only 셀 질문
 */
export function sumOf(list, size, only) {
  const sum = { answers: 0, words: 0, length: 0, df: new Array(size).fill(0), tf: new Array(size).fill(0) };
  for (const rows of list) for (const q of only) {
    if (!(q in rows)) continue;
    const [fair, full, ...counts] = rows[q];
    sum.answers++;
    sum.words += fair;
    sum.length += full;
    for (let k = 0; k < counts.length; k += 2) {
      sum.df[counts[k]]++;
      sum.tf[counts[k]] += counts[k + 1];
    }
  }
  return sum;
}
/** 1만 어절에 몇 번 */
export function rateOf(list, history, wordIds, only) {
  const { words, tf } = sumOf(list, history.ids.length, only);
  return { words, per10k: wordIds.map((id) => (tf[history.ids.indexOf(id)] / words) * 1e4) };
}

/** 한 번에 이만큼 넘게 움직이면 말투가 바뀌었다고 본다. 이름이 그대로인 주끼리는 거의 다 이 안에 든다. */
export const JUMP = 1;

/**
 * 잰 주와 주 사이에 옮겨 간 거리. 같은 회사에서 이어 나온 모델은 한 줄로 놓는다.
 * blank 는 원문이 없어 그 주에 세지 못한 표제어다. 견줄 말이 비어 있으면 거리를 재지 않는다.
 * @param {{ids:string[], blank?:Record<string, string[]>, weeks:Record<string, Record<string, Rows>>}} history
 * @param {string[]} models  먼저 나온 모델부터
 * @returns {{from:string, to:string, was:string, now:string, asked:number, moved:number|null}[]} asked 는 두 주에 다 있는 질문 수
 */
export function stepsOf(history, models, wordIds) {
  const seen = Object.keys(history.weeks).flatMap((week) => {
    const id = models.findLast((m) => history.weeks[week][m]);
    return id ? [{ week, id, rows: history.weeks[week][id], blank: history.blank?.[week]?.some((w) => wordIds.includes(w)) }] : [];
  });
  return seen.slice(1).map((b, i) => {
    const a = seen[i];
    const same = shared(a.rows, b.rows);
    const [was, now] = [a, b].map(({ rows }) => rateOf([rows], history, wordIds, same));
    return { from: a.week, to: b.week, was: a.id, now: b.id, asked: same.size, moved: a.blank || b.blank ? null : distance(was, now) };
  });
}
