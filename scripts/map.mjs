// 말투 지도. 표제어 빈도로 말투 거리를 재고, 여섯 섬을 바다에 놓는다.
//   1) 거리: 표제어 빈도를 견준다(lib/drift.mjs).
//   2) 가로: 뭍까지의 거리를 잰 그대로 옮긴다. 왼쪽으로 갈수록 사람 말에서 멀다.
//   3) 세로: 섬끼리의 거리에 가장 가깝게 놓되 서로 겹치지 않게 벌린다.
//   4) 물결선: 뭍과 섬에서 떨어진 거리의 등고선.
//
//   npm run map

import { contours } from "d3-contour";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { distance } from "./lib/drift.mjs";
import { LANDS } from "./lib/models.mjs";

const OUT = join(dirname(dirname(fileURLToPath(import.meta.url))), "data", "stats");
const profile = JSON.parse(await readFile(join(OUT, "profile.json"), "utf8"));
const W = 680;
const H = 640;
/** 해안선의 가운데 */
const COAST = 520;
/** 가장 먼 섬의 가운데가 놓일 자리와, 섬 가운데가 놓일 위아래 끝. 아래쪽에는 눈금 글자가 들어간다. */
const LEFT = 88;
const [TOP, BOTTOM] = [70, H - 100];
const RADIUS = 47;

// ── 거리 ────────────────────────────────────────────────────────────
const lands = LANDS.map((l) => l.id);
const all = [...lands, "saram"];
const D = Object.fromEntries(all.map((a) => [a, Object.fromEntries(all.map((b) => [b, a === b ? 0 : distance(profile.rates[a], profile.rates[b])]))]));

// ── 자리 ────────────────────────────────────────────────────────────
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 17);
const pairs = lands.flatMap((a, i) => lands.slice(0, i).map((b) => [a, b]));

/** 말투 거리 1(100리)이 지도에서 몇 칸인지 */
const unit = (COAST - LEFT) / Math.max(...lands.map((l) => D[l].saram));
const x = Object.fromEntries(lands.map((l) => [l, COAST - D[l].saram * unit]));

/** 가로가 정해진 채로 세로만 움직여 섬끼리의 거리에 맞춘다. */
function settle(seed) {
  const rnd = random(seed);
  const y = Object.fromEntries(lands.map((l) => [l, (rnd() * 4 - 2) * unit]));
  for (let step = 0; step < 4000; step++) for (const [a, b] of pairs) {
    const [dx, dy] = [x[a] - x[b], y[a] - y[b]];
    const d = Math.hypot(dx, dy) || 1e-6;
    const pull = ((d - D[a][b] * unit) / d) * dy * 0.06 * (1 - step / 4200);
    y[a] -= pull;
    y[b] += pull;
  }
  return { y, off: pairs.reduce((s, [a, b]) => s + (Math.hypot(x[a] - x[b], y[a] - y[b]) - D[a][b] * unit) ** 2, 0) };
}
let best;
for (let seed = 1; seed <= 60; seed++) { const r = settle(seed); if (!best || r.off < best.off - 1e-6) best = r; }
const { y } = best;
// 주가 바뀌어도 지도가 뒤집히지 않게 챗GPT 섬을 늘 위쪽에 둔다.
const middle = lands.reduce((s, l) => s + y[l], 0) / lands.length;
const flip = y.chatgpt > middle ? -1 : 1;
const [top, bottom] = [Math.min, Math.max].map((f) => f(...lands.map((l) => y[l] * flip)));
for (const l of lands) y[l] = TOP + ((y[l] * flip - top) / (bottom - top)) * (BOTTOM - TOP);
// 섬이 겹치면 위아래로 밀어낸다. 섬은 가로로 길쭉한 타원이다.
const wide = RADIUS * 2.7;
const tall = RADIUS * 2.02;
for (let step = 0; step < 400; step++) for (const [a, b] of pairs) {
  const near = Math.abs(x[a] - x[b]) / wide;
  const need = near < 1 ? tall * Math.sqrt(1 - near ** 2) : 0;
  const gap = Math.abs(y[a] - y[b]);
  if (gap >= need) continue;
  const push = (need - gap) / 2 * (y[a] < y[b] ? -1 : 1);
  y[a] = Math.min(BOTTOM, Math.max(TOP, y[a] + push));
  y[b] = Math.min(BOTTOM, Math.max(TOP, y[b] - push));
}
const at = Object.fromEntries(lands.map((l) => [l, [x[l], y[l]]]));

// ── 생김새 ──────────────────────────────────────────────────────────
function islandShape(id, [x, y], radius, points = 96) {
  const rnd = random(seedOf(id) * 7 + 3);
  const waves = Array.from({ length: 11 }, (_, k) => ({ k: k + 2, a: (rnd() * 0.5 + 0.5) * 0.24 / (k + 1.6) ** 0.85, p: rnd() * Math.PI * 2 }));
  const squash = 0.78 + rnd() * 0.12;
  const tilt = (rnd() - 0.5) * 0.7;
  return Array.from({ length: points }, (_, i) => {
    const t = (i / points) * Math.PI * 2;
    const r = radius * (1 + waves.reduce((s, w) => s + w.a * Math.sin(w.k * t + w.p), 0));
    const u = Math.cos(t) * r * 1.16, v = Math.sin(t) * r * squash;
    return [x + u * Math.cos(tilt) - v * Math.sin(tilt), y + u * Math.sin(tilt) + v * Math.cos(tilt)];
  });
}
const coast = (() => {
  const rnd = random(20261220);
  const waves = Array.from({ length: 16 }, (_, k) => ({ f: (k + 1) * 0.9, a: 26 / (k + 1) ** 0.95, p: rnd() * Math.PI * 2 }));
  const sway = (h) => waves.reduce((s, w) => s + w.a * Math.sin((h / H) * Math.PI * 2 * w.f + w.p), 0);
  const rows = Array.from({ length: Math.ceil((H + 40) / 7) + 1 }, (_, i) => -20 + i * 7);
  // 들고 나는 해안선의 평균이 잰 거리의 0리가 되게 맞춘다.
  const mean = rows.reduce((s, h) => s + sway(h), 0) / rows.length;
  return [...rows.map((h) => [COAST + sway(h) - mean, h]), [W + 40, H + 20], [W + 40, -20]];
})();
/** 배가 닿는 나루. 가운데 높이의 바닷가다. */
const dock = coast.find(([, h]) => h >= H / 2);
const shapes = Object.fromEntries(lands.map((l) => [l, islandShape(l, at[l], RADIUS)]));

// ── 물결선 ──────────────────────────────────────────────────────────
const STEP = 5;
const gw = W / STEP + 1, gh = H / STEP + 1;
const edges = [...Object.values(shapes), coast].flatMap((poly) => poly.map((a, i) => [a, poly[(i + 1) % poly.length]]));
const field = new Float64Array(gw * gh);
for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
  const x = i * STEP, y = j * STEP;
  let d = Infinity;
  for (const [[ax, ay], [bx, by]] of edges) {
    const vx = bx - ax, vy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
    d = Math.min(d, Math.hypot(x - ax - vx * t, y - ay - vy * t));
  }
  field[j * gw + i] = -d;
}
const ring = (points) => "M" + points.map(([x, y]) => `${x.toFixed(1).replace(/\.0$/, "")} ${y.toFixed(1).replace(/\.0$/, "")}`).join("L") + "Z";
const LEVELS = [6, 13, 21, 31];
const waves = contours().size([gw, gh]).thresholds(LEVELS.map((l) => -l).reverse())(field).reverse().map((c) => c.coordinates.flat().map((r) => ring(r.filter((_, i) => i % 2 === 0).map(([x, y]) => [(x - 0.5) * STEP, (y - 0.5) * STEP]))).join(""));

const xy = (p) => p.map((n) => Number(n.toFixed(1)));
await writeFile(join(OUT, "map.json"), JSON.stringify({
  week: profile.week, width: W, height: H, coast: COAST, unit: Number(unit.toFixed(2)),
  lands: Object.fromEntries(lands.map((l) => [l, { at: xy(at[l]), shape: ring(shapes[l]) }])),
  saram: { at: xy([dock[0] - 16, dock[1]]), shape: ring(coast) },
  waves,
  distance: Object.fromEntries(all.map((a) => [a, Object.fromEntries(all.filter((b) => b !== a).map((b) => [b, Number(D[a][b].toFixed(2))]))])),
}, null, 1) + "\n");
console.log(LANDS.map((l) => `${l.name} ${xy(at[l.id])} 뭍까지 ${Math.round(D[l.id].saram * 100)}리`).join(" | "));
