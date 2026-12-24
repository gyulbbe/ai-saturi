import type { APIRoute } from "astro";
import { to } from "../lib/site";

// 로봇은 주소 맨 앞(gyulbbe.github.io/robots.txt)만 읽으므로 지금 주소에서는 효력이 없다. 제 도메인에 올리면 그때부터 읽힌다.
export const GET: APIRoute = ({ site }) => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(to("/sitemap.xml"), site).href}\n`);
