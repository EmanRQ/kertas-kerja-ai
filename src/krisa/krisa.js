// Modul KRISA: senarai dokumen, outline cache & penjanaan
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFile } = require("child_process");
const { chat, DEFAULT_MODEL } = require("../ai-client");

const KRISA_DIR = path.join(__dirname, "..", "..", "assets", "krisa");
const OUTLINE_DIR = path.join(KRISA_DIR, "outlines");
const PROJ_DIR = path.join(__dirname, "..", "..", "data", "krisa", "projects");
fs.mkdirSync(OUTLINE_DIR, { recursive: true });
fs.mkdirSync(PROJ_DIR, { recursive: true });

const DOCS = [
  { code: "D01", file: "D01_DOKUMEN_PELAN_PEMBANGUNAN_SISTEM_PPS.docx", nama: "Pelan Pembangunan Sistem (PPS)" },
  { code: "D02", file: "D02_DOKUMEN_SPESIFIKASI_KEPERLUAN_BISNES_BRS.docx", nama: "Spesifikasi Keperluan Bisnes (BRS)" },
  { code: "D03", file: "D03_DOKUMEN_SPESIFIKASI_KEPERLUAN_SISTEM_SRS.docx", nama: "Spesifikasi Keperluan Sistem (SRS)" },
  { code: "D04", file: "D04_DOKUMEN_SPESIFIKASI_REKABENTUK_SISTEM_SDS.docx", nama: "Spesifikasi Rekabentuk Sistem (SDS)" },
  { code: "D05", file: "D05_DOKUMEN_PELAN_MIGRASI_DATA.docx", nama: "Pelan Migrasi Data" },
  { code: "D06", file: "D06_DOKUMEN_SPESIFIKASI_MIGRASI_DATA.docx", nama: "Spesifikasi Migrasi Data" },
  { code: "D07", file: "D07_DOKUMEN_PELAN_INTEGRASI_SISTEM.docx", nama: "Pelan Integrasi Sistem" },
  { code: "D08", file: "D08_DOKUMEN_SPESIFIKASI_INTEGRASI_DATA.docx", nama: "Spesifikasi Integrasi Data" },
  { code: "D09", file: "D09_DOKUMENTASI_PANGKALAN_DATA.docx", nama: "Dokumentasi Pangkalan Data" },
  { code: "D10", file: "D10_DOKUMENTASI_KOD_SUMBER.docx", nama: "Dokumentasi Kod Sumber" },
  { code: "D11", file: "D11_DOKUMEN_LAPORAN_UJIAN_SISTEM.docx", nama: "Laporan Ujian Sistem" },
  { code: "D12", file: "D12_DOKUMEN_PELAN_INDUK_PENGUJIAN.docx", nama: "Pelan Induk Pengujian" },
  { code: "D13", file: "D13_DOKUMEN_PELAN_UJIAN_PENERIMAAN_UAT-PAT.docx", nama: "Pelan Ujian Penerimaan (UAT-PAT)" },
  { code: "D14", file: "D14_DOKUMEN_LAPORAN_UJIAN_PENERIMAAN_UAT_PAT.docx", nama: "Laporan Ujian Penerimaan (UAT-PAT)" },
  { code: "D15", file: "D15_DOKUMEN_LAPORAN_MIGRASI_DATA.docx", nama: "Laporan Migrasi Data" },
  { code: "D16", file: "D16_DOKUMEN_LAPORAN_PENAMATAN_UJIAN.docx", nama: "Laporan Penamatan Ujian" },
  { code: "D17", file: "D17_DOKUMEN_MANUAL_PENGGUNA_SISTEM.docx", nama: "Manual Pengguna Sistem" },
  { code: "D18", file: "D18_DOKUMEN_LAPORAN_SERAHAN_SISTEM.docx", nama: "Laporan Serahan Sistem" },
];

function templatePath(code) {
  const d = DOCS.find(x => x.code === String(code).toUpperCase());
  if (!d) return null;
  const p = path.join(KRISA_DIR, d.file);
  return fs.existsSync(p) ? p : null;
}

function outlinePath(code) {
  const d = DOCS.find(x => x.code === String(code).toUpperCase());
  return path.join(OUTLINE_DIR, `${d ? d.code : code}.json`);
}

// outline: senarai seksyen templat (cache per dokumen) - guna outlineAsync()

// versi promise
function outlineAsync(code, pythonBin) {
  return new Promise((resolve, reject) => {
    const cached = outlinePath(code);
    if (fs.existsSync(cached)) return resolve(JSON.parse(fs.readFileSync(cached, "utf-8")));
    const tpl = templatePath(code);
    if (!tpl) return reject(new Error("Template KRISA tiada: " + code));
    const out = path.join(OUTLINE_DIR, `${String(code).toUpperCase()}.json.tmp`);
    execFile(pythonBin, [path.join(__dirname, "krisa_outline.py"), tpl, out], { timeout: 120000 }, (err) => {
      if (err) return reject(err);
      const finalPath = outlinePath(code);
      fs.copyFileSync(out, finalPath);
      fs.unlink(out, () => {});
      resolve(JSON.parse(fs.readFileSync(finalPath, "utf-8")));
    });
  });
}

function fillAsync(pythonBin, template, output, contentFile) {
  return new Promise((resolve, reject) => {
    execFile(pythonBin, [path.join(__dirname, "fill_krisa.py"), template, output, contentFile], { timeout: 180000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`fill_krisa gagal: ${stderr || err.message}`));
      resolve(stdout);
    });
  });
}

const SYSTEM_PROMPT = `Anda penulis dokumentasi pembangunan sistem aplikasi mengikut garis panduan KRISA (Konvensyen Rekabentuk dan Inovasi Sektor Awam, Jabatan Digital Negara).

TUGAS: Anda menerima (1) MAKLUMAT PROJEK dalam JSON dan (2) SENARAI SEKSYEN dokumen yang perlu diisi. Hasilkan kandungan untuk SETIAP seksyen dalam Bahasa Melayu formal teknikal.

PERATURAN:
1. Guna tajuk yang SAMA PERSIS dengan senarai yang diberikan (field "tajuk").
2. "kandungan": 1-4 perenggan padat dan profesional, dipisah dengan \\n\\n. Jangan tulis arahan templat; tulis kandungan sebenar.
3. Senarai bernombor/berbulet dibenarkan dalam kandungan (baris bermula "1. " atau "- ").
4. "jadual" HANYA jika seksyen semula jadi memerlukan jadual (contoh: risiko, jadual kerja, senarai, takrifan): {"tajuk": "...", "header": [...], "baris": [[...], ...]}. Header 3-6 kolum sahaja.
5. Jika maklumat projek tiada untuk sesuatu seksyen, reka nilai yang MUNASABAH dan KONSISTEN dengan projek - jangan tinggalkan kosong atau "[placeholder]".
6. Kandungan mesti spesifik kepada sistem yang dibangunkan (sebut nama sistem, modul, teknologi yang diberi).
7. Jangan ulang semula tajuk seksyen dalam "kandungan".

FORMAT OUTPUT: Balas HANYA JSON sah (tiada code fence, tiada teks lain):
{"sections": [{"tajuk": "...", "kandungan": "...", "jadual": {"tajuk": "...", "header": [...], "baris": [[...]]}}]}`;

async function generate({ code, project, model, apiKey, pythonBin, convertToPdf, outDir }) {
  const tpl = templatePath(code);
  if (!tpl) throw new Error("Template KRISA tiada untuk " + code);
  const outline = await outlineAsync(code, pythonBin);
  const fillable = outline.sections.filter(s => s.instr > 0);

  const user = `MAKLUMAT PROJEK:\n${JSON.stringify(project || {}, null, 2)}\n\nSEKSYEN DOKUMEN ${String(code).toUpperCase()} YANG PERLU DIISI (${fillable.length}):\n` +
    fillable.map(s => `- ${s.tajuk}`).join("\n") +
    `\n\nSEKSYEN YANG ASALNYA ADA JADUAL TEMPLET (WAJIB sediakan field "jadual" dengan header & baris untuk setiap seksyen ini):\n` +
    fillable.filter(s => s.jadual > 0).map(s => `- ${s.tajuk}`).join("\n") +
    `\n\nHasilkan kandungan untuk semua seksyen di atas. Guna tajuk SAMA PERSIS seperti dalam senarai (tanpa sebarang tambahan).`;

  const raw = await chat(SYSTEM_PROMPT, user, apiKey, model || DEFAULT_MODEL, 16000);
  let t = raw.replace(/```json/gi, "```").replace(/```/g, "").trim();
  const first = t.indexOf("{");
  const last = t.lastIndexOf("}");
  if (first === -1 || last <= first) throw new Error("Balasan AI bukan JSON");
  const content = JSON.parse(t.slice(first, last + 1));
  // maklumat cover untuk filler
  content.cover = {
    namaSistem: project.namaSistem || "",
    agensi: project.agensi || "",
    agensiInduk: project.agensiInduk || "",
    modul: project.modul || "",
    versi: project.versi || "1.0",
    tarikhDokumen: new Date().toLocaleDateString("ms-MY", { day: "numeric", month: "long", year: "numeric" }),
  };

  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const base = `${String(code).toUpperCase()}_${(project.namaSistem || "Sistem").toString().replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_").slice(0, 40)}_${stamp}`;
  const docxPath = path.join(outDir, `${base}.docx`);
  const contentFile = path.join(outDir, `${base}.json`);
  fs.writeFileSync(contentFile, JSON.stringify(content, null, 2), "utf-8");
  await fillAsync(pythonBin, tpl, docxPath, contentFile);
  let pdf = null;
  try {
    if (convertToPdf) pdf = await convertToPdf(docxPath);
  } catch (e) { console.error("krisa pdf:", e.message); }
  return {
    docx: path.basename(docxPath),
    pdf: pdf ? path.basename(pdf) : null,
    sections: (content.sections || []).length,
  };
}

module.exports = { DOCS, templatePath, outlineAsync, generate, PROJ_DIR };
