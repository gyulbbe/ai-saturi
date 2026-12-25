// GenRank 가 재는 모델은 몇 달에 한 번씩 새것으로 바뀐다. 번호가 바뀌었다고 월요일마다 도는 일이 멈추지 않게 한다.
// 새 번호는 만든 회사를 보고 그 회사의 섬에 잇고, 재던 모델은 옛 모델로 돌린다. 이은 것은 data/models.json 에 적는다.
// 어느 섬인지 알 수 없으면 잇지 않는다. 그때는 세지 않고 까닭을 화면에 띄운다.

/** 검색 결과에 붙는 답(serpapi/…)은 제품 이름만으로 어느 섬인지 알 수 없어 사람이 잇는다. */
const MAKERS = { openai: "chatgpt", anthropic: "claude", google: "gemini" };
const tail = (number) => number.slice(number.indexOf("/") + 1);

/**
 * 이번 주에 답이 끊긴 섬을 찾아 새 모델을 잇는다.
 * @param {string} week
 * @param {Record<string, number>} seen    모델 번호마다 답이 몇 편인지
 * @param {number} asked                   물은 질문 수
 * @param {Record<string, {id: string}>} models  아는 모델 번호와 섬
 * @param {{id: string, model: string}[]} lands  지금 재는 섬과 모델 이름
 * @param {{model_id: string, name: string}[]} names  GenRank 가 부르는 이름
 * @returns {{ turns: Turn[], lost: string[] }}  lost 는 답이 끊겼는데 이을 모델도 없는 섬
 * @typedef {{ land: string, week: string, model_id: string, name: string, was: { model_id: string, id: string, name: string } }} Turn
 */
export function meet(week, seen, asked, models, lands, names) {
  const turns = [], lost = [];
  for (const { id: land, model } of lands) {
    const own = Object.keys(models).filter((number) => models[number].id === land);
    // 바뀐 주에 옛 모델의 답이 조금 섞여 있을 수 있다.
    if (own.reduce((sum, number) => sum + (seen[number] ?? 0), 0) >= asked * 0.1) continue;
    const next = Object.keys(seen).filter((number) => !models[number] && MAKERS[number.split("/")[0]] === land && seen[number] >= asked * 0.5);
    if (next.length !== 1) {
      lost.push(land);
      continue;
    }
    const was = own.at(-1);
    turns.push({
      land, week, model_id: next[0], name: names.find((m) => m.model_id === next[0])?.name ?? tail(next[0]),
      was: { model_id: was, id: tail(was).replaceAll(".", "-"), name: model },
    });
  }
  return { turns, lost };
}

/** 그 주에 섬 이름으로 적어 둔 답이 어느 모델의 것인지. 모델이 바뀌기 전 주면 옛 모델의 이름을 준다. */
export const whoThen = (land, week, turns) => turns.find((t) => t.land === land && week < t.week)?.was.id ?? land;

/** 적어 둔 차례대로 모델을 갈아 끼운다. */
export const renamed = ({ models, lands, retired }, turns) => ({
  models: turns.reduce((all, t) => ({ ...all, [t.was.model_id]: { id: t.was.id }, [t.model_id]: { id: t.land } }), models),
  lands: lands.map((l) => ({ ...l, model: turns.findLast((t) => t.land === l.id)?.name ?? l.model })),
  retired: [...retired, ...turns.map((t) => ({ id: t.was.id, name: t.was.name, successor: t.land }))],
});
