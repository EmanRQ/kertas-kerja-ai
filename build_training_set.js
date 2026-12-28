// Fasa 3.0 Langkah 3: penapisan kualiti + bina training set + push HF
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const PAIRS = path.join(__dirname, "train", "processed", "pairs");
const OUT = path.join(__dirname, "train", "processed");
const HF_TOKEN = process.env.HF_TOKEN || "GUNA_ENV_HF_TOKEN";

const files = fs.readdirSync(PAIRS).filter(f => f.startsWith("pair_") && f.endsWith(".json"));
const all = [];
for (const f of files) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(PAIRS, f), "utf-8"));
    all.push(d);
  } catch {}
}
console.log("pasangan mentah:", all.length);

// --- penapisan ---
const kept = [], dropped = [];
const seenProgramme = new Map(); // kelab+namaProgram -> index dalam kept

for (const p of all) {
  const o = p.output || {};
  const obj = (o.objektif || []).filter(x => String(x).trim());
  const reasons = [];

  if (p.id === 260) reasons.push("template rasmi (bukan dokumen sebenar)");
  if (obj.length < 2) reasons.push(`objektif terlalu sedikit (${obj.length})`);
  if (!String(o.tujuan || "").trim()) reasons.push("tujuan kosong");
  if (!String(o.namaProgram || "").trim()) reasons.push("namaProgram kosong");

  // duplikat program: kalau kelab+namaProgram sama, kekal versi PEMBETULAN/SIGNED/LATEST/fixed (lebih betul)
  const key = (String(p.fail || "").split("__")[0] + "|" + String(o.namaProgram || "").toLowerCase()).slice(0, 80);
  if (seenProgramme.has(key)) {
    const prevIdx = seenProgramme.get(key);
    const prev = kept[prevIdx];
    const prevName = String(prev.fail || "");
    const curName = String(p.fail || "");
    const score = n => (/(PEMBETULAN|SIGNED|LATEST|fixed|UPDATED)/i.test(n) ? 2 : 0) + (n.endsWith(".docx") ? 0.5 : 0);
    if (score(curName) > score(prevName)) {
      kept[prevIdx] = p; // ganti dengan versi lebih betul
      reasons.push("ganti versi lama dengan versi pembetulan");
      console.log(`♻ ganti: ${curName.slice(0, 50)} (ganti ${prevName.slice(0, 40)})`);
    } else {
      reasons.push("duplikat program (versi lebih betul sudah ada)");
    }
  }

  if (reasons.length) {
    dropped.push({ id: p.id, fail: (p.fail || "").slice(0, 60), sebab: reasons.join("; ") });
    // jangan register sebagai kept, tapi kalau diganti — sudah handle atas
    if (!kept.includes(p)) { /* dropped */ }
    continue;
  }
  seenProgramme.set(key, kept.length);
  kept.push(p);
}

console.log(`dikekalkan: ${kept.length} | dibuang: ${dropped.length}`);
dropped.slice(0, 12).forEach(d => console.log(`  ✗ ${d.id} ${d.fail} — ${d.sebab}`));

// --- bina training JSONL (format chat) ---
const SYS = "Anda ACTiGen — penjana kertas kerja rasmi aktiviti pelajar UiTM Cawangan Pahang mengikut format DEM 2026. Terima maklumat borang ringkas dan hasilkan JSON kertas kerja penuh: tujuan, latarBelakang, objektif, pelaksanaan, jawatankuasa, aturcara, perbelanjaan, pemetaan PI HEP 2026, SDG, penutup. Bahasa Melayu formal. JSON sah sahaja.";
const jsonl = kept.map(p => ({
  messages: [
    { role: "system", content: SYS },
    { role: "user", content: "MAKLUMAT PROGRAM:\n" + JSON.stringify(p.input, null, 2) + "\n\nHasilkan JSON kertas kerja penuh." },
    { role: "assistant", content: JSON.stringify(p.output, null, 1) },
  ],
}));
const jsonlPath = path.join(OUT, "training_set.jsonl");
fs.writeFileSync(jsonlPath, jsonl.map(x => JSON.stringify(x, null, 0)).join("\n"), "utf-8");
fs.writeFileSync(path.join(OUT, "dropped_report.json"), JSON.stringify(dropped, null, 1), "utf-8");
console.log("training_set.jsonl:", jsonl.length, "contoh |", fs.statSync(jsonlPath).size, "bytes");

// --- push ke HF ---
(async () => {
  const { HfApi } = require("huggingface_hub");
})().catch(() => {});
