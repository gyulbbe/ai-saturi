// 다 만든 dist 를 배포했을 때와 같은 주소 꼴(/ai-saturi/…)로 잠깐 띄운다. 그림을 찍고 글자를 모으는 데 쓴다.

import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const DIST = fileURLToPath(new URL("../../dist/", import.meta.url));
export const BASE = "/ai-saturi/";
/** 크롬이 열어 주지 않는 포트(ERR_UNSAFE_PORT). 빈 포트를 아무거나 받다 보면 걸릴 때가 있다. */
const BLOCKED = new Set([1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml" };

export async function serve() {
  const answer = async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, "http://x").pathname).slice(BASE.length);
    const file = join(DIST, path.endsWith("/") || !path ? `${path}index.html` : path);
    if (!file.startsWith(DIST) || !existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "max-age=3600" }).end(await readFile(file));
  };
  for (;;) {
    const server = createServer(answer);
    await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
    const { port } = server.address();
    if (!BLOCKED.has(port)) return { origin: `http://127.0.0.1:${port}${BASE}`, close: () => server.close() };
    server.close();
  }
}
