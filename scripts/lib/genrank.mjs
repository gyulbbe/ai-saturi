// GenRank API v2 클라이언트.
//
// 키는 환경변수 GENRANK_API_KEY 로만 받는다(node --env-file=.env, GitHub Actions 비밀 값).
// 키를 화면이나 파일에 적는 코드는 두지 않는다. 오류 글에도 요청 주소만 남긴다.
//
// 받은 응답은 data/raw/ 에 압축해 보관하고 다시 부르지 않는다. 끝난 주의 숫자는 바뀌지 않기 때문이다.
// 분당 한도는 X-RateLimit-* 를 보고 미리 쉬고, 하루·한 달 한도가 다 차면 QuotaError 로 멈춘다.

import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";

const BASE = "https://www.genrank.com/api/v2";
export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const RAW = join(ROOT, "data", "raw");

export class QuotaError extends Error {}
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function readJsonGz(path) {
  return JSON.parse(gunzipSync(await readFile(path)).toString("utf8"));
}

export async function writeJsonGz(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, gzipSync(JSON.stringify(value), { level: 9 }));
  await rename(temp, path);
}

export class Genrank {
  #key;
  #resumeAt = 0;

  constructor({ key = process.env.GENRANK_API_KEY, language = "ko", reserve = 0, log = console.log } = {}) {
    if (!key || !key.trim()) {
      throw new Error("GENRANK_API_KEY 가 비어 있습니다. .env.example 을 .env 로 복사해 키를 넣고 node --env-file=.env 로 실행하세요.");
    }
    this.#key = key.trim();
    this.language = language;
    this.reserve = reserve;
    this.log = log;
    this.calls = 0;
    this.quota = { day: null, month: null, minute: null };
  }

  /** 하루나 한 달 한도에서 남겨 둘 만큼을 빼고 더 부를 수 있는 건수 */
  get left() {
    const day = this.quota.day ?? Infinity;
    const month = this.quota.month ?? Infinity;
    return Math.min(day, month) - this.reserve;
  }

  /**
   * @param {string} path  "/runs" 처럼 /api/v2 뒤에 오는 경로
   * @param {object} params 질의 값. language 는 저절로 붙는다.
   * @param {object} options store: 보관할 파일, final: 이미 받은 것이 있으면 부르지 않음
   */
  async get(path, params = {}, { store = null, final = false } = {}) {
    const saved = store && existsSync(store) ? await readJsonGz(store) : null;
    if (saved && final) return saved.body;

    const url = new URL(BASE + path);
    url.searchParams.set("language", this.language);
    for (const [name, value] of Object.entries(params)) if (value != null) url.searchParams.set(name, String(value));

    const response = await this.#send(url, saved?.etag);
    if (response.status === 304) return saved.body;
    const body = await response.json();
    if (store) {
      await writeJsonGz(store, {
        etag: response.headers.get("etag"),
        fetched_at: new Date().toISOString(),
        stale_since: response.headers.get("x-genrank-stale"),
        url: url.pathname + url.search,
        body,
      });
    }
    return body;
  }

  async #send(url, etag) {
    for (let attempt = 1; ; attempt++) {
      const wait = this.#resumeAt - Date.now();
      if (wait > 0) await sleep(wait);

      let response;
      try {
        response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${this.#key}`,
            Accept: "application/json",
            ...(etag ? { "If-None-Match": etag } : {}),
          },
          signal: AbortSignal.timeout(60_000),
        });
      } catch (error) {
        if (attempt >= 5) throw new ApiError(0, "NETWORK", `연결 실패: ${url.pathname} (${error.name})`);
        await sleep(2000 * 2 ** attempt);
        continue;
      }
      this.calls++;
      this.#readLimits(response.headers);
      if (response.ok || response.status === 304) return response;

      const problem = await response.json().catch(() => ({}));
      const retryAfter = Number(response.headers.get("retry-after")) || 0;
      if (response.status === 429 && problem.code === "QUOTA_EXCEEDED") {
        throw new QuotaError(`한도를 다 썼습니다. 남은 건수: 오늘 ${problem.remaining?.day ?? "?"}, 이번 달 ${problem.remaining?.month ?? "?"}`);
      }
      if ((response.status === 429 || response.status >= 500) && attempt < 6) {
        await sleep(Math.max(retryAfter * 1000, 1500 * 2 ** attempt));
        continue;
      }
      throw new ApiError(response.status, problem.code ?? "UNKNOWN", `${response.status} ${problem.code ?? ""} ${url.pathname}${url.search}`);
    }
  }

  #readLimits(headers) {
    const number = (name) => (headers.has(name) ? Number(headers.get(name)) : null);
    this.quota.minute = number("x-ratelimit-remaining");
    this.quota.limits = { minute: number("x-ratelimit-limit"), day: number("x-quota-limit"), month: number("x-quota-month-limit") };
    this.quota.day = number("x-quota-remaining") ?? this.quota.day;
    this.quota.month = number("x-quota-month-remaining") ?? this.quota.month;
    const reset = number("x-ratelimit-reset");
    if (this.quota.minute === 0 && reset) this.#resumeAt = reset * 1000 + 500;
  }
}
