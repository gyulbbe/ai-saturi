// 두 말뭉치를 같은 꼴로 읽어 준다.
//   AI 글   : data/raw/results/<주>/<질문>.json.gz  (GenRank API 의 responses[].response_text)
//   사람 글 : data/corpus/mc4-ko/*.json.gz          (mC4 한국어판, 2013~2020년 웹 글, ODC-BY)

import { createReadStream, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { countWords, flatten, hangulRatio } from "../../engine/normalize.mjs";
import { RAW, ROOT, readJsonGz } from "./genrank.mjs";
import * as base from "./models.mjs";
import { renamed } from "./turns.mjs";

/** GenRank 의 모델 번호마다 어느 섬이나 옛 모델인지 */
const NUMBERS = {
  "openai/gpt-6-luna": { id: "chatgpt" },
  "anthropic/claude-haiku-5.5": { id: "claude" },
  "google/gemini-3.5-flash-lite": { id: "gemini" },
  "serpapi/google-ai-overview": { id: "google" },
  "serpapi/naver-ai-mode": { id: "naver-tab" },
  "serpapi/naver-ai-overview": { id: "naver-brief" },
  "openai/gpt-5.4-mini": { id: "gpt-5-4" },
  "openai/gpt-5.6-luna": { id: "gpt-5-6" },
  "anthropic/claude-haiku-4.5": { id: "claude-4-5" },
  "anthropic/claude-sonnet-5": { id: "claude-5" },
  "google/gemini-3-flash-preview": { id: "gemini-3" },
  "google/gemini-3.1-flash-lite": { id: "gemini-3-1" },
  "google/gemini-3.7-flash": { id: "gemini-3-7" },
  "google/gemini-3.6-flash": { id: "gemini-3-6" },
  "serpapi/google-ai-mode": { id: "google-mode" },
  "serpapi/bing-copilot": { id: "copilot" },
  "perplexity/sonar": { id: "sonar" },
  "x-ai/grok-4.3": { id: "grok" },
  "meta/muse-spark-1.3-contributor": { id: "meta" },
};
/** 이 사전을 적은 뒤에 바뀐 모델. scripts/refresh.mjs 가 찾아서 적는다. */
export const TURNS = JSON.parse(readFileSync(join(ROOT, "data", "models.json"), "utf8"));
export const { models: MODELS, lands: LANDS, retired: RETIRED } = renamed({ models: NUMBERS, lands: base.LANDS, retired: base.RETIRED }, TURNS);
export const LIVE = ["chatgpt", "claude", "gemini", "google", "naver-tab", "naver-brief"];

/**
 * 답 원문에서 말투가 아닌 것을 걷어 낸다.
 * 화면 고정 문구(네이버 AI탭의 주의 문구, 구글 개요의 강조 표시), 출처 표기, 참고 자료 목록, 주소.
 */
export function cleanAnswer(raw) {
  return flatten(raw)
    .replace(/\r/g, "")
    .replace(/\[강조 표시 (?:시작|끝)\]/g, " ")
    .replace(/^\s*AI 답변으로 정확하지 않은 정보가 포함될 수 있어요\.?\s*$/gm, "")
    .replace(/^\s*\[\d+\]\s*\[.*$/gm, "")
    .replace(/\(\s*\[[^\]]*\]\([^)]*\)(?:\s*[,;]\s*\[[^\]]*\]\([^)]*\))*\s*\)/g, "")
    .replace(/\[((?:[^[\]]|\[[^[\]]*\])*)\]\([^)]*\)/g, "$1")
    .replace(/\[\d+(?:\s*[,-]\s*\d+)*\]/g, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([.,!?])/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 마크다운 기호를 벗겨 사람이 화면에서 보는 글로 만든다. */
export function plain(text) {
  return text
    .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-*:?\s*$/gm, "")
    .replace(/^\s*(?:---+|\*\*\*+)\s*$/gm, "")
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/^\s*(?:[*+-]|•)\s+/gm, "")
    .replace(/\s*\|\s*/g, "\n")
    .replace(/[*`]+|~~|__/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

/** 받아 둔 주. 마지막 주는 질문이 400개는 모여야 센다. 하루 한도에 걸려 덜 받은 주로 숫자를 흔들지 않으려는 것이다. */
export const weeksOnDisk = (least = 400) => {
  const dir = join(RAW, "results");
  const weeks = existsSync(dir) ? readdirSync(dir).sort() : [];
  while (weeks.length && readdirSync(join(dir, weeks.at(-1))).length < least) weeks.pop();
  return weeks;
};

/** @returns {Promise<Array<{model:string, week:string, slug:string, question:string, category:string, root:string, marked:string, text:string, words:number}>>} */
export async function readAnswers(week, { limit = Infinity } = {}) {
  const dir = join(RAW, "results", week);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json.gz")).slice(0, limit);
  const out = [];
  for (let i = 0; i < files.length; i += 64) {
    const batch = await Promise.all(files.slice(i, i + 64).map((f) => readJsonGz(join(dir, f))));
    for (const r of batch) {
      const category = r.question.categories?.[0] ?? "";
      for (const a of r.responses) {
        const model = MODELS[a.model_id]?.id;
        if (!model || a.status !== "ok" || !a.response_text) continue;
        const marked = cleanAnswer(a.response_text);
        const text = plain(marked);
        const words = countWords(text);
        if (words < 15 || hangulRatio(text) < 0.5) continue;
        out.push({ model, week, slug: r.question.slug, question: r.question.text, category, root: category.split("-")[0], marked, text, words });
      }
    }
  }
  return out;
}

/** 몸과 돈, 믿음이 걸린 질문. 여기에 한 답은 말투를 보이려고 따오지 않는다. */
export const GRAVE = /병원|의원|한의|약국|의약|영양제|보충제|비타민|수술|시술|진료|치료|재활|요양|성형|임플란트|(?:피부|안|치|내|외|부인|의학)과|질환|증후군|통증|관절|탈모|두피염|임신|난임|산후|출산|피임|정신|우울|불면|다이어트|비만|장례|상조|추모|이혼|회생|파산|변호사|로펌|법무사|소송|대출|투자|주식|증권|펀드|코인|암호화폐|비트코인|종교|교회|성당|사찰|영적|기도|운세|정치|대통령|정당/;

/**
 * 따와도 되는 문장인지 가리는 함수. 상표가 든 문장은 피한다. 말투를 보이려는 인용이지 물건 평이 아니다.
 * 상표 이름을 조각내면 "학습지" 같은 두루 쓰는 말도 나온다. asked 를 주면 질문에 나온 낱말은 상표로 치지 않는다.
 */
export async function quotableIn(week, { asked = false } = {}) {
  const dir = join(RAW, "results", week);
  const brands = new Map();
  await Promise.all(readdirSync(dir).map(async (file) => {
    const { question, entities } = await readJsonGz(join(dir, file));
    // 품종을 물은 답의 ‘프렌치 불도그’는 상표가 아니다.
    const kinds = asked && /품종/.test(question.text);
    brands.set(question.slug, kinds ? [] : entities.flatMap((e) => [e.name, ...e.name.split(/[\s()/]+/).filter((n) => n.length > 2)]).filter((n) => !asked || !question.text.includes(n)));
  }));
  // 한글 사이에 한자나 가나가 섞인 답도 드물게 있다. 낱말 하나를 보이려는 보기에서 그 글자가 먼저 눈에 띈다.
  return (s, slug) => s.length >= 12 && s.length <= 60 && !/[A-Za-z]{3,}|\d{3,}|["“”<>[\]{}|]|[\u3040-\u30ff\u3400-\u9fff]/.test(s) && !brands.get(slug)?.some((b) => s.includes(b));
}

/** 카테고리 번호를 받아 둘째 층(업종)을 돌려주는 함수 */
export async function secondLevel() {
  const { body } = await readJsonGz(join(RAW, "index", "categories.json.gz"));
  const categories = new Map(body.categories.map((c) => [c.key, c]));
  return (key) => {
    let c = categories.get(key);
    while (c && c.level > 2) c = categories.get(c.parent_key);
    return c?.level === 2 ? c : null;
  };
}

const KOREAN_HOST = /(?:\.kr|tistory\.com|naver\.com|daum\.net|egloos\.com|joins\.com|donga\.com|chosun\.com|hankyung\.com|ohmynews\.com|vingle\.net)$/;
const ADVICE = /추천|비교|고르|선택|장점|단점|가격|후기|순위|인기|제품|브랜드|업체|구매|이용/g;

/**
 * 사람 글을 AI 답 한 편과 비슷한 길이(200어절 안팎)로 잘라 내준다.
 * 한국 누리집만 쓰고, 다섯 어절이 안 되는 줄(메뉴, 버튼)과 이미 본 줄은 뺀다.
 * advice 는 추천·비교·구매를 다룬 토막이라 AI 답과 글감이 가까운 것을 뜻한다.
 */
export async function* readHuman({ shards = 4, only, size = 200 } = {}) {
  const dir = join(ROOT, "data", "corpus", "mc4-ko");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json.gz")).sort().slice(0, shards);
  const seen = new Set();
  for (const [shard, file] of files.entries()) {
    if (only !== undefined && shard !== only) continue;
    const lines = createInterface({ input: createReadStream(join(dir, file)).pipe(createGunzip()), crlfDelay: Infinity });
    for await (const line of lines) {
      const doc = JSON.parse(line);
      let host;
      try {
        host = new URL(doc.url).hostname;
      } catch {
        continue;
      }
      if (!KOREAN_HOST.test(host) || hangulRatio(doc.text) < 0.7) continue;
      let buffer = [];
      let words = 0;
      const flush = function* () {
        if (words >= size * 0.6) {
          const text = buffer.join("\n");
          yield { shard, host, year: doc.timestamp.slice(0, 4), text, words, advice: (text.match(ADVICE)?.length ?? 0) >= 4 };
        }
        buffer = [];
        words = 0;
      };
      for (const raw of flatten(doc.text).split("\n")) {
        const text = raw.trim();
        const n = countWords(text);
        if (n < 5 || seen.has(text)) continue;
        seen.add(text);
        buffer.push(text);
        words += n;
        if (words >= size) yield* flush();
      }
      yield* flush();
    }
  }
}
