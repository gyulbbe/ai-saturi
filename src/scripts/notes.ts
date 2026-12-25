// 글 위의 손글씨가 옆 손글씨와 부딪치거나 종이를 벗어나면 비켜 놓는다. 들어갈 자리가 없거나 제 말 위를 벗어나면 숨긴다.
// 두 줄로 꺾인 말의 돼지꼬리는 마지막 줄 끝으로 옮긴다.

const ruler = document.createElement("canvas").getContext("2d")!;

export function spread(paper: HTMLElement) {
  paper.querySelectorAll<HTMLElement>(".pen-tail").forEach((node) => {
    const boxes = [...node.getClientRects()];
    if (boxes.length) node.style.setProperty("--tail", boxes.length > 1 ? `${(boxes.at(-1)!.right - boxes[0].left).toFixed(1)}px` : "100%");
  });
  const nodes = [...paper.querySelectorAll<HTMLElement>("[data-pen]")];
  if (!nodes.length) return;
  const size = parseFloat(getComputedStyle(paper).fontSize);
  ruler.font = `${size * 1.4}px "Nanum Pen Script"`;
  const edgeOf = paper.getBoundingClientRect();
  const notes = nodes.map((node) => {
    const [box] = node.getClientRects();
    return { node, top: box?.top ?? 0, left: box?.left ?? 0, right: box?.right ?? 0, width: ruler.measureText(node.dataset.pen!).width + 4 };
  });
  let line = -Infinity;
  let edge = -Infinity;
  for (const { node, top, left, right, width } of notes) {
    if (Math.abs(top - line) > size / 2) [line, edge] = [top, edgeOf.left - 8];
    let at = Math.max(left + size * 0.1, edge + 7);
    at = Math.min(at, edgeOf.right + 6 - width);
    // 옆 손글씨에 밀려 딴 말 위로 가면 그 말에 적은 것으로 읽힌다.
    const fits = at >= edge + 3 && at < right;
    node.style.setProperty("--slide", `${(at - left).toFixed(1)}px`);
    node.style.setProperty("--note", fits ? "block" : "none");
    if (fits) edge = at + width;
  }
}

/** 인용문처럼 고치지 않는 글에 쓴다. 글꼴이 오거나 폭이 바뀌면 다시 놓는다. */
export function settleQuotes() {
  const quotes = [...document.querySelectorAll<HTMLElement>("[data-quote]")];
  const all = () => quotes.forEach(spread);
  document.fonts.ready.then(all);
  let wait = 0;
  addEventListener("resize", () => {
    clearTimeout(wait);
    wait = window.setTimeout(all, 120);
  });
}
