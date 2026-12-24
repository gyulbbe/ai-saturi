// 주소를 보냈을 때 뜨는 그림(og:image)을 찍는다. astro build 다음에 돌린다.
//
//   node scripts/og.mjs            dist/og/<이름>/ 의 원판을 모두 찍어 dist/og/<이름>.png 로 남기고 원판은 지운다
//   node scripts/og.mjs word-daman 이름을 주면 그것만 찍고 원판을 남겨 둔다
//
// 휴대폰 홈 화면에 놓을 그림(icon-180.png, icon-512.png)도 여기서 icon.svg 로 만든다.
// 컴퓨터에 깔린 Chrome 을 쓴다. 다른 브라우저를 내려받지 않는다.

import { readdirSync, rmSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { DIST, serve } from "./lib/serve.mjs";

const only = process.argv.slice(2);
const names = only.length ? only : readdirSync(join(DIST, "og")).filter((n) => statSync(join(DIST, "og", n)).isDirectory());

const { origin, close } = await serve();
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1200, height: 630 } });
const queue = [...names];
let bytes = 0;
const spilled = [];
await Promise.all(
  Array.from({ length: Math.min(6, Math.max(2, availableParallelism() >> 1)) }, async () => {
    const page = await context.newPage();
    for (let name = queue.shift(); name; name = queue.shift()) {
      await page.goto(`${origin}og/${name}/`);
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)))));
      // 글이 틀을 넘치면 그림이 잘려 나가므로 이름을 남긴다.
      if (await page.evaluate(() => { const m = document.querySelector("main"); return m.scrollHeight > m.clientHeight + 6 || m.scrollWidth > m.clientWidth + 2; })) spilled.push(name);
      const { size } = await sharp(await page.screenshot()).png({ palette: true, colours: 256, quality: 100, dither: 0, effort: 7 }).toFile(join(DIST, "og", `${name}.png`));
      bytes += size;
    }
  }),
);
await browser.close();
close();
if (!only.length) for (const name of names) rmSync(join(DIST, "og", name), { recursive: true });
// 휴대폰 홈 화면에 놓을 때 쓰는 그림
for (const size of [180, 512]) await sharp(join(DIST, "icon.svg"), { density: size * 3 }).resize(size).png().toFile(join(DIST, `icon-${size}.png`));
console.log(`공유 그림 ${names.length}장, 한 장에 ${Math.round(bytes / names.length / 1024)}KB`);
if (spilled.length) console.log(`틀을 넘친 그림 ${spilled.length}장: ${spilled.join(", ")}`);
