// Key–value storage for live data (attempts, results, answer snapshots, profiles, passwords).
// Upstash Redis (REST) when connected → Vercel Blob (private) → local files (dev).
import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";

interface Backend {
  name: "redis" | "blob" | "local";
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  /** all keys that start with `${group}:` */
  keys(group: string): Promise<string[]>;
  /** many values at once (one round-trip on Redis) */
  mget(keys: string[]): Promise<(string | null)[]>;
}

async function each(b: { get(key: string): Promise<string | null> }, keys: string[]): Promise<(string | null)[]> {
  const out: (string | null)[] = [];
  for (let i = 0; i < keys.length; i += 25) out.push(...(await Promise.all(keys.slice(i, i + 25).map((k) => b.get(k)))));
  return out;
}

const group = (key: string) => key.split(":")[0];

function redisBackend(url: string, token: string): Backend {
  const call = async (body: unknown, p = "") => {
    const res = await fetch(url.replace(/\/$/, "") + p, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Redis ${res.status}: ${await res.text()}`);
    return res.json() as Promise<unknown>;
  };
  return {
    name: "redis",
    async get(key) {
      const r = (await call(["GET", key])) as { result: string | null };
      return r.result;
    },
    async set(key, value) {
      await call([["SET", key, value], ["SADD", `idx:${group(key)}`, key]], "/pipeline");
    },
    async keys(g) {
      const r = (await call(["SMEMBERS", `idx:${g}`])) as { result: string[] };
      return r.result ?? [];
    },
    async mget(keys) {
      const out: (string | null)[] = [];
      for (let i = 0; i < keys.length; i += 400) {
        const part = keys.slice(i, i + 400);
        if (!part.length) continue;
        const r = (await call(["MGET", ...part])) as { result: (string | null)[] };
        out.push(...(r.result ?? part.map(() => null)));
      }
      return out;
    },
  };
}

function blobBackend(): Backend {
  const pathOf = (key: string) => `kv/${key.replace(/:/g, "/")}.json`;
  return {
    name: "blob",
    async get(key) {
      const { get } = await import("@vercel/blob");
      try {
        const r = await get(pathOf(key), { access: "private", useCache: false });
        if (!r || r.statusCode !== 200 || !r.stream) return null;
        return await new Response(r.stream).text();
      } catch (e) {
        if (String((e as Error)?.name ?? "").includes("NotFound") || String(e).includes("not found")) return null;
        throw e;
      }
    },
    async set(key, value) {
      const { put } = await import("@vercel/blob");
      await put(pathOf(key), value, {
        access: "private", allowOverwrite: true, addRandomSuffix: false,
        contentType: "application/json", cacheControlMaxAge: 60,
      });
    },
    async keys(g) {
      const { list } = await import("@vercel/blob");
      const out: string[] = [];
      let cursor: string | undefined;
      do {
        const r = await list({ prefix: `kv/${g}/`, cursor, limit: 1000 });
        for (const b of r.blobs) out.push(b.pathname.replace(/^kv\//, "").replace(/\.json$/, "").replace(/\//g, ":"));
        cursor = r.hasMore ? r.cursor : undefined;
      } while (cursor);
      return out;
    },
    async mget(keys) { return each(this, keys); },
  };
}

function localBackend(): Backend {
  const dir = process.env.VERCEL ? "/tmp/dls-kv" : path.join(process.cwd(), ".data", "kv");
  const file = (key: string) => path.join(dir, encodeURIComponent(key) + ".json");
  return {
    name: "local",
    async get(key) {
      try { return await fs.readFile(file(key), "utf8"); } catch { return null; }
    },
    async set(key, value) {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file(key), value);
    },
    async keys(g) {
      try {
        return (await fs.readdir(dir)).map((f) => decodeURIComponent(f.replace(/\.json$/, ""))).filter((k) => k.startsWith(g + ":"));
      } catch { return []; }
    },
    async mget(keys) { return each(this, keys); },
  };
}

let backend: Backend | null = null;
export function kv(): Backend {
  if (backend) return backend;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) backend = redisBackend(url, token);
  else if (process.env.BLOB_READ_WRITE_TOKEN) backend = blobBackend();
  else backend = localBackend();
  return backend;
}

export async function kvGetJson<T>(key: string): Promise<T | null> {
  const raw = await kv().get(key);
  if (raw == null) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

export async function kvMgetJson<T>(keys: string[]): Promise<(T | null)[]> {
  if (!keys.length) return [];
  const raws = await kv().mget(keys);
  return raws.map((raw) => {
    if (raw == null) return null;
    try { return JSON.parse(raw) as T; } catch { return null; }
  });
}

export async function kvSetJson(key: string, value: unknown): Promise<void> {
  await kv().set(key, JSON.stringify(value));
}

/** How often the exam page should send its answer snapshot. Blob writes are costlier than Redis. */
export function snapshotIntervalMs(): number {
  return kv().name === "blob" ? 45_000 : 10_000;
}
