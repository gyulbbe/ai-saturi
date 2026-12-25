// 딴 데서도 한 말. 붙인 글의 빨간 줄마다, 딴 물건을 물은 AI 답에서 같은 말을 쓴 문장을 찾아 짝짓는다. 화면과 통계 스크립트가 같이 쓴다.

const LETTER = /[\p{L}\p{N}]/u;
/**
 * 줄 그은 말이 든 어절 전체. 앞뒤의 문장 부호는 뺀다.
 * @param {string} text
 * @returns {[number, number]}
 */
export function whole(text, from, to) {
  while (from < to && !LETTER.test(text[from])) from++;
  while (to > from && !LETTER.test(text[to - 1])) to--;
  while (from < to && from > 0 && LETTER.test(text[from - 1])) from--;
  while (from < to && to < text.length && LETTER.test(text[to])) to++;
  return [from, to];
}
/** 짝을 부르는 이름. “초보자가”와 “초보자도”는 한 표제어라도 토씨가 달라서 짝을 따로 둔다. */
export const nameOf = (text, { id, from, to }) => `${id}|${text.slice(...whole(text, from, to))}`;

/** 빈칸 하나를 사이에 두고 이어진 옆 어절. 문장 부호가 끼거나, “(국, 전 등)을”의 ‘을’처럼 어절의 토막만 이어지면 없는 것으로 친다. */
const neighbor = (text, at, step) => (step < 0 ? /(?:^|[\s“‘"'(\[《〈「『*])([\p{L}\p{N}]+) $/u.exec(text.slice(Math.max(0, at - 30), at)) : /^ ([\p{L}\p{N}]+)(?![\p{L}\p{N}/~·+&%-]|[.,]\d)/u.exec(text.slice(at, at + 30)))?.[1] ?? "";
/** “알려 줄 만한 '집'을”처럼 곧은 따옴표를 닫고 붙인 토씨 */
const JOSA_ALONE = /^(?:을|를|이|가|은|는|과|와|로|으로|의|에|도|만|이나|나|이라면|라면)$/;
/** 앞말에 기대는 말과 뒷말에 기대는 말. 이어진 자리의 끝에 남으면 “전에 확인하세요”, “잘 맞을 수”처럼 말이 끊긴다. */
const LEANS = [
  /^(?:시(?:에는?)?|드릴|맞춰|맞게|싶.+|있(?:는|을|도록|게|으니|어서?|으며)|전에?|후에?|뒤에?|때[는도에]?|[것곳](?:[은이을도]|으로)?|게|걸|수|데|중에?|동안|만큼|대로|채로?|정도로?|등|및|때문에|위해서?|통해서?|따라서?|대해|의해|가지|개|명|번|편)$/,
  /^(?:[이그저더덜꼭딱잘못안좀다또한두세네각새첫몇수데것게걸]|가장|제일|매우|아주|정말|너무|조금|직접|미리|먼저|바로|함께|같이|특히|즉|및|또는|혹은|어느|어떤|무슨|모든|다른|여러|이런|그런|저런|많이|자주|다시|따로|쉽게|자세히|정확히|아래|국내|해외|해당|최대|최소|주요|.*(?:할|볼|될|드릴|맞을|고를|찾을|즐길|있을|없을|받을)|.*(?<![위대통의비더])해서?|골라서?|좁혀서?|추려서?|찾아서?|그에|조건에|내용을|정보를|.+과)$/,
];
/** 이어진 말이 휴대폰 한 줄에 앉는 길이. 빈칸은 빼고 센 글자 수다. */
const MOST = 17;
/**
 * 줄 그은 어절에서 시작해, 모든 문장에 글자까지 똑같이 이어지는 앞뒤 어절을 품은 자리
 * @param {{ text: string, from: number, to: number }[]} lines
 * @returns {[number, number][]}
 */
export function joint(lines) {
  const spans = lines.map(({ text, from, to }) => whole(text, from, to));
  for (const [side, step] of [[0, -1], [1, 1]]) {
    const grown = [];
    const move = (word, way) => spans.forEach((span) => { span[side] += way * step * (word.length + 1); });
    for (;;) {
      const [word, ...others] = spans.map((span, i) => neighbor(lines[i].text, span[side], step));
      if (!word || others.some((other) => other !== word) || (step < 0 && JOSA_ALONE.test(word)) || (lines[0].text.slice(...spans[0]) + word).replace(/ /g, "").length > MOST) break;
      grown.push(word);
      move(word, 1);
    }
    // “수 있습니다”처럼 줄 그은 말이 스스로 기대는 말로 시작하면, 앞말을 떼지 않고 둔다.
    const [from, to] = whole(lines[0].text, lines[0].from, lines[0].to);
    if (LEANS[side].test(lines[0].text.slice(from, to).split(" ").at(side ? -1 : 0))) continue;
    while (grown.length && LEANS[side].test(grown.at(-1))) move(grown.pop(), -1);
  }
  return spans;
}

/**
 * a 의 i 와 b 의 j 에서 step 쪽으로 글자가 몇이나 똑같이 이어지는지. 띄어쓰기와 문장 부호는 같아야 하지만 세지는 않는다.
 * 어절이 통째로 같아야 한 글자를 하나로 치고, 가다가 갈라진 어절의 글자는 셋에 하나로 친다.
 */
function run(a, i, b, j, step) {
  let [whole, part] = [0, 0];
  const edge = (c) => c === undefined || !LETTER.test(c);
  for (; ; i += step, j += step) {
    if (edge(a[i]) && edge(b[j])) [whole, part] = [whole + part, 0];
    if (a[i] === undefined || a[i] !== b[j]) return whole + part / 3;
    if (LETTER.test(a[i])) part++;
  }
}
/** 줄 그은 말의 머리를 맞추거나 꼬리를 맞추어, 앞뒤 말까지 얼마나 닮았는지 */
export const alike = (a, from, to, b, start, end) => Math.max(
  run(a, from, b, start, 1) + run(a, from - 1, b, start - 1, -1),
  run(a, to - 1, b, end - 1, -1) + run(a, to, b, end, 1),
);

/**
 * 줄 하나에 댈 수 있는 문장들. 줄 그은 어절이 글자까지 똑같아야 한다. ‘좁은 편이고’와 ‘낮은 편이고’는 한 갈래로 세지만 같은 말은 아니다.
 * 앞뒤 말까지 닮은 것이 앞에 온다. 똑같이 닮았으면 뜻밖인 갈래와 짧은 문장이 앞이다.
 * 글감이 겹치는 물건은 뺀다. 카페 후기에 “빵집에도”라고 적으면 놀랄 것이 없다.
 * @param {string} text
 * @param {{ id: string, from: number, to: number }} mark
 * @param {Kit} kit
 * @typedef {{ near: string[], topics: [string, string, string, number][], lines: [number, number, string][], by: Record<string, [number, number, number, number][]> }} Kit data/stats/elsewhere.json
 * @typedef {{ name: string, group: number, land: number, slug: string, question: string, text: string, from: number, to: number, times: number, score: number }} Pair score 는 닮은 만큼이고, times 는 줄 그은 어절이 글자까지 그대로 나온 답이 몇 편인지다.
 * @returns {Pair[]}
 */
export function alikes(text, mark, { near, topics, lines, by }) {
  const mine = text.slice(...whole(text, mark.from, mark.to));
  const close = near.map((words) => new RegExp(words).test(text));
  return (by[mark.id] ?? []).flatMap(([line, from, to, times]) => {
    const [land, topic, said] = lines[line];
    if (!mine || said.slice(...whole(said, from, to)) !== mine) return [];
    const [name, slug, question, group] = topics[topic];
    if (close[group] || text.includes(name)) return [];
    return [{ name, group, land, slug, question, text: said, from, to, times, score: alike(text, mark.from, mark.to, said, from, to) - group / 40 - said.length / 400 }];
  }).sort((a, b) => b.score - a.score);
}

/**
 * 빨간 줄마다 짝을 하나씩 고른다. 가장 닮은 짝부터 차례로 정하고, 한 글에서 같은 물건을 두 번 부르지 않는다.
 * @param {string} text
 * @param {{ id: string, from: number, to: number }[]} marks 글에 나온 차례
 * @param {Kit} kit
 * @param {Map<string, Pair>} before 앞서 지은 짝. 한 곳을 고쳐도 다른 줄의 짝은 바뀌지 않는다.
 * @returns {Map<string, Pair>} 줄의 이름(nameOf)마다 짝
 */
export function pairUp(text, marks, kit, before = new Map()) {
  const pairs = new Map();
  const called = new Set();
  const set = (key, pair) => {
    pairs.set(key, pair);
    called.add(pair.name);
  };
  const named = marks.map((m) => ({ m, key: nameOf(text, m) }));
  for (const { key } of named) if (before.has(key)) set(key, before.get(key));
  const open = named.filter(({ key }) => !pairs.has(key)).flatMap(({ m, key }) => alikes(text, m, kit).map((pair) => ({ key, pair }))).sort((a, b) => b.pair.score - a.pair.score);
  // 물건이 모자랄 만큼 줄이 많은 글이면 그때는 같은 물건을 또 부른다.
  for (const again of [false, true]) for (const { key, pair } of open) if (!pairs.has(key) && (again || !called.has(pair.name))) set(key, pair);
  return pairs;
}
