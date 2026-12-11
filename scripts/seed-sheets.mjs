// Fills an EMPTY Google Sheet with all tabs from data/seed (questions, contexts, tests, students)
// and creates Results / Attempts / Events with headers.
// Usage: put GOOGLE_* vars in .env.local, share the sheet with the service-account e-mail (Editor), then:
//   npm run sheets:seed            (refuses to overwrite non-empty tabs)
//   npm run sheets:seed -- --force (overwrites Questions/Contexts/Tests; Students/Results/... are never touched if non-empty)
import { createSign } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";

for (const f of [".env.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
}
const { GOOGLE_SHEET_ID: ID, GOOGLE_SERVICE_ACCOUNT_EMAIL: EMAIL, GOOGLE_PRIVATE_KEY: KEY } = process.env;
if (!ID || !EMAIL || !KEY) { console.error("Set GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY"); process.exit(1); }
const force = process.argv.includes("--force");

const b64 = (s) => Buffer.from(s).toString("base64url");
async function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64(JSON.stringify({ iss: EMAIL, scope: "https://www.googleapis.com/auth/spreadsheets", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(KEY.replace(/\\n/g, "\n"), "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }) });
  if (!res.ok) throw new Error(await res.text());
  return (await res.json()).access_token;
}
const T = await token();
const api = async (path, init = {}) => {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${ID}${path}`, { ...init, headers: { Authorization: `Bearer ${T}`, "Content-Type": "application/json" } });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
};

const TABS = {
  Questions: JSON.parse(readFileSync("data/seed/Questions.json", "utf8")),
  Contexts: JSON.parse(readFileSync("data/seed/Contexts.json", "utf8")),
  Tests: JSON.parse(readFileSync("data/seed/Tests.json", "utf8")),
  Students: JSON.parse(readFileSync("data/seed/Students.json", "utf8")),
  Results: [["submitted_at", "attempt_id", "student_id", "student_name", "class", "test_id", "test_title", "score", "max_score", "percent", "section_scores", "duration_sec", "violations", "status", "answers"]],
  Attempts: [["started_at", "attempt_id", "student_id", "test_id", "deadline", "seed"]],
  Events: [["ts", "attempt_id", "student_id", "type", "detail"]],
};
const OVERWRITABLE = new Set(["Questions", "Contexts", "Tests"]);

const meta = await api("?fields=sheets.properties.title");
const existing = new Set(meta.sheets.map((s) => s.properties.title));
const missing = Object.keys(TABS).filter((t) => !existing.has(t));
if (missing.length) {
  await api(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: missing.map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })) }) });
  console.log("Created tabs:", missing.join(", "));
}

for (const [tab, rows] of Object.entries(TABS)) {
  const cur = await api(`/values/${encodeURIComponent(tab + "!A1:A2")}`);
  const hasData = (cur.values ?? []).length > 0;
  if (hasData && !(force && OVERWRITABLE.has(tab))) { console.log(`skip ${tab} (not empty)`); continue; }
  if (hasData) await api(`/values/${encodeURIComponent(tab + "!A:Z")}:clear`, { method: "POST", body: "{}" });
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await api(`/values/${encodeURIComponent(`${tab}!A${i + 1}`)}?valueInputOption=RAW`, { method: "PUT", body: JSON.stringify({ values: rows.slice(i, i + CHUNK) }) });
  }
  console.log(`✓ ${tab}: ${rows.length - 1} rows`);
}
console.log("Done. Open the sheet and check the Students tab — change demo passwords!");
