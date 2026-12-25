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

const PLAIN = "퇴근하고 배고파서 그냥 눈에 보이는 순댓국집에 들어갔다. 자리가 하나 남아 있었는데 옆 테이블 아저씨들이 소주를 벌써 세 병째 비우고 있어서 좀 시끄럽더라. 특 하나 시켰는데 만 이천 원. 고기가 진짜 많이 들었고 김치는 좀 셔서 나는 좋았는데 엄마는 싫어할 듯.";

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
    await paste(page, NOTICE);
    const first = await reds(page);
    assert.ok(first >= 7, `줄 ${first}곳`);
    await press(page, "bulk");
    const second = await reds(page);
    assert.ok(second < first, `${first}곳에서 ${second}곳`);
    const mended = await text(page);
    await press(page, "undo");
    assert.equal(await text(page), NOTICE);
    await press(page, "bulk");
    if (size === PHONE) await press(page, "close");
    await press(page, "copy");
    assert.equal(await held(page), mended);
  });

  test(`${name}: 알림이 뜬 지 한참 지나도 카드 단추는 제자리에 있다`, async (t) => {
    const page = await visit(t, "", size);
    await paste(page, Array(5).fill(REVIEW).join("\n\n"));
    await page.clock.install();
    await page.locator("[data-do=bulk]:visible").last().click();
    await page.waitForTimeout(900);
    const heard = page.locator("[data-heard]");
    assert.match(await heard.innerText(), /곳을 고쳤다/, "카드 머리에 알림이 보여야 한다");
    const place = async () => (await page.locator("[data-card] [data-do=keep]").boundingBox()).y;
    const before = await place();
    await page.clock.fastForward(8000);
    assert.equal(await place(), before, "저절로 밀리면 누르려던 단추를 헛누른다");
    await page.locator("[data-card] [data-do=keep]").click();
    assert.equal(await heard.textContent(), "", "카드가 바뀌면 지난 알림은 지운다");
  });

  test(`${name}: 글머리표만 두고 마치면 뭍에 닿았다고 한다`, async (t) => {
    const page = await visit(t, "", size);
    await paste(page, `${PLAIN}\n\n- 순댓국 한 그릇을 먹고 나왔다\n- 깍두기를 두 번 더 달라고 했다\n- 소주는 옆 자리에서만 마셨다`);
    await page.locator("[data-mirror] [data-i]").first().click();
    await page.locator("[data-card] [data-do=keep]").click();
    const end = await page.locator("[data-body]").innerText();
    assert.match(end, /그대로 두었다/);
    assert.match(end, /배는 뭍에 닿았다/);
    assert.doesNotMatch(end, /0리/);
  });

  test(`${name}: 고친 자리를 누르면 앞 글을 보이고 그 자리만 되돌린다`, async (t) => {
    const page = await visit(t, "", size);
    const spots = page.locator("[data-mirror] [data-s]");
    await paste(page, NOTICE);
    await press(page, "bulk");
    const all = await spots.count();
    assert.ok(all >= 2, `고친 자리 ${all}곳`);
    // 뺀 자리는 폭이 없어서 누르는 일만 흉내 낸다.
    await spots.first().dispatchEvent("click");
    const was = (await page.locator("[data-body] s").textContent()).trim();
    assert.ok(NOTICE.includes(was) && !(await text(page)).includes(was), was);
    await press(page, "revert");
    assert.ok((await text(page)).includes(was));
    assert.equal(await spots.count(), all - 1);
    await page.reload();
    await page.waitForSelector("html[data-desk-ready]");
    assert.equal(await spots.count(), all - 1, "새로 고쳐도 고친 자리가 남는다");
  });

  test(`${name}: 줄 그은 문장을 내 말로 고쳐 쓴다`, async (t) => {
    const page = await visit(t, "", size);
    await paste(page, REVIEW);
    if (size === PHONE) await press(page, "start");
    for (let i = 0; i < 9 && !(await page.locator("#own").isVisible()); i++) await press(page, "keep");
    const [box, first] = [page.locator("#own"), await reds(page)];
    await box.click();
    const picked = await box.evaluate((b) => b.value.slice(b.selectionStart, b.selectionEnd));
    assert.ok(picked && REVIEW.includes(picked), "줄 그은 말이 골라져 있다");
    await page.keyboard.type("고소한");
    await page.keyboard.press("Enter");
    assert.ok((await text(page)).includes("고소한"));
    assert.equal(await reds(page), first - 1);
  });

  test(`${name}: 줄 그을 데 없는 글에는 도장도 복사도 내밀지 않는다`, async (t) => {
    const page = await visit(t, "", size);
    await paste(page, PLAIN);
    assert.match(await page.locator("[data-tally]").innerText(), /빨간 줄이 없다/);
    if (size === PHONE) await press(page, "start");
    const card = await page.locator("[data-body]").innerText();
    assert.match(card, /사람이 썼다는 뜻은 아니다/);
    assert.doesNotMatch(card, /교료|고친 글 복사/);
    assert.equal(await page.locator("[data-do=copy]:visible:enabled").count(), 0);
  });

  test(`${name}: 짧은 글, 남의 말, 공지를 알아보고 할 말을 가린다`, async (t) => {
    const page = await visit(t, "", size);
    const finish = async () => {
      if (size === PHONE) await press(page, "start");
      for (let i = 0; i < 20 && (await page.locator("[data-body] [data-do=keep]").count()); i++) await page.locator("[data-body] [data-do=fix], [data-body] [data-do=keep]").first().click();
      return page.locator("[data-body]").innerText();
    };
    await paste(page, "커피가 매우 좋습니다.");
    assert.match(await page.locator("[data-where]").innerText(), /20어절이 넘어야 띄운다/);
    assert.match(await finish(), /교정을 마쳤다/);
    for (const place of ["[data-body]", "[data-say]", "[data-heard]"]) assert.doesNotMatch(await page.locator(place).textContent(), /뭍/, `${place}: 띄우지 않은 배가 뭍에 닿았다고 한다`);
    if (size === PHONE) await press(page, "close");
    await paste(page, NOTICE);
    assert.doesNotMatch(await finish(), /겪은 일|사람 냄새/);
    if (size === PHONE) await press(page, "close");
    await paste(page, `사장님은 “${REVIEW}”라고 적어 두었다.`);
    assert.ok((await page.locator("[data-mirror] [data-pen='남의 말?']").count()) >= 5);
    assert.equal(await page.locator("[data-do=bulk]:visible").count(), 0, "남의 말은 한꺼번에 고치지 않는다");
  });

  test(`${name}: 더 보기를 열고 닫는다`, async (t) => {
    const page = await visit(t, "word/", size);
    const [more, link] = [page.locator("[data-more] summary"), page.locator("[data-more] a", { hasText: "재는 법" })];
    assert.equal(await link.isVisible(), false);
    await more.click();
    assert.equal(await link.isVisible(), true);
    await page.keyboard.press("Escape");
    assert.equal(await link.isVisible(), false);
    await more.click();
    await page.locator("h1").dispatchEvent("click");
    assert.equal(await link.isVisible(), false, "바깥을 눌러도 닫힌다");
    await more.click();
    await link.click();
    await page.waitForURL("**/method/");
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
    assert.match(await held(page), /^내 글을 다듬을 때 아래 말은 쓰지 마[\s\S]*내 글 2편[\s\S]*"다만" \(2편\)/);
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

test("마우스가 카드 위에 있어도 바퀴로 쪽을 굴린다", async (t) => {
  const page = await visit(t, "", DESK);
  const card = await page.locator("[data-card]").boundingBox();
  await page.mouse.move(card.x + card.width / 2, Math.min(card.y + 40, DESK.height - 20));
  // 카드 안에서 굴릴 것을 다 굴린 다음에는 쪽이 움직여야 한다.
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 400);
  await page.waitForFunction(() => scrollY > 300, null, { timeout: 3000 });
});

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
  // 한가할 때 미리 받는 그림 코드까지 받은 뒤에 끊는다.
  await page.waitForFunction(() => performance.getEntriesByType("resource").some((r) => /\/picture\./.test(r.name)));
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

test("잘못 그은 줄을 알리는 주소에는 낱말만 싣고 붙인 글은 싣지 않는다", async (t) => {
  const page = await visit(t, "");
  await paste(page, REVIEW);
  const pieces = REVIEW.split(/[.\s]+/).filter(Boolean).map((_, i, all) => all.slice(i, i + 3).join(" ")).slice(0, -2);
  for (let i = 0; i < 6; i++) {
    const link = new URL(await page.locator('[data-why] a[href*="/issues/new"]').getAttribute("href"));
    assert.deepEqual([...link.searchParams.keys()], ["template", "title", "word"]);
    const word = link.searchParams.get("word");
    assert.equal(link.searchParams.get("title"), `‘${word}’에 그은 줄`);
    for (const piece of pieces) assert.ok(!decodeURIComponent(link.search.replaceAll("+", " ")).includes(piece), piece);
    await press(page, "next");
  }
  const words = await visit(t, "word/");
  await words.locator("#q").fill("진심인");
  assert.equal(new URL(await words.locator("[data-missing]").getAttribute("href")).searchParams.get("word"), "진심인");
});

test("자바스크립트를 꺼도 줄 그은 글과 숫자를 읽는다", async (t) => {
  const page = await visit(t, "", DESK, { javaScriptEnabled: false });
  assert.ok((await reds(page)) > 5);
  const words = await page.locator("body").innerText();
  for (const need of ["AI 말투만 골라", "제미나이", "출처: GenRank.com"]) assert.ok(words.includes(need), need);
});

test("새 방식의 복사를 막은 브라우저에서도 복사가 된다", async (t) => {
  const page = await visit(t, "", DESK, { permissions: ["clipboard-read", "clipboard-write"] });
  // 막힌 것처럼 꾸미고, 옛 방식이 고른 글을 엿본다.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException("막음", "NotAllowedError"));
    document.addEventListener("copy", () => (window.took = document.activeElement.value));
  });
  await press(page, "bulk");
  await press(page, "copy");
  await page.locator("[data-do=copy]", { hasText: "복사했다" }).first().waitFor();
  assert.equal(await page.evaluate(() => window.took), await text(page));
  await page.locator("#ledger [data-do=ask]").click();
  await page.locator("#ledger [data-do=ask]", { hasText: "복사했다" }).waitFor();
  assert.match(await page.evaluate(() => window.took), /^내 글을 다듬을 때/);
});

test("종이에는 줄 그은 글과 지도와 출처만 찍힌다", async (t) => {
  const page = await visit(t, "");
  await paste(page, REVIEW);
  await page.emulateMedia({ media: "print" });
  for (const shown of ["[data-mirror]", "[data-tally]", "[data-where]", "footer"]) assert.equal(await page.locator(shown).isVisible(), true, shown);
  assert.ok((await reds(page)) >= 7);
  assert.equal(await page.locator("button:visible, nav:visible, [data-body]:visible, [data-why]:visible, #ledger:visible, a[href='#main']:visible").count(), 0);
});

test("그림 그리는 코드를 받지 못하면 그렇다고 알린다", async (t) => {
  const context = await browser.newContext({ viewport: DESK });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route(/_astro\/picture\..*\.js$/, (r) => r.abort());
  await page.goto(site.origin);
  await page.waitForSelector("html[data-desk-ready]");
  await page.locator("[data-map-picture]").click();
  await page.locator("[data-say]", { hasText: "받지 못했다" }).waitFor();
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
