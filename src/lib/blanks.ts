// 낱말만 바꿔 쓴 문장. 첫 화면에 거는 것 하나와, AI마다의 쪽에 싣는 것들이다. scripts/blanks.mjs 가 센다.
import file from "../../data/stats/blanks.json";
import { day, latest, type LandId } from "./site";

/** 문장에서 낱말 하나가 든 자리의 앞과 뒤, 쓴 횟수(질문마다 한 번), 그 자리에 든 낱말과 그렇게 답한 질문. rows 에는 보일 줄만 있다. */
export type Blank = { before: string; after: string; times: number; rows: [word: string, slug: string, question: string][] };
/** 첫 화면에 거는 문장. of 는 그 주에 읽은 그 AI 의 답이 몇 편인지, kinds 는 바꿔 넣은 낱말이 몇 가지인지다. */
export const wall = file.wall as unknown as Blank & { land: LandId; week: string; of: number; kinds: number };
/** 앞 주의 문장이 그대로 걸려 있으면 다른 쪽에서 이 문장을 말할 때 그 주를 함께 적는다. */
export const wallDay = wall.week === latest.week ? "" : `${day(wall.week)} 주 `;
export const repeated = file.lands as unknown as Record<LandId, Blank[]>;
