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
const BIEUP = /(?:돕|눕|줍|굽|깁|곱|맵|춥|덥|쉽|렵|깝|겁|볍|롭|답|맙|갑|껍|럽|둡|귀엽|밉|싱겁)$/;
const SIOT = /(?:짓|낫|붓|잇|긋|젓)$/;
const REU_REGULAR = /(?:따르|치르|들르|우러르|잠그|담그)$/;
/** "만드는"처럼 ㄹ 이 떨어져 나간 꼴. 두 가지로 읽히는 "사는, 파는, 가는"은 넣지 않았다. */
const RIEUL_DROPPED = /(?:만드|곁드|이끄|떠드|머무|깃드|힘드|줄어드|스며드|파고드|잠드|^드|^아|^여|^노|^거|^버|^써|^빠|^터|^푸|^무|^부|^우|^미|^떠|^도|^어)$/;
/** "구운"은 굽다에서, "배운"은 배우다에서 왔다. */
const BIEUP_VERB = /(?:구|누|도|주|기)운$/;
const RIEUL_PAST = /(?:만든|곁든|이끈|떠든|머문|깃든|줄어든|스며든|파고든|잠든|^든|^연|^판|^건|^푼|^튼|^민|^썬|^돈|^논|^문|^분)$/;

// ── 그림씨. "시원한"은 지금 시원하다는 말이고 "시작한"은 지난 일이라, 문장으로 풀 때 갈라야 한다.
// "-하는, -한다"로 거의 쓰이지 않는 말을 답 원문과 사람 글에서 세어 골랐다.
const ADJECTIVE_HA = new Set(
  "다양 필요 중요 가능 강력 특별 저렴 유명 비슷 적합 정확 따뜻 화려 건강 독특 복잡 행복 우수 간단 거대 부족 완벽 적절 안전 심각 풍부 단순 훌륭 깔끔 동일 유일 소중 편안 위대 충분 탄탄 평범 무난 확실 시원 상당 유사 익숙 치열 가득 철저 신선 유용 방대 강렬 꾸준 깨끗 탁월 당연 과도 편리 유리 위험 민감 명확 투명 유쾌 불편 묵직 쾌적 활발 적당 뚜렷 원활 정당 순수 정교 조용 생생 엄격 달콤 섬세 넉넉 잔잔 사소 신속 친절 대단 공정 바람직 분명 풍성 궁금 웅장 소소 든든 상세 열악 간편 우아 취약 튼튼 은은 광범위 진지 단단 불안 특이 건조 선명 밀접 차분 유익 친숙 유연 세심 무한 세밀 과감 꼼꼼 고소 답답 치밀 현명 미세 솔직 긴밀 촉촉 충실 막강 다정 똑똑 예민 아기자기 짜릿 확고 심플 신기 포근 산뜻 딱딱 화사 어마어마 각별 담백 친근 푸짐 소박 정밀 상큼 따스 달달 훈훈 온전 한적 신중 경쾌 아늑 견고 기발 유능 정직 참신 모던 생소 신비 왕성 싱싱 찬란 굵직 스마트 진솔 성실 쫄깃 고즈넉 어색 당당 울창 서늘 바삭 양호 상쾌 광활 유효 간결 조속 지루 수려 여전 충만 매콤 합당 디테일 완만 슬림 화끈 청량 두툼 유니크 느긋 유망 구수 자상 굉장 통쾌 촘촘 고요 정갈 명쾌 안락 럭셔리 은밀 향긋 짭짤 원만 온화 아담 오묘 발랄 희귀 끈끈 미니멀 근사 절묘 유려 도톰 대담 매끈 날렵 시크 큼직 빈티지 균일 콤팩트 컴팩트 또렷 능숙 타당 평평 허름 개운 따끈 평온 쫀득 뜨끈 쏠쏠 아삭 얼큰 한산 청정 부지런 청결 월등 밋밋 심심 심오 만만 풍족 푹신 명료 온순 협소 수월 용이 상이 혼잡 풋풋 애틋 자유분방 느슨 빽빽 알싸 칼칼 새콤 새콤달콤 준수 저조 빡빡 되직 단출 타이트 드라이 미흡 영리 걸쭉 두둑 극심 축축 우세 미약 애매 한가 무관심 지저분 순탄 무뚝뚝 조촐 부진 명랑 즐비 허약 강직 평이 미미 울퉁불퉁 인색 불안정".split(" "),
);
/** "편한, 심한"처럼 홑음절에 "하다"가 붙은 그림씨. "조심한, 불편한"의 뒤 토막과 헷갈리지 않게 낱말 전체가 두 글자일 때만 본다. */
const ADJECTIVE_ONE = /^[강편약덜심과순진연험뜸친박흔급독착귀환훤선악추천묘딱못]한$/;
const ADJECTIVE_N = /(?:[좋높많싫괜찮]은|낮은|적은|작은|넓은|좁은|얇은|밝은|짙은|옅은|깊은|얕은|짧은|젊은|늙은|붉은|검은|굵은|묽은|맑은|같은|알맞은|걸맞은|잦은|늦은|옳은|않은|싶은|스러운|로운|려운|까운|거운|벼운|다운|쉬운|러운|서운|꺼운|라운|타까운|두운|터운|가운|매운|더운|추운|귀여운|고마운|미운|고운|큰|싼|느린|빠른|다른|기쁜|슬픈|바쁜|예쁜|나쁜|아픈|고픈|흐린|여린|알찬|기름진|게으른|이른|나은|질긴|긴|힘든|어린|뛰어난|빼어난|거친|멋진|푸른|먼|둥근|더딘|드문|낯선|값진|엄청난|별난|네모난|센|짠)$/;
/** 꾸미는 꼴(-ㄴ)이 그림씨인지. "시원한"은 그렇고 "시작한"은 아니다. */
export const isAdjective = (word) => (word.endsWith("한") ? ADJECTIVE_ONE.test(word) || [2, 3, 4, 5].some((n) => ADJECTIVE_HA.has(word.slice(-1 - n, -1))) : ADJECTIVE_N.test(word));
/** "-면" 앞의 꼴(가까우, 넓으, 편하, 길)이 그림씨인지 */
export const isAdjectiveBody = (body) => isAdjective(body.slice(0, -1) + withFinal(body.at(-1), "ㄴ"));

/** "확인하는" → "확인하", "만드는" → "만들", "듣는" → "듣" */
export function stemFromNeun(word) {
  const stem = word.replace(/는$/, "");
  if (stem === word || !stem) return null;
  if (stem.endsWith("여쭙")) return stem.slice(0, -1) + "쭈";
  return RIEUL_DROPPED.test(stem) ? stem.slice(0, -1) + withFinal(stem.at(-1), "ㄹ") : stem;
}

/** 지난 일을 꾸미는 꼴 "구운" → "굽", "배운" → "배우", "받은" → "받", "만든" → "만들" */
function stemFromPast(word) {
  const last = word.at(-1);
  if (!last || finalOf(last) !== FINAL.ㄴ) return null;
  const body = word.slice(0, -1);
  if (BIEUP_VERB.test(word)) return body.slice(0, -1) + withFinal(body.at(-1), "ㅂ");
  if (RIEUL_PAST.test(word)) return body + withFinal(last, "ㄹ");
  if (last === "은" && body) return hasFinal(body) || !/[지나이부그저]$/.test(body) ? stemFromL(body + "을") : body.slice(0, -1) + withFinal(body.at(-1), "ㅅ");
  return body + withFinal(last, "");
}

/** 꾸미는 꼴 "고소한" → "고소하", "좋은" → "좋", "가까운" → "가깝", "큰" → "크" */
export function stemFromN(word) {
  const last = word.at(-1);
  if (!last || finalOf(last) !== FINAL.ㄴ) return null;
  const body = word.slice(0, -1);
  if (word === "나은") return "낫";
  if (last === "은" && body && hasFinal(body)) return body;
  if (last === "운" && body) return body.slice(0, -1) + withFinal(body.at(-1), "ㅂ");
  if (/(?:^긴|^먼|둥근|거친|힘든|낯선|서툰)$/.test(word)) return body + withFinal(last, "ㄹ");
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

/** 까닭을 대는 꼴에서 어간을 찾는다. "있으니" → "있", "나오니" → "나오", "어려우니" → "어렵", "청구되오니" → "청구되" */
function stemFromNi(word) {
  const body = /^(.+)니$/.exec(word)?.[1];
  if (!body || /(?:[다라느더려거머언아]|[그이저]러|어떠)$/.test(body)) return null;
  const last = body.at(-1);
  if (last === "으") return stemFromL(body.slice(0, -1) + "을");
  if (/(?:[하되]|[있없]사)오$/.test(body)) return body.slice(0, body.endsWith("사오") ? -2 : -1);
  if (finalOf(last)) return null;
  const adjective = body.slice(0, -1) + withFinal(last, "ㄴ");
  return last === "우" && isAdjective(adjective) ? stemFromN(adjective) : body;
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

/** 이름씨 뒤에 "이다"를 붙인다. 빵집 → 빵집입니다 / 빵집이에요 / 빵집이다 */
export const be = (noun, tone) => noun + ["입니다", josa(noun, "이에요"), hasFinal(noun) ? "이다" : "다"][tone];

/**
 * 꾸미는 꼴을 문장 끝으로 옮긴다. 그림씨와 -는 꼴은 지금 일로, 나머지 -ㄴ 꼴은 지난 일로 맺는다.
 * 고소한 → 고소합니다, 파는 → 팝니다, 직접 구운 → 구웠습니다, 가볍다는 → 가볍습니다, 대표적인 → 대표적입니다
 */
export function endFrom(word, tone) {
  const noun = /^(.+?)이?라는$/.exec(word)?.[1] ?? (/[^다]인$/.test(word) ? word.slice(0, -1) : null);
  if (noun && !/(?:모자|바|자|놀)$/.test(noun)) return be(noun, tone);
  if (/.다는$/.test(word)) {
    const said = word.slice(0, -2);
    if (finalOf(said.at(-1)) === FINAL.ㅆ && !/[있]$/.test(said)) return said + ["습니다", "어요", "다"][tone];
    if (said.endsWith("는")) return plainEnd(said.slice(0, -1), tone);
    return finalOf(said.at(-1)) === FINAL.ㄴ ? plainEnd(said.slice(0, -1) + withFinal(said.at(-1), ""), tone) : plainEnd(said, tone, true);
  }
  if (word.endsWith("는")) {
    const stem = stemFromNeun(word);
    return stem && plainEnd(stem, tone);
  }
  // "고른"은 "품질이 고른"일 수도 "내가 고른"일 수도 있다.
  if (!endsInNieun(word) || word === "고른") return null;
  if (isAdjective(word)) return plainEnd(stemFromN(word), tone, true);
  const stem = stemFromPast(word);
  return stem && pastEnd(stem, tone);
}

/** 까닭을 대는 꼴을 문장 끝으로 옮긴다. 있으니 → 있습니다, 어려우니 → 어렵습니다, 곳이니 → 곳입니다 */
export function endFromNi(word, tone) {
  const stem = stemFromNi(word);
  return stem && endStem(stem, tone);
}
/** 까닭을 대는 -니(까). "비키니, 애니, 맥미니"는 이름씨이고, "써 보니, 드릴 테니"는 홀로 맺을 수 없다. */
const REASON = /(?:으|하|되|크|이|우|주|쉬|싸|르|[하되사]오|나오|끝나|어나|(?<!가)지|(?<!드)리|아니)니까?$/;
/** 이름씨에 붙은 -이며, -이고. "줄이고, 높이며"는 움직씨다. */
const COPULA = /(?:[\d)\]"'’”*%℃a-z]|원|개|명|분|용|것|중|점|만|층|평|일|월|년|권|대|곳|종|건|회|편|식|형|급|산|제|등|장)이(?:며|고)$/i;
/** 앞 토막을 문장으로 맺는다. 걸리니 → 걸립니다, 2만 원이며 → 2만 원입니다. 홀로 설 수 없는 토막이면 null */
export function endFromLink(word, tone) {
  if (REASON.test(word)) return endFromNi(word.replace(/까$/, ""), tone);
  return COPULA.test(word) ? be(word.slice(0, -2), tone) : null;
}
function endStem(stem, tone) {
  const last = stem.at(-1);
  if (finalOf(last) === FINAL.ㅆ || last === "없") return stem + ["습니다", "어요", "다"][tone];
  if (stem.endsWith("아니")) return stem.slice(0, -1) + ["닙니다", "니에요", "니다"][tone];
  if (/[가-힣]이$/.test(stem) && !/(?:보|쓰|쌓|높|섞|놓|붙|끓|줄|모|들|기울|움직)이$/.test(stem)) return be(stem.slice(0, -1), tone);
  return plainEnd(stem, tone, isAdjective(eu(stem, "ㄴ")));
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
/** 낱말 끝소리에 맞는 조사를 고른다. 닫는 따옴표와 문장 부호는 건너뛰고 본다. josa("값", "는") → "은", josa("4.5", "은") → "는", josa("‘또한’", "는") → "은" */
export function josa(word, particle) {
  const pair = JOSA.find((p) => p.includes(particle));
  if (!pair) return particle;
  const last = word.replace(/["'”’)\]….,!?:;·]+$/, "").at(-1) ?? "";
  const final = /\d/.test(last) ? DIGIT[last] : finalOf(last);
  if (pair[0] === "으로") return final === 0 || final === FINAL.ㄹ ? "로" : "으로";
  return final ? pair[0] : pair[1];
}
/**
 * 이름 뒤에 붙일 "은"이나 "는". 괄호는 빼고 읽는다. 기생충 (2019) → 은, 장윤정, 김연자 → 는
 * 로마자는 끝소리가 뚜렷할 때만 고르고, 모르면 null 을 준다. Notion → 은, YouTube Music → null
 */
export function topicOf(name) {
  // 90% 는 ‘구십 퍼센트’로 읽는다.
  if (/%$/.test(name)) return "는";
  const word = name.replace(/\s*\([^)]*\)\s*$/, "").replace(/[^가-힣A-Za-z0-9]+$/, "");
  if (/[가-힣0-9]$/.test(word)) return josa(word, "는");
  // 19L, 500ml 은 리터, 밀리리터로 읽는다.
  if (/\d ?(?:[Ll]|m[Ll]|k?g|[ckm]?m)$/.test(word)) return null;
  // WEB, APP, HUB, POP 은 글자 이름이 아니라 낱말로 읽는다.
  if (/(?:^|[^A-Z])(?:[^AEIOU][AEIOU][BP]|APP)$/.test(word)) return null;
  // 세 글자까지의 머리글자는 글자 이름대로 읽는다. FM → 에프엠은, KT → 케이티는, NordVPN → 노드브이피엔은
  if (/(?:^|[^A-Z])[A-Z]{1,3}$/.test(word)) return /[LMNR]$/.test(word) ? "은" : "는";
  // 네 글자가 넘으면 ASMR 처럼 글자대로도, POWER 처럼 낱말로도 읽는다.
  if (/[^AEIOU]R$/.test(word)) return null;
  // b 는 웹은, 클럽은처럼도 깃허브는, 에어비앤비는처럼도 읽는다.
  return /[lmn]$/i.test(word) ? "은" : /[aiouywrsxzfhd]$/i.test(word) ? "는" : null;
}
/** "병원을 방문하다"를 "가다"로 바꾸면 앞 토씨도 "병원에"가 된다. 돌려주는 값은 [앞에서 더 바꿀 글자 수, 그 자리에 넣을 말] */
export function repairLead(before, old, word) {
  const lead = old.startsWith("방문") && /^[가오](?:세요|시면|면|는|도) ?/.test(word) && /[을를]((?: (?:직접|꼭|반드시|먼저|미리|자주|다시|일찍|한번|혼자|함께|같이|(?:평일|주말|주중|아침|점심|저녁|오전|오후|새벽|낮|밤|봄|여름|가을|겨울)에)){0,2}) $/.exec(before);
  return lead ? [lead[0].length, `에${lead[1]} `] : [0, ""];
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
