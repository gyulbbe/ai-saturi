// 잘 안 될 때 화면에 뜨는 말을 한곳에 모았다. 첫 화면, 쪽 머리의 알림, ‘재는 법’의 표가 모두 여기서 가져다 쓴다.
// 빈 결과, 못 읽는 글, 느린 응답, 못 받음, GenRank API 오류, 묵은 숫자를 저마다 다른 말로 알린다. 무엇이 안 되고 무엇은 되는지까지 적는다.

/** 이만큼 지나도 오지 않으면 느리다고 알린다(밀리초). */
export const SLOW = 3000;
/** 이만큼 지나도 오지 않으면 그만 기다리고 못 받았다고 알린다. */
export const LAST = 20000;
/** 한 번에 읽는 글자 수 */
export const LONGEST = 20000;

const num = (n) => n.toLocaleString("ko-KR");
const day = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${y}년 ${m}월 ${d}일`; };

// ── 빈 결과. 교정지 아래와 낱말 카드에 뜬다.
export const EMPTY = "빈 종이다. 고칠 글을 붙이면 줄을 긋는다.";
export const FOREIGN = "한글이 거의 없다. 이 사전은 한국어 말투만 안다.";
export const long = (letters) => `글이 ${num(letters)}자다. 한 번에 ${num(LONGEST)}자까지 읽으니 나눠서 붙인다.`;
export const clean = (words) => `${num(words)}어절에 빨간 줄이 없다`;
export const apart = (name) => `이 글에는 ${name} 답과 겹치는 말이 하나도 없다.`;

// ── 교정기(스크립트)를 받는 동안. 단추 바로 밑에 뜬다.
export const EARLY = "교정기를 받는 중이다. 다 받으면 이 줄이 사라진다.";
export const LATE = "연결이 느리다. 교정기를 3초 넘게 받고 있다. 글과 빨간 줄은 먼저 읽을 수 있다.";
export const LOST = "교정기를 받지 못했다. 빨간 줄은 보이지만 눌러도 카드가 펴지지 않는다.";
export const AGAIN = "다시 받기";

// ── AI 답에서 고른 문장과 낱말을 받는 동안. 맨 앞의 맞댄 문장 자리에 뜬다.
export const WORDS_EARLY = "AI 답에서 고른 문장을 받는 중이다.";
export const WORDS_LATE = "연결이 느리다. AI 답에서 고른 문장을 3초 넘게 받고 있다.";
export const WORDS_LOST = "AI 답에서 고른 문장을 받지 못했다. 새로 붙인 글에도 줄과 고칠 말은 나오지만, 그 말을 또 어디에 썼는지는 찾지 못한다.";
export const PICTURE = "그림 그리는 코드를 받지 못했다. 인터넷이 이어지면 새로 고친 뒤에 다시 누른다.";

// ── 새 주의 답을 GenRank API 에서 받지 못했을 때. 까닭은 수집 스크립트가 data/status.json 에 남기고, 쪽마다 맨 위에 뜬다.
/** 까닭을 적는 이름. HTTP 뒤에는 응답 번호가 붙는다("HTTP 503"). */
export const TROUBLES = ["TIMEOUT", "NETWORK", "QUOTA", "EMPTY", "HTTP", "MODEL"];
/** 왜 받지 못했는지. 모르는 이름이면 적힌 그대로 보인다. */
export function why(trouble) {
  const [name, code] = trouble.split(" ");
  if (name === "TIMEOUT") return "GenRank API가 60초 안에 답하지 않았다";
  if (name === "NETWORK") return "GenRank API에 닿지 못했다";
  if (name === "QUOTA") return "API로 받을 수 있는 양을 다 썼다";
  if (name === "EMPTY") return "GenRank API가 빈 답을 돌려주었다";
  if (name === "MODEL") return "GenRank.com이 재는 모델이 바뀌었는데 여섯 AI 가운데 어느 것에 이을지 아직 정하지 못했다";
  if (name === "HTTP") return `GenRank API가 ${["401", "403"].includes(code) ? "키를 받아 주지 않았다" : "오류를 돌려주었다"}(${code})`;
  return trouble;
}
/** @param {{ checked: string, trouble: string }} status  @param {string} shown 지금 보이는 숫자의 주 */
export const failed = ({ checked, trouble }, shown) => `${day(checked)}에 새 주의 답을 ${trouble === "MODEL" ? "받았지만 세지 못했다" : "받지 못했다"}. ${why(trouble)}. 그래서 ${day(shown)} 주의 숫자를 보인다.`;
export const coming = (next, shown) => `${day(next)} 주의 답을 받는 중이다. 다 받을 때까지 ${day(shown)} 주의 숫자를 보인다.`;
export const stale = (shown) => `숫자가 ${day(shown)} 주에 머물러 있다. 그 뒤에 나온 주는 아직 받지 못했다.`;

/** 이런 때를 일부러 만들어 보는 연습 주소를 열면 함께 뜨는 말 */
export const PRACTICE = "연습으로 연 화면이다. 주소 끝의 try를 떼면 보통 화면이 열린다.";

/**
 * 잘 안 될 때의 목록. ‘재는 법’의 표와 README 의 표, 연습 주소가 이 차례를 따른다.
 * id 는 첫 화면 주소에 붙이는 이름이다(/?try=slow). where 는 화면의 어디에 뜨는지다.
 * @param {{ checked: string }} status  @param {string} shown
 */
export const cases = (status, shown, name = "모바일 게임") => [
  { id: "empty", kind: "빈 결과", when: "붙인 글이 없다", where: "교정지 아래", said: EMPTY },
  { id: "foreign", kind: "못 읽는 글", when: "한글이 없는 글을 붙였다", where: "교정지 아래", said: FOREIGN },
  { id: "long", kind: "못 읽는 글", when: "글이 너무 길다", where: "종이 머리", said: long(24000) },
  { id: "clean", kind: "빈 결과", when: "그을 말이 없다", where: "교정지 아래", said: `${clean(44)}.` },
  { id: "apart", kind: "빈 결과", when: "대 본 답과 겹치는 말이 없다", where: "종이 머리", said: apart(name) },
  { id: "slow", kind: "느린 응답", when: "교정기가 3초 넘게 안 온다", where: "단추 아래", said: LATE },
  { id: "fail", kind: "못 받음", when: "교정기를 못 받았다", where: "단추 아래", said: LOST },
  { id: "words-slow", kind: "느린 응답", when: "AI의 문장이 3초 넘게 안 온다", where: "맞댄 문장 자리", said: WORDS_LATE },
  { id: "words-fail", kind: "못 받음", when: "AI의 문장을 못 받았다", where: "맞댄 문장 자리", said: WORDS_LOST },
  { id: "api", kind: "API 오류", when: "GenRank API가 오류를 냈다", where: "쪽 맨 위", said: failed({ ...status, trouble: "HTTP 503" }, shown) },
  { id: "timeout", kind: "API 오류", when: "GenRank API가 답하지 않는다", where: "쪽 맨 위", said: failed({ ...status, trouble: "TIMEOUT" }, shown) },
  { id: "network", kind: "API 오류", when: "GenRank API에 닿지 못했다", where: "쪽 맨 위", said: failed({ ...status, trouble: "NETWORK" }, shown) },
  { id: "key", kind: "API 오류", when: "GenRank API가 키를 받아 주지 않는다", where: "쪽 맨 위", said: failed({ ...status, trouble: "HTTP 401" }, shown) },
  { id: "quota", kind: "API 오류", when: "API 한도를 다 썼다", where: "쪽 맨 위", said: failed({ ...status, trouble: "QUOTA" }, shown) },
  { id: "none", kind: "빈 결과", when: "GenRank API가 빈 답을 주었다", where: "쪽 맨 위", said: failed({ ...status, trouble: "EMPTY" }, shown) },
  { id: "model", kind: "API 오류", when: "GenRank.com이 재는 AI가 이 사전에 없는 모델로 바뀌었다", where: "쪽 맨 위", said: failed({ ...status, trouble: "MODEL" }, shown) },
  { id: "stale", kind: "묵은 숫자", when: "두 주 넘게 새 주를 못 받았다", where: "쪽 맨 위", said: stale(shown) },
];
