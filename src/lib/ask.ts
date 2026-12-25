// 부탁 문구의 뼈대. AI 마다 쓴 부탁 문구와 내 장부로 만든 부탁 문구가 함께 쓴다.

type Word = { head: string; kind: string };
const SIGNS = new Set(["짜임", "기호"]);
/** 글자가 아니라 모양인 표제어. 부탁 문구에서 따로 적는다. */
export const isSign = (w: Word) => SIGNS.has(w.kind);

/** 부탁 문구에 적는 이름. 사전의 줄표(-)는 물결표로 바꿔 글머리표와 헷갈리지 않게 한다. */
export const said = (w: Word) => (isSign(w) ? w.head.replace(/^- /, "") : `"${w.head.replace(/\*\*/g, "").replace(/-(?=[가-힣ㄱ-ㅎ])/g, "~").trim()}"`);

/** why 는 왜 그 말을 빼라고 하는지, words 와 signs 는 한 줄에 하나씩 적을 말과 모양, shape 는 모양을 어떻게 덜어 낼지다. */
export function ask(why: string, words: string[], signs: string[], shape = "문단으로 이어 쓰고 아래 것은 쓰지 마."): string {
  const list = (head: string, rows: string[]) => (rows.length ? [head, ...rows.map((r) => `- ${r}`), ""] : []);
  return [
    ...list(`내 글을 다듬을 때 아래 말은 쓰지 마. ${why}`, words),
    ...list(`모양도 덜어 내. ${shape}`, signs),
    "이렇게 해 줘.",
    "- 내가 적어 준 숫자, 이름, 느낌은 하나도 빼지 말고 내 말투 그대로 살려.",
    "- 내가 적지 않은 일은 지어내지 마. 필요하면 [몇 시에 갔나?]처럼 대괄호로 비워 둬. 내가 채울게.",
    "- 읽는 사람에게 권하거나 정리해 주는 마무리는 붙이지 마.",
    "- 다 쓴 뒤에 위의 말이 남았는지 한 번 훑고, 남았으면 고쳐서 줘.",
  ].join("\n");
}
