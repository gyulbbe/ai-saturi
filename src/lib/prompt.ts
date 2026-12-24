// AI 에게 글을 맡기기 전에 붙이는 부탁말. 그 AI 가 실제로 자주 쓰는 말만 골라 막는다.
import { read } from "./sheet";
import { habits, per, quotes, type LandId } from "./site";

const SIGNS = new Set(["짜임", "기호"]);
/** 부탁말에 적는 이름. 사전의 줄표(-)는 물결표로 바꿔 글머리표와 헷갈리지 않게 한다. */
const said = (head: string) => `"${head.replace(/\*\*/g, "").replace(/-(?=[가-힣ㄱ-ㅎ])/g, "~").trim()}"`;

/** 바꿀 말. 실제 답에서 따온 문장을 교정기에 넣어 첫 번째 고칠 말을 꺼낸다. */
function swap(id: string): string {
  for (const q of quotes[id] ?? []) {
    const m = read(q.text).marks.find((x) => x.id === id);
    const fix = m?.fixes.find((f) => f.kind === "바꾸기" && !f.only);
    if (m && fix && fix.label !== m.text && m.text.length < 16) return `. ${m.text} → ${fix.label}`;
  }
  return "";
}

export function promptFor(land: LandId, count = 16): string {
  const rows = habits(land, 80);
  const words = rows.filter((r) => !SIGNS.has(r.word.kind)).sort((a, b) => b.share - a.share).slice(0, count);
  const signs = rows.filter((r) => SIGNS.has(r.word.kind)).sort((a, b) => b.share - a.share).slice(0, 5);
  return [
    "내 글을 다듬을 때 아래 말은 쓰지 마. 네가 한 답을 세어 보니 사람보다 몇 배씩 자주 쓰는 말이야. 괄호 안은 네 답 100편 가운데 몇 편에 나왔는지야.",
    ...words.map((r) => `- ${said(r.word.head)} (${per(r.share)}편)${swap(r.word.id)}`),
    "",
    "모양도 덜어 내. 문단으로 이어 쓰고 아래 것은 쓰지 마.",
    ...signs.map((r) => `- ${r.word.head.replace(/^- /, "")} (${per(r.share)}편)`),
    "",
    "이렇게 해 줘.",
    "- 내가 적어 준 숫자, 이름, 느낌은 하나도 빼지 말고 내 말투 그대로 살려.",
    "- 내가 적지 않은 일은 지어내지 마. 필요하면 [몇 시에 갔나?]처럼 대괄호로 비워 둬. 내가 채울게.",
    "- 읽는 사람에게 권하거나 정리해 주는 마무리는 붙이지 마.",
    "- 다 쓴 뒤에 위의 말이 남았는지 한 번 훑고, 남았으면 고쳐서 줘.",
  ].join("\n");
}
