// 쪽마다 그 쪽에 나오는 글자만 담은 작은 글꼴을 만들어 먼저 읽힌다. astro build 다음에 돌린다.
//
//   node scripts/fonts.mjs
//
// 한글 글꼴은 100여 조각으로 나뉘어 있어서, 글자 하나만 필요해도 40KB 짜리 조각을 통째로 받는다.
// 첫 화면은 조각 52개, 1.2MB 를 받아야 제 글꼴로 보였다. 쪽에 나오는 글자만 담으면 10분의 1로 준다.
// 글쓴이가 새로 적는 글자는 이 글꼴에 없으므로, 늦게 읽는 fonts.css 의 조각이 채운다.

import { createHash } from "node:crypto";
import { readdirSync, rmSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import fontverter from "fontverter";
import { chromium } from "playwright-core";
import subsetFont from "subset-font";
import { WORDS } from "../engine/index.mjs";
import { BASE, DIST, serve } from "./lib/serve.mjs";

const assets = join(DIST, "_astro");
const { words: cures } = JSON.parse(await readFile(new URL("../data/stats/cures.json", import.meta.url), "utf8"));
const { topics } = JSON.parse(await readFile(new URL("../data/stats/elsewhere.json", import.meta.url), "utf8"));

// ── 일꾼: 글꼴 파일에서 글자를 골라 담아 저장한다 ────────────────────────────
if (!isMainThread) {
  // 압축을 푸는 데 드는 시간이 가장 길어서 한 번 푼 글꼴은 들고 있는다.
  const opened = new Map();
  const open = (file) => opened.get(file) ?? opened.set(file, readFile(file).then((font) => fontverter.convert(font, "truetype")).then(Buffer.from)).get(file);
  const work = async ({ id, file, text }) => {
    const font = await subsetFont(await open(file), text, { targetFormat: "woff2" });
    const name = `f.${createHash("sha256").update(font).digest("base64url").slice(0, 10)}.woff2`;
    await writeFile(join(assets, name), font);
    parentPort.postMessage({ id, name, size: font.length });
  };
  // 글꼴 도구가 기억 공간 하나를 돌려 쓰므로 한 번에 하나씩만 한다.
  let turn = Promise.resolve();
  parentPort.on("message", (job) => (turn = turn.then(() => work(job))));
} else await main();

/** 화면에 나오는 글자를 글꼴과 굵기별로 모은다. 빨간 펜 글씨처럼 ::before, ::after 로 찍은 것도 센다. */
function gather() {
  const seen = {};
  const add = (style, text) => {
    // 굵기마다 파일이 다른 것은 IBM Plex 뿐이다. 명조를 굵기로 나누면 같은 글자를 두 번 받는다.
    const family = style.fontFamily.split(",")[0].replace(/["']/g, "");
    const key = `${family}|${family === "IBM Plex Sans KR" && style.fontWeight >= 600 ? 600 : 400}`;
    seen[key] ??= new Set();
    for (const c of text) seen[key].add(c);
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.data.trim() && !n.parentElement.closest("script,style,noscript")) add(getComputedStyle(n.parentElement), n.data);
  // 자바스크립트를 끈 사람에게만 보이는 글
  for (const n of document.querySelectorAll("body noscript")) add(getComputedStyle(n), n.textContent.replace(/<[^>]+>/g, " "));
  for (const e of document.querySelectorAll("body *")) {
    if (e.placeholder) add(getComputedStyle(e), e.placeholder);
    for (const side of ["::before", "::after"]) {
      const style = getComputedStyle(e, side);
      if (/^["']/.test(style.content)) add(style, style.content.slice(1, -1));
    }
  }
  // 퀴즈처럼 문제를 품고 있다가 하나씩 꺼내는 쪽은 품은 글자도 담는다.
  const kept = document.querySelector("[data-items]")?.textContent ?? "";
  for (const key in seen) for (const c of kept) seen[key].add(c);
  return Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v].join("")]));
}

/** 단추를 누른다. 그런 단추가 없으면 false 를 돌려준다. */
function press(where) {
  const button = document.querySelector(where);
  button?.click();
  return Boolean(button);
}

async function main() {
  const lanes = Math.max(2, Math.min(8, availableParallelism() - 2));

  // ── 글꼴 조각 목록. 늦게 읽는 스타일(fonts.css)에 적힌 것을 읽고, 이제 아무도 쓰지 않는 woff 는 걷어 낸다.
  // 파일 이름은 빌드할 때마다 달라질 수 있어 첫 화면에 적힌 주소로 찾는다.
  const [, late] = (await readFile(join(DIST, "index.html"), "utf8")).match(/href="([^"]+\.css)" media="print"/);
  const sheet = join(assets, late.split("/").pop());
  const css = (await readFile(sheet, "utf8")).replace(/,\s*url\([^)]*\.woff\)\s*format\("woff"\)/g, "");
  await writeFile(sheet, css);
  for (const f of readdirSync(assets)) if (f.endsWith(".woff")) rmSync(join(assets, f));
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => {
    const get = (name) => body.match(new RegExp(`${name}:([^;]*)`))?.[1].trim() ?? "";
    return {
      family: get("font-family").replace(/["']/g, ""),
      weight: get("font-weight"),
      file: join(assets, get("src").match(/url\(([^)]*?\.woff2)\)/)[1].split("/").pop()),
      ranges: get("unicode-range").split(",").map((r) => r.trim().replace(/^U\+/i, "").split("-").map((h) => parseInt(h, 16))).map(([a, b = a]) => [a, b]),
    };
  });
  /** 굵기가 하나씩인 글꼴은 한글이 통째로 든 파일이 따로 있어 한 파일로 묶을 수 있다. 화살표 같은 기호는 거기 없어서 제 조각에서 꺼낸다. */
  const require = createRequire(import.meta.url);
  const whole = { "IBM Plex Sans KR": "@fontsource/ibm-plex-sans-kr", "Nanum Pen Script": "@fontsource/nanum-pen-script" };
  const fileFor = ({ family, weight, file }, code) => {
    const pack = whole[family];
    if (!pack || code < 0xac00 || code > 0xd7a3) return file;
    return join(dirname(require.resolve(`${pack}/package.json`)), "files", `${pack.split("/")[1]}-korean-${weight}-normal.woff2`);
  };

  // ── 쪽마다 쓰는 글자 모으기 ───────────────────────────────────────────
  const paths = readdirSync(DIST, { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith("index.html") && !f.startsWith("og/")).map((f) => f.slice(0, -"index.html".length));
  const { origin, close } = await serve();
  const browser = await chromium.launch({ channel: "chrome", args: ["--disable-remote-fonts"] });
  const used = new Map();
  const todo = [...paths];
  await Promise.all(Array.from({ length: lanes }, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    for (let path = todo.shift(); path !== undefined; path = todo.shift()) {
      await page.goto(origin + path, { waitUntil: path ? "load" : "networkidle" });
      const now = await page.evaluate(gather);
      // 첫 화면의 보기 글은 끝까지 고쳐 보면서 그동안 새로 나오는 글자를 따로 모은다. 빠뜨리면 고칠 때마다 한두 글자가 다른 글꼴로 깜빡인다.
      const soon = {};
      const later = (key, chars) => (soon[key] = [...new Set((soon[key] ?? "") + chars)].filter((c) => !now[key]?.includes(c)).join(""));
      if (!path) {
        const more = async (where) => {
          if (!(await page.evaluate(press, where))) return false;
          for (const [key, chars] of Object.entries(await page.evaluate(gather))) later(key, chars);
          return true;
        };
        // 맨 앞의 장면을 다른 말로도 넘겨 본다. 줄은 여섯 곳이다.
        for (let i = 0; i < 6 && (await more("[data-scene] [data-do=other]")); i++);
        while (await more("[data-body] [data-do=answer], [data-body] [data-do=fix]"));
        // 붙인 글에 빨간 펜으로 적을 물음과 고칠 말은 사전에 있으니 미리 담아 둔다.
        // 줄 위에 적을 물건 이름(“앵무새에도”)도 그렇다.
        later("Nanum Pen Script|400", WORDS.map((w) => `${w.ask ?? ""}${w.pen ?? ""}${w.or ?? ""}`).join("") + Object.keys(cures).join("") + topics.map(([name]) => name).join(""));
      }
      used.set(path, { now, soon });
    }
  }));
  await browser.close();
  close();

  // ── 글꼴 만들기 ─────────────────────────────────────────────────────
  const workers = Array.from({ length: lanes }, () => new Worker(fileURLToPath(import.meta.url)));
  const waiting = new Map();
  for (const w of workers) w.on("message", ({ id, ...font }) => waiting.get(id)(font));
  const made = new Map();
  const cut = (file, chars) => {
    const text = [...chars].sort().join("");
    const key = `${file}|${text}`;
    if (!made.has(key)) made.set(key, new Promise((done) => {
      const id = made.size;
      waiting.set(id, done);
      workers[id % lanes].postMessage({ id, file, text });
    }));
    return made.get(key);
  };
  const hex = (c) => `U+${c.codePointAt(0).toString(16)}`;
  /** 글꼴과 굵기별로 모은 글자를 파일로 만들고, 그 파일을 읽히는 스타일을 적는다. */
  const rulesFor = async (seen) => {
    const parts = new Map();
    for (const [key, chars] of Object.entries(seen)) {
      const [family, weight] = key.split("|");
      for (const c of chars) {
        const code = c.codePointAt(0);
        // 펜 글씨는 굵기가 하나뿐이고 명조는 한 파일에 모든 굵기가 들어 있다.
        const face = faces.findLast((f) => f.family === family && (f.weight === weight || family !== "IBM Plex Sans KR") && f.ranges.some(([a, b]) => code >= a && code <= b));
        if (!face) continue;
        const file = fileFor(face, code);
        const id = `${file}|${face.weight}`;
        if (!parts.has(id)) parts.set(id, { family, weight: face.weight, file, chars: new Set() });
        parts.get(id).chars.add(c);
      }
    }
    return Promise.all([...parts.values()].map(async ({ family, weight, file, chars }) => {
      const { name, size } = await cut(file, chars);
      const href = `${BASE}_astro/${name}`;
      return { size, href, css: `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(${href}) format("woff2");unicode-range:${[...chars].map(hex).join(",")}}` };
    }));
  };
  const weights = [];
  await Promise.all(paths.map(async (path) => {
    const [now, soon] = await Promise.all([rulesFor(used.get(path).now), rulesFor(used.get(path).soon)]);
    weights.push([now.reduce((t, r) => t + r.size, 0), path]);
    const file = join(DIST, path, "index.html");
    // 바로 보이는 글자는 먼저 읽히고(preload), 고치면서 나올 글자는 화면이 다 뜬 뒤 한가할 때 읽힌다(prefetch).
    const links = (rules, rel) => rules.map((r) => `<link rel="${rel}" as="font" type="font/woff2" crossorigin href="${r.href}">`).join("");
    // 같은 글자를 두 곳이 맡으면 뒤에 적힌 글꼴이 이긴다. 그래서 fonts.css 뒤, 머리의 맨 끝에 적는다.
    const head = `${links(now, "preload")}${links(soon, "prefetch")}<style>${[...now, ...soon].map((r) => r.css).join("")}</style></head>`;
    await writeFile(file, (await readFile(file, "utf8")).replace("</head>", () => head));
  }));
  for (const w of workers) w.terminate();
  weights.sort((a, b) => a[0] - b[0]);
  const kb = (n) => `${Math.round(n / 1024)}KB`;
  console.log(`글꼴 ${made.size}개를 ${paths.length}쪽에 나눠 담았다. 첫 화면 ${kb(weights.find(([, p]) => p === "")[0])}, 가운데값 ${kb(weights[weights.length >> 1][0])}, 가장 무거운 쪽 ${kb(weights.at(-1)[0])} (/${weights.at(-1)[1]})`);
}
