// ============================================================
// Fasa 3.4: PEMBETULAN DATASET — training_set_v3
// Punca output "kasar" model lama:
//   1) 253 sampel sintetik: aturcara bentuk FLAT {masa,aktiviti}
//      sedangkan fill_template.py minta {tarikh, aktiviti:[{masa,aktiviti}]}
//      -> Lampiran II DOCX kosong
//   2) 6 bentuk skema berbeza untuk pemetaanPI/sdg/AJK/perbelanjaan
//   3) nomborPI pelbagai gaya ("PI 1.1", "PI/GPS/..", kosong)
//   4) prompt latihan != prompt runtime sebenar
//   5) tiada pintu kualiti ketat (AJK < 8 lolos)
// v3: normalisasi skema + pembaikan + prompt runtime tepat + pintu ketat
// ============================================================
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { SYSTEM_PROMPT, buildUserPrompt } = require("./src/hep/prompt");
const mapper = require("./src/hep/pi-sdg-mapper");
const { PI_HEP_2026, SDG_LIST } = require("./src/hep/pi-sdg");

const IN = path.join(__dirname, "train", "processed", "training_set_v2.jsonl");
const OUT = path.join(__dirname, "train", "processed", "training_set_v3.jsonl");
const REPORT = path.join(__dirname, "train", "processed", "v3_report.json");

// kod PI yang sah (daripada PI HEP 2026 sebenar)
const VALID_PI = new Set(PI_HEP_2026.map(p => p.code));
const PI_NAME = Object.fromEntries(PI_HEP_2026.map(p => [p.code, p.name]));
const VALID_SDG = new Set(SDG_LIST.map(s => Number(s.no)));
const SDG_NAME = Object.fromEntries(SDG_LIST.map(s => [Number(s.no), s.name]));

// urutan kunci kanon (ikut skema prompt.js runtime)
const ORDER = ["namaProgram","kelab","kerjasama","kampus","nomborPI","tujuan","latarBelakang","objektif","pelaksanaan","moto","anjuran","tarikh","tarikhMasa","tempat","peringkat","kumpulanSasaran","tetamu","jawatankuasa","aturcara","perbelanjaan","pendapatan","keperluanProgram","pemetaanPI","sdg","penutup","pengarahProgram","penasihatProgram"];
const SCALARS = ["namaProgram","kelab","kampus","tujuan","latarBelakang","pelaksanaan","anjuran","tarikh","tarikhMasa","tempat","peringkat","kumpulanSasaran","penutup"];
const S = v => String(v ?? "").trim();

// ---------- normalisasi ATURCARA: apa-apa bentuk -> [{tarikh, aktiviti:[{masa,aktiviti}]}] ----------
function normAturcara(a, formTarikh) {
  const days = new Map();
  const put = (dayKey, r) => {
    if (!r || typeof r !== "object") return;
    const masa = S(r.masa ?? r.masa ?? r.waktu);
    const act = S(r.aktiviti ?? r.kandungan ?? r.perkara);
    if (!masa || !act) return;
    const key = S(dayKey) || S(formTarikh) || "HARI 1";
    if (!days.has(key)) days.set(key, []);
    days.get(key).push({ masa, aktiviti: act });
  };
  if (!Array.isArray(a)) return [];
  for (const item of a) {
    if (!item || typeof item !== "object") continue;
    const dayKey = S(item.tarikh ?? item.hari) || S(formTarikh) || "HARI 1";
    const list = Array.isArray(item.aktiviti) && item.aktiviti.length && typeof item.aktiviti[0] === "object" && "masa" in item.aktiviti[0]
      ? item.aktiviti
      : Array.isArray(item.sesi) ? item.sesi
      : Array.isArray(item.items) ? item.items
      : Array.isArray(item.jadual) ? item.jadual
      : ("masa" in item ? [item] : null);
    if (Array.isArray(list)) list.forEach(r => put(item.hari ?? item.tarikh ?? (dayKey && "masa" in item ? dayKey : formTarikh), { masa: r.masa, aktiviti: r.aktiviti }));
  }
  return [...days.entries()].map(([tarikh, aktiviti]) => ({ tarikh, aktiviti }));
}

// ---------- normalisasi medan array lain ----------
function normJawatankuasa(j) {
  const out = [], seen = new Set();
  for (const x of Array.isArray(j) ? j : []) {
    if (!x || typeof x !== "object") continue;
    // bentuk {nama, peranan}: "peranan" ialah jawatan sebenar
    // bentuk {bilangan, jawatan, nama}: abaikan bilangan
    const jawatan = S(x.jawatan ?? x.pos ?? x.peranan);
    const nama = S(x.nama ?? x.name);
    if (!jawatan) continue;
    const key = jawatan.toUpperCase() + "|" + nama.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ jawatan, nama: nama || "xxxxx" });
  }
  return out;
}
function normPemetaanPI(p, contohTeks) {
  const arr = Array.isArray(p) ? p : (p && typeof p === "object" ? Object.values(p) : []);
  const out = [], seen = new Set();
  for (const x of arr) {
    if (!x || typeof x !== "object") continue;
    let no = S(x.no ?? x.pi ?? x.kod ?? x.code ?? x.nomborPI).toUpperCase();
    const teks = S(x.penerangan ?? x.deskripsi ?? x.huraian ?? x.keterangan);
    if (!VALID_PI.has(no)) {
      // kod lama ("PI 1.1", "PI029", "PI 2") -> semak silang kata kunci mapper
      const saran = mapper.suggestPI({ namaProgram: "", tujuan: teks || contohTeks, sasaran: "", kategori: "", masalah: "", penyelesaian: teks || contohTeks, catatan: "", bajet: "", nota: "" }, 1);
      if (!saran.length) continue;
      no = saran[0].no;
    }
    if (seen.has(no)) continue;
    seen.add(no);
    out.push({ no, penerangan: teks || PI_NAME[no] });
  }
  return out.slice(0, 4);
}
function normSDG(s) {
  // bentuk: {no,nama,penerangan} | {kod:"SDG 3",nama,justifikasi} | {matlamat:"SDG 3: ...",penjelasan}
  //          ["SDG 3: Kesihatan...", ...] | objek {0:{...},1:{...}}
  const arr = Array.isArray(s) ? s : (s && typeof s === "object" ? Object.values(s) : []);
  const out = [], seen = new Set();
  for (const x of arr) {
    let no = 0, nama = "", penerangan = "";
    if (typeof x === "string") {
      // "SDG 3: Kesihatan dan Kesejahteraan Baik" / "SDG 4 - Pendidikan Berkualiti"
      no = Number(x.replace(/[^0-9]/g, "").slice(0, 2));
      nama = S(x.split(/[:\-–—]/).slice(1).join(":"));
      penerangan = S(x);
    } else if (x && typeof x === "object") {
      const raw = S(x.no ?? x.sdg ?? x.kod ?? x.noSDG ?? x.nombor ?? x.nomor ?? x.matlamat);
      no = Number(raw.replace(/[^0-9]/g, "").slice(0, 2));
      nama = S(x.nama ?? x.name);
      penerangan = S(x.penerangan ?? x.deskripsi ?? x.huraian ?? x.justifikasi ?? x.penjelasan ?? x.keterangan ?? x.rasional ?? x.tujuan);
    }
    if (!VALID_SDG.has(no) || seen.has(no)) continue;
    seen.add(no);
    out.push({
      no,
      nama: nama || SDG_NAME[no],
      penerangan: penerangan || `Program ini menyokong matlamat SDG ${no} (${SDG_NAME[no]}) selaras dengan tujuan dan impak program.`,
    });
  }
  return out.slice(0, 4);
}
function normTetamu(t) {
  return (Array.isArray(t) ? t : []).map(x => ({
    nama: S(x.nama ?? x.name),
    jawatan: S(x.jawatan ?? x.jawatan),
    peranan: S(x.peranan ?? x.peranan),
  })).filter(x => x.nama);
}
function normPerbelanjaan(pb) {
  return (Array.isArray(pb) ? pb : []).map(k => ({
    kategori: S(k.kategori).toUpperCase() || "LAIN-LAIN",
    item: (Array.isArray(k.item) ? k.item : Array.isArray(k.items) ? k.items : Array.isArray(k.butiran) ? k.butiran : []).map(it => ({
      perkara: S(it.perkara ?? it.butiran ?? it.item ?? it.nama),
      rmUnit: Number(it.rmUnit ?? it.harga ?? it.rm) || 0,
      kuantiti: it.kuantiti ?? it.qty ?? it.bilangan ?? 1,
    })).filter(x => x.perkara),
  })).filter(k => k.item.length);
}
function normPendapatan(p) {
  return (Array.isArray(p) ? p : []).map(x => {
    const rm = Number(x.rm ?? x.harga ?? 0) || 0;
    const kuantiti = x.kuantiti ?? x.qty ?? 1;
    return { perkara: S(x.perkara ?? x.butiran), rm, kuantiti, jumlah: Number(x.jumlah ?? (rm * (Number(kuantiti) || 1))) || 0 };
  }).filter(x => x.perkara);
}
function normKeperluan(k) {
  return (Array.isArray(k) ? k : []).map(x => ({
    perkara: S(x.perkara ?? x.butiran ?? x.item),
    kuantiti: S(x.kuantiti ?? x.qty) || "1",
    bahagian: S(x.bahagian ?? x.bahagian),
    tarikh: S(x.tarikh),
  })).filter(x => x.perkara);
}

// ---------- proses ----------
const lines = fs.readFileSync(IN, "utf-8").split("\n").filter(l => l.trim());
const kept = [], dropped = [];
const repairs = { aturFlat: 0, aturSesi: 0, piRepaired: 0, sdgNama: 0, objUntuk: 0, ajkxxx: 0, penutupFormula: 0, piDariMapper: 0, sdgDariMapper: 0 };

for (const l of lines) {
  const d = JSON.parse(l);
  const userMsg = d.messages.find(m => m.role === "user").content;
  const o = JSON.parse(d.messages.find(m => m.role === "assistant").content);
  const fail = (dropped.length, null); // noop

  // kaut input borang daripada prompt lama
  const b1 = userMsg.indexOf("{"), b2 = userMsg.lastIndexOf("}");
  if (b1 < 0 || b2 <= b1) { dropped.push({ n: o.namaProgram, sebab: "input borang tidak dapat dikaut" }); continue; }
  let form;
  try { form = JSON.parse(userMsg.slice(b1, b2 + 1)); } catch { dropped.push({ n: o.namaProgram, sebab: "input borang rosak" }); continue; }

  const reasons = [];
  // ---------- normalisasi ----------
  const atur = normAturcara(o.aturcara, o.tarikh || form.tarikh);
  const totalAkt = atur.reduce((s, x) => s + x.aktiviti.length, 0);
  const ajk = normJawatankuasa(o.jawatankuasa);
  const konteks = [S(o.tujuan), S(o.latarBelakang), S(o.pelaksanaan)].join(" ");
  let pi = normPemetaanPI(o.pemetaanPI, konteks);
  // sandaran: kalau jadual pemetaanPI tiada tapi nomborPI ada kod KPIB sah
  if (!pi.length && Array.isArray(o.pemetaanPI) && !o.pemetaanPI.length) {
    const kod = (S(o.nomborPI).toUpperCase().match(/KPIB(0[1-9]|1[0-7])/g) || []);
    pi = [...new Set(kod)].slice(0, 4).map(no => ({ no, penerangan: PI_NAME[no] }));
  }
  // sandaran terakhir: guna saranan rule-based mapper atas konteks program
  // (mengajar model kekal dengan CADANGAN AWAL yang diberi runtime)
  const sarananAwal = { pi: mapper.suggestPI(form), sdg: mapper.suggestSDG(form) };
  if (!pi.length && sarananAwal.pi.length) {
    pi = sarananAwal.pi.slice(0, 3).map(x => ({ no: x.no, penerangan: PI_NAME[x.no] }));
    repairs.piDariMapper++;
  }
  const sdg = normSDG(o.sdg);
  if (!sdg.length && sarananAwal.sdg.length) {
    sdg.push(...sarananAwal.sdg.slice(0, 3).map(x => ({ no: Number(x.no), nama: SDG_NAME[Number(x.no)] || "", penerangan: `Program ini menyokong matlamat SDG ${x.no} (${SDG_NAME[Number(x.no)] || ""}) selaras dengan tujuan dan impak program.` })));
    repairs.sdgDariMapper++;
  }
  if (atur.length !== (Array.isArray(o.aturcara) ? o.aturcara.length : 0) && totalAkt) repairs.aturFlat++;
  if (Array.isArray(o.aturcara) && o.aturcara.length && o.aturcara[0] && Array.isArray(o.aturcara[0].sesi)) repairs.aturSesi++;

  const nomborPI = pi.length ? pi.map(x => x.no).join(", ") : "";
  if (S(o.nomborPI).toUpperCase() !== nomborPI && nomborPI) repairs.piRepaired++;

  let objektif = (Array.isArray(o.objektif) ? o.objektif : []).map(S).filter(Boolean).slice(0, 5);
  const beforeObj = objektif.join("|");
  objektif = objektif.map(x => /^untuk\b/i.test(x) ? x : "Untuk " + x.charAt(0).toLowerCase() + x.slice(1));
  if (objektif.join("|") !== beforeObj) repairs.objUntuk++;

  const tetamu = normTetamu(o.tetamu);
  const perbelanjaan = normPerbelanjaan(o.perbelanjaan);
  const pendapatan = normPendapatan(o.pendapatan);
  const keperluanProgram = normKeperluan(o.keperluanProgram);

  // pengarah/penasihat kosong -> "xxxxx" (ikut Peraturan 10 prompt runtime)
  let pengarah = S(o.pengarahProgram) || "xxxxx";
  let penasihat = S(o.penasihatProgram) || "xxxxx";
  if (pengarah === "xxxxx" || penasihat === "xxxxx") repairs.ajkxxx++;

  // ---------- pintu kualiti ----------
  // penutup kosong = kegagalan ekstraksi lama (dokumen sebenar ada penutup formula).
  // Pulihkan dengan formula piawaian gaya UiTM (personalikan nama kelab).
  let penutup = S(o.penutup);
  if (!penutup) {
    const kelab = S(o.kelab) || "Kelab dan Persatuan";
    penutup = `${kelab} berharap dengan berlangsungnya program ini, Universiti Teknologi MARA (UiTM) Cawangan Pahang dapat melahirkan pelajar yang berdaya saing, berketerampilan dan berintegriti. Segala perhatian dan kerjasama pihak berkenaan mengenai perkara ini amat dihargai dan didahului dengan ucapan terima kasih.`;
    repairs.penutupFormula++;
  }
  if (SCALARS.some(k => k !== "penutup" && !S(o[k]))) reasons.push(`medan skalar kosong: ${SCALARS.filter(k => k !== "penutup" && !S(o[k])).join(",")}`);
  if (totalAkt < 8) reasons.push(`aturcara < 8 aktiviti (${totalAkt})`);
  if (ajk.length < 8) reasons.push(`jawatankuasa < 8 (${ajk.length})`);
  if (pi.length < 1) reasons.push("pemetaanPI kosong/tidak sah");
  if (sdg.length < 1) reasons.push("sdg kosong");
  if (objektif.length < 3) reasons.push(`objektif < 3 (${objektif.length})`);
  if (penutup.length < 80) reasons.push("penutup < 80 aksara");
  if (S(o.moto).length < 4) reasons.push("moto kosong");

  if (reasons.length) { dropped.push({ n: S(o.namaProgram).slice(0, 50), sebab: reasons.join("; ") }); continue; }

  // ---------- bina objek kanon (urutan tepat) ----------
  const out = {};
  const vals = {
    namaProgram: S(o.namaProgram),
    kelab: S(o.kelab),
    kerjasama: S(o.kerjasama) || "Tiada",
    kampus: S(o.kampus) || "Raub",
    nomborPI,
    tujuan: S(o.tujuan),
    latarBelakang: S(o.latarBelakang),
    objektif,
    pelaksanaan: S(o.pelaksanaan),
    moto: S(o.moto),
    anjuran: S(o.anjuran),
    tarikh: S(o.tarikh),
    tarikhMasa: S(o.tarikhMasa),
    tempat: S(o.tempat),
    peringkat: S(o.peringkat),
    kumpulanSasaran: S(o.kumpulanSasaran),
    tetamu,
    jawatankuasa: ajk,
    aturcara: atur,
    perbelanjaan,
    pendapatan,
    keperluanProgram,
    pemetaanPI: pi,
    sdg,
    penutup,
    pengarahProgram: pengarah,
    penasihatProgram: penasihat,
  };
  for (const k of ORDER) out[k] = vals[k];

  // prompt latihan = PROMPT RUNTIME SEBENAR (sistem + buildUserPrompt + saranan rule-based)
  kept.push({
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildUserPrompt(form, sarananAwal) },
      { role: "assistant", content: JSON.stringify(out, null, 1) },
    ],
  });
}

fs.writeFileSync(OUT, kept.map(x => JSON.stringify(x, null, 0)).join("\n"), "utf-8");
const report = {
  masukan: lines.length,
  dikekalkan: kept.length,
  dibuang: dropped.length,
  pembaikan: repairs,
  sebabDibuang: Object.entries(dropped.reduce((m, d) => { const k = (d.sebab || "").split("; ")[0].replace(/\(.*\)/, "").trim(); m[k] = (m[k] || 0) + 1; return m; }, {})),
};
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1), "utf-8");
console.log(JSON.stringify(report, null, 1));
console.log(`\ntraining_set_v3.jsonl: ${kept.length} contoh | ${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MB`);
