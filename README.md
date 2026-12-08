# 📄 Kertas Kerja AI

AI helper yang menjana dokumen rasmi aktiviti pelajar **UiTM Cawangan Pahang** secara automatik:

- 🤖 **Kertas Kerja (DEM 2026)** — isi borang ringkas → AI tulis penuh (Tujuan, Latar Belakang, Objektif, Pemetaan PI HEP 2026, SDG, Aturcara, Anggaran Perbelanjaan, Penutup) → **edit sebelum muat turun** (.docx + .pdf)
- 🧾 **Subpage untuk semua borang** (Borang C, Minit Mesyuarat, Laporan Aktiviti/SDG, Borang K/L/L1/L2, Buletin, Tuntutan Dana, e-Merit, Sijil, Surat Rasmi, dll) — template dibuka dalam **Word Editor** terbina dalam, boleh edit & export kedua-dua format
- ✨ **Auto-isi borang** daripada kertas kerja terdahulu (AI)
- ✍️ **Word Editor** gaya ringkas: bold/italic/font/warna/jadual/gambar/pemisah muka surat
- 📂 Upload kertas kerja sendiri (.docx) untuk diedit dalam sistem
- 📋 **Prompt transparan** — prompt penuh dipaparkan & boleh disalin ke AI pilihan sendiri
- 💾 Simpan/sambung draf + upload logo kelab/SDG/kerjasama terus ke text box template

## Cara jalankan (lokal / VPS)

```bash
# 1. Install dependencies
npm install
pip install python-docx        # Python 3 diperlukan
# LibreOffice diperlukan untuk penukaran .docx <-> .pdf

# 2. Config
cp .env.example .env           # isi OPENCODE_API_KEY

# 3. Jalankan
npm start                      # buka http://localhost:3000
```

### Variables .env

| Variable | Default (Windows) | Nota |
|---|---|---|
| `OPENCODE_API_KEY` | — | Kunci [OpenCode](https://opencode.ai) (Go subscription / Zen) |
| `PORT` | `3000` | |
| `OPENCODE_MODEL` | `glm-5.3-flash` | Model mana-mana daripada OpenCode Go |
| `SOFFICE_PATH` | `C:\Program Files\LibreOffice\program\soffice.exe` (Windows) / `/usr/bin/soffice` (Linux) | Lokasi binary LibreOffice |
| `PYTHON_PATH` | `python` (Windows) / `python3` (Linux) | Perlu modul `python-docx` |

### Keperluan sistem

- Node.js 18+
- Python 3 + `python-docx`
- **LibreOffice** (headless) — untuk penukaran docx↔pdf dan docx↔html
- Folder ini akan auto-cipta `outputs/`, `drafts/`, `uploads/`

## Struktur projek

```
server.js                 ← API utama (draft, generate, doc-save, autofill, upload, drafts, krisa)
src/ai-client.js          ← [DIKONGSI] panggilan OpenCode Go gateway (OpenAI-compatible)
src/hep/                  ← [MODUL HEP] kertas kerja & borang UiTM
  prompt.js               ← prompt sistem + senarai PI HEP 2026 + SDG
  pi-sdg.js               ← rujukan PI & SDG
  fill_template.py        ← isi kandungan ke template DEM 2026 (python-docx)
src/krisa/                ← [MODUL KRISA] dokumentasi D01-D18 (tersembunyi/beta)
  krisa.js                ← senarai dokumen, outline, penjanaan
  fill_krisa.py           ← enjin generik isi templat JDN
  krisa_outline.py        ← ekstrak struktur seksyen templat
src/pertandingan/         ← [MODUL PERTANDINGAN] abstract & extended abstract
  pertandingan.js         ← analisis folder projek + penjanaan AI
  build_doc.py            ← bina DOCX format pertandingan
public/index.html         ← UI penuh (SPA: utama, borang, word editor, krisa hidden)
assets/template-demo2026.docx   ← [HEP] template rasmi DEM 2026
assets/templates/         ← [HEP] template semua borang lain
assets/krisa/             ← [KRISA] template rasmi JDN D01-D18
data/hep/                 ← [HEP] outputs, drafts, uploads (runtime)
data/krisa/               ← [KRISA] projects, outputs (runtime)
data/pertandingan/        ← [PERTANDINGAN] uploads folder projek, projects, outputs
```

## API ringkas

| Endpoint | Fungsi |
|---|---|
| `POST /api/draft` | Borang ringkas → draf JSON kertas kerja (AI) + prompt penuh |
| `POST /api/generate` | Data (sudah diedit) → .docx + .pdf |
| `POST /api/autofill` | Auto-isi borang lain daripada kertas kerja (AI) |
| `GET /api/template-html/:file` | Template borang → HTML untuk Word Editor |
| `POST /api/doc-convert` | Upload .docx user → HTML (boleh edit) |
| `POST /api/doc-save` | HTML editor → .docx + .pdf |
| `POST /api/upload` | Upload logo (png/jpg/webp) |
| `POST /api/drafts` / `GET /api/drafts` | Simpan / senarai draf |

## Nota

- Kunci API hanya dibaca daripada `.env` — tidak pernah dihantar ke browser.
- Fail dijana ke dalam `outputs/` dan dimuat turun melalui `/outputs/:fail`.
- Template UiTM disertakan untuk kegunaan pelajar UiTM Cawangan Pahang.
