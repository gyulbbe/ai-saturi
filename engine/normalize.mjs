// 글을 견주기 좋은 꼴로 다듬는다. 웹 화면, 명령줄 도구, 통계 스크립트가 모두 이 파일을 쓴다.

/** 굽은 따옴표와 특수 빈칸을 흔한 글자로 바꾼다. 글자 수는 바꾸지 않아 위치가 그대로 남는다. */
export function flatten(text) {
  return text
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u00A0\u2000-\u200A\u202F\u3000]/g, " ")
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

/** 어절 수. 한글이나 글자, 숫자가 하나라도 든 덩이만 센다. */
export function countWords(text) {
  const words = text.match(/\S*[\p{L}\p{N}]\S*/gu);
  return words ? words.length : 0;
}

/** 줄과 문장 부호로 문장을 나눈다. 소수점과 줄임말 점은 자르지 않는다. */
export function splitSentences(text) {
  const out = [];
  for (const line of text.split(/\n+/)) {
    let from = 0;
    const end = /[.!?…]+["')\]]*(?=\s|$)/g;
    for (let m; (m = end.exec(line)); ) {
      const to = m.index + m[0].length;
      const piece = line.slice(from, to).trim();
      if (/^\d{1,2}\.$/.test(piece)) continue;
      if (piece) out.push(piece);
      from = to;
    }
    const rest = line.slice(from).trim();
    if (rest) out.push(rest);
  }
  return out;
}

export function hangulRatio(text) {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const hangul = text.match(/[가-힣]/g)?.length ?? 0;
  return letters ? hangul / letters : 0;
}
