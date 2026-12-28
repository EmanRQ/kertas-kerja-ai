// Fasa 3.0 Langkah 2: distillation — dokumen paperwork -> pasangan latihan
// input (borang ringkas) -> output (JSON skema runtime ACTiGen)
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { chat } = require("./src/ai-client");

const BASE = path.join(__dirname, "train");
const TEXT = path.join(BASE, "processed", "text");
const OUT = path.join(BASE, "processed", "pairs");
fs.mkdirSync(OUT, { recursive: true });
const metas = JSON.parse(fs.readFileSync(path.join(BASE, "processed", "metas.json"), "utf-8"));

const LIMIT = parseInt(process.env.PD_LIMIT || "0", 10); // 0 = semua
const ONLY = (process.env.PD_ONLY || "").split(",").filter(Boolean);

const SYSTEM = `Anda seorang PENGANALIS dokumen rasmi universiti. Anda akan menerima TEKS PENUH satu kertas kerja aktiviti pelajar UiTM.
Tugas anda: (1) KENAL PASTI maklumat borang dari dokumen itu, (2) PULIHKAN kandungan mengikut skema JSON runtime ACTiGen.

Balas HANYA JSON sah mengikut skema:
{
  "input": {
    "namaProgram": "...", "kelab": "...", "kampus": "Raub|Jengka",
    "tarikh": "...", "tarikhMasa": "...", "tempat": "...",
    "tujuan": "ayat ringkas tujuan program",
    "sasaran": "...", "bilanganPeserta": "n",
    "bajet": "ringkasan bajet, contoh: yuran RM10 x 100 peserta, makan RM7 x 120",
    "pengarahProgram": "...", "penasihatProgram": "..."
  },
  "output": {
    "namaProgram": "...", "kelab": "...", "kerjasama": "..." (kosongkan jika tiada),
    "kampus": "Raub",
    "nomborPI": "KPIB08, KPIB10",
    "tujuan": "perenggan penuh 1.0 TUJUAN",
    "latarBelakang": "perenggan 2.0 LATAR BELAKANG",
    "objektif": ["objektif 2.1", "objektif 2.2", ...],
    "pelaksanaan": "perenggan kaedah pelaksanaan",
    "anjuran": "...", "tarikh": "...", "tarikhMasa": "...", "tempat": "...",
    "peringkat": "...", "kumpulanSasaran": "...",
    "tetamu": [{"nama": "...", "jawatan": "...", "peranan": "..."}],
    "jawatankuasa": [{"jawatan": "...", "nama": "..."}],
    "aturcara": [{"tarikh": "...", "aktiviti": [{"masa": "...", "aktiviti": "..."}]}],
    "perbelanjaan": [{"kategori": "MAKANAN", "item": [{"perkara": "...", "rmUnit": 7.00, "kuantiti": 120}]}],
    "pendapatan": [{"perkara": "...", "rm": 10.00, "kuantiti": 100, "jumlah": 1000.00}],
    "keperluanProgram": [{"perkara": "...", "kuantiti": "...", "bahagian": "...", "tarikh": "..."}],
    "pemetaanPI": [{"no": "KPIB08", "penerangan": "..."}],
    "sdg": [{"no": "4", "nama": "Quality Education", "penerangan": "..."}],
    "penutup": "perenggan penutup",
    "pengarahProgram": "...", "penasihatProgram": "...", "moto": "..."
  }
}

PERATURAN:
1. Pulihkan kandungan SEBENAR dokumen — jangan reka fakta baharu. Jika sesuatu tidak dinyatakan dalam dokumen, gunakan "".
2. Nombor/anggaran kekal seperti dokumen.
3. Jika teks bergunung-gabung (OCR), susun semula dengan kemas dalam perenggan yang bermakna.
4. JSON sah sahaja — tiada teks lain.`;

function buildPair(meta, text) {
  const user = `TEKS DOKUMEN (${meta.kategori}, kelab: ${meta.kelab || "?"}, aktiviti: ${meta.aktiviti || "?"}):\n\n${text.slice(0, 9000)}`;
  return chat(SYSTEM, user, process.env.OPENCODE_API_KEY, process.env.OPENCODE_MODEL || "glm-5.3-flash", 16000, 300000);
}

(async () => {
  const targets = metas.filter(m => m.kategori === "kertas_kerja" || m.kategori === "agm_egm")
    .filter(m => ONLY.length ? ONLY.includes(String(m.id)) : true)
    .sort((a, b) => a.id - b.id);
  console.log(`sasaran: ${targets.length} dokumen`);
  let done = 0, fail = 0;
  for (const m of targets) {
    const outFile = path.join(OUT, `pair_${String(m.id).padStart(3, "0")}.json`);
    if (fs.existsSync(outFile)) { done++; continue; }
    const cand = fs.readdirSync(TEXT).filter(f => f.startsWith(`${String(m.id).padStart(3, "0")}_`));
    if (!cand.length) continue;
    const text = fs.readFileSync(path.join(TEXT, cand[0]), "utf-8");
    const body = text.replace(/^[\s\S]*?={10,}\n/, ""); // buang header meta
    try {
      const raw = await buildPair(m, body);
      let t = raw.replace(/```json/gi, "```").replace(/```/g, "").trim();
      const f = t.indexOf("{"), l = t.lastIndexOf("}");
      if (f === -1 || l <= f) throw new Error("bukan JSON");
      const pair = JSON.parse(t.slice(f, l + 1));
      if (!pair.output || !pair.input) throw new Error("skema tak lengkap");
      fs.writeFileSync(outFile, JSON.stringify({ id: m.id, fail: m.fail, ...pair }, null, 1), "utf-8");
      done++;
      console.log(`✓ ${m.id} ${m.fail.slice(0, 50)} | objektif: ${(pair.output.objektif || []).length}`);
    } catch (e) {
      fail++;
      console.log(`✗ ${m.id} ${m.fail.slice(0, 40)} | ${String(e.message).slice(0, 80)}`);
      fs.writeFileSync(outFile.replace(".json", ".FAIL"), String(e.message).slice(0, 200), "utf-8");
    }
    if (LIMIT && done + fail >= LIMIT) break;
  }
  console.log(`SELESAI: berjaya ${done}, gagal ${fail}`);
})().catch(e => { console.error("FATAL:", e.message); process.exit(1); });
