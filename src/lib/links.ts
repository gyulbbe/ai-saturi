// 바깥으로 나가는 주소. 서버에서 그릴 때와 브라우저에서 그릴 때 함께 쓴다.

export const GENRANK = "https://www.genrank.com/ko-kr";
export const API_DOCS = "https://www.genrank.com/data/api";
export const questionUrl = (slug: string) => `${GENRANK}/q/${encodeURIComponent(slug)}`;
export const categoryUrl = (key: string) => `${GENRANK}/c/${key}`;

export const REPO = "https://github.com/gyulbbe/ai-saturi";
const issue = (form: string, title: string, word: string) => `${REPO}/issues/new?${new URLSearchParams({ template: `${form}.yml`, title, word })}`;
/** 멀쩡한 말에 줄이 그어졌다고 알리는 자리. 낱말만 채워 두고 붙인 글은 싣지 않는다. */
export const reportUrl = (head: string) => issue("wrong-line", `‘${head}’에 그은 줄`, head);
/** 사전에 없는 AI 말투를 알리는 자리 */
export const missingUrl = (word = "") => issue("missing-word", word ? `사전에 없는 말 ‘${word}’` : "사전에 없는 말", word);
