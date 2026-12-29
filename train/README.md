# 📚 TRAIN FILES — data latihan ACTiGen

Folder ini **HANYA untuk latihan** — TIDAK dipaparkan di web dan **TIDAK di-push ke GitHub** (ada dalam .gitignore).

## Struktur

```
train/
├── 01_paperwork_lama/        ← contoh kertas kerja / paperwork pelajar terdahulu (docx/pdf/gambar)
├── 02_setiausaha/
│   ├── 01_templates/         ← templat rasmi tugas setiausaha
│   ├── 02_slides/            ← slaid (.pptx) berkaitan tugas setiausaha
│   ├── 03_notes/             ← nota pendek, transkrip, ringkasan
│   └── 04_audio/             ← rakaman audio (mesyuarat, taklimat)
└── 03_lain_lain/             ← apa-apa bahan lain
```

## Cara ia akan digunakan (someday → function)

1. **Contoh gaya (few-shot)** — paperwork lama diekstrak & jadi contoh gaya dalam prompt → output AI ikut gaya sebenar pelajar UiTM.
2. **Modul baharu** — bahan setiausaha akan jadi modul "Pembantu Setiausaha" (templat, minit mesyuarat, tugas).
3. **Audio → transkrip → minit mesyuarat** — ciri akan datang (perlu Whisper lokal; model semasa hanya teks).
4. **Fasa 3 (fine-tune)** — semua ini jadi dataset QLoRA bila model sendiri tersedia.

## Peraturan
- Letak fail je, tak yah susun ikut format — Alang yang akan proses & kelompokkan.
- Data dalam folder ini kekal **lokal** (peribadi) — jangan sesekali copy ke GitHub.
- Bila sesuatu bahan dah siap diproses (contoh: sudah jadi entri dataset), ia dipindahkan ke `dataset/` yang dibenarkan di-push.

## ⭐ PRINSIP KUALITI (dari Eman — PENTING)
1. **Template rasmi DEM 2026 = kebenaran mutlak** untuk FORMAT. Contoh paperwork lama adalah rujukan GAYA & KANDUNGAN sahaja — **bukan semua betul**.
2. **Utamakan versi pembetulan**: fail dengan nama "PEMBETULAN", "UPDATED", "LATEST", "SIGNED", "fixed" adalah versi BETUL selepas semakan — guna itu, buang versi asal yang rosak.
3. Semasa bina data latihan: tapis ikut kualiti (contoh betul > contoh salah), dan sentiasa rujuk balik template rasmi.

## 📅 NOTA VERSI TEMPLATE
- Batch data ni = **2025** (aktiviti SEP 2026 - FEB 2027).
- **2027 akan ada template & sistem baharu** — perubahan tidak banyak.
- Bila Eman dapat template baharu tu, dia akan beritahu → kita kemas kini rujukan di sini.

