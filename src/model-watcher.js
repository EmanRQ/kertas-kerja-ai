// Pengawas latensi model: uji setiap model calon secara berkala dengan
// probe kecil (max 5 token) supaya sistem tahu model mana paling laju
// PADA MASA SEBENAR — permintaan sebenar dihalakan ke sana dari awal
// (tiada "mula dari titik A" dua kali).
const path = require("path");
const fs = require("fs");
const { chat } = require("./ai-client");

const FILE = path.join(__dirname, "..", "data", "model-latency.json");
const CANDIDATES = [
  "glm-5.3-flash",
  "deepseek-v4.1-flash",
  "qwen3.8-flash",
  "minimax-m3",
];
const INTERVAL_MS = 5 * 60 * 1000;   // probe setiap 5 minit
const PROBE_TIMEOUT = 25000;          // 25s = tak sihat
const MAX_HISTORY = 4;                // purata 4 probe terakhir

let state = { probes: {} };
let timer = null;

function load() {
  try { state = JSON.parse(fs.readFileSync(FILE, "utf-8")); } catch {}
  if (!state.probes) state = { probes: {} };
}
function save() {
  try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(state, null, 1), "utf-8"); } catch {}
}

async function probeModel(model, apiKey) {
  const start = Date.now();
  try {
    await chat("You are a ping endpoint. Reply with exactly: OK", "ping", apiKey, model, 50, PROBE_TIMEOUT);
    const ms = Date.now() - start;
    return { ok: true, ms, at: Date.now() };
  } catch (e) {
    // "tiada balasan" = gateway jawab 200 tapi kandungan kosong (model
    // guna token untuk reasoning) — masih kira SIHAT, latensi terukur
    if (String(e.message).includes("tiada balasan")) {
      return { ok: true, ms: Date.now() - start, at: Date.now() };
    }
    return { ok: false, ms: Date.now() - start, at: Date.now() };
  }
}

async function probeAll(apiKey) {
  if (!apiKey) return;
  for (const model of CANDIDATES) {
    const r = await probeModel(model, apiKey);
    state.probes[model] = state.probes[model] || [];
    state.probes[model].push(r);
    state.probes[model] = state.probes[model].slice(-MAX_HISTORY);
  }
  state.lastRun = Date.now();
  save();
}

function avgMs(model) {
  const list = (state.probes[model] || []).filter(p => p.ok);
  if (!list.length) return null;
  return Math.round(list.reduce((s, p) => s + p.ms, 0) / list.length);
}

function isHealthy(model) {
  const list = state.probes[model] || [];
  if (!list.length) return true; // belum tahu — anggap sihat dulu
  const last = list[list.length - 1];
  return last.ok;
}

// model paling laju yang sihat; pulang null kalau tiada data langsung
function fastest() {
  const ranked = CANDIDATES
    .filter(m => isHealthy(m))
    .map(m => ({ model: m, avg: avgMs(m) }))
    .filter(x => x.avg !== null)
    .sort((a, b) => a.avg - b.avg);
  return ranked.length ? ranked[0].model : null;
}

function health() {
  return CANDIDATES.map(m => ({
    model: m,
    avgMs: avgMs(m),
    sihat: isHealthy(m),
    lastAt: (state.probes[m] || []).slice(-1)[0]?.at || null,
  })).sort((a, b) => (a.avgMs || 999999) - (b.avgMs || 999999));
}

function startWatcher(apiKey) {
  load();
  if (!apiKey) return;
  // probe terus selepas boot (dalam masa 5s) kemudian berkala
  setTimeout(() => probeAll(apiKey), 5000);
  timer = setInterval(() => probeAll(apiKey), INTERVAL_MS);
}

module.exports = { startWatcher, fastest, health, probeAll, CANDIDATES };
