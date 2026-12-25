// 다 만든 누리집을 진짜 브라우저로 눌러 보는 시험. dist 가 있어야 하므로 npm run site 다음에 돌린다.
//
//   npm run test:screen          쪽 갈래마다 몇 쪽씩 골라 본다 (배포할 때마다)
//   ALL=1 npm run test:screen    한 쪽도 빼지 않고 다 본다
//   SHOTS=화면 npm run test:screen   눌러 본 화면을 그림으로 남긴다

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { DIST, serve } from "../../scripts/lib/serve.mjs";
import { cases } from "../../src/lib/notices.mjs";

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
/** 줄을 하나씩 보기 시작한다. 휴대폰에서는 종이까지 내려가야 아래 막대가 나온다. */
const begin = async (page) => {
  if (!(await page.locator("[data-do=start]:visible").count())) await page.locator("[data-sheet]").evaluate((n) => n.scrollIntoView({ behavior: "instant" }));
  await press(page, "start");
};
/** 종이의 글을 모두 골라(Ctrl+A) 갈아 치운다. how 는 붙였는지 손으로 쳤는지다. 진짜 클립보드는 건드리지 않는다. */
const replace = (page, text, how) => page.locator("[data-input]").evaluate((box, [text, inputType]) => {
  box.focus();
  box.select();
  box.setRangeText(text, 0, box.value.length, "end");
  box.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
}, [text, how]);
const reds = (page) => page.locator("[data-mirror] [data-i]").count();
const text = (page) => page.locator("[data-input]").inputValue();
/** AI 답에서 고른 문장과 낱말은 화면이 뜬 뒤 한가할 때 받는다. 그림 코드도 그때 함께 받는다. */
const settled = (page) => page.waitForFunction(() => ["/elsewhere.json", "/against.json", "/picture."].every((name) => performance.getEntriesByType("resource").some((r) => r.name.includes(name) && r.responseEnd)));
/** 지금 화면에 보이는 자리인지. 접히거나 화면 밖에 있으면 아니다. */
const seen = (place) => place.evaluate((n) => { const b = n.getBoundingClientRect(); return b.width > 0 && b.top >= 0 && b.bottom <= innerHeight; });
const flat = (s) => s.replace(/\s+/g, " ").trim();
const far = async (page) => Number((await page.locator("[data-where]").textContent()).match(/사람 말까지 (\d+)리/)?.[1] ?? 0);

for (const [name, size] of [["휴대폰", PHONE], ["컴퓨터", DESK]]) {
  test(`${name}: 예문을 하나씩 고치면 배가 뭍으로 가고 마침내 닿는다`, async (t) => {
    const page = await visit(t, "", size);
    for (const id of ["cafe", "notice", "product", "mail", "claude"]) {
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await page.click(`[data-sample=${id}]`);
      let before = await far(page);
      assert.ok(before > 200, `${id}: 떠날 때 ${before}리`);
      if (size === PHONE) await begin(page);
      for (let i = 0; i < 20 && (await far(page)); i++) {
        await page.locator("[data-body] [data-do=answer], [data-body] [data-do=fix]").first().click();
        const now = await far(page);
        assert.ok(now <= before, `${id}: ${before}리에서 ${now}리로 멀어졌다`);
        before = now;
      }
      // 굵게나 글머리표 같은 서식만 남으면 줄은 있어도 거리는 0이다.
      assert.match(await page.locator("[data-where]").textContent(), /뭍에 닿(았다|아 있다)/, id);
    }
  });

  test(`${name}: 첫 화면 맨 앞에 내 문장과, AI가 같은 말을 딴 데 쓴 문장들이 줄을 맞춰 선다`, async (t) => {
    const page = await visit(t, "", size);
    const scene = page.locator("[data-scene]");
    const [, said, them] = flat(await scene.locator("h2").innerText()).match(/^카페 후기에 쓴 ‘(.+)’[을를] AI는 (.+) 썼다$/);
    const rows = scene.locator("ol > li");
    const names = them.split(", ");
    assert.ok(names.length >= 1 && names.length <= 3, them);
    assert.equal(await rows.count(), names.length + 1);
    assert.ok(await seen(rows.last()), "맞댄 문장이 굴리지 않고도 다 보여야 한다");
    for (const [i, row] of (await rows.all()).entries()) {
      assert.match(flat(await row.innerText()), i ? new RegExp(`^${names[i - 1]}`) : /^카페 후기/);
      assert.equal(flat((await row.locator("b.text-pen").allInnerTexts()).join("")).replace(/ /g, ""), said.replace(/[ …]/g, ""), "문장마다 같은 말이 붉다");
    }
    // 줄 그은 말은 어느 문장에서나 같은 자리에서 시작한다.
    const starts = await rows.evaluateAll((all) => all.map((n) => Math.round(n.querySelectorAll("b.text-pen")[0].getBoundingClientRect().right)));
    assert.equal(new Set(starts).size, 1, `같은 말의 자리 ${starts}`);
    for (const href of await rows.locator("a").evaluateAll((all) => all.map((a) => a.href))) assert.match(href, /^https:\/\/www\.genrank\.com\/ko-kr\/q\/[a-z0-9-]+$/);
    // 장면에 부른 이름 하나는 종이의 그 줄 위에도 적혀 있고, 카드도 그 줄을 펴 두었다.
    assert.equal(await page.locator(`[data-mirror] [data-pen="${names[0]} 씀"]`).count(), 1);
    assert.equal((await page.locator("[data-mirror] .bg-blot").allInnerTexts()).join("").replace(/\s/g, ""), said.replace(/[ …]/g, ""));
  });

  test(`${name}: ‘다른 말로 보기’를 누르면 딴 말로 장면을 세우고 카드도 그 줄을 편다`, async (t) => {
    const page = await visit(t, "", size);
    const title = page.locator("[data-scene] h2");
    const word = async () => flat(await title.innerText()).match(/쓴 ‘(.+?)’/)[1];
    const met = [await word()];
    for (let i = 0; i < 12; i++) {
      await page.locator("[data-scene] [data-do=other]").click();
      const next = await word();
      if (next === met[0]) break;
      assert.ok(!met.includes(next), `${next}이(가) 두 번 나왔다`);
      met.push(next);
      for (const place of ["[data-mirror] .bg-blot", "[data-body]"]) assert.ok(flat(await page.locator(place).first().textContent()).slice(0, 30).includes(next.replaceAll("…", "")), `${place}: ${next}의 것이 아니다`);
    }
    assert.ok(met.length >= 2, met.join(", "));
    assert.equal(await word(), met[0], "한 바퀴 돌면 처음 말로 온다");
  });

  test(`${name}: 장면의 말을 고치면 딴 말이 서고, 다 고치면 남은 것이 없다고 한다`, async (t) => {
    const page = await visit(t, "", size);
    const title = page.locator("[data-scene] h2");
    const first = flat(await title.innerText());
    if (size === PHONE) {
      await begin(page);
      await page.waitForTimeout(500);
      assert.ok(await seen(page.locator("[data-body] [data-do=answer], [data-body] [data-do=fix]").first()), "고치는 단추가 카드를 굴리지 않아도 보여야 한다");
    }
    await page.locator("[data-body] [data-do=answer], [data-body] [data-do=fix]").first().click();
    assert.notEqual(flat(await title.innerText()), first);
    for (let i = 0; i < 20 && (await reds(page)); i++) await page.locator("[data-body] [data-do=answer], [data-body] [data-do=fix]").first().click();
    assert.equal(flat(await title.innerText()), "이제 이 글에는 빨간 줄이 없다");
    // 짝을 못 찾은 말만 남았을 때는 그렇다고 하고, 짝이 있는 말까지 되돌리면 장면이 돌아온다.
    const back = /AI는 .+에도 썼다$/;
    for (let i = 0; i < 6 && !back.test(flat(await title.innerText())); i++) {
      await press(page, "undo");
      assert.match(flat(await title.innerText()), /AI는 .+에도 썼다$|^빨간 줄 그은 말을 AI가 딴 데 똑같이 쓴 문장은 찾지 못했다$/);
    }
    assert.match(flat(await title.innerText()), back, "되돌리면 장면도 돌아온다");
  });

  test(`${name}: 줄을 모두 그대로 두면 말이 없어졌다고 하지 않는다`, async (t) => {
    const page = await visit(t, "", size);
    const title = page.locator("[data-scene] h2");
    if (size === PHONE) await begin(page);
    const keep = page.locator("[data-body] [data-do=keep]");
    let kept = 0;
    for (; kept < 20 && (await keep.count()); kept++) await keep.first().click();
    assert.equal(flat(await title.innerText()), `빨간 줄 ${kept}곳은 그대로 두었다`);
    assert.equal(await text(page), await page.locator("[data-input]").evaluate((box) => box.defaultValue || box.value));
  });

  test(`${name}: 글을 붙이면 맨 앞의 장면이 내 글의 것으로 바뀐다`, async (t) => {
    const page = await visit(t, "", size);
    await settled(page);
    assert.match(await page.locator("[data-asked]").innerText(), /라고 부탁해 받은 글이다/);
    await paste(page, REVIEW);
    await page.waitForTimeout(800);
    const scene = page.locator("[data-scene]");
    assert.match(flat(await scene.locator("h2").innerText()), /^내 글에 쓴 ‘.+’[을를] AI는 .+에도 썼다$/);
    assert.ok(await seen(scene.locator("ol > li").nth(1)), "내 문장과 맞댄 문장이 화면 안에 있어야 한다");
    assert.match(flat(await scene.locator("ol > li").first().innerText()), /^내 글 /);
    assert.ok((await scene.locator("ol a").count()) >= 1);
    assert.equal(await page.locator("[data-asked]").innerText(), "", "내 글을 클로드가 썼다고 하면 안 된다");
    // 카페 후기에 카페를 물은 답을 대면 놀랄 것이 없다.
    assert.equal(await page.locator("[data-mirror] [data-pen*='카페'], [data-mirror] [data-pen*='커피']").count(), 0);
    assert.doesNotMatch(flat(await scene.locator("h2").innerText()), /카페에도|커피에도/);
  });

  test(`${name}: 예문을 고르면 바뀐 장면의 머리가 화면 안에 있다`, async (t) => {
    const page = await visit(t, "", size);
    for (const id of ["mail", "notice"]) {
      await page.click(`[data-sample=${id}]`);
      await page.waitForTimeout(700);
      assert.ok(await seen(page.locator("[data-scene] h2")), id);
      assert.equal(await page.locator("[data-asked]").innerText(), "", `${id}: 지어 둔 예문에 부탁 문구가 남았다`);
    }
  });

  test(`${name}: 낱말만 바꿔 쓴 문장을 몇 줄만 보이다가 모두 펼친다`, async (t) => {
    const page = await visit(t, "", size);
    const lines = page.locator("[data-wall] li");
    const all = await lines.count();
    const shown = () => lines.evaluateAll((list) => list.filter((n) => n.offsetHeight > 0).length);
    assert.equal(await shown(), size === PHONE ? 2 : 5);
    assert.ok(Number((await page.locator("h2:has(+ [data-wall])").innerText()).match(/낱말만 바꿔 (\d+)번 썼다/)[1]) >= all);
    // 줄마다 물은 말이 GenRank.com 의 그 질문으로 이어지고, 바꾼 낱말만 빼고 빨간 줄이 그어져 있다.
    assert.equal(await lines.locator("a[href*='genrank.com/ko-kr/q/']").count(), all);
    for (const line of await lines.all()) assert.ok((await line.locator("q .pen-wave").count()) >= 1 && (await line.locator("q b").count()) === 1);
    if (size === PHONE) {
      await lines.first().scrollIntoViewIfNeeded();
      await page.locator("[data-bar]").waitFor({ state: "hidden" });
    }
    await page.getByText(`${all}개 모두 보기`).click();
    assert.equal(await shown(), all);
    // 접으면 위의 줄들이 사라진다. 그래도 누른 단추는 보던 자리에 있어야 길을 잃지 않는다.
    const fold = page.locator("[data-wall] summary");
    await fold.scrollIntoViewIfNeeded();
    const place = () => fold.evaluate((n) => n.getBoundingClientRect().top);
    const was = await place();
    await fold.click();
    assert.ok(Math.abs((await place()) - was) < 3, `접으니 단추가 ${Math.round(was)}에서 ${Math.round(await place())}로 달아났다`);
    await fold.focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => [...document.querySelectorAll("[data-wall] li")].findIndex((n) => n.contains(document.activeElement))), size === PHONE ? 2 : 5, "자판으로 펼치면 새로 나온 첫 줄로 간다");
  });

  test(`${name}: 클립보드가 막히거나 비어 있어도 붙일 종이와 까닭이 눈앞에 온다`, async (t) => {
    for (const [block, said] of [[true, /읽지 못하게 막았다/], [false, /복사해 둔 글이 없다/]]) {
      const page = await visit(t, "", size);
      if (block) await page.evaluate(() => void (navigator.clipboard.readText = () => Promise.reject(new DOMException("막음", "NotAllowedError"))));
      await press(page, "paste");
      const say = page.locator("[data-say]", { hasText: said });
      await say.waitFor();
      await page.waitForTimeout(700);
      assert.ok((await seen(say)) && (await seen(page.locator("[data-title]"))), "종이와 까닭이 화면 안에 있어야 한다");
      assert.equal(await page.evaluate(() => document.activeElement.matches("[data-input]")), true, "바로 붙일 수 있게 종이에 자판이 가 있다");
    }
  });

  test(`${name}: 겹치는 말이 하나도 없어도 그렇다고 하고, 원래 글로 돌아온다`, async (t) => {
    const page = await visit(t, "", size);
    await settled(page);
    await paste(page, "배추 절이다가 넘어졌다");
    await page.locator("[data-shelf] [data-thing]").first().click();
    assert.match(flat(await page.locator("[data-title]").innerText()), /겹치는 말이 하나도 없다/);
    await page.locator("[data-title] [data-do=against]").click();
    assert.equal(await page.locator("[data-desk]").getAttribute("data-against"), "off");
    assert.equal(await text(page), "배추 절이다가 넘어졌다");
  });

  test(`${name}: 다른 질문의 답과 겹치는 말만 남겨 보고, 고친 뒤에 다시 본다`, async (t) => {
    const page = await visit(t, "", size);
    const [desk, title] = [page.locator("[data-desk]"), page.locator("[data-title]")];
    const laid = () => desk.getAttribute("data-against");
    assert.equal(await laid(), "off", "처음에는 빨간 줄부터 보인다");
    assert.match(flat(await page.locator("[data-overlap]").innerText()), /이 글 48어절 가운데 \d+어절이 모바일 게임 질문에 AI가 한 답 \d+편 어딘가에도 나온다/);
    await settled(page);
    await page.locator("[data-overlap] [data-do=against]").click();
    assert.equal(await laid(), "on");
    assert.match(flat(await title.innerText()), /모바일 게임 .*이 글 48어절 가운데 \d+어절이 모바일 게임 질문에 AI가 한 답/);
    await page.locator("[data-title] [data-do=turn]").click();
    assert.match(flat(await title.innerText()), /트로트 가수 질문에 AI가 한 답/);
    await page.locator("[data-shelf] [data-thing=sofa]").click();
    assert.match(flat(await title.innerText()), /가구 질문에 AI가 한 답/);
    const proofs = await page.locator("[data-held] blockquote").count();
    assert.ok(proofs >= 1 && proofs <= 3, `보기 문장 ${proofs}개`);
    await page.locator("[data-title] [data-do=against]").click();
    assert.equal(await laid(), "off");
    // 줄을 누르거나 내 글을 붙이면 고치는 화면으로 돌아온다.
    await page.locator("[data-overlap] [data-do=against]").click();
    assert.equal(await laid(), "on");
    await page.locator("[data-mirror] [data-i]").nth(1).click();
    assert.equal(await laid(), "off");
    if (size === PHONE) await press(page, "close");
    await paste(page, REVIEW);
    assert.equal(await laid(), "off");
    if (size === PHONE) await begin(page);
    // 고칠 말이 없는 물음은 그대로 두고 넘어간다.
    for (let i = 0; i < 20 && (await page.locator("[data-body] [data-do=keep]").count()); i++) await page.locator("[data-body] [data-do=fix], [data-body] [data-do=keep]").first().click();
    const [, before, after] = flat(await page.locator("[data-body]").innerText()).match(/겹치는 말이 (\d+)어절에서 (\d+)어절로 줄었다/) ?? [];
    assert.ok(Number(after) < Number(before), `${before}어절에서 ${after}어절`);
    await page.locator("[data-body] [data-do=against]").click();
    assert.equal(await laid(), "on");
  });

  test(`${name}: 글감이 같은 답에는 대 보지 않는다`, async (t) => {
    const page = await visit(t, "", size);
    await settled(page);
    const shelf = page.locator("[data-shelf]");
    await paste(page, `주말에 새로 나온 모바일 게임을 했습니다. ${REVIEW}`);
    assert.doesNotMatch(await shelf.innerText(), /모바일 게임/);
    assert.match(await shelf.innerText(), /트로트 가수/);
    await paste(page, `게임도 하고 가수 노래도 듣고 골프도 치고 소파에서 쉬다가 등산도 했습니다. 밴드 음악도 좋았습니다. ${REVIEW}`);
    assert.equal(await shelf.isVisible(), false, "대 볼 답이 하나도 없으면 접는다");
    assert.ok((await reds(page)) >= 7);
  });

  test(`${name}: 안 될 때마다 그때의 말이 화면 안에 뜬다`, async (t) => {
    const { week } = JSON.parse(readFileSync(new URL("../../data/stats/latest.json", import.meta.url), "utf8"));
    const todo = cases(JSON.parse(readFileSync(new URL("../../data/status.json", import.meta.url), "utf8")), week);
    // 한꺼번에 다 열면 한가할 때 하는 일이 밀려서 늦게 뜬다.
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let one = todo.shift(); one; one = todo.shift()) {
        const page = await browser.newPage({ viewport: size });
        await page.goto(`${site.origin}?try=${one.id}`);
        const place = page.locator({ "쪽 맨 위": "[data-alarm]", "단추 아래": "[data-wait]", "교정지 아래": "[data-tally]", "종이 머리": "[data-title]", "맞댄 문장 자리": "[data-words]" }[one.where]).filter({ hasText: one.said.replace(/\.$/, "") }).first();
        await place.waitFor({ timeout: 12000 });
        await page.waitForTimeout(300);
        assert.ok(await seen(place), `${one.id}: 뜨기는 했으나 화면 밖이다`);
        await page.close();
      }
    }));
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
    const [, red] = (await page.locator("[data-tally]").innerText()).match(/빨간 줄 (\d+)곳/);
    assert.equal(await page.locator("[data-say]").textContent(), `되돌렸다. 빨간 줄이 ${red}곳이다.`, "‘고쳤다’는 알림이 남아 있으면 안 된다");
    await press(page, "bulk");
    if (size === PHONE) await press(page, "close");
    await press(page, "copy");
    assert.equal(await held(page), mended);
  });

  test(`${name}: 알림이 뜬 지 한참 지나도 카드 단추는 제자리에 있다`, async (t) => {
    const page = await visit(t, "", size);
    await paste(page, Array(5).fill(REVIEW).join("\n\n"));
    await page.clock.install();
    await page.locator(size === PHONE ? "[data-bar-bulk]" : "[data-body] [data-do=bulk]").click();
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
    if (size === PHONE) await begin(page);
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
    if (size === PHONE) await begin(page);
    const card = await page.locator("[data-body]").innerText();
    assert.match(card, /사람이 썼다는 뜻은 아니다/);
    assert.doesNotMatch(card, /교료|고친 글 복사/);
    assert.equal(await page.locator("[data-do=copy]:visible:enabled").count(), 0);
  });

  test(`${name}: 짧은 글, 남의 말, 공지를 알아보고 할 말을 가린다`, async (t) => {
    const page = await visit(t, "", size);
    const finish = async () => {
      if (size === PHONE) await begin(page);
      for (let i = 0; i < 20 && (await page.locator("[data-body] [data-do=keep]").count()); i++) await page.locator("[data-body] [data-do=fix], [data-body] [data-do=keep]").first().click();
      return page.locator("[data-body]").innerText();
    };
    await paste(page, "커피가 매우 좋습니다.");
    assert.match(await page.locator("[data-where]").innerText(), /20어절이 넘어야 띄운다/);
    assert.match(await finish(), /사전에 있는 말은 다 봤다/);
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
    assert.match(await ledger.innerText(), /첫 화면의 예문 5편/);
    await paste(page, REVIEW);
    await paste(page, NOTICE);
    await paste(page, REVIEW);
    assert.equal(JSON.parse(await book()).length, 2, "같은 글은 한 번만 적는다");
    assert.doesNotMatch(await book(), /연남동|커피|연말|예약/);
    assert.match(await ledger.innerText(), /2편 가운데 2편/);
    await ledger.locator("[data-do=ask]").click();
    assert.match(await held(page), /^내 글을 다듬을 때 아래 말은 쓰지 마[\s\S]*내 글 2편[\s\S]*"다만" \(2편\)/);
    // 다시 오면 자꾸 묻어 온 말이 단추 밑에 먼저 보인다.
    const again = page.locator("[data-again]");
    assert.equal(await again.innerText(), "", "붙이는 동안에는 교정지를 밀지 않는다");
    await page.reload();
    await page.waitForSelector("html[data-desk-ready]");
    assert.match(flat(await again.innerText()), /^그동안 붙인 글 2편 가운데 2편에 ‘.+’[이가] 묻어 왔다/);
    await again.locator("[data-do=ask]").click();
    assert.match(await held(page), /^내 글을 다듬을 때/);
    await ledger.locator("[data-do=burn]").click();
    await ledger.locator("[data-do=burn]").click();
    assert.equal(await book(), "[]");
    assert.equal(await again.innerText(), "");
  });

  test(`${name}: 퀴즈를 끝까지 푼다`, async (t) => {
    const page = await visit(t, "quiz/", size);
    for (let i = 0; i < 8; i++) {
      await page.locator("[data-pick]").nth(i % 4).click();
      await page.click("[data-next]");
    }
    assert.match(await page.locator("[data-stage]").innerText(), /\d ?\/ ?8/);
    await page.click("[data-share]");
    assert.match(await held(page), /퀴즈 \d\/8/);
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
  // 문장을 통째로 바꾸는 대답이면 그 문장의 줄이 함께 사라진다.
  assert.ok((await reds(page)) < first);
  await page.keyboard.press("Control+z");
  assert.equal(await reds(page), first);
});

test("자판으로 누른 단추가 사라져도 초점은 이어지는 자리로 간다", async (t) => {
  const at = (page, what) => page.evaluate((what) => document.activeElement.matches(what), what);
  const page = await visit(t, "");
  await settled(page);
  // 대 보기를 켜고 끄면 짝이 되는 단추로 간다.
  await page.locator("[data-overlap] [data-do=against]").focus();
  await page.keyboard.press("Enter");
  assert.ok(await at(page, "[data-title] [data-do=against]"), "켜면 ‘원래대로’로 간다");
  assert.match(await page.locator("[data-say]").textContent(), /답에도 나온 \d+어절만 검게 남겼다/, "무엇이 바뀌었는지 소리로도 알린다");
  await page.keyboard.press("Enter");
  assert.ok(await at(page, "[data-overlap] [data-do=against]"), "끄면 떠났던 단추로 돌아온다");
  // 한꺼번에 고치면 단추가 사라진다. 다음에 볼 카드로 간다.
  await page.locator("[data-bulk]").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => !!document.activeElement.closest("[data-body]")), true, "남은 줄의 카드로 간다");
  // 휴대폰에서 카드를 닫으면 누른 줄로 돌아온다.
  const phone = await visit(t, "", PHONE);
  await phone.locator("[data-mirror] [data-i='1'][role=button]").first().focus();
  await phone.keyboard.press("Enter");
  await phone.locator("[data-card] [data-do=close]").focus();
  await phone.keyboard.press("Enter");
  assert.ok(await at(phone, "[data-mirror] [data-i='1']"), "닫으면 누른 줄로 돌아온다");
});

test("인터넷이 끊겨도 줄을 긋고, 글은 어디로도 보내지 않는다", async (t) => {
  const context = await browser.newContext({ viewport: DESK });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(site.origin, { waitUntil: "networkidle" });
  await settled(page);
  const sent = [];
  page.on("request", (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ""}`));
  await context.setOffline(true);
  await page.locator("[data-input]").evaluate((box, words) => {
    box.value = words;
    box.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }, REVIEW);
  assert.ok((await reds(page)) >= 7);
  await page.locator("[data-shelf] [data-thing=golf]").click();
  assert.match(await page.locator("[data-title]").innerText(), /골프장/, "대 보는 것도 그대로 된다");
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
  for (const need of ["AI가 아무 데나 쓰는 말에 빨간 줄을 긋는다", "카페 후기에 쓴 ‘", "낱말만 바꿔", "모바일 게임 질문에 AI가 한 답", "제미나이", "출처: GenRank.com"]) assert.ok(flat(words).includes(need), need);
  // 맨 윗줄은 내 문장이라 물은 질문이 없다. 새 주에는 맞댄 문장이 셋보다 적을 수 있다.
  const [rows, links] = await Promise.all(["li", "a[href*='genrank.com/ko-kr/q/']"].map((what) => page.locator(`[data-scene] ol ${what}`).count()));
  assert.ok(rows > 1 && links === rows - 1, `맞댄 문장 ${rows - 1}개에 물은 질문으로 가는 링크 ${links}개`);
  // 되풀이한 문장의 수는 주마다 달라서 따로 센다. 줄마다 링크가 있는지는 위의 ‘낱말만 바꿔 쓴 문장’ 시험이 본다.
  const doors = await page.locator("main a[href*='genrank.com/ko-kr/q/'], main a[href*='genrank.com/ko-kr/c/']").evaluateAll((list) => list.filter((a) => !a.closest("[data-wall]")).length);
  assert.ok(doors >= 12, `되풀이한 문장 말고도 숫자 옆에서 질문과 업종 쪽으로 가는 링크 ${doors}개`);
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

test("맞댄 문장, 대 본 종이, 지도를 그림으로 저장하고, 글은 어디로도 보내지 않는다", async (t) => {
  const page = await visit(t, "", DESK, { acceptDownloads: true });
  await settled(page);
  const sent = [];
  page.on("request", (r) => !r.url().startsWith("blob:") && sent.push(r.url()));
  for (const what of ["scene", "sheet", "picture"]) {
    if (what === "sheet") await page.locator("[data-overlap] [data-do=against]").click();
    const [file] = await Promise.all([page.waitForEvent("download"), press(page, what)]);
    const bytes = readFileSync(await file.path());
    assert.match(file.suggestedFilename(), /\.png$/);
    // PNG 머리에 적힌 폭과 높이. 빈 그림은 훨씬 가볍다.
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1080, 1440], what);
    assert.ok(bytes.length > 60_000, `${what}: ${bytes.length}바이트`);
  }
  assert.deepEqual(sent.filter((url) => !/\.woff2?$/.test(new URL(url).pathname)), []);
});

test("종이를 모두 골라 내 글로 갈아 치우면 예문이 아니라 내 글로 다룬다", async (t) => {
  const page = await visit(t, "");
  const book = () => page.evaluate(() => JSON.parse(localStorage.getItem("ai-saturi:ledger") ?? "[]").length);
  const chosen = page.locator("[data-sample][aria-pressed=true]");
  await paste(page, REVIEW);
  // 앞 글에서 그대로 두기로 한 말이 새 글로 넘어가면 안 된다.
  const daman = page.locator("[data-mirror] [data-i]", { hasText: "다만" });
  await daman.click();
  await page.locator("[data-body] [data-do=keep]").click();
  assert.equal(await daman.count(), 0);
  await replace(page, NOTICE, "insertFromPaste");
  assert.equal(await daman.count(), 1);
  assert.equal(await book(), 2, "붙인 글은 장부에 적는다");

  await page.click("[data-sample=cafe]");
  assert.equal(await chosen.count(), 1);
  for (const how of ["insertFromPaste", "insertText"]) {
    await page.click("[data-sample=cafe]");
    await replace(page, NOTICE, how);
    assert.equal(await chosen.count(), 0, how);
    assert.doesNotMatch(await page.locator("[data-title]").innerText(), /카페/, how);
    await page.reload();
    await page.waitForSelector("html[data-desk-ready]");
    assert.equal(await text(page), NOTICE, "새로 고쳐도 내 글이 남는다");
  }
  // 되돌리면 갈아 치우기 앞의 글로 간다.
  await page.click("[data-sample=cafe]");
  const cafe = await text(page);
  await replace(page, NOTICE, "insertFromPaste");
  await press(page, "undo");
  assert.equal(await text(page), cafe);
});

test("장부를 지운 뒤 고친 글을 복사해도 지운 기록이 되살아나지 않는다", async (t) => {
  const page = await visit(t, "");
  await paste(page, REVIEW);
  const fix = page.locator("[data-body] [data-do=fix]").first();
  for (let i = 0; i < 9 && !(await fix.isVisible()); i++) await press(page, "keep");
  await fix.click();
  for (let i = 0; i < 2; i++) await page.locator("#ledger [data-do=burn]").click();
  await press(page, "copy");
  assert.notEqual(await held(page), REVIEW);
  assert.equal(await page.evaluate(() => localStorage.getItem("ai-saturi:ledger") ?? "[]"), "[]");
});

test("대 볼 답의 낱말이 늦게 와도 쓰던 문장을 지우지 않는다", async (t) => {
  const context = await browser.newContext({ viewport: DESK });
  t.after(() => context.close());
  const page = await context.newPage();
  let release;
  const gate = new Promise((ok) => (release = ok));
  await page.route(/\/against\.json$/, async (r) => { await gate; await r.continue(); });
  await page.goto(site.origin);
  await page.waitForSelector("html[data-desk-ready]");
  await page.click("[data-sample=mail]");
  const own = page.locator("#own");
  for (let i = 0; i < 9 && !(await own.isVisible()); i++) await press(page, "keep");
  await own.fill("제가 직접 쓴 말입니다");
  release();
  await page.locator("[data-shelf] [data-thing]").first().waitFor();
  assert.equal(await own.inputValue(), "제가 직접 쓴 말입니다");
  assert.equal(await own.evaluate((box) => box === document.activeElement), true, "자판도 그 칸에 있다");
});

test("낱말이 오기 전에 누른 대 보기도 낱말이 오면 켜진다", async (t) => {
  const context = await browser.newContext({ viewport: DESK });
  t.after(() => context.close());
  const page = await context.newPage();
  let release;
  const gate = new Promise((ok) => (release = ok));
  await page.route(/\/against\.json$/, async (r) => { await gate; await r.continue(); });
  await page.goto(site.origin);
  await page.waitForSelector("html[data-desk-ready]");
  await page.locator("[data-overlap] [data-do=against]").click();
  await page.locator("[data-say]", { hasText: "고른 문장을 받는 중이다" }).waitFor();
  release();
  await page.locator("[data-title] [data-do=against]").waitFor();
  assert.match(flat(await page.locator("[data-title]").innerText()), /이 글 48어절 가운데 \d+어절이 모바일 게임 질문에 AI가 한 답/);
  assert.equal(await page.locator("[data-words]").innerText(), "");
});

test("망이 끊겨도, 긴 주소와 이모지가 있어도 그림을 만든다", async (t) => {
  const context = await browser.newContext({ viewport: DESK, acceptDownloads: true });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(site.origin, { waitUntil: "networkidle" });
  await settled(page);
  await context.setOffline(true);
  await replace(page, `${REVIEW} 뼛국물과 툇마루와 꿩만두. https://shop.example/item?track=${"a1B2c3D4".repeat(250)} ${"😀".repeat(70)}`, "insertFromPaste");
  await page.locator("[data-shelf] [data-thing=golf]").click();
  const began = Date.now();
  const [file] = await Promise.all([page.waitForEvent("download"), press(page, "sheet")]);
  assert.ok(readFileSync(await file.path()).length > 60_000);
  // 줄마다 남은 글을 통째로 재면 15초가 넘는다. 느린 기계에서도 몇 초면 된다.
  assert.ok(Date.now() - began < 6000, `${Date.now() - began}ms`);
});

test("사전에서는 끝을 달리 적어도 찾고, 없는 말만 없다고 한다", async (t) => {
  const page = await visit(t, "word/");
  const [box, none, shown] = [page.locator("input[type=search]"), page.locator("[data-none]"), page.locator("[data-word]:visible")];
  await box.focus();
  await box.fill("깻잎");
  await none.waitFor();
  for (const [want, head] of [["추천해요", "추천"], ["다양하게", "다양"], ["합리적으로", "합리적"], ["꼽힙니다", "꼽힙니다"], ["뛰어납니다", "뛰어난"], ["다만", "다만"]]) {
    await box.fill(want);
    assert.equal(await none.isVisible(), false, want);
    assert.ok((await shown.allInnerTexts()).some((line) => line.includes(head)), `${want}: ${await shown.allInnerTexts()}`);
  }
  // 한 글자나 기호로 찾아도 엉뚱한 말이 쏟아지지 않는다.
  for (const want of ["가", "("]) {
    await box.fill(want);
    assert.ok((await shown.count()) < 40, `${want}: ${await shown.count()}가지`);
  }
});

test("사전에서 찾기를 시작하면 AI마다의 입버릇은 비킨다", async (t) => {
  const page = await visit(t, "word/");
  const tics = page.locator("[data-tics]");
  assert.equal(await tics.locator("a[href*='/word/']").count(), 18);
  await page.locator("input[type=search]").fill("다만");
  assert.equal(await tics.isVisible(), false);
  await page.locator("input[type=search]").fill("");
  assert.equal(await tics.isVisible(), true);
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

test("교정기를 정말 받지 못하면 누른 자리에 알리고, 다시 받을 수 있다", async (t) => {
  const context = await browser.newContext({ viewport: PHONE });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route(/_astro\/.*\.js$/, (r) => r.abort());
  await page.goto(site.origin);
  const wait = page.locator("[data-wait]", { hasText: "교정기를 받지 못했다" });
  await wait.waitFor();
  await page.locator("[data-do=paste]:visible").first().click();
  assert.ok((await seen(wait)) && (await wait.isVisible()), "단추를 눌러도 말이 바뀌지 않는다");
  await page.unroute(/_astro\/.*\.js$/);
  await wait.locator("button").click();
  await page.waitForSelector("html[data-desk-ready]");
  assert.equal(await page.locator("[data-wait]").innerText(), "");
});

test("교정기가 늦게 오면 느리다고 했다가, 오면 그 말을 지운다", async (t) => {
  const context = await browser.newContext({ viewport: PHONE });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route(/_astro\/.*\.js$/, async (r) => { await new Promise((ok) => setTimeout(ok, 4500)); await r.continue(); });
  await page.goto(site.origin, { waitUntil: "commit" });
  const wait = page.locator("[data-wait]");
  await wait.filter({ hasText: "연결이 느리다" }).waitFor();
  assert.ok(await seen(wait));
  await page.waitForSelector("html[data-desk-ready]", { timeout: 20000 });
  assert.equal(await wait.innerText(), "");
});

test("대 볼 답의 낱말을 못 받아도 고칠 수 있고, 다시 받으면 대 본다", async (t) => {
  const context = await browser.newContext({ viewport: DESK });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route(/\/against\.json$/, (r) => r.abort());
  await page.goto(site.origin);
  const words = page.locator("[data-words]");
  await words.filter({ hasText: "받지 못했다" }).waitFor();
  const first = await reds(page);
  await page.locator("[data-mirror] [data-i]").first().click();
  await page.locator("[data-body] [data-do=answer], [data-body] [data-do=fix]").first().click();
  assert.ok((await reds(page)) < first);
  // 짝을 지을 문장이 없으니 새로 붙인 글에는 고칠 말만 적는다.
  await replace(page, NOTICE, "insertFromPaste");
  assert.equal(await page.locator("[data-mirror] [data-pen$='에도 씀']").count(), 0);
  assert.ok((await page.locator("[data-mirror] [data-pen]").count()) >= 3);
  assert.doesNotMatch(await page.locator("[data-title]").innerText(), /AI는/);
  await page.unroute(/\/against\.json$/);
  await words.locator("button").click();
  await page.locator("[data-shelf] [data-thing=rock]").click();
  assert.match(await page.locator("[data-title]").innerText(), /록 밴드/);
  assert.equal(await words.innerText(), "");
});

test("쪽을 열 때 받는 글꼴이 첫 화면은 240KB, 낱말 쪽은 130KB를 넘지 않는다", () => {
  for (const [path, most] of [["", 240], ["word/daman/", 130]]) {
    const files = [...readFileSync(join(DIST, path, "index.html"), "utf8").matchAll(/<link rel="preload" as="font"[^>]* href="\/ai-saturi\/([^"]+)"/g)].map((m) => m[1]);
    const kb = files.reduce((sum, file) => sum + statSync(join(DIST, file)).size, 0) / 1024;
    assert.ok(files.length > 5 && kb < most, `/${path} 글꼴 ${files.length}개 ${Math.round(kb)}KB`);
  }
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
      for (const width of [320, 375, 768, 1024, 1280]) {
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

test("창이 좁아도 맞댄 문장의 붉은 말은 잘리지 않는다", async (t) => {
  for (const width of [1024, 1100, 1180, 1232]) {
    const page = await visit(t, "", { width, height: 800 });
    await settled(page);
    for (const id of ["cafe", "notice", "product", "mail", "claude"]) {
      await page.click(`[data-sample=${id}]`);
      const [title, other] = [page.locator("[data-scene] h2"), page.locator("[data-scene] [data-do=other]")];
      const first = await title.textContent();
      for (let i = 0; i < 12; i++) {
        const cut = await page.locator("[data-scene] li").evaluateAll((rows) => rows.filter((row) => {
          const said = row.querySelector("b.text-pen");
          return said.getBoundingClientRect().right > said.parentElement.getBoundingClientRect().right + 1;
        }).map((row) => row.textContent));
        assert.deepEqual(cut, [], `${width}px ${id}: ${await title.textContent()}`);
        if (!(await other.count())) break;
        await other.click();
        if ((await title.textContent()) === first) break;
      }
    }
  }
});

test("끝인사가 달린 글을 붙여도 장면의 제목이 토씨로 시작하거나 거듭 나오거나 잘리지 않는다", async (t) => {
  const texts = [
    "처음 오는 분도 편하게 따라올 수 있도록 한 분 한 분의 몸 상태에 맞춰 동작을 안내합니다. 편한 옷차림으로 가볍게 들러 주세요.\n\n요가원 이름, 위치, 수업 종류(하타, 빈야사, 임산부 요가 등)를 알려주시면 더 구체적으로 다듬어 드릴게요.",
    "반찬가게를 열었습니다. 건조한 날에도 입에 잘 맞을 수 있습니다. 원하는 반찬(국, 조림, 전 등)을 알려주시면 더 구체적으로 안내해 드릴게요. 궁금하신 점이 있으면 언제든지 문의해 주세요.",
  ];
  for (const size of [PHONE, { width: 1024, height: 800 }]) {
    const page = await visit(t, "", size);
    await settled(page);
    for (const one of texts) {
      await paste(page, one);
      const [title, other] = [page.locator("[data-scene] h2"), page.locator("[data-scene] [data-do=other]")];
      const met = [];
      for (let i = 0; i < 20; i++) {
        const word = flat(await title.innerText()).match(/쓴 ‘(.+?)’/)[1];
        if (word === met[0]) break;
        assert.ok(!met.includes(word), `‘${word}’이(가) 두 번 나왔다: ${met.join(", ")}`);
        assert.doesNotMatch(word, /^(?:을|를|이|가|은|는|과|와|로|으로) | 수$/, word);
        met.push(word);
        const cut = await page.locator("[data-scene] li b.text-pen").evaluateAll((all) => all.filter((b) => b.getBoundingClientRect().right > b.parentElement.getBoundingClientRect().right + 1).map((b) => b.textContent));
        assert.deepEqual(cut, [], `${size.width}px`);
        if (!(await other.count())) break;
        await other.click();
      }
      assert.ok(met.length >= 2, met.join(", "));
    }
  }
});

test("되돌리면 골라 둔 장면까지 돌아온다", async (t) => {
  const page = await visit(t, "");
  await settled(page);
  const title = page.locator("[data-scene] h2");
  await page.locator("[data-scene] [data-do=other]").click();
  const chosen = await title.textContent();
  await paste(page, REVIEW);
  assert.notEqual(await title.textContent(), chosen);
  await press(page, "undo");
  assert.equal(await title.textContent(), chosen);
});

test("작은 노트북에서도 지도 설명과 맞댄 문장이 좁은 기둥으로 눌리지 않는다", async (t) => {
  for (const width of [768, 1024, 1216, 1280]) {
    const page = await visit(t, "", { width, height: 768 });
    const box = await page.locator("[data-where]").evaluate((n) => n.parentElement.getBoundingClientRect().width);
    assert.ok(box >= 240, `폭 ${width}에서 지도 설명이 ${Math.round(box)}px`);
    // 맞댄 문장마다 줄 그은 말이 잘리지 않고 다 보인다.
    const cut = await page.locator("[data-scene] li b.text-pen").evaluateAll((all) => all.filter((b) => b.getBoundingClientRect().right > b.parentElement.getBoundingClientRect().right + 1).length);
    assert.equal(cut, 0, `폭 ${width}`);
  }
});

test("가장 좁은 휴대폰에서도 아래 막대의 단추가 잘리지 않는다", async (t) => {
  const page = await visit(t, "", { width: 320, height: 568 });
  await page.locator("[data-sheet]").scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollBy(0, 300));
  const buttons = page.locator("[data-bar] button:visible");
  await buttons.nth(1).waitFor();
  // 막대는 화면에 붙어 있어서 넘쳐도 쪽이 넓어지지 않는다. 단추의 오른쪽 끝을 바로 잰다.
  for (const right of await buttons.evaluateAll((all) => all.map((n) => n.getBoundingClientRect().right))) assert.ok(right <= 310, `단추의 오른쪽 끝이 ${right}px이다`);
});

test("화면을 그림으로 남긴다", { skip: !process.env.SHOTS }, async (t) => {
  mkdirSync(process.env.SHOTS, { recursive: true });
  for (const [name, size] of [["phone", PHONE], ["desk", DESK]]) {
    for (const path of ["", "news/", "map/", "word/", "word/daman/", "innocent/", "quiz/", "prompt/", "method/"]) {
      const page = await visit(t, path, size, { reducedMotion: "reduce" });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(process.env.SHOTS, `${name}-${path.replaceAll("/", "-") || "home-"}all.png`), fullPage: true });
      if (path) continue;
      if (size === PHONE) await begin(page);
      await page.screenshot({ path: join(process.env.SHOTS, `${name}-home-card.png`) });
    }
  }
});
