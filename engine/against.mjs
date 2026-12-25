// 대 보기. 글의 어절을 딴 물건을 물은 답에 대 보고, 그 답에도 나온 말과 이 글에만 있는 말을 가른다. 화면과 통계 스크립트가 같이 쓴다.

/** 어절 앞뒤의 문장 부호를 떼고 말만 남긴다. */
export const bare = (word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/**
 * 글을 어절로 자르고 그 자리에 걸린 표제어를 적는다. ‘좋습니다’와 ‘좋은’처럼 끝이 달라도 표제어가 같으면 같은 말로 치려는 것이다.
 * @param {{ id: string, parts: [number, number][] }[]} hits scan 이 찾은 자리
 * @returns {{ from: number, to: number, said: string, heads: string[] }[]}
 */
export function eojeol(text, hits) {
  const spots = hits.flatMap(({ id, parts }) => parts.map(([from, to]) => ({ id, from, to }))).sort((a, b) => a.from - b.from);
  const out = [];
  let first = 0;
  for (const { 0: word, index: from } of text.matchAll(/\S+/g)) {
    const said = bare(word);
    if (!said) continue;
    const to = from + word.length;
    while (first < spots.length && spots[first].to <= from) first++;
    const heads = [];
    for (let i = first; i < spots.length && spots[i].from < to; i++) if (spots[i].to > from) heads.push(spots[i].id);
    out.push({ from, to, said, heads });
  }
  return out;
}

/**
 * @param {ReturnType<typeof eojeol>} list
 * @param {(word: { said: string, heads: string[] }) => boolean} known 그 답에도 나온 말인지
 * @returns {{ words: number, same: number, gone: [number, number][] }} gone 은 이 글에만 있는 말의 자리다. 잇달아 있으면 하나로 묶는다.
 */
export function lay(list, known) {
  const gone = [];
  let same = 0;
  let open = false;
  for (const word of list) {
    const own = !known(word);
    if (!own) same++;
    else if (open) gone.at(-1)[1] = word.to;
    else gone.push([word.from, word.to]);
    open = own;
  }
  return { words: list.length, same, gone };
}
