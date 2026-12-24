// 뱃길 그림. 글은 한 글자도 싣지 않고 말투 지도와 숫자만 그린다. 화면에 있는 지도의 선을 그대로 옮겨 그린다.
import { WEEK, type Outset } from "../lib/sheet";

/** 떠난 자리. land 는 곁에 있던 섬, at 은 지도에서의 자리다. */
export type Voyage = Outset & { land: string; at: [number, number] };
/** 닿은 자리 */
type Port = Pick<Outset, "red" | "ri">;

const [W, H, EDGE] = [1080, 1440, 80];
const [INK, PEN, PENCIL] = ["#171614", "#cf2418", "#6f6e69"];
const SERIF = '"Noto Serif KR Variable", serif';
const SANS = '"IBM Plex Sans KR", sans-serif';
const HAND = '"Nanum Pen Script", cursive';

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
  const [y, m, d] = WEEK.split("-").map(Number);
  const sailed = start.ri > end.ri;
  const head = sailed
    ? [start.land ? `${start.land} 섬 곁을 떠나` : "내 글이 바다를 건너", `${start.ri - end.ri}리를 저어 왔다`]
    : end.ri ? [start.land ? `${start.land} 섬 곁에 뜬 글` : "내 글이 떠 있는 자리", `뭍까지 ${end.ri}리`] : ["사전에 있는", "AI 말투가 없는 글"];
  const foot = `출처: GenRank.com, ${y}년 ${m}월 ${d}일 주`;
  // 한글 글꼴은 쓰는 글자만 조각조각 내려받으므로, 그릴 글자를 먼저 부른다.
  const words = head.join("") + svg.textContent + foot + "AI 사투리 빨간 줄 곳 교료 → 0123456789";
  await Promise.all([`900 80px ${SERIF}`, `800 24px ${SERIF}`, `400 24px ${SANS}`, `600 24px ${SANS}`, `400 40px ${HAND}`].map((font) => document.fonts.load(font, words)));

  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = INK;
  // 재단 표시
  for (const [x, sx] of [[34, 1], [W - 34, -1]]) for (const [v, sy] of [[34, 1], [H - 34, -1]]) {
    ctx.fillRect(x - (sx < 0 ? 0 : 20), v, 20, 2);
    ctx.fillRect(x, v - (sy < 0 ? 0 : 20), 2, 20);
  }
  ctx.textBaseline = "alphabetic";
  ctx.font = `900 36px ${SERIF}`;
  ctx.fillText("AI 사투리", EDGE, 118);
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
  ctx.fillText(location.host + import.meta.env.BASE_URL.replace(/\/$/, ""), W - EDGE, line);
  return canvas;
}

/** 그림을 만들어 휴대폰에서는 보내기 창을 열고, 컴퓨터에서는 파일로 내려 준다. */
export async function save(start: Voyage, end: Port): Promise<string> {
  const canvas = await draw(start, end);
  const blob = await new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("빈 그림"))), "image/png"));
  const file = new File([blob], "ai-saturi.png", { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      const what = start.red > end.red ? `내 글에서 AI 말투 ${start.red - end.red}곳을 지웠다.` : `내 글에 AI 말투가 ${end.red}곳 있다.`;
      await navigator.share({ files: [file], text: `${what} ${location.origin}${import.meta.env.BASE_URL}` });
      return "그림을 보냈다. 글은 싣지 않았다.";
    } catch (error) {
      if ((error as Error).name === "AbortError") return "";
    }
  }
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "ai-saturi.png" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return "그림을 저장했다. 글은 싣지 않고 지도와 숫자만 그렸다.";
}
