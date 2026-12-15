// Modul Pertandingan Inovasi: analisis folder projek + jana abstract & extended abstract
const path = require("path");
const fs = require("fs");
const { chat, DEFAULT_MODEL } = require("../ai-client");

const DATA_DIR = path.join(__dirname, "..", "..", "data", "pertandingan");
const UPLOADS = path.join(DATA_DIR, "uploads");   // folder projek yang dimuat naik
const PROJECTS = path.join(DATA_DIR, "projects"); // draf
const OUTPUTS = path.join(DATA_DIR, "outputs");   // docx/pdf
fs.mkdirSync(UPLOADS, { recursive: true });
fs.mkdirSync(PROJECTS, { recursive: true });
fs.mkdirSync(OUTPUTS, { recursive: true });

const TEXT_EXT = new Set([".js",".jsx",".ts",".tsx",".py",".php",".html",".htm",".css",".java",".c",".cpp",".h",".cs",".sql",".json",".md",".txt",".xml",".yml",".yaml",".dart",".swift",".kt",".env",".ini",".cfg",".r",".m"]);
const IMG_EXT = new Set([".png",".jpg",".jpeg",".webp",".gif",".bmp"]);
const DOC_EXT = new Set([".pdf",".docx",".doc",".pptx",".xlsx"]);
const MAX_FILE_CHARS = 4000;
const MAX_TOTAL_CHARS = 16000;

function walk(dir, base = "", out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (f.name === "node_modules" || f.name.startsWith(".")) continue;
    const rel = base ? `${base}/${f.name}` : f.name;
    const full = path.join(dir, f.name);
    if (f.isDirectory()) walk(full, rel, out);
    else out.push({ rel, full, size: fs.statSync(full).size });
  }
  return out;
}

// analisis kandungan folder: teks kod dibaca (dengan had), gambar/senarai dokumen
function summarizeFolder(dir) {
  const files = walk(dir);
  let budget = MAX_TOTAL_CHARS;
  const parts = [];
  const images = [];
  const docs = [];
  const textFiles = [];
  for (const f of files) {
    const ext = path.extname(f.rel).toLowerCase();
    if (IMG_EXT.has(ext)) { images.push(f.rel); continue; }
    if (DOC_EXT.has(ext)) { docs.push(f.rel); continue; }
    if (TEXT_EXT.has(ext) && f.size < 2 * 1024 * 1024 && budget > 200) {
      try {
        let txt = fs.readFileSync(f.full, "utf-8");
        txt = txt.replace(/\r/g, "").slice(0, Math.min(MAX_FILE_CHARS, budget));
        budget -= txt.length;
        parts.push(`===== ${f.rel} =====\n${txt}`);
        textFiles.push(f.rel);
      } catch {}
    }
  }
  return {
    jumlahFail: files.length,
    images,
    docs,
    textFiles: textFiles.length,
    textContext: parts.join("\n\n"),
    senaraiFail: files.map(f => f.rel).slice(0, 60),
  };
}

const SYSTEM_PROMPT = `Anda penulis abstrak projek untuk pertandingan inovasi (IGIIDeation, iGEN, YIC - Malaysia). Anda menerima maklumat projek dan kandungan sebahagian kod/dokumen projek.

TUGAS: Tulis (1) ABSTRACT - SATU perenggan sahaja, MAKSIMUM 250 patah perkataan, struktur: masalah → objektif → inovasi/penyelesaian → ciri utama → manfaat/impak → potensi aplikasi/komersial; dan (2) EXTENDED ABSTRACT dengan 7 seksyen teknikal.

GAYA EMAS (WAJIB ikut - ini membezakan abstrak pemenang antarabangsa):
1. Masalah MESTI bermula dengan angka: frekuensi, masa, kos atau % (contoh: "purata 3 hari", "22% pelajar", "12 pertembungan setiap semester"). Tiada kualitatif kosong.
2. Impak MESTI dikuantiti: % pengurangan, bilangan pengguna, jam dijimatkan, kos per unit.
3. Keaslian dinyatakan eksplisit: apa yang TIADA dalam penyelesaian sedia ada.
4. Potensi komersial konkrit: model lesenan/langganan, saiz pasaran, pulangan pelaburan.
5. Ayat formal, pendek dan aktif. Elak jargon kosong ("meningkatkan kecekapan" tanpa angka adalah dilarang).

PERATURAN:
- Gunakan maklumat KOD dan dokumen yang diberi untuk menjadikan kandungan SPESIFIK (sebut nama modul/fungsi/teknologi sebenar dari kod).
- Jika maklumat tidak lengkap, buat andaian munasabah dan konsisten DENGAN ANGKA yang realistik.
- Jangan guna subheading/figure/table dalam ABSTRACT.
- Extended abstract: setiap seksyen 1-3 perenggan, formal, teknikal, dengan angka impak.
- Tulis dalam BAHASA yang diminta.

FORMAT OUTPUT: Balas HANYA JSON sah (tiada code fence):
{"tajuk": "...", "abstract": "...", "keywords": ["maks 5"], "extended": {"PENGENALAN": "...", "MASALAH DAN KEPERLUAN": "...", "OBJEKTIF": "...", "METODOLOGI DAN ARKITEKTUR": "...", "INOVASI DAN KEASLIAN": "...", "KEPUTUSAN DAN IMPAK": "...", "POTENSI KOMERSIAL": "..."}}`;

// dataset gaya emas (few-shot, kos sifar) - dalam repo supaya deployment dapat
const DATASET_DIR = path.join(__dirname, "..", "..", "dataset", "pertandingan");
function contohEmas(lang) {
  try {
    const file = /english/i.test(lang || "") ? "contoh_emas_en.json" : "contoh_emas_bm.json";
    const e = JSON.parse(fs.readFileSync(path.join(DATASET_DIR, file), "utf-8"));
    const o = e.output;
    return `CONTOH GAYA EMAS (rujuk gaya & struktur SAHAJA - JANGAN salin kandungan):\nTajuk: ${o.tajuk}\nAbstract: ${o.abstract}\nKata kunci: ${o.keywords.join(", ")}`;
  } catch { return ""; }
}

async function generate({ project, folderSummary, lang, apiKey, model }) {
  const contoh = contohEmas(lang);
  const system = SYSTEM_PROMPT + (contoh ? "\n\n" + contoh : "");
  const pasukan = (project && Array.isArray(project.pasukan)) ? project.pasukan.filter(m => m.nama) : [];
  const pasukanBlock = pasukan.length ? `\n\nPASUKAN PROJEK (guna nama & peranan SEBENAR ini - JANGAN reka pengarang tambahan):\n${JSON.stringify(pasukan, null, 2)}\nPengarang berurusan: ${(pasukan[project.corresponding || 0] || pasukan[0]).nama}\nDalam kandungan, kreditkan sumbangan mengikut peranan (contoh: ucapan terima kasih menyebut penasihat).` : "";
  const user = `BAHASA OUTPUT: ${lang || "Bahasa Melayu"}\n\nMAKLUMAT PROJEK:\n${JSON.stringify(project || {}, null, 2)}${pasukanBlock}\n\nKANDUNGAN FOLDER PROJEK (kod & dokumen, dipotong):\n${(folderSummary && folderSummary.textContext) || "(tiada kod diberi)"}\n\nGAMBAR DALAM FOLDER: ${JSON.stringify((folderSummary && folderSummary.images) || [])}\nDOKUMEN: ${JSON.stringify((folderSummary && folderSummary.docs) || [])}\n\nHasilkan abstract + extended abstract untuk projek ini.`;
  const raw = await chat(system, user, apiKey, model || DEFAULT_MODEL, 8000);
  let t = raw.replace(/```json/gi, "```").replace(/```/g, "").trim();
  const first = t.indexOf("{");
  const last = t.lastIndexOf("}");
  if (first === -1 || last <= first) throw new Error("Balasan AI bukan JSON");
  const draft = JSON.parse(t.slice(first, last + 1));
  draft.pasukan = pasukan;                       // barisan pengarang untuk docx
  draft.corresponding = project.corresponding || 0;
  draft.lang = lang || "Bahasa Melayu";          // untuk label docx
  const prompt = SYSTEM_PROMPT + "\n\n" + user;
  return { draft, prompt };
}

module.exports = { DATA_DIR, UPLOADS, PROJECTS, OUTPUTS, summarizeFolder, generate };
