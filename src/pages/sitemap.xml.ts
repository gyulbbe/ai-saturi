import type { APIRoute } from "astro";
import { cards, drawn, fields, lands, latest, to } from "../lib/site";

export const GET: APIRoute = ({ site }) => {
  const paths = ["/", "/map/", "/news/", "/word/", "/quiz/", "/saram/", "/field/", "/method/", "/q/", "/innocent/", "/prompt/", ...lands.map((l) => `/ai/${l.id}/`), ...drawn.map((w) => `/word/${w.id}/`), ...fields.map((f) => `/field/${f.key}/`), ...cards.map((c) => `/q/${c.slug}/`)];
  const urls = paths.map((p) => `<url><loc>${new URL(to(p), site).href}</loc><lastmod>${latest.week}</lastmod></url>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, { headers: { "Content-Type": "application/xml" } });
};
