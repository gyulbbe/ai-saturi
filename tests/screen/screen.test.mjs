// 다 만든 누리집을 진짜 브라우저로 눌러 보는 시험. dist 가 있어야 하므로 npm run site 다음에 돌린다.
//
//   npm run test:screen          쪽 갈래마다 몇 쪽씩 골라 본다 (배포할 때마다)
//   ALL=1 npm run test:screen    한 쪽도 빼지 않고 다 본다
//   SHOTS=화면 npm run test:screen   눌러 본 화면을 그림으로 남긴다

import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { DIST, serve } from "../../scripts/lib/serve.mjs";

let browser, site;
before(async () => {
  site = await serve();
  browser = await chromium.launch({ channel: "chrome" });
});
after(async () => {
  await browser?.close();
  site?.close();
});

const PHONE = { width: 375, height: 740 };
const DESK = { width: 1280, height: 800 };
const REVIEW = "연남동 카페를 정리해 드립니다. 뛰어난 커피 맛을 자랑하는 곳입니다. 다만 주말에는 대기가 있을 수 있으니 미리 확인하는 것이 좋습니다. 부담 없이 들르기 좋은 곳을 찾는 분께 추천합니다. 가격은 지점에 따라 달라질 수 있으니 참고하시기 바랍니다.";
const NOTICE = "연말 영업시간을 안내해 드립니다. 다만 예약 상황에 따라 대기 시간이 달라질 수 있으니 방문 전 전화로 확인하시는 것이 좋습니다. 원하시는 메뉴를 미리 알려주시면 더 빠르게 준비해 드리겠습니다. 포장 주문 시에는 특별 할인 혜택을 제공합니다.";

/** 새 창에서 쪽을 연다. 복사와 붙이기는 창 안의 가짜 클립보드로 한다. 오류가 나면 끝에서 걸린다. */
async function visit(t, path, size = DESK, options = {}) {
  const context = await browser.newContext({ viewport: size, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(() => {
    let held = "";
    Object.defineProperty(navigator, "clipboard", { value: { readText: async () => held, writeText: async (text) => void (held = text) } });
  });
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(site.origin + path, { waitUntil: "load" });
  if (path === "" && options.javaScriptEnabled !== false) await page.waitForSelector("html[data-desk-ready]");
  return page;
}
/** 화면에 보이는 단추를 누른다. 같은 일을 하는 단추가 자리마다 하나씩 있다. */
const press = (page, what) => page.locator(`[data-do=${what}]:visible:enabled`).first().click();
const held = (page) => page.evaluate(() => navigator.clipboard.readText());
const paste = async (page, text) => {
  await page.evaluate((x) => navigator.clipboard.writeText(x), text);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await press(page, "paste");
};
const reds = (page) => page.locator("[data-mirror] [data-i]").count();
const text = (page) => page.locator("[data-input]").inputValue();
const far = async (page) => Number((await page.locator("[data-where]").textContent()).match(/뭍까지 (\d+)리/)?.[1] ?? 0);

for (const [name, size] of [["휴대폰", PHONE], ["컴퓨터", DESK]]) {
  test(`${name}: 보기 글을 하나씩 고치면 배가 뭍으로 가고 마침내 닿는다`, async (t) => {
    const page = await visit(t, "", size);
    for (const id of ["cafe", "notice", "product", "mail"]) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await page.click(`[data-sample=${id}]`);
      let before = await far(page);
      assert.ok(before > 200, `${id}: 떠날 때 ${before}리`);
      if (size === PHONE) await press(page, "start");
      for (let i = 0; i < 20 && (await far(page)); i++) {
        await page.locator("[data-body] [data-do=answer], [data-body] [data-do=fix]").first().click();
        const now = await far(page);
        assert.ok(now <= before, `${id}: ${before}리에서 ${now}리로 멀어졌다`);
        before = now;
      }
      assert.match(await page.locator("[data-where]").textContent(), /뭍에 닿았다/);
    }
  });

  test(`${name}: 붙이고, 한꺼번에 고치고, 되돌리고, 복사한다`, async (t) => {
    const page = await visit(t, "", size);
    await paste(page, REVIEW);
    const first = await reds(page);
    assert.ok(first >= 7, `줄 ${first}곳`);
    await press(page, "bulk");
    const second = await reds(page);
    assert.ok(second < first, `${first}곳에서 ${second}곳`);
    const mended = await text(page);
    await press(page, "undo");
    assert.equal(await text(page), REVIEW);
    await press(page, "bulk");
    if (size === PHONE) await press(page, "close");
    await press(page, "copy");
    assert.equal(await held(page), mended);
  });

  test(`${name}: 장부에 글은 남기지 않고 되풀이된 말만 남긴다`, async (t) => {
    const page = await visit(t, "", size);
    const book = () => page.evaluate(() => localStorage.getItem("ai-saturi:ledger") ?? "[]");
    const ledger = page.locator("#ledger");
    assert.match(await ledger.innerText(), /보기 글 4편/);
    await paste(page, REVIEW);
    await paste(page, NOTICE);
    await paste(page, REVIEW);
    assert.equal(JSON.parse(await book()).length, 2, "같은 글은 한 번만 적는다");
    assert.doesNotMatch(await book(), /연남동|커피|연말|예약/);
    assert.match(await ledger.innerText(), /2편 가운데 2편/);
    await ledger.locator("[data-do=ask]").click();
    assert.match(await held(page), /^내 글을 다듬을 때 아래 말은 쓰지 마[\s\S]*"다만" \(2편\)/);
    await ledger.locator("[data-do=burn]").click();
    await ledger.locator("[data-do=burn]").click();
    assert.equal(await book(), "[]");
  });

  test(`${name}: 듣기평가를 끝까지 푼다`, async (t) => {
    const page = await visit(t, "quiz/", size);
    for (let i = 0; i < 8; i++) {
      await page.locator("[data-pick]").nth(i % 4).click();
      await page.click("[data-next]");
    }
    assert.match(await page.locator("[data-stage]").innerText(), /\d ?\/ ?8/);
    await page.click("[data-share]");
    assert.match(await held(page), /듣기평가 \d\/8/);
  });
}

test("자판만으로 줄을 고르고 고치고 되돌린다", async (t) => {
  const page = await visit(t, "");
  const first = await reds(page);
  await page.locator("[data-mirror] [role=button]").first().focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => !!document.activeElement.closest("[data-body]")), true, "카드로 옮겨 간다");
  await page.keyboard.press("Enter");
  assert.equal(await reds(page), first - 1);
  await page.keyboard.press("Control+z");
  assert.equal(await reds(page), first);
});

test("인터넷이 끊겨도 줄을 긋고, 글은 어디로도 보내지 않는다", async (t) => {
  const context = await browser.newContext({ viewport: DESK });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(site.origin, { waitUntil: "networkidle" });
  const sent = [];
  page.on("request", (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ""}`));
  await context.setOffline(true);
  await page.locator("[data-input]").evaluate((box, words) => {
    box.value = words;
    box.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }, REVIEW);
  assert.ok((await reds(page)) >= 7);
  assert.deepEqual(sent.filter((r) => !/^GET \S+\.woff2 $/.test(r)), []);
});

test("자바스크립트를 꺼도 줄 그은 글과 숫자를 읽는다", async (t) => {
  const page = await visit(t, "", DESK, { javaScriptEnabled: false });
  assert.ok((await reds(page)) > 5);
  const words = await page.locator("body").innerText();
  for (const need of ["AI 말투만 골라", "제미나이", "출처: GenRank.com"]) assert.ok(words.includes(need), need);
});

test("교정기를 받지 못하면 그렇다고 알린다", async (t) => {
  const context = await browser.newContext({ viewport: DESK });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route(/_astro\/.*\.js$/, (r) => r.abort());
  await page.goto(site.origin);
  await page.locator("[data-say]", { hasText: "불러오지 못했다" }).waitFor({ timeout: 15000 });
});

test("어느 폭에서도 가로로 넘치거나 오류가 나는 쪽이 없다", async () => {
  const listed = [...readFileSync(join(DIST, "sitemap.xml"), "utf8").matchAll(/<loc>[^<]*?\/ai-saturi\/([^<]*)<\/loc>/g)].map((m) => m[1]);
  // 갈래마다 글자가 많은 세 쪽이 가장 잘 넘친다.
  const groups = Object.values(Object.groupBy(listed, (p) => p.split("/")[0]));
  const weight = (p) => readFileSync(join(DIST, decodeURI(p), "index.html")).length;
  const todo = process.env.ALL ? [...listed] : groups.flatMap((g) => g.toSorted((a, b) => weight(b) - weight(a)).slice(0, 3));
  const wrong = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    const page = await browser.newPage();
    let at = "";
    page.on("pageerror", (e) => wrong.push(`${at} ${e.message}`));
    for (let path = todo.shift(); path !== undefined; path = todo.shift()) {
      at = path;
      for (const width of [320, 375, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        if (width === 320) await page.goto(site.origin + path, { waitUntil: "load" }).then(() => page.evaluate(() => document.fonts.ready));
        // 폭이 바뀌면 글 위의 손글씨를 0.12초 뒤에 다시 놓는다.
        else await page.waitForTimeout(200);
        const over = await page.evaluate(() => {
          document.querySelector("main").style.overflowX = "visible";
          return document.documentElement.scrollWidth - document.documentElement.clientWidth;
        });
        if (over > 0) wrong.push(`/${path} 폭 ${width}에서 ${over}px 넘친다`);
      }
    }
    await page.close();
  }));
  assert.deepEqual(wrong, []);
});

test("화면을 그림으로 남긴다", { skip: !process.env.SHOTS }, async (t) => {
  mkdirSync(process.env.SHOTS, { recursive: true });
  for (const [name, size] of [["phone", PHONE], ["desk", DESK]]) {
    for (const path of ["", "news/", "map/", "word/", "word/daman/", "innocent/", "quiz/", "prompt/", "method/"]) {
      const page = await visit(t, path, size, { reducedMotion: "reduce" });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(process.env.SHOTS, `${name}-${path.replaceAll("/", "-") || "home-"}all.png`), fullPage: true });
      if (path) continue;
      if (size === PHONE) await press(page, "start");
      await page.screenshot({ path: join(process.env.SHOTS, `${name}-home-card.png`) });
    }
  }
});
