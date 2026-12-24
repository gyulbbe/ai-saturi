// 한글 낱자와 용언 활용. "확인하는 것이 중요합니다"를 "확인해야 합니다"로 고치려면
// 관형형(확인하는)에서 어간(확인하)을 되찾고, 거기에 다른 어미를 바르게 붙여야 한다.

const BASE = 0xac00;
const VOWEL = { ㅏ: 0, ㅐ: 1, ㅑ: 2, ㅒ: 3, ㅓ: 4, ㅔ: 5, ㅕ: 6, ㅖ: 7, ㅗ: 8, ㅘ: 9, ㅙ: 10, ㅚ: 11, ㅛ: 12, ㅜ: 13, ㅝ: 14, ㅞ: 15, ㅟ: 16, ㅠ: 17, ㅡ: 18, ㅢ: 19, ㅣ: 20 };
const FINAL = { "": 0, ㄴ: 4, ㄷ: 7, ㄹ: 8, ㅂ: 17, ㅅ: 19, ㅆ: 20 };
const IEUNG = 11;

const isHangul = (ch) => ch >= "가" && ch <= "힣";
function split(ch) {
  const n = ch.charCodeAt(0) - BASE;
  return { lead: Math.floor(n / 588), vowel: Math.floor((n % 588) / 28), final: n % 28 };
}
const join = (lead, vowel, final = 0) => String.fromCharCode(BASE + lead * 588 + vowel * 28 + final);
const withFinal = (ch, final) => {
  const { lead, vowel } = split(ch);
  return join(lead, vowel, FINAL[final]);
};
export const finalOf = (ch) => (ch && isHangul(ch) ? split(ch).final : 0);
export const hasFinal = (word) => finalOf(word.at(-1)) !== 0;
export const endsInRieul = (word) => finalOf(word.at(-1)) === FINAL.ㄹ;
export const endsInNieun = (word) => finalOf(word.at(-1)) === FINAL.ㄴ;

// ── 불규칙 용언. 어간의 끝소리만으로는 알 수 없어 적어 둔다.
const DIEUT = /(?:듣|걷|싣|깨닫|묻|일컫|붇)$/;
const BIEUP = /(?:돕|눕|줍|굽|깁|곱|맵|춥|덥|쉽|어렵|가깝|무겁|가볍|새롭|아름답|즐겁|고맙|반갑|두껍|차갑|뜨겁|부드럽|자연스럽)$/;
const SIOT = /(?:짓|낫|붓|잇|긋|젓)$/;
const REU_REGULAR = /(?:따르|치르|들르|우러르|잠그|담그)$/;
/** "만드는"처럼 ㄹ 이 떨어져 나간 꼴. 두 가지로 읽히는 "사는, 파는, 가는"은 넣지 않았다. */
const RIEUL_DROPPED = /(?:만드|곁드|이끄|떠드|머무|깃드|힘드|줄어드|스며드|파고드|잠드|^드|^아|^여|^노|^거|^버)$/;

/** "확인하는" → "확인하", "만드는" → "만들", "듣는" → "듣" */
export function stemFromNeun(word) {
  const stem = word.replace(/는$/, "");
  if (stem === word || !stem) return null;
  return RIEUL_DROPPED.test(stem) ? stem.slice(0, -1) + withFinal(stem.at(-1), "ㄹ") : stem;
}

/** 꾸미는 꼴 "고소한" → "고소하", "좋은" → "좋", "가까운" → "가깝", "큰" → "크" */
export function stemFromN(word) {
  const last = word.at(-1);
  if (!last || finalOf(last) !== FINAL.ㄴ) return null;
  const body = word.slice(0, -1);
  if (last === "은" && body && hasFinal(body)) return body;
  if (last === "운" && body) return body.slice(0, -1) + withFinal(body.at(-1), "ㅂ");
  if (last === "긴" && !body) return "길";
  return body + withFinal(last, "");
}

/** "살펴볼" → "살펴보", "먹을" → "먹", "들을" → "듣" */
export function stemFromL(word) {
  const last = word.at(-1);
  if (!last || finalOf(last) !== FINAL.ㄹ) return null;
  if (last === "을" && word.length > 1) {
    const body = word.slice(0, -1);
    if (/(?:들|걸|깨달|실|물)$/.test(body)) return body.slice(0, -1) + withFinal(body.at(-1), "ㄷ");
    if (/(?:지|나|부|이|그|저)$/.test(body)) return body.slice(0, -1) + withFinal(body.at(-1), "ㅅ");
    return hasFinal(body) ? body : null;
  }
  if (last === "울" && /(?:도|누|주|구|기)$/.test(word.slice(0, -1))) {
    const body = word.slice(0, -1);
    return body.slice(0, -1) + withFinal(body.at(-1), "ㅂ");
  }
  if (/(?:만들|곁들|이끌|놀|알|열|팔|풀)$/.test(word)) return word;
  return word.slice(0, -1) + withFinal(last, "");
}

/** 어간에 "-아/어"를 붙인다. 확인하 → 확인해, 고르 → 골라, 돕 → 도와 */
export function eo(stem) {
  const head = stem.slice(0, -1);
  const last = stem.at(-1);
  const { lead, vowel, final } = split(last);
  if (last === "하") return head + "해";
  if (last === "르" && head && !REU_REGULAR.test(stem)) {
    const prev = head.at(-1);
    const bright = [VOWEL.ㅏ, VOWEL.ㅗ].includes(split(prev).vowel);
    return head.slice(0, -1) + withFinal(prev, "ㄹ") + (bright ? "라" : "러");
  }
  if (final === 0) {
    switch (vowel) {
      case VOWEL.ㅗ: return head + join(lead, VOWEL.ㅘ);
      case VOWEL.ㅜ: return last === "푸" ? head + "퍼" : head + join(lead, VOWEL.ㅝ);
      case VOWEL.ㅡ: {
        const prev = head.at(-1);
        const bright = prev && isHangul(prev) && [VOWEL.ㅏ, VOWEL.ㅗ].includes(split(prev).vowel);
        return head + join(lead, bright ? VOWEL.ㅏ : VOWEL.ㅓ);
      }
      case VOWEL.ㅣ: return head + join(lead, VOWEL.ㅕ);
      case VOWEL.ㅚ: return head + join(lead, VOWEL.ㅙ);
      case VOWEL.ㅟ:
      case VOWEL.ㅢ: return stem + "어";
      default: return stem;
    }
  }
  if (DIEUT.test(stem)) return head + withFinal(last, "ㄹ") + "어";
  if (BIEUP.test(stem)) return head + withFinal(last, "") + (/[돕곱]$/.test(stem) ? "와" : "워");
  const bright = [VOWEL.ㅏ, VOWEL.ㅑ, VOWEL.ㅗ].includes(vowel);
  if (SIOT.test(stem)) return head + withFinal(last, "") + (bright ? "아" : "어");
  return stem + (bright ? "아" : "어");
}

/** "-(으)세요", "-(으)면"처럼 매개모음이 드는 어미를 붙인다. */
export function eu(stem, ending) {
  const head = stem.slice(0, -1);
  const last = stem.at(-1);
  const final = split(last).final;
  if (final === 0) return stem + ending;
  if (final === FINAL.ㄹ) return (/^[세시니]/.test(ending) ? head + withFinal(last, "") : stem) + ending;
  if (DIEUT.test(stem)) return head + withFinal(last, "ㄹ") + "으" + ending;
  if (BIEUP.test(stem)) return head + withFinal(last, "") + "우" + ending;
  if (SIOT.test(stem)) return head + withFinal(last, "") + "으" + ending;
  return stem + "으" + ending;
}

/** 말높임 셋 가운데 하나로 평서문을 맺는다. 0 합니다, 1 해요, 2 한다 */
export function plainEnd(stem, tone, adjective = false) {
  const head = stem.slice(0, -1);
  const last = stem.at(-1);
  const final = split(last).final;
  if (tone === 1) return eo(stem) + "요";
  const open = final === 0 || final === FINAL.ㄹ;
  if (tone === 0) return open ? head + withFinal(last, "ㅂ") + "니다" : stem + "습니다";
  if (/[있없]$/.test(stem) || adjective) return stem + "다";
  return open ? head + withFinal(last, "ㄴ") + "다" : stem + "는다";
}

/** 과거형 평서문. 정리하 → 정리했습니다 / 정리했어요 / 정리했다 */
export function pastEnd(stem, tone) {
  const form = eo(stem);
  const last = form.at(-1);
  const past = finalOf(last) === 0 ? form.slice(0, -1) + withFinal(last, "ㅆ") : form + "었";
  return past + ["습니다", "어요", "다"][tone];
}

/** 이 말이 어떤 높임으로 끝났는지 본다. */
export function toneOf(text) {
  if (/니(?:다|까)["')\s.!?~]*$/.test(text)) return 0;
  if (/(?:요|죠)["')\s.!?~]*$/.test(text)) return 1;
  return 2;
}

const JOSA = [
  ["은", "는"], ["이", "가"], ["을", "를"], ["과", "와"], ["으로", "로"], ["이라", "라"], ["이나", "나"], ["이며", "며"], ["이고", "고"], ["이에요", "예요"],
];
/** 숫자는 읽는 소리로 끝소리를 안다. 영(ㅇ) 일(ㄹ) 이 삼(ㅁ) 사 오 육(ㄱ) 칠(ㄹ) 팔(ㄹ) 구 */
const DIGIT = [21, 8, 0, 16, 0, 0, 1, 8, 8, 0];
/** 낱말 끝소리에 맞는 조사를 고른다. josa("값", "는") → "은", josa("4.5", "은") → "는" */
export function josa(word, particle) {
  const pair = JOSA.find((p) => p.includes(particle));
  if (!pair) return particle;
  const last = word.at(-1);
  const final = /\d/.test(last) ? DIGIT[last] : finalOf(last);
  if (pair[0] === "으로") return final === 0 || final === FINAL.ㄹ ? "로" : "으로";
  return final ? pair[0] : pair[1];
}
/** 낱말을 바꾼 뒤 바로 뒤따르는 조사까지 맞춘다. 돌려주는 값은 [바뀐 조사, 원래 조사 길이] */
export function repairJosa(word, following) {
  for (const pair of [...JOSA].sort((a, b) => b[0].length - a[0].length)) {
    for (const p of [...pair].sort((a, b) => b.length - a.length)) {
      if (following.startsWith(p) && !/^[가-힣]/.test(following.slice(p.length))) return [josa(word, p), p.length];
    }
  }
  return ["", 0];
}
