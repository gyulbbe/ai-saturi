// AI 에게 글을 맡기기 전에 붙이는 부탁 문구. 그 AI 가 실제로 자주 쓰는 말만 골라 막는다.
import { ask, isSign, said } from "./ask";
import { read } from "./sheet";
import { habits, per, quotes, type LandId } from "./site";

/** 바꿀 말. 실제 답에서 따온 문장을 교정기에 넣어, 묻지 않고 바꿔도 되는 말만 꺼낸다. */
function swap(id: string): string {
  for (const q of quotes[id] ?? []) {
    const m = read(q.text).marks.find((x) => x.id === id);
    const fix = m?.how === "swap" && m.fixes.find((f) => f.kind === "바꾸기" && !f.only);
    if (m && fix && fix.label !== m.text && m.text.length < 16) return `. ${m.text} → ${fix.label}`;
  }
  return "";
}

export function promptFor(land: LandId, count = 16): string {
  const rows = habits(land, 80).sort((a, b) => b.share - a.share);
  const words = rows.filter((r) => !isSign(r.word)).slice(0, count);
  const signs = rows.filter((r) => isSign(r.word)).slice(0, 5);
  return ask(
    "네가 한 답을 세어 보니 사람보다 몇 배씩 자주 쓰는 말이야. 괄호 안은 네 답 100편 가운데 몇 편에 나왔는지야.",
    words.map((r) => `${said(r.word)} (${per(r.share)}편)${swap(r.word.id)}`),
    signs.map((r) => `${said(r.word)} (${per(r.share)}편)`),
  );
}
