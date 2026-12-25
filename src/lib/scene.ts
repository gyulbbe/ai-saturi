// 첫 화면 맨 앞에 세워 둔 장면. 첫 예문에 줄을 긋고, 볼 만한 줄 하나를 골라 AI 가 같은 말을 딴 데 쓴 문장과 맞댄다.
// 첫 화면과 미리보기 그림, 재는 법이 함께 쓴다.

import counted from "../../data/stats/against.json";
import elsewhere from "../../data/stats/elsewhere.json";
import { pairUp } from "../../engine/elsewhere.mjs";
import { hold, pack, unpack, type Counted } from "./against";
import { align, stages, type Kit, type Pairs } from "./elsewhere";
import { SAMPLES } from "./samples";
import { read } from "./sheet";

export const kit = elsewhere as unknown as Kit;
export const sample = SAMPLES[0];
export const r = read(sample.text);
/** 빨간 줄마다, AI 가 같은 말을 딴 물건 이야기에 쓴 문장 */
export const pairs: Pairs = pairUp(sample.text, r.marks, kit);
const ranked = stages(sample.text, r.marks, pairs, kit);
export const [stage] = ranked;
/** 다른 말로도 장면을 세울 수 있는지 */
export const more = ranked.length > 1;
/** 글을 부르는 이름. “카페 후기” */
export const mine = sample.title.join(" ");
/** 내 글과 AI 의 문장들을 같은 말끼리 맞춘 줄. room 은 한 줄에 앉힐 폭이다. */
export const rows = (room?: number) => align(sample.text, stage.m, stage.them, mine, room);

/** 이 글을 다른 것을 물은 답에 대 본 결과 */
export const things = unpack(pack(counted as unknown as Counted));
export const held = hold(sample.text, r.hits, things);
