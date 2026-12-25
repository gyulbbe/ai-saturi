// 빌드한 누리집을 훑어 빠진 것을 찾는다. 배포하기 전에 돌린다.
//
//   node scripts/check-site.mjs          훑기만 한다
//   node scripts/check-site.mjs --save   우리가 쓴 글을 잰 결과를 data/stats/self.json 에 남긴다 (재는 법 쪽에 싣는다)
//
// 쪽마다 제목·설명·공유 그림·출처가 있는지, 안쪽 링크가 끊기지 않았는지, 우리가 쓴 글에 AI 말투가 남지 않았는지 본다.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { accent, scan } from "../engine/index.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIST = join(ROOT, "dist");
const BASE = "/ai-saturi";
const { entries } = JSON.parse(readFileSync(join(ROOT, "data", "stats", "latest.json"), "utf8"));

const files = function* (dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else yield path;
  }
};
const unescape = (s) => s.replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** 속성값 안의 > 에 속지 않고 꼬리표를 걷어 낸다. Tailwind 의 [&>li] 나 사전 쪽의 정규식이 속성에 들어 있다. */
const bare = (html, put = "") => html.replace(/<[a-z!/][^>"]*(?:"[^"]*"[^>"]*)*>/gi, put);
const pages = [...files(DIST)].filter((f) => f.endsWith(".html")).map((file) => ({ file, path: "/" + relative(DIST, file).split(sep).join("/").replace(/index\.html$/, ""), html: readFileSync(file, "utf8") }));
const problems = [];
const say = (page, what) => problems.push(`${page.path}  ${what}`);
const once = { title: new Map(), description: new Map() };
/** 쪽마다 본문에서 GenRank.com 의 질문과 업종 쪽으로 가는 링크 수 */
const doors = [];
const ids = new Map(pages.map((p) => [p.path, new Set([...p.html.matchAll(/\sid="([^"]+)"/g)].map((m) => unescape(m[1])))]));

for (const page of pages) {
  const { html, path } = page;
  const pick = (re) => (html.match(re) ?? [])[1];
  const lost = path === "/404.html";
  const title = pick(/<title>([^<]+)<\/title>/);
  const description = pick(/<meta name="description" content="([^"]+)"/);
  for (const [name, value] of Object.entries({ title, description })) {
    if (!value) say(page, `${name} 이 없다`);
    else if (once[name].has(value)) say(page, `${name} 이 ${once[name].get(value)} 와 같다`);
    else once[name].set(value, path);
  }
  const image = pick(/<meta property="og:image" content="([^"]+)"/);
  if (!image || !existsSync(join(DIST, decodeURIComponent(new URL(image).pathname).slice(BASE.length)))) say(page, `공유 그림이 없다: ${image}`);
  if (!lost && pick(/<link rel="canonical" href="([^"]+)"/) !== `https://gyulbbe.github.io${BASE}${encodeURI(path)}`) say(page, "canonical 이 주소와 다르다");
  if ([...html.matchAll(/<h1[\s>]/g)].length !== 1) say(page, "h1 이 하나가 아니다");
  if (!lost && /name="robots"[^>]*noindex/.test(html)) say(page, "noindex 가 있다");
  const text = unescape(bare(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " "))).replace(/\s+/g, " ");
  if (!/출처: ?GenRank\.com/.test(text)) say(page, "‘출처: GenRank.com’이 없다");
  if (!/href="https:\/\/www\.genrank\.com\//.test(html)) say(page, "GenRank.com 링크가 없다");
  // 본문의 출처는 그 자료가 나온 질문이나 업종 쪽으로 가야 한다. 홈으로 가는 것은 꼬리말에만 둔다.
  const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  if (/href="https:\/\/www\.genrank\.com\/ko-kr\/?"/.test(main)) say(page, "본문의 출처가 GenRank.com 홈으로 간다");
  if (!lost) doors.push([path, (main.match(/href="https:\/\/www\.genrank\.com\/ko-kr\/[qc]\//g) ?? []).length]);
  if (!/\d{4}년 \d{1,2}월 \d{1,2}일/.test(text)) say(page, "측정한 주가 없다");
  const junk = text.match(/undefined|NaN|\[object|Infinity|lorem/i);
  if (junk) say(page, `깨진 글자: ${text.slice(Math.max(0, junk.index - 20), junk.index + 20)}`);
  for (const [, raw] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const [target, hash] = unescape(raw).split("#");
    if (!target.startsWith(BASE)) { say(page, `저장소 주소 밖으로 나가는 링크: ${raw}`); continue; }
    const place = decodeURIComponent(target.slice(BASE.length));
    if (!existsSync(join(DIST, place.endsWith("/") ? `${place}index.html` : place))) say(page, `끊긴 링크: ${raw}`);
    else if (hash && !ids.get(place)?.has(decodeURIComponent(hash))) say(page, `없는 자리로 가는 링크: ${raw}`);
  }
}

const listed = [...readFileSync(join(DIST, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodeURI(new URL(m[1]).pathname).slice(BASE.length));
for (const page of pages) if (page.path !== "/404.html" && !listed.includes(page.path)) say(page, "sitemap 에 없다");
for (const path of listed) if (!pages.some((p) => p.path === path)) problems.push(`${path}  sitemap 에만 있다`);

// 우리가 쓴 글에도 같은 빨간 펜을 댄다. 인용한 답, 표제어, 보기 글은 빼고 본다.
const own = pages
  .filter((p) => /^\/(?:|map\/|word\/|quiz\/|saram\/|field\/|method\/|q\/|innocent\/|prompt\/|news\/)$/.test(p.path))
  .map((p) => {
    const main = p.html.slice(p.html.indexOf("<main"), p.html.indexOf("</main>"));
    const prose = bare(main
      .replace(/<(script|style|svg|textarea|pre|blockquote|button|table|dl)[\s>][\s\S]*?<\/\1>/g, "\n")
      .replace(/<(p|div|li)[^>]*data-(?:quote|mirror|body|card|heads)[^>]*>[\s\S]*?<\/\1>/g, "\n")
      .replace(/<a [^>]*href="[^"]*\/(?:word|q|saram|field)\/[^"]*"[^>]*>[\s\S]*?<\/a>/g, "\n")
      .replace(/<\/(?:p|li|h\d|div|section|figcaption)>/g, "\n"))
      .replace(/[‘“][^’”]*[’”]/g, "");
    return { path: p.path, text: unescape(prose).replace(/[ \t]+/g, " ").replace(/\n\s*/g, "\n") };
  });
// README 도 우리가 쓴 글이다. 코드와 표의 첫 칸(심사 항목 이름)은 빼고 본다.
own.push({
  path: "README.md",
  text: readFileSync(join(ROOT, "README.md"), "utf8")
    .replace(/^ *```[\s\S]*?^ *```/gm, "\n")
    .replace(/^\|[^|]*\|/gm, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`[^`]*`|\*\*|https?:\S+|[‘“][^’”]*[’”]/g, "")
    .replace(/^ *(?:#+|-|\d+\.) /gm, "")
    .replace(/\|/g, "\n"),
});
let words = 0;
const marks = [];
for (const { path, text } of own) {
  // 붙임표로 시작하는 표제어(-네요)와 문제 번호(①)는 글머리표가 아니라서 세지 않는다.
  const hits = scan(text).filter((h) => entries[h.id]?.grade === "red" && !["geulmeori", "beonho"].includes(h.id));
  words += accent(text, hits).words;
  for (const h of hits) marks.push(`${path} ‘${h.text}’(${h.id}) …${text.slice(Math.max(0, h.from - 16), h.to + 12).replace(/\n/g, " / ")}…`);
}

console.log(`쪽 ${pages.length}개, sitemap ${listed.length}개`);
const none = doors.filter(([, n]) => !n).map(([path]) => path);
console.log(`본문에서 GenRank.com 질문·업종 쪽으로 가는 링크 ${doors.reduce((s, [, n]) => s + n, 0)}개(첫 화면 ${doors.find(([path]) => path === "/")?.[1]}개). 하나도 없는 쪽: ${none.join(", ") || "없음"}`);
console.log(`우리가 쓴 글 ${words}어절에 빨간 줄 ${marks.length}곳`);
for (const m of marks) console.log("  " + m);
if (process.argv.includes("--save")) writeFileSync(join(ROOT, "data", "stats", "self.json"), JSON.stringify({ words, marks: marks.length }, null, 1) + "\n");
if (problems.length) {
  console.error(`고칠 것 ${problems.length}개`);
  for (const p of problems.slice(0, 40)) console.error("  " + p);
  process.exit(1);
}
console.log("빠진 것 없음");
