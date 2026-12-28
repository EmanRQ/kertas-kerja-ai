// Fasa 3.0b: penjana data sintetik — ikut SKEMA RUNTIME AKTIGEN TEPAT (tak lari dari template)
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { chat } = require("./src/ai-client");

const BASE = path.join(__dirname, "train");
const OUT = path.join(BASE, "processed", "synthetic");
fs.mkdirSync(OUT, { recursive: true });

const TARGET = parseInt(process.env.SYN_TARGET || "250", 10);
let MODEL = process.env.MODEL || "qwen3.8-flash";

// 31 kelab sebenar dari dataset
const KELAB = ["ADMINUS","BS","CAC","DFC","EC","GESUMA","GPS","HAC","I-TECHQS","JPK","JSP","KDP","KEB","KPM","MAC","MPKK","MPP","MUSE","MYAGROSIS","MYTECC","PEERS","PHOENIX","PMC","PSSCPH","SISPA","SPM","URAC","URDBC","URVC","VIPERS","YOS"];

const JENIS = [
  "Program Sukan (futsal/badminton/bowling)", "Pertandingan e-Sukan", "Majlis Malam Gala/Penghargaan",
  "Annual General Meeting (AGM)", "Emergency General Meeting (EGM)", "Bengkel Kemahiran (fotografi/editing/koding)",
  "Program Khidmat Masyarakat (komuniti kampung)", "Program Keusahawanan (bazar/jualan)",
  "Kursus Profesional (persijilan)", "Lawatan Industri/Sambutan", "Program Kebudayaan (teater/puisi/tarian)",
  "Pertandingan Akademik (kuiz/debat)", "Program Kepimpinan (LDK/tam)", "Webinar/Forum Ilmiah",
  "Program Keriangan (explorace/fun run)", "Minggu Orientasi/Engagement", "Program Kesedaran (kesihatan mental)",
  "Bengkel Kewangan/Finansial Literasi", "Program Alam Sekitar (pembersihan/kitar semula)",
  "Majlis Perhimpunan/Penutup Sesi",
];

const SEASONS = ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"];
const TEMPAT = ["Dewan Titiwangsa", "Dewan Al-Mutanabbi", "Dewan Gemilang", "Dewan Al-Biruni 1", "Padang Kolej", "Bilik Mesyuarat HEP", "Kafe Kolej", "Dewan Kuliah 1", "Lobi Kolej Seri Iskandar", "Padang Ragbi"];

let rnd = Math.random;
function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }
function rint(a, b) { return Math.floor(rnd() * (b - a + 1)) + a; }
function pickPI(jenis) {
  const map = {
    "Sukan": ["KPIB17"], "e-Sukan": ["KPIB17"], "Gala": ["KPIB10", "KPIB13"], "AGM": ["KPIB09", "KPIB16"],
    "EGM": ["KPIB09"], "Kemahiran": ["KPIB10", "KPIB11"], "Khidmat Masyarakat": ["KPIB08", "KPIB14"],
    "Keusahawanan": ["KPIB01", "KPIB02"], "Kursus": ["KPIB11", "KPIB10"], "Lawatan": ["KPIB04"],
    "Kebudayaan": ["KPIB13", "KPIB14"], "Akademik": ["KPIB10"], "Kepimpinan": ["KPIB09", "KPIB16"],
    "Webinar": ["KPIB10", "KPIB15"], "Keriangan": ["KPIB17"], "Orientasi": ["KPIB16"],
    "Kesedaran": ["KPIB15"], "Kewangan": ["KPIB01"], "Alam Sekitar": ["KPIB08", "KPIB14"],
    "Perhimpunan": ["KPIB09", "KPIB16"],
  };
  const key = Object.keys(map).find(k => jenis.includes(k));
  return key ? pick(map[key]) : pick(["KPIB08", "KPIB09", "KPIB10"]);
}

function makeInput(i) {
  const jenis = pick(JENIS);
  const kelab = pick(KELAB);
  const bulan = pick(SEASONS);
  const hari = rint(1, 3);
  const peserta = rint(50, 400);
  const tahun = rint(2026, 2027);
  const hari1 = rint(1, 28);
  const tarikh = hari === 1 ? `${hari1} ${bulan} ${tahun}` : `${hari1}-${Math.min(28, hari1 + hari - 1)} ${bulan} ${tahun}`;
  const namaProgram = `${jenis.split("(")[0].trim()} ${kelab} ${tahun}`.toUpperCase();
  const yuran = pick([0, 0, 5, 10, 15, 20]);
  const bajetParts = [];
  if (yuran) bajetParts.push(`yuran penyertaan RM${yuran} x ${peserta} peserta`);
  bajetParts.push(`makan RM${rint(6, 10)} x ${peserta} peserta`);
  if (rnd() > 0.5) bajetParts.push(`cenderahati RM${rint(10, 25)} x ${rint(3, 10)} orang`);
  if (rnd() > 0.6) bajetParts.push(`banner RM${rint(60, 150)}`);
  return {
    namaProgram,
    kelab: kelab.startsWith("UR") || kelab.startsWith("MY") ? `${kelab} UiTM Cawangan Pahang` : `Kelab/Persatuan ${kelab} UiTM Cawangan Pahang`,
    kampus: pick(["Raub", "Jengka"]),
    tarikh, tarikhMasa: pick(["8:00 pagi - 5:00 petang", "8:30 malam - 11:00 malam", "9:00 pagi - 1:00 tengah hari"]),
    tempat: pick(TEMPAT),
    bilanganPeserta: String(peserta + rint(10, 40)),
    tujuan: jenis,
    sasaran: `Pelajar UiTM Cawangan Pahang Kampus ${pick(["Raub", "Jengka"])}`,
    pengarahProgram: "", penasihatProgram: "",
    bajet: bajetParts.join(", "),
    nota: `Program ${hari} hari. ${jenis}.`,
    hari, peserta, yuran,
  };
}

const SYS_RUNTIME = `Anda ACTiGen — penjana kertas kerja rasmi aktiviti pelajar UiTM Cawangan Pahang mengikut format DEM 2026 (TEMPLATE RASMI — KETAATI SEPENUHNYA).
Struktur wajib (SEMUA medan wajib ada, ikut urutan): namaProgram, kelab, kerjasama, kampus, nomborPI, tujuan, latarBelakang, objektif, pelaksanaan, anjuran, tarikh, tarikhMasa, tempat, peringkat, kumpulanSasaran, tetamu, jawatankuasa, aturcara, perbelanjaan, pendapatan, keperluanProgram, pemetaanPI, sdg, penutup, pengarahProgram, penasihatProgram, moto.

KEPERLUAN KANDUNGAN (WAJIB — dokumen tidak sah tanpa ini):
- OBJEKTIF: 3-5 objektif bernombor yang boleh diukur.
- JAWATANKUASA: minimum 8 baris (Penaung, Penasihat, Pengarah, Timbalan Pengarah, Setiausaha, Bendahari, Biro-biro...).
- ATURCARA: 8-14 baris masa/aktiviti mengikut hari program (daftar, doa, ucapan, sesi, makan, penutup, bersurai).
- PERBELANJAAN: sekurang-kurangnya 2 kategori (MAKANAN wajib + CETAKAN/CENDERAHATI/LAIN-LAIN bila munasabah), 2-4 item setiap satu dengan rmUnit & kuantiti munasabah.
- PENUTUP: 1 perenggan penuh dengan harapan program.
- MOTO: 1 slogan pendek.
Bahasa Melayu formal. JSON sah sahaja.`;

const USER_TMPL = (inp) => `MAKLUMAT PROGRAM (daripada pelajar):
${JSON.stringify(inp, null, 2)}

Hasilkan JSON kertas kerja penuh. KETAATI struktur templat DEM 2026 — semua medan wajib, tiada medan luar skema.`;

function validate(o) {
  const REQ = ["namaProgram","kelab","kampus","nomborPI","tujuan","latarBelakang","objektif","pelaksanaan","anjuran","tarikh","tarikhMasa","tempat","peringkat","kumpulanSasaran","tetamu","jawatankuasa","aturcara","perbelanjaan","pendapatan","keperluanProgram","pemetaanPI","sdg","penutup","pengarahProgram","penasihatProgram","moto"];
  const missing = REQ.filter(k => o[k] === undefined || o[k] === null);
  if (missing.length) return `medan tiada: ${missing.join(",")}`;
  if (!Array.isArray(o.objektif) || o.objektif.length < 2) return "objektif < 2";
  if (!Array.isArray(o.aturcara) || !o.aturcara.length) return "aturcara kosong";
  if (!Array.isArray(o.jawatankuasa) || o.jawatankuasa.length < 3) return "jawatankuasa < 3";
  if (!Array.isArray(o.perbelanjaan) || !o.perbelanjaan.length) return "perbelanjaan kosong";
  if (!Array.isArray(o.pemetaanPI) || !o.pemetaanPI.length) return "PI kosong";
  if (!Array.isArray(o.sdg) || !o.sdg.length) return "SDG kosong";
  for (const k of REQ) {
    if (JSON.stringify(o).length && JSON.stringify(o).includes("undefined")) return "undefined dikesan";
  }
  return null;
}

(async () => {
  const existing = fs.readdirSync(OUT).filter(f => f.startsWith("syn_") && f.endsWith(".json")).length;
  let ok = existing, fail = 0, n = existing;
  console.log(`sedia ada: ${existing} | sasaran tambah: ${TARGET}`);
  while (ok < existing + TARGET) {
    const inp = makeInput(n);
    let o = null;
    let apiFail = 0;
    for (let att = 1; att <= 3 && !o; att++) {
      let content;
      try {
        content = await chat(SYS_RUNTIME, USER_TMPL(inp), process.env.OPENCODE_API_KEY, MODEL, 16000, 300000);
      } catch (e) {
        apiFail++;
        console.log(`  ⚠ #${n} cuba ${att} API gagal: ${String(e.message).slice(0, 50)}`);
        if (apiFail >= 2) MODEL = "glm-5.3-flash"; // fallback model
        continue;
      }
      let t = String(content).replace(/```json/gi, "```").replace(/```/g, "").trim();
      const f = t.indexOf("{"), l = t.lastIndexOf("}");
      try {
        o = JSON.parse(t.slice(f, l + 1));
      } catch (e) {
        console.log(`  ⚠ #${n} cuba ${att} JSON rosak: ${String(e.message).slice(0, 50)}`);
        continue;
      }
      const err = validate(o);
      if (err) {
        o = null;
        console.log(`  ⚠ #${n} cuba ${att} LARI TEMPLATE: ${err} — cuba semula`);
      }
    }
    if (!o) { fail++; console.log(`✗ #${n} dibuang selepas 3 cubaan`); n++; continue; }
    n++;
    const pair = { messages: [
      { role: "system", content: SYS_RUNTIME },
      { role: "user", content: USER_TMPL(inp) },
      { role: "assistant", content: JSON.stringify(o, null, 1) },
    ]};
    fs.writeFileSync(path.join(OUT, `syn_${String(ok).padStart(3, "0")}.json`), JSON.stringify(pair, null, 1), "utf-8");
    ok++;
    console.log(`✓ ${ok}/${existing + TARGET} ${o.namaProgram.slice(0, 45)} | obj:${o.objektif.length} hari:${o.aturcara.length}`);
    if (ok % 25 === 0) console.log(`[checkpoint] ${ok} contoh sah disimpan`);
    rnd = Math.random;
  }
  console.log(`SELESAI: sah ${ok}, ditolak (lari template) ${fail}`);
})().catch(e => { console.error("FATAL:", e.message); process.exit(1); });
