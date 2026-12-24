// 말투 해도. 표제어 빈도로 섬 사이의 말투 거리를 재고, 그 거리가 되도록 섬을 바다에 놓는다.
//   1) 거리: 표제어마다 100어절당 빈도의 제곱근을 견준다(자주 쓰는 말 하나가 전체를 휘두르지 않게).
//   2) 자리: 다차원 척도법(SMACOF). 사람 땅은 늘 오른쪽에 오도록 돌린다.
//   3) 물결선: 뭍과 섬에서 떨어진 거리의 등고선.
//
//   npm run map

import { contours } from "d3-contour";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LANDS, RETIRED } from "./lib/models.mjs";

const OUT = join(dirname(dirname(fileURLToPath(import.meta.url))), "data", "stats");
const profile = JSON.parse(await readFile(join(OUT, "profile.json"), "utf8"));
const W = 960;
const H = 640;
/** 왼쪽에는 가라앉은 옛 섬이 들어갈 바다를 남긴다. 첫 화면은 crop 만 보여 준다. */
const LEFT = 285;
const CROP = [190, 0, 660, 640];

// ── 거리 ────────────────────────────────────────────────────────────
const live = [...LANDS.map((l) => l.id), "saram"];
const old = RETIRED.map((r) => r.id).filter((id) => profile.rates[id]?.words >= 5000);
const all = [...live, ...old];
const vec = Object.fromEntries(all.map((id) => [id, profile.rates[id].per10k.map((r) => Math.sqrt(r / 100))]));
const distance = (a, b) => {
  let s = 0;
  vec[a].forEach((x, i) => {
    const y = vec[b][i];
    // 표본이 작아 생기는 흔들림(푸아송 분산)만큼 빼 준다.
    const noise = (x || y ? 0.25 : 0) * (100 / profile.rates[a].words + 100 / profile.rates[b].words);
    s += (x - y) ** 2 - noise;
  });
  return Math.sqrt(Math.max(0, s));
};
const D = Object.fromEntries(all.map((a) => [a, Object.fromEntries(all.map((b) => [b, a === b ? 0 : distance(a, b)]))]));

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
/** 사람 땅까지의 거리는 화면에서 숫자로도 보이므로 세 배로 무겁게 맞춘다. */
const weight = (a, b) => (a === "saram" || b === "saram" ? 3 : 1);

function layout(ids, seed) {
  const rnd = random(seed);
  const p = ids.map(() => [rnd() * 4 - 2, rnd() * 4 - 2]);
  for (let step = 0; step < 4000; step++) {
    const rate = 0.12 * (1 - step / 4000) + 0.002;
    for (let i = 0; i < ids.length; i++) for (let j = 0; j < i; j++) {
      const dx = p[i][0] - p[j][0];
      const dy = p[i][1] - p[j][1];
      const d = Math.hypot(dx, dy) || 1e-6;
      const pull = ((d - D[ids[i]][ids[j]]) / d) * rate * weight(ids[i], ids[j]) * 0.5;
      p[i][0] -= dx * pull; p[i][1] -= dy * pull;
      p[j][0] += dx * pull; p[j][1] += dy * pull;
    }
  }
  let off = 0, sum = 0;
  for (let i = 0; i < ids.length; i++) for (let j = 0; j < i; j++) {
    const w = weight(ids[i], ids[j]);
    const target = D[ids[i]][ids[j]];
    off += w * (Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]) - target) ** 2;
    sum += w * target ** 2;
  }
  return { p, stress: Math.sqrt(off / sum) };
}
let best;
for (let seed = 1; seed <= 24; seed++) { const r = layout(live, seed); if (!best || r.stress < best.stress - 1e-6) best = r; }
const at = Object.fromEntries(live.map((id, i) => [id, best.p[i]]));

// 사람 땅이 오른쪽에 오게 돌리고, 챗GPT 섬이 위쪽에 오게 뒤집는다.
const cx = LANDS.reduce((s, l) => s + at[l.id][0], 0) / LANDS.length;
const cy = LANDS.reduce((s, l) => s + at[l.id][1], 0) / LANDS.length;
const angle = Math.atan2(at.saram[1] - cy, at.saram[0] - cx);
for (const id of live) {
  const [x, y] = [at[id][0] - cx, at[id][1] - cy];
  at[id] = [x * Math.cos(-angle) - y * Math.sin(-angle), x * Math.sin(-angle) + y * Math.cos(-angle)];
}
if (at.chatgpt[1] > 0) for (const id of live) at[id][1] *= -1;

// 옛 모델은 지금 섬들을 붙박아 두고 그 사이에 놓는다.
for (const id of old) {
  let q = [0, 0];
  for (let step = 0; step < 3000; step++) for (const l of live) {
    const dx = q[0] - at[l][0], dy = q[1] - at[l][1];
    const d = Math.hypot(dx, dy) || 1e-6;
    const pull = ((d - D[id][l]) / d) * 0.02;
    q = [q[0] - dx * pull, q[1] - dy * pull];
  }
  at[id] = q;
}

const islands = LANDS.map((l) => at[l.id]);
const minX = Math.min(...islands.map((p) => p[0])), maxX = at.saram[0];
const minY = Math.min(...islands.map((p) => p[1])), maxY = Math.max(...islands.map((p) => p[1]));
const scale = Math.min((720 - LEFT) / (maxX - minX), (H - 200) / (maxY - minY));
const midY = (minY + maxY) / 2;
const place = ([x, y]) => [LEFT + (x - minX) * scale, H / 2 + (y - midY) * scale];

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
const shore = place(at.saram);
const coast = (() => {
  const rnd = random(20261220);
  const waves = Array.from({ length: 16 }, (_, k) => ({ f: (k + 1) * 0.9, a: 30 / (k + 1) ** 0.95, p: rnd() * Math.PI * 2 }));
  const line = [];
  for (let y = -20; y <= H + 20; y += 7) {
    const bow = ((y - shore[1]) / H) ** 2 * 95;
    line.push([shore[0] + 26 + bow + waves.reduce((s, w) => s + w.a * Math.sin((y / H) * Math.PI * 2 * w.f + w.p), 0) - waves.reduce((s, w) => s + w.a * Math.sin((shore[1] / H) * Math.PI * 2 * w.f + w.p), 0), y]);
  }
  return [...line, [W + 40, H + 20], [W + 40, -20]];
})();
const shapes = Object.fromEntries(LANDS.map((l) => [l.id, islandShape(l.id, place(at[l.id]), 58)]));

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
  week: profile.week, width: W, height: H, crop: CROP, unit: Number(scale.toFixed(2)), stress: Number(best.stress.toFixed(3)),
  lands: Object.fromEntries(LANDS.map((l) => [l.id, { at: xy(place(at[l.id])), shape: ring(shapes[l.id]), toSaram: Number(D[l.id].saram.toFixed(2)) }])),
  saram: { at: xy(shore), shape: ring(coast) },
  sunk: Object.fromEntries(old.map((id) => [id, { at: xy(place(at[id])), toSaram: Number(D[id].saram.toFixed(2)) }])),
  waves,
  distance: Object.fromEntries(all.map((a) => [a, Object.fromEntries(all.filter((b) => b !== a).map((b) => [b, Number(D[a][b].toFixed(2))]))])),
}, null, 1) + "\n");
console.log(`어긋남 ${best.stress.toFixed(3)}`, LANDS.map((l) => `${l.name} ${xy(place(at[l.id]))} 뭍까지 ${D[l.id].saram.toFixed(2)}`).join(" | "), "뭍", xy(shore));
