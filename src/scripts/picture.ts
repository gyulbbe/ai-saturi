// 그림 세 가지. 뱃길 그림에는 글을 한 글자도 싣지 않고 말투 지도와 숫자만 그린다. 장면 그림에는 글에서 딴 한 토막만 싣고,
// 대 본 종이에는 화면에 보이는 대로 글을 싣는다.
// 모두 이 기기 안에서 그린다.
import { josa } from "../../engine/index.mjs";
import type { Held } from "../lib/against";
import { claim, type Row, type Stage } from "../lib/elsewhere";
import { day, landAt, WEEK, type Mark, type Outset } from "../lib/sheet";

/** 떠난 자리. land 는 곁에 있던 섬, at 은 지도에서의 자리다. */
export type Voyage = Outset & { land: string; at: [number, number] };
/** 닿은 자리 */
type Port = Pick<Outset, "red" | "ri">;

const [W, H, EDGE] = [1080, 1440, 80];
const [INK, PEN, PENCIL, FAINT, HAIR] = ["#171614", "#cf2418", "#6f6e69", "#8c8b85", "#d8d7d1"];
const SERIF = '"Noto Serif KR Variable", serif';
const SANS = '"IBM Plex Sans KR", sans-serif';
const HAND = '"Nanum Pen Script", cursive';
const HERE = import.meta.env.BASE_URL.replace(/\/$/, "");

/**
 * 재단 표시와 이름만 있는 빈 종이. 한글 글꼴은 쓰는 글자만 조각조각 내려받으므로, 그릴 글자를 먼저 부른다. text 는 붙인 글이다.
 * 망이 끊겨 못 받은 조각이 있으면 그 글자만 기기에 있는 글꼴로 그린다.
 */
async function blank(words: string, text = ""): Promise<[HTMLCanvasElement, CanvasRenderingContext2D]> {
  const all = `${words}AI 사투리 빨간 줄 곳 교료 → 0123456789`;
  await Promise.allSettled([`900 80px ${SERIF}`, `800 24px ${SERIF}`, `400 24px ${SANS}`, `600 24px ${SANS}`, `400 40px ${HAND}`].map((font) => document.fonts.load(font, all)).concat(document.fonts.load(`450 40px ${SERIF}`, all + text)));
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = INK;
  for (const [x, sx] of [[34, 1], [W - 34, -1]]) for (const [v, sy] of [[34, 1], [H - 34, -1]]) {
    ctx.fillRect(x - (sx < 0 ? 0 : 20), v, 20, 2);
    ctx.fillRect(x, v - (sy < 0 ? 0 : 20), 2, 20);
  }
  ctx.textBaseline = "alphabetic";
  ctx.font = `900 36px ${SERIF}`;
  ctx.fillText("AI 사투리", EDGE, 118);
  return [canvas, ctx];
}
/** 색이 다른 말을 한 줄로 이어 쓴다. */
function write(ctx: CanvasRenderingContext2D, pieces: [text: string, color: string][], x: number, y: number) {
  for (const [text, color] of pieces) {
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    x += ctx.measureText(text).width;
  }
}

/** 지도의 선과 글자를 캔버스로 옮긴다. 그림 파일로 만들면 글꼴이 빠지기 때문에 하나씩 옮긴다. */
function trace(ctx: CanvasRenderingContext2D, svg: SVGSVGElement, left: number, top: number, width: number): number {
  const box = svg.viewBox.baseVal;
  const scale = width / box.width;
  const seat = new DOMMatrix([scale, 0, 0, scale, left - box.x * scale, top - box.y * scale]);
  const back = svg.getScreenCTM()!.inverse();
  const sea = svg.querySelector("clipPath rect")!;
  const size = (name: string) => Number(sea.getAttribute(name));
  for (const node of svg.querySelectorAll<SVGGraphicsElement>("path,rect,text")) {
    if (node.closest("defs")) continue;
    const style = getComputedStyle(node);
    ctx.save();
    if (node.closest("[clip-path]")) {
      ctx.setTransform(seat);
      ctx.beginPath();
      ctx.rect(size("x"), size("y"), size("width"), size("height"));
      ctx.clip();
    }
    ctx.setTransform(seat.multiply(DOMMatrix.fromMatrix(back.multiply(node.getScreenCTM()!))));
    ctx.globalAlpha = Number(style.opacity);
    ctx.fillStyle = style.fill;
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = parseFloat(style.strokeWidth);
    ctx.lineJoin = "round";
    ctx.lineCap = style.strokeLinecap as CanvasLineCap;
    ctx.setLineDash(style.strokeDasharray === "none" ? [] : style.strokeDasharray.split(/[, ]+/).map(parseFloat));
    const at = (name: string) => Number(node.getAttribute(name) ?? 0);
    if (node.tagName === "text") {
      ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      ctx.textAlign = style.textAnchor === "middle" ? "center" : (style.textAnchor as CanvasTextAlign);
      if (style.stroke !== "none") ctx.strokeText(node.textContent!, at("x"), at("y"));
      ctx.fillText(node.textContent!, at("x"), at("y"));
    } else {
      const shape = node.tagName === "rect" ? new Path2D() : new Path2D(node.getAttribute("d") ?? "");
      if (node.tagName === "rect") shape.rect(at("x"), at("y"), at("width"), at("height"));
      if (style.fill !== "none") ctx.fill(shape);
      if (style.stroke !== "none") ctx.stroke(shape);
    }
    ctx.restore();
  }
  return top + box.height * scale;
}

async function draw(start: Voyage, end: Port): Promise<HTMLCanvasElement> {
  const svg = document.querySelector<SVGGElement>("[data-boat]")!.closest("svg")!;
  const sailed = start.ri > end.ri;
  const head = sailed
    ? [start.land ? `${start.land} 섬 곁을 떠나` : "내 글이 바다를 건너", `${start.ri - end.ri}리를 저어 왔다`]
    : end.ri ? [start.land ? `${start.land} 섬 곁에 뜬 글` : "내 글이 떠 있는 자리", `사람 말까지 ${end.ri}리`] : ["사전에 있는", "AI 말투가 없는 글"];
  const foot = `출처: GenRank.com, ${day(WEEK)} 주`;
  const [canvas, ctx] = await blank(head.join("") + svg.textContent + foot);
  // 도장이 찍힐 자리만큼 비우고, 이름이 긴 섬은 글자를 줄인다.
  const stamped = start.red > 0 && !end.red;
  head.forEach((line, i) => {
    ctx.font = `900 82px ${SERIF}`;
    const room = W - EDGE * 2 - (stamped ? 185 : 0);
    ctx.font = `900 ${Math.floor(82 * Math.min(1, room / ctx.measureText(line).width))}px ${SERIF}`;
    ctx.fillText(line, EDGE - 4, 232 + i * 106);
  });

  if (stamped) {
    // 교정을 마쳤다는 도장
    ctx.save();
    ctx.translate(W - EDGE - 80, 160);
    ctx.rotate(-0.16);
    ctx.strokeStyle = ctx.fillStyle = PEN;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = `900 58px ${SERIF}`;
    ctx.textAlign = "center";
    ctx.fillText("교료", 0, 21);
    ctx.restore();
  }

  const boat = document.querySelector<SVGGElement>("[data-boat]")!;
  boat.style.transition = "none";
  const bottom = trace(ctx, svg, EDGE, 384, W - EDGE * 2);
  boat.style.transition = "";

  ctx.fillStyle = INK;
  ctx.font = `600 40px ${SANS}`;
  const moved = start.red > end.red;
  const pieces: [string, string][] = [["빨간 줄 ", INK], ...(moved ? [[`${start.red}곳`, INK], [" → ", INK]] as [string, string][] : []), [`${end.red}곳`, PEN]];
  let x = EDGE;
  const line = bottom + 66;
  pieces.forEach(([text, color], i) => {
    ctx.fillStyle = color;
    ctx.fillText(text, x, line);
    const wide = ctx.measureText(text).width;
    if (moved && i === 1) {
      ctx.fillStyle = PEN;
      ctx.fillRect(x - 4, line - 16, wide + 8, 4);
    }
    x += wide;
  });
  ctx.fillStyle = PENCIL;
  ctx.font = `400 27px ${SANS}`;
  ctx.fillText(foot, EDGE, line + 46);
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.fillText(location.host + HERE, W - EDGE, line);
  return canvas;
}

/** 대 본 종이에 그릴 것 */
export type Sheet = { title: [string, string]; held: Held; text: string; marks: Mark[] };
type Piece = { from: number; to: number; x: number };
type Row = { gap: boolean; pieces: Piece[] };
const letters = "Segmenter" in Intl ? new Intl.Segmenter("ko", { granularity: "grapheme" }) : null;
/** 글을 잘라도 되는 자리. 이모지 하나를 반으로 자르지 않는다. */
const stops = (said: string) => (letters ? [...letters.segment(said)].map((s) => s.index + s.segment.length) : [...said].map((_, i, all) => all.slice(0, i + 1).join("").length));
/** 글을 어절 단위로 most 줄 남짓까지 앉힌다. 빈 줄은 반 줄만 띄운다. */
function seat(ctx: CanvasRenderingContext2D, text: string, room: number, most: number): Row[] {
  const rows: Row[] = [{ gap: false, pieces: [] }];
  let x = 0;
  const turn = (gap = false) => {
    rows.push({ gap, pieces: [] });
    x = 0;
  };
  for (const { 0: said, index } of text.matchAll(/\n\s*|[^\S\n]+|\S+/g)) {
    if (rows.length > most) break;
    if (said[0] === "\n") turn(said.indexOf("\n", 1) > 0);
    else if (!said.trim()) x += x && ctx.measureText(said).width;
    else for (let from = index; from < index + said.length && rows.length <= most;) {
      // 가장 작은 글자로도 한 줄에 200자가 들지 않는다. 그 뒤까지 재면 긴 주소에서 화면이 멈춘다.
      let to = Math.min(index + said.length, from + 200);
      const wide = () => ctx.measureText(text.slice(from, to)).width;
      if (x && x + wide() > room) turn();
      if (x + wide() > room) {
        // 인터넷 주소처럼 한 줄보다 긴 말은 들어가는 데까지 잘라 앉힌다.
        const ends = stops(text.slice(from, to));
        let [fit, over] = [0, ends.length];
        while (over - fit > 1) {
          const mid = (fit + over) >> 1;
          to = from + ends[mid];
          if (x + wide() > room) over = mid;
          else fit = mid;
        }
        to = from + ends[fit];
      }
      rows.at(-1)!.pieces.push({ from, to, x });
      x += wide();
      from = to;
    }
  }
  return rows;
}
/** 물결 줄과 곧은 줄. size 는 글자 크기다. */
function rule(ctx: CanvasRenderingContext2D, wavy: boolean, x: number, end: number, y: number, size: number) {
  ctx.strokeStyle = PEN;
  ctx.lineCap = "round";
  ctx.lineWidth = size * (wavy ? 0.055 : 0.075);
  ctx.beginPath();
  if (wavy) {
    const step = size * 0.3;
    ctx.moveTo(x, y + size * 0.27);
    for (let i = 0; x < end; i++, x += step) ctx.quadraticCurveTo(x + step / 2, y + size * (i % 2 ? 0.4 : 0.14), Math.min(end, x + step), y + size * 0.27);
  } else {
    ctx.moveTo(x - size * 0.06, y - size * 0.3);
    ctx.bezierCurveTo(x + (end - x) * 0.3, y - size * 0.38, x + (end - x) * 0.6, y - size * 0.28, end + size * 0.06, y - size * 0.38);
  }
  ctx.stroke();
}
/** 글이 앉을 자리의 위와 아래 */
const [TOP, BOTTOM] = [540, 1282];
/** 대 본 종이를 화면에 보이는 대로 그린다. 글이 길면 글자를 줄이고, 그래도 넘치면 앞부분만 싣는다. */
async function drawSheet({ title: [first, kind], held: { thing, words, same, gone }, text, marks }: Sheet): Promise<HTMLCanvasElement> {
  const foot = `출처: GenRank.com ‘${thing.name}’ 업종의 질문 ${thing.questions.length}개, ${day(thing.week)} 주`;
  const [canvas, ctx] = await blank(first + kind + thing.name + foot + "어절 가운데 질문에 AI가 한 답 편 어딘가에도 나온다. 글은 앞부분만 실었다. ‘’", text);
  ctx.font = `900 92px ${SERIF}`;
  ctx.fillText(`${first} ${kind}`, EDGE - 3, 340);
  rule(ctx, false, EDGE, EDGE + ctx.measureText(first).width, 340, 92);
  ctx.save();
  ctx.translate(EDGE + 6, 252);
  ctx.rotate(-0.035);
  ctx.fillStyle = PEN;
  ctx.font = `400 116px ${HAND}`;
  ctx.fillText(thing.name, 0, 0);
  ctx.restore();
  ctx.font = `600 38px ${SANS}`;
  write(ctx, [[`${words}어절 가운데 `, INK], [`${same}어절`, PEN], ["이", INK]], EDGE, 416);
  write(ctx, [[`${thing.name} 질문에 AI가 한 답 ${thing.answers}편 어딘가에도 나온다.`, INK]], EDGE, 470);

  let rows: Row[] = [];
  let [size, line] = [0, 0];
  const tall = () => rows.reduce((sum, row) => sum + line * (row.gap ? 1.5 : 1), 0);
  for (size of [42, 37, 33, 29, 26]) {
    ctx.font = `450 ${size}px ${SERIF}`;
    line = Math.round(size * 1.95);
    rows = seat(ctx, text.trimEnd(), W - EDGE * 2, Math.ceil((BOTTOM - TOP) / line));
    if (tall() <= BOTTOM - TOP) break;
  }
  const whole = rows.length;
  while (tall() > BOTTOM - TOP) rows.pop();

  const cuts = marks.filter((m) => m.red).flatMap((m) => m.parts.map(([from, to]) => ({ from, to, wavy: m.how === "ask" })));
  let y = TOP - line * 0.35;
  for (const { gap, pieces } of rows) {
    y += line * (gap ? 1.5 : 1);
    for (const { from, to, x } of pieces) {
      ctx.fillStyle = gone.some(([a, b]) => a <= from && from < b) ? FAINT : INK;
      ctx.fillText(text.slice(from, to), EDGE + x, y);
    }
    for (const { from, to, wavy } of cuts) {
      const under = pieces.filter((p) => p.from < to && from < p.to);
      if (!under.length) continue;
      const [a, b] = [under[0], under.at(-1)!];
      const at = (p: Piece, spot: number) => EDGE + p.x + ctx.measureText(text.slice(p.from, Math.min(p.to, Math.max(p.from, spot)))).width;
      rule(ctx, wavy, at(a, from), at(b, to), y, size);
    }
  }
  ctx.font = `400 27px ${SANS}`;
  ctx.fillStyle = PENCIL;
  if (rows.length < whole) ctx.fillText("글은 앞부분만 실었다.", EDGE, H - 124);
  ctx.fillText(foot, EDGE, H - 80);
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.fillText(location.host + HERE, W - EDGE, H - 124);
  return canvas;
}

/** 따옴표로 열어 둔 글을 닫는다. room 보다 길면 줄여서 닫는다. */
function within(ctx: CanvasRenderingContext2D, said: string, room: number): string {
  if (ctx.measureText(`${said}’`).width <= room) return `${said}’`;
  while (ctx.measureText(`${said}…’`).width > room) said = said.slice(0, -1);
  return `${said.trimEnd()}…’`;
}
/** 장면 그림에서 한 줄에 앉힐 한글 글자 수. 양 끝에 줄임표가 붙을 자리는 빼 두었다. */
export const SCENE = 17.2;
/** 첫 화면 맨 앞의 장면을 그린다. rows 는 내 문장과 AI 의 문장들을 같은 말끼리 맞춘 줄이고, by 는 내 글을 누가 썼는지다. */
async function drawScene(mine: string, stage: Stage, rows: Row[], by: string): Promise<HTMLCanvasElement> {
  const foot = `AI 문장 출처: GenRank.com, ${day(WEEK)} 주`;
  const [canvas, ctx] = await blank(`${claim(stage, mine)}. …${by}${foot}${stage.them.map(({ land, question }) => landAt(land) + question).join("")}`, rows.map(({ before, said, after }) => before + said + after).join(""));
  const WIDE = W - EDGE * 2;
  type Bit = [text: string, color: string, font: string];
  const pour = (bits: Bit[], from: number, y: number) => bits.reduce((x, [text, color, font]) => {
    [ctx.font, ctx.fillStyle] = [font, color];
    ctx.fillText(text, x, y);
    return x + ctx.measureText(text).width;
  }, from);
  const wide = (bits: Bit[]) => bits.reduce((sum, [text, , font]) => {
    ctx.font = font;
    return sum + ctx.measureText(text).width;
  }, 0);
  // 제목. 똑같이 든 말은 빨간 글씨로, 물건 이름은 손글씨로 적는다. 똑같이 든 말이 두 줄로 갈리지 않는 크기를 고른다.
  const big = [72, 66, 60].find((size) => wide([[`${mine}에 쓴 ‘${stage.same}’${josa(stage.same, "를")}`, INK, `900 ${size}px ${SERIF}`]]) <= WIDE) ?? 66;
  const [serif, pen] = [`900 ${big}px ${SERIF}`, `400 ${big * 1.55}px ${HAND}`];
  const quoted = `‘${stage.same}’`.split(" ").map((word): Bit[] => [[word, PEN, serif]]);
  quoted.at(-1)!.push([josa(stage.same, "를"), INK, serif]);
  const names = stage.them.map(({ name }, i): Bit[] => [[`${name}에도`, PEN, pen], [i < stage.them.length - 1 ? "," : "", INK, serif]]);
  let [x, y] = [EDGE - 3, 246];
  for (const bits of [...`${mine}에 쓴`.split(" ").map((word): Bit[] => [[word, INK, serif]]), ...quoted, [["AI는", INK, serif]] as Bit[], ...names, [["썼다.", INK, serif]] as Bit[]]) {
    if (x > EDGE && x + wide(bits) > EDGE + WIDE) [x, y] = [EDGE - 3, y + big * 1.6];
    x = pour(bits, x, y) + big * 0.29;
  }

  // 줄마다 이름과 출처를 위에, 문장을 밑에 적는다. 같은 말의 머리가 모든 줄에서 같은 자리에 온다.
  const size = Math.floor(WIDE / (SCENE + 2));
  const [faint, bold] = [`450 ${size}px ${SERIF}`, `800 ${size}px ${SERIF}`];
  const front = ({ before, cut }: Row): Bit => [`${cut[0] ? "…" : ""}${before}`, INK, faint];
  const lead = EDGE + Math.max(...rows.map((row) => wide([front(row)])));
  const foothold = H - 190;
  const STEP = Math.min(164, (foothold - y - 50) / rows.length);
  y += Math.max(50, (foothold - y - rows.length * STEP) / 2);
  for (const row of rows) {
    const { name, pair, said, after, cut } = row;
    ctx.fillStyle = HAIR;
    ctx.fillRect(EDGE, y, WIDE, 2);
    const from = pour([pair ? [`${name}에도`, PEN, `400 60px ${HAND}`] : [name, INK, `600 32px ${SANS}`]], EDGE, y + STEP * 0.38) + 30;
    [ctx.font, ctx.fillStyle, ctx.textAlign] = [`400 26px ${SANS}`, PENCIL, "right"];
    ctx.fillText(pair ? within(ctx, `${landAt(pair.land)}, ‘${pair.question}`, EDGE + WIDE - from) : by, EDGE + WIDE, y + STEP * 0.355);
    ctx.textAlign = "left";
    pour([front(row), [said, PEN, bold], [after + (cut[1] ? "…" : ""), INK, faint]], lead - wide([front(row)]), y + STEP * 0.78);
    y += STEP;
  }
  ctx.fillStyle = HAIR;
  ctx.fillRect(EDGE, y, WIDE, 2);
  ctx.font = `400 27px ${SANS}`;
  ctx.fillStyle = PENCIL;
  ctx.fillText(foot, EDGE, H - 80);
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.fillText(location.host + HERE, W - EDGE, H - 118);
  return canvas;
}

const HOME = () => `${location.origin}${import.meta.env.BASE_URL}`;
/** 뱃길 그림을 만들어 준다. */
export const save = async (start: Voyage, end: Port) =>
  hand(await draw(start, end), `${start.red > end.red ? `내 글에서 AI 말투 ${start.red - end.red}곳을 지웠다.` : `내 글에 AI 말투가 ${end.red}곳 있다.`} ${HOME()}`, "글은 싣지 않고 지도와 숫자만 그렸다.");
/** 장면을 그림으로 만들어 준다. */
export const saveScene = async (mine: string, stage: Stage, rows: Row[], by = "") =>
  hand(await drawScene(mine, stage, rows, by), `${claim(stage, mine)}. ${HOME()}`, "글에서는 그림에 보이는 한 토막만 담겼다.");
/** 대 본 종이를 그림으로 만들어 준다. */
export const saveSheet = async (sheet: Sheet) => {
  const { thing, words, same } = sheet.held;
  return hand(await drawSheet(sheet), `${sheet.title.join(" ")} ${words}어절 가운데 ${same}어절이 ${thing.name} 질문에 AI가 한 답에도 나온다. ${HOME()}`, "종이에 적힌 글이 함께 담겼다.");
};

/** 휴대폰에서는 보내기 창을 열고, 컴퓨터에서는 파일로 내려 준다. note 는 그림에 무엇이 담겼는지다. */
async function hand(canvas: HTMLCanvasElement, words: string, note: string): Promise<string> {
  const blob = await new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("빈 그림"))), "image/png"));
  const file = new File([blob], "ai-saturi.png", { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: words });
      return `그림을 보냈다. ${note}`;
    } catch (error) {
      if ((error as Error).name === "AbortError") return "";
    }
  }
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "ai-saturi.png" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return `그림을 저장했다. ${note}`;
}
