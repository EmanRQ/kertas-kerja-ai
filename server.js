// ACTiGen - server utama
require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const os = require("os");
const multer = require("multer");
const { execFile } = require("child_process");
const { callAI, parseKertasKerja, chat, DEFAULT_MODEL } = require("./src/ai-client");
const { SYSTEM_PROMPT, buildUserPrompt } = require("./src/hep/prompt");
const mapper = require("./src/hep/pi-sdg-mapper");
const krisa = require("./src/krisa/krisa");
const ptd = require("./src/pertandingan/pertandingan.js");
const watcher = require("./src/model-watcher");

const app = express();
const PORT = process.env.PORT || 3000;
// ===== DATA: HEP & KRISA dipisah =====
const HEP_DATA = path.join(__dirname, "data", "hep");
const KRISA_DATA = path.join(__dirname, "data", "krisa");
const OUT_DIR = path.join(HEP_DATA, "outputs");      // dokumen HEP (kertas kerja)
const DRAFT_DIR = path.join(HEP_DATA, "drafts");     // draf kertas kerja
const UPLOAD_DIR = path.join(HEP_DATA, "uploads");   // logo HEP
const KRISA_OUT_DIR = path.join(KRISA_DATA, "outputs"); // dokumen KRISA
const TEMPLATE = path.join(__dirname, "assets", "template-demo2026.docx");
// LibreOffice: boleh override dengan SOFFICE_PATH (penting utk deploy Linux)
const SOFFICE = process.env.SOFFICE_PATH || (process.platform === "win32"
  ? "C:\\Program Files\\LibreOffice\\program\\soffice.exe"
  : "/usr/bin/soffice");
// Python: boleh override dengan PYTHON_PATH (Linux biasanya python3)
const PYTHON = process.env.PYTHON_PATH || (process.platform === "win32" ? "python" : "python3");

[OUT_DIR, DRAFT_DIR, UPLOAD_DIR, KRISA_OUT_DIR].forEach(dir => fs.mkdirSync(dir, { recursive: true }));

// --- upload logo (png/jpg/webp) ---
const uploadLogo = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || ".png").toLowerCase();
      cb(null, `logo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    cb(null, /^image\/(png|jpe?g|webp)$/i.test(file.mimetype));
  },
});

// --- upload dokumen user (.docx/.doc) ---
const uploadDoc = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (req, file, cb) => cb(null, `up_${Date.now()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    cb(null, /\.(docx?|\.doc)$/i.test(file.originalname) || /^application\/(vnd\.openxmlformats-officedocument\.wordprocessingml|msword)/.test(file.mimetype));
  },
});
const upload = uploadLogo;

app.use(express.json({ limit: "50mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOAD_DIR));
app.use("/templates", express.static(path.join(__dirname, "assets", "templates")));

// ================== WORD EDITOR: KONVERSI HTML <-> DOCX/PDF ==================
const HTMLCACHE = path.join(__dirname, "assets", "templates", "htmlcache");
fs.mkdirSync(HTMLCACHE, { recursive: true });

function sofficeTo(dir, target, file) {
  return new Promise((resolve, reject) => {
    // profil unik setiap panggilan: elak konflik dgn instance LibreOffice lain (single-instance lock)
    const profile = "file:///" + path.join(os.tmpdir(), `lo_profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).replace(/\\/g, "/");
    execFile(SOFFICE, [
      `--headless`,
      `-env:UserInstallation=${profile}`,
      "--convert-to", target,
      "--outdir", dir,
      file,
    ], { timeout: 180000 }, (err, stdout, stderr) => {
      if (err) { err.message = String(stderr || "") + err.message; return reject(err); }
      const base = path.basename(file, path.extname(file));
      const out = path.join(dir, base + "." + target.split(":")[0]);
      if (!fs.existsSync(out)) return reject(new Error("Konversi gagal (tiada output): " + out));
      resolve(out);
    });
  });
}

async function docxToHtml(docxPath, cacheHtml) {
  if (cacheHtml && fs.existsSync(cacheHtml)) return fs.readFileSync(cacheHtml, "utf-8");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kkhtml_"));
  await sofficeTo(tmp, "html", docxPath);
  const htmlFile = path.join(tmp, path.basename(docxPath, path.extname(docxPath)) + ".html");
  let html = fs.readFileSync(htmlFile, "utf-8");
  // inline semua gambar sebagai base64 supaya editor boleh paparkan terus
  html = html.replace(/src="([^"]+)"/g, (m, src) => {
    if (/^data:/i.test(src)) return m;
    const p = path.join(tmp, path.basename(src));
    if (fs.existsSync(p)) {
      const ext = path.extname(p).slice(1).toLowerCase().replace("jpeg", "jpg");
      return `src="data:image/${ext};base64,${fs.readFileSync(p).toString("base64")}"`;
    }
    return m;
  });
  // kekalkan SPACING: extract <style> dari <head> (yang akan terbuang bila innerHTML)
  // dan tampal semula bersama kandungan <body> sahaja
  const styleBlocks = (html.match(/<style[\s\S]*?<\/style>/gi) || []).join("\n");
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let body = bodyMatch ? bodyMatch[1] : html;
  // buang wrapper head/style lama & prolog XML
  body = body.replace(/<!DOCTYPE[^>]*>/gi, "").replace(/<\?xml[\s\S]*?\?>/g, "").trim();
  html = `${styleBlocks}\n${body}`;
  if (cacheHtml) fs.writeFileSync(cacheHtml, html, "utf-8");
  return html;
}

// buka template borang sebagai HTML (cache sekali je per template)
app.get("/api/template-html/:file", async (req, res) => {
  try {
    const name = path.basename(req.params.file);
    const file = path.join(__dirname, "assets", "templates", name);
    if (!fs.existsSync(file) || !/\.(docx|doc)$/i.test(name)) {
      return res.status(404).json({ error: "Template tiada atau bukan fail Word." });
    }
    const html = await docxToHtml(file, path.join(HTMLCACHE, name.replace(/\.(docx|doc)$/i, ".html")));
    res.json({ ok: true, html });
  } catch (err) {
    console.error("template-html error:", err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

// user upload kertas kerja sendiri (.docx) untuk diedit
app.post("/api/doc-convert", uploadDoc.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Fail tiada atau bukan .docx (maks 20MB)." });
  try {
    const html = await docxToHtml(req.file.path, null);
    const name = path.basename(req.file.originalname, path.extname(req.file.originalname));
    fs.unlink(req.file.path, () => {});
    res.json({ ok: true, html, name });
  } catch (err) {
    console.error("doc-convert error:", err);
    res.status(500).json({ error: "Penukaran fail gagal: " + (err.message || err) });
  }
});

// simpan HTML editor -> .docx + .pdf
app.post("/api/doc-save", async (req, res) => {
  try {
    const inner = String(req.body.body || "");
    const name = String(req.body.name || "document");
    const safe = name.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_").slice(0, 50) || "document";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const base = `${safe}_${stamp}`;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kksave_"));

    // keluarkan gambar base64 ke fail (LibreOffice lebih stabil dengan fail relatif)
    let idx = 0;
    let body = inner.replace(/src="data:image\/([a-z0-9]+);base64,([^"]+)"/gi, (m, ext, b64) => {
      idx++;
      const f = `img${idx}.${ext.toLowerCase() === "jpeg" ? "jpg" : ext.toLowerCase()}`;
      fs.writeFileSync(path.join(tmp, f), Buffer.from(b64, "base64"));
      return `src="${f}"`;
    });

    // penanda pemisah muka surat -> trick <br> MS Word yang LibreOffice hormati
    body = body.replace(/<div class=["']pagebreak["'][^>]*>(?:\s|&nbsp;)*<\/div>/g,
      '<br clear="all" style="page-break-before:always;">');

    // pindahkan <style> yang di-import ke dalam <head> export supaya spacing kekal
    let headStyles = "";
    body = body.replace(/<style[\s\S]*?<\/style>/gi, (m) => {
      headStyles += m + "\n";
      return "";
    });

    const full = `<html><head><meta charset="utf-8">${headStyles}<style>
@page { size: A4; margin: 2.54cm; }
body { font-family: 'Times New Roman', serif; font-size: 12pt; }
table { border-collapse: collapse; }
td, th { border: 1px solid #000; padding: 4px; }
.pagebreak { page-break-before: always; border: none; margin: 0; height: 0; }
img { max-width: 100%; }
</style></head><body>${body}</body></html>`;
    const htmlFile = path.join(tmp, base + ".html");
    fs.writeFileSync(htmlFile, full, "utf-8");

    const docx = await sofficeTo(tmp, "docx:MS Word 2007 XML", htmlFile);
    const docxOut = path.join(OUT_DIR, path.basename(docx));
    fs.copyFileSync(docx, docxOut);
    let pdf = null;
    try {
      const pdfTmp = await sofficeTo(tmp, "pdf", docxOut);
      const pdfName = path.basename(pdfTmp);
      fs.copyFileSync(pdfTmp, path.join(OUT_DIR, pdfName));
      pdf = pdfName;
    } catch (e) { console.error("pdf conv:", e.message); }
    res.json({ ok: true, docx: path.basename(docxOut), pdf });
  } catch (err) {
    console.error("doc-save error:", err);
    res.status(500).json({ error: "Simpan fail gagal: " + (err.message || err) });
  }
});

// ================== AI AUTO-ISI BORANG ==================
const AUTOFILL = {
  "borang-c": "Hasilkan KANDUNGAN LENGKAP untuk BORANG C (kertas cadangan aktiviti pelajar UiTM, pindaan 2023). Bahagian wajib: Maklumat Aktiviti (nama, tarikh, tempat, anjuran), Objektif Aktiviti, Kumpulan Sasaran, Perincian Pelaksanaan (jadual), Anggaran Perbelanjaan (jadual BIL/PERKARA/RM/KUANTITI/JUMLAH) dan Pernyataan Pertimbangan/Justifikasi. Guna data kertas kerja yang diberikan.",
  "minit-mesyuarat": "Hasilkan MINIT MESYUARAT kelab/persatuan pelajar UiTM yang lengkap: tajuk mesyuarat, tarikh/masa/tempat, kehadiran (senarai), perkara-perkara dibangkitkan bernombor (hujah + keputusan), jadual tindakan (Tindakan/PMO/Tarikh), hal-hal lain dan penutup. Guna maklumat program dalam data yang diberikan.",
  "laporan-aktiviti": "Hasilkan LAPORAN AKTIVITI PELAJAR penuh: Pengenalan, Objektif, Tarikh & Tempat, Anjuran, Ringkasan Pelaksanaan, Pencapaian Objektif, Kelemahan & Cabaran, Cadangan Penambahbaikan, Senarai Jawatankuasa, Anggaran Kewangan (jadual belanja berbanding sebenar) dan Penutup. Guna data kertas kerja yang diberikan (kira anggaran = belanja sebenar).",
  "laporan-sdg": "Hasilkan LAPORAN SDG penuh: maklumat program ringkas, pemetaan aktiviti dengan SDG (jadual: SDG, sasaran, indikator, pencapaian), analisis impak dan penutup. Guna data kertas kerja yang diberikan.",
  "borang-l2": "Hasilkan LAPORAN PENUTUP PENGANJURAN AKTIVITI (Borang L2): ringkasan aktiviti, pencapaian objektif, laporan kewangan ringkas, kelemahan, cadangan dan pengesahan. Guna data kertas kerja yang diberikan.",
  "buletin": "Hasilkan KANDUNGAN BULETIN AKTIVITI PELAJAR: tajuk utama program, rencana ringkas 3-4 perenggan bergaya berita, ruangan 'Kata Pengarah Program', sorotan aktiviti bernombor dan petikan motivasi. Ringkas, menarik, Bahasa Melayu. Guna data kertas kerja yang diberikan.",
  "surat-permohonan-program": "Hasilkan SURAT RASMI PERMOHONAN MENGADAKAN PROGRAM penuh (format surat rasmi UiTM): alamat pengirim, nombor rujukan, tarikh, alamat penerima, RUJUKAN, PERKARA, isi surat (tujuan, butiran program, permohonan kelulusan dan sokongan), penutup hormat dan blok tandatangan (pengarah program + penasihat). Guna data kertas kerja yang diberikan.",
};

app.post("/api/autofill", async (req, res) => {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "OPENCODE_API_KEY tiada dalam .env" });
  const { borangId, draftId, nota, model } = req.body || {};
  const spec = AUTOFILL[borangId];
  if (!spec) return res.status(400).json({ error: "Auto-isi tiada untuk borang ini." });

  let context = String(nota || "");
  if (draftId) {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(DRAFT_DIR, `${path.basename(draftId)}.json`), "utf-8"));
      context = (context ? context + "\n\n" : "") + "DATA KERTAS KERJA TERDULU:\n" + JSON.stringify(d.data || {}, null, 2);
    } catch {}
  }  if (!context.trim()) context = "Tiada data kertas kerja diberikan - reka butiran munasabah.";

  try {
    const modelPilihan = (!model || model === "auto") ? (watcher.fastest() || DEFAULT_MODEL) : model;
    const system = `Anda penulis borang/dokumen rasmi untuk kelab pelajar UiTM Cawangan Pahang. ${spec}

ATURAN OUTPUT: Balas HANYA kod HTML (TIADA code fence, TIADA penjelasan, TIADA <html>/<body>). Guna: <h3> untuk heading seksyen, <p> untuk perenggan, <table border="1"> untuk jadual, <ul>/<ol> untuk senarai, <b> untuk penekanan. Tulis dalam Bahasa Melayu formal. Jangan tinggalkan ruang kosong - jika maklumat tiada, gunakan "xxxxx" atau anggaran munasabah.`;
    const html = await chat(system, context, apiKey, modelPilihan);
    let t = html.replace(/```[a-z]*\n?/gi, "").trim();
    const first = t.indexOf("<");
    if (first > 0) t = t.slice(first);
    res.json({ ok: true, html: t, model: modelPilihan });
  } catch (err) {
    console.error("autofill error:", err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

// tulis fail dari outputs KRISA (selamat: hanya nama fail biasa)
app.get("/krisa-outputs/:name", (req, res) => {
  const name = path.basename(req.params.name);
  const file = path.join(KRISA_OUT_DIR, name);
  if (!fs.existsSync(file)) return res.status(404).send("Fail tiada");
  res.download(file);
});

// tulis fail dari outputs HEP (selamat: hanya nama fail biasa)
app.get("/outputs/:name", (req, res) => {
  const name = path.basename(req.params.name);
  const file = path.join(OUT_DIR, name);
  if (!fs.existsSync(file)) return res.status(404).send("Fail tiada");
  res.download(file);
});

function convertToPdf(docxPath) {
  return new Promise((resolve) => {
    const profile = "file:///" + path.join(os.tmpdir(), `lo_profile_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).replace(/\\/g, "/");
    execFile(SOFFICE, ["--headless", `-env:UserInstallation=${profile}`, "--convert-to", "pdf", "--outdir", OUT_DIR, docxPath], { timeout: 120000 }, (err) => {
      if (err) return resolve(null);
      resolve(docxPath.replace(/\.docx$/i, ".pdf"));
    });
  });
}

// Step 1: borang ringkas -> AI jana draf JSON (belum jana dokumen)
// FASA 1: rule-based PI/SDG cadangan awal (percuma) + cache input berulang (jimat kuota)
const crypto = require("crypto");
const CACHE_DIR = path.join(HEP_DATA, "cache");
fs.mkdirSync(CACHE_DIR, { recursive: true });

app.post("/api/draft", async (req, res) => {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "OPENCODE_API_KEY tiada dalam .env" });

  const form = req.body || {};
  if (!form.namaProgram || !form.kelab) {
    return res.status(400).json({ error: "Nama program dan nama kelab/persatuan wajib diisi." });
  }

  // cadangan awal rule-based (PERCUMA - tanpa AI)
  const saranan = { pi: mapper.suggestPI(form), sdg: mapper.suggestSDG(form) };

  // Fasa 1.5: model "auto" = pilih model paling laju pada masa sebenar (pengawas)
  let modelPilihan = form.model || DEFAULT_MODEL;
  if (!form.model || form.model === "auto") {
    modelPilihan = watcher.fastest() || DEFAULT_MODEL;
  }

  // cache: input sama -> hasil sama (tiada panggilan AI)
  const cacheable = !form.customPrompt && form.gunakanCache !== false && form.gunakanCache !== "0";
  const cacheKey = crypto.createHash("sha256")
    .update(JSON.stringify({ ...form, model: modelPilihan }))
    .digest("hex").slice(0, 32);
  const cacheFile = path.join(CACHE_DIR, `${cacheKey}.json`);
  if (cacheable && fs.existsSync(cacheFile)) {
    const cached = JSON.parse(fs.readFileSync(cacheFile, "utf-8"));
    return res.json({ ...cached, cached: true, ruleBased: saranan, model: modelPilihan });
  }

  try {
    const fullPrompt = SYSTEM_PROMPT + "\n\n" + buildUserPrompt(form, saranan);
    let content, model;
    if (form.customPrompt && String(form.customPrompt).trim()) {
      // pengguna edit prompt sendiri - kekal arahan JSON supaya dokumen boleh dibina
      content = await chat(
        SYSTEM_PROMPT + "\n\nPENTING: Arahan tambahan pengguna ada di bawah. Ikut arahan pengguna, TETAPI output MESTI kekal JSON sah mengikut skema di atas.",
        String(form.customPrompt),
        apiKey,
        modelPilihan
      );
      model = modelPilihan;
    } else {
      ({ content, model } = await callAI(form, apiKey, saranan, modelPilihan));
    }
    const data = parseKertasKerja(content);

    // maklumat borang mesti menang
    data.namaProgram = form.namaProgram;
    data.kelab = form.kelab;
    if (form.kerjasama && !/^(-|tiada)$/i.test(form.kerjasama.trim())) data.kerjasama = form.kerjasama;
    else delete data.kerjasama;
    data.kampus = form.kampus || data.kampus || "Raub";
    if (form.tarikh) data.tarikh = form.tarikh;
    if (form.tempat) data.tempat = form.tempat;
    if (form.tarikhMasa) data.tarikhMasa = form.tarikhMasa;
    if (form.anjuran) data.anjuran = form.anjuran;
    if (form.pengarahProgram) data.pengarahProgram = form.pengarahProgram;
    if (form.penasihatProgram) data.penasihatProgram = form.penasihatProgram;
    data.nomborPI = data.nomborPI || (data.pemetaanPI || []).map(x => x.no).join(", ");

    const result = { ok: true, model, data, prompt: form.customPrompt ? String(form.customPrompt) : fullPrompt, ruleBased: saranan };
    // simpan ke cache
    if (cacheable) {
      try { fs.writeFileSync(cacheFile, JSON.stringify(result), "utf-8"); } catch {}
    }
    res.json(result);
  } catch (err) {
    console.error("Draft error:", err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

// prompt sahaja - tanpa panggil AI (percuma & pantas)
app.post("/api/prompt", (req, res) => {
  const form = req.body || {};
  if (!form.namaProgram || !form.kelab) {
    return res.status(400).json({ error: "Nama program dan nama kelab/persatuan wajib diisi." });
  }
  res.json({ ok: true, prompt: SYSTEM_PROMPT + "\n\n" + buildUserPrompt(form) });
});

// Step 2: data (yang sudah diedit oleh pengguna) -> docx + pdf (tiada panggilan AI)
app.post("/api/generate", async (req, res) => {
  const data = (req.body && req.body.data) ? req.body.data : (req.body || {});
  if (!data.namaProgram || !data.kelab) {
    return res.status(400).json({ error: "Nama program dan nama kelab/persatuan wajib ada." });
  }

  try {
    data.nomborPI = data.nomborPI || (data.pemetaanPI || []).map(x => x.no).join(", ");

    // logo: nama fail dalam uploads -> laluan penuh untuk fill_template.py
    ["logoKelab", "logoSDG", "logoKerjasama"].forEach(k => {
      if (data[k]) {
        const abs = path.join(UPLOAD_DIR, path.basename(String(data[k])));
        if (fs.existsSync(abs)) data[k] = abs;
        else delete data[k];
      }
    });

    const safeName = (data.namaProgram || "kertas-kerja")
      .replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_")
      .slice(0, 60) || "kertas-kerja";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const docxPath = path.join(OUT_DIR, `${safeName}_${stamp}.docx`);

    // isi kandungan ke dalam template asal (design kekal 100%)
    const jsonPath = docxPath.replace(/\.docx$/, ".json");
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), "utf-8");
    await new Promise((resolve, reject) => {
      execFile(PYTHON, [path.join(__dirname, "src", "hep", "fill_template.py"), TEMPLATE, docxPath, jsonPath], { timeout: 120000 }, (err, stdout, stderr) => {
        if (err) return reject(new Error(`Fill template gagal: ${stderr || err.message}`));
        resolve(stdout);
      });
    });
    const pdfPath = await convertToPdf(docxPath);

    res.json({
      ok: true,
      docx: path.basename(docxPath),
      pdf: pdfPath ? path.basename(pdfPath) : null,
    });
  } catch (err) {
    console.error("Generate error:", err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

// --- upload logo ---
app.post("/api/upload", upload.single("logo"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Fail bukan imej (guna PNG/JPG/WebP, maks 5MB)." });
  res.json({ ok: true, file: req.file.filename, url: "/uploads/" + req.file.filename });
});

// --- simpan / sambung draf ---
function draftList() {
  return fs.readdirSync(DRAFT_DIR).filter(f => f.endsWith(".json")).map(f => {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(DRAFT_DIR, f), "utf-8"));
      return { id: j.id, name: j.name, savedAt: j.savedAt, namaProgram: j.data?.namaProgram, kelab: j.data?.kelab, tarikh: j.data?.tarikh };
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || ""));
}

app.post("/api/drafts", (req, res) => {
  const { id, name, data } = req.body || {};
  if (!data || !data.namaProgram) return res.status(400).json({ error: "Tiada data draf." });
  const draftId = id || `d${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const draft = { id: draftId, name: name || data.namaProgram, savedAt: new Date().toISOString(), data };
  fs.writeFileSync(path.join(DRAFT_DIR, `${draftId}.json`), JSON.stringify(draft, null, 2), "utf-8");
  res.json({ ok: true, id: draftId, name: draft.name, savedAt: draft.savedAt });
});

app.get("/api/drafts", (req, res) => res.json({ ok: true, drafts: draftList() }));

app.get("/api/drafts/:id", (req, res) => {
  const file = path.join(DRAFT_DIR, `${path.basename(req.params.id)}.json`);
  if (!fs.existsSync(file)) return res.status(404).json({ error: "Draf tiada." });
  res.json(JSON.parse(fs.readFileSync(file, "utf-8")));
});

// ================== MODUL KRISA (HIDDEN/BETA) ==================
app.get("/api/krisa/docs", (req, res) => res.json({ ok: true, docs: krisa.DOCS.map(({ code, nama }) => ({ code, nama })) }));

// simpan projek KRISA
app.post("/api/krisa/projects", (req, res) => {
  const { id, data } = req.body || {};
  if (!data || !data.namaSistem) return res.status(400).json({ error: "Nama sistem wajib." });
  const pid = id || `kp${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  fs.writeFileSync(path.join(krisa.PROJ_DIR, `${pid}.json`), JSON.stringify({ id: pid, savedAt: new Date().toISOString(), data }), "utf-8");
  res.json({ ok: true, id: pid });
});
app.get("/api/krisa/projects", (req, res) => {
  const list = fs.readdirSync(krisa.PROJ_DIR).filter(f => f.endsWith(".json")).map(f => {
    try { const j = JSON.parse(fs.readFileSync(path.join(krisa.PROJ_DIR, f), "utf-8")); return { id: j.id, savedAt: j.savedAt, namaSistem: j.data.namaSistem }; } catch { return null; }
  }).filter(Boolean).sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || ""));
  res.json({ ok: true, projects: list });
});

// generate dokumen KRISA
app.post("/api/krisa/generate", async (req, res) => {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "OPENCODE_API_KEY tiada dalam .env" });
  const { code, project, model } = req.body || {};
  if (!code || !project || !project.namaSistem) return res.status(400).json({ error: "code + project.namaSistem wajib." });
  try {
    const result = await krisa.generate({
      code, project, model, apiKey,
      pythonBin: PYTHON,
      convertToPdf,
      outDir: KRISA_OUT_DIR,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error("krisa generate error:", err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

// ==== Pengawas latensi model: tahu model paling laju masa sebenar ====
watcher.startWatcher(process.env.OPENCODE_API_KEY);
app.get("/api/model-health", (req, res) => {
  const h = watcher.health();
  res.json({ ok: true, health: h, fastest: watcher.fastest() || "glm-5.3-flash" });
});

// ==== Pengawas latensi model selesai ====

app.get("/api/models-default", (req, res) => res.json({ model: DEFAULT_MODEL }));

// ================== MODUL PERTANDINGAN INOVASI ==================
const PD_OUT = ptd.OUTPUTS;

app.get("/pertandingan-outputs/:name", (req, res) => {
  const name = path.basename(req.params.name);
  const file = path.join(PD_OUT, name);
  if (!fs.existsSync(file)) return res.status(404).send("Fail tiada");
  res.download(file);
});

// upload folder projek (webkitdirectory) - simpan & analisis
const upFolder = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 40 },
});

app.post("/api/pertandingan/upload", upFolder.array("files", 40), (req, res) => {
  try {
    const pid = (req.body.pid && /^[\w-]+$/.test(req.body.pid)) ? req.body.pid : `pd${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const dir = path.join(ptd.UPLOADS, pid);
    fs.mkdirSync(dir, { recursive: true });
    let saved = 0;
    for (const f of req.files || []) {
      const safe = path.basename(f.originalname).replace(/[^\w\.\- ()]/g, "_");
      fs.writeFileSync(path.join(dir, safe), f.buffer);
      saved++;
    }
    const project = {
      namaProjek: req.body.namaProjek || "",
      kategori: req.body.kategori || "",
      masalah: req.body.masalah || "",
      penyelesaian: req.body.penyelesaian || "",
      team: req.body.team || "",
      nota: req.body.nota || "",
    };
    const summary = ptd.summarizeFolder(dir);
    fs.writeFileSync(path.join(ptd.PROJECTS, `${pid}.json`), JSON.stringify({ id: pid, savedAt: new Date().toISOString(), project, summary: { jumlahFail: summary.jumlahFail, images: summary.images.length, textFiles: summary.textFiles }, data: { ...project, summary } }, null, 2), "utf-8");
    res.json({ ok: true, pid, saved, summary: { jumlahFail: summary.jumlahFail, images: summary.images, docs: summary.docs, textFiles: summary.textFiles, senaraiFail: summary.senaraiFail.slice(0, 40) } });
  } catch (err) {
    console.error("pd upload error:", err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

// jana abstract + extended abstract (AI)
app.post("/api/pertandingan/generate", async (req, res) => {
  const apiKey = process.env.OPENCODE_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "OPENCODE_API_KEY tiada dalam .env" });
  const { pid, project, lang, model } = req.body || {};
  if (!project || !project.namaProjek) return res.status(400).json({ error: "Nama projek wajib." });
  try {
    let folderSummary = null;
    if (pid && fs.existsSync(path.join(ptd.UPLOADS, pid))) {
      folderSummary = ptd.summarizeFolder(path.join(ptd.UPLOADS, pid));
    }
    const modelPilihan = (!model || model === "auto") ? (watcher.fastest() || DEFAULT_MODEL) : model;
    const { draft, prompt } = await ptd.generate({ project, folderSummary, lang, apiKey, model: modelPilihan });
    const savedPid = pid || `pd${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    fs.writeFileSync(path.join(ptd.PROJECTS, `${savedPid}.json`), JSON.stringify({ id: savedPid, savedAt: new Date().toISOString(), project, draft }, null, 2), "utf-8");
    res.json({ ok: true, pid: savedPid, draft, prompt, model: modelPilihan });
  } catch (err) {
    console.error("pd generate error:", err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

// bina DOCX + PDF daripada draf (yang diedit)
app.post("/api/pertandingan/docx", async (req, res) => {
  try {
    const { draft } = req.body || {};
    if (!draft || !draft.abstract) return res.status(400).json({ error: "Draf tiada." });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pd_"));
    const jsonPath = path.join(tmp, "draft.json");
    fs.writeFileSync(jsonPath, JSON.stringify(draft, null, 2), "utf-8");
    const out = await new Promise((resolve, reject) => {
      execFile(PYTHON, [path.join(__dirname, "src", "pertandingan", "build_doc.py"), jsonPath, tmp], { timeout: 120000 }, (err, stdout, stderr) => {
        if (err) return reject(new Error("build_doc gagal: " + (stderr || err.message)));
        const m = String(stdout).match(/OK\|(.+?)\|(.+)/);
        if (!m) return reject(new Error("build_doc output tidak dikenali"));
        resolve({ abstract: m[1].trim(), extended: m[2].trim() });
      });
    });
    const files = {};
    for (const kind of ["abstract", "extended"]) {
      const docxSrc = out[kind];
      const name = path.basename(docxSrc);
      fs.copyFileSync(docxSrc, path.join(PD_OUT, name));
      files[kind] = { docx: name, pdf: null };
      try {
        const pdfTmp = await new Promise((resolve, reject) => {
          const profile = "file:///" + path.join(os.tmpdir(), `lo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).replace(/\\/g, "/");
          execFile(SOFFICE, ["--headless", `-env:UserInstallation=${profile}`, "--convert-to", "pdf", "--outdir", tmp, docxSrc], { timeout: 120000 }, (err) => err ? reject(err) : resolve());
        });
        const pdfName = name.replace(/\.docx$/i, ".pdf");
        fs.copyFileSync(path.join(tmp, pdfName), path.join(PD_OUT, pdfName));
        files[kind].pdf = pdfName;
      } catch (e) { console.error("pd pdf:", e.message); }
    }
    res.json({ ok: true, files });
  } catch (err) {
    console.error("pd docx error:", err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

app.listen(PORT, () => {
  console.log(`✅ ACTiGen berjalan: http://localhost:${PORT}`);
  console.log(`   Model default: ${DEFAULT_MODEL}`);
});
