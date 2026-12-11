# 📚 Dataset Pertandingan — Gaya Emas Abstract & Extended Abstract

Dataset contoh **kualiti antarabangsa** untuk penjanaan abstract & extended abstract dalam sistem Kertas Kerja AI.

## Tujuan (2 guna)
1. **Few-shot sekarang (kos sifar)** — `contoh_emas_bm.json` & `contoh_emas_en.json` disuntik ke dalam prompt AI sebagai contoh gaya. Output AI terus naik kualiti tanpa sebarang latihan.
2. **Fine-tune kemudian (Fasa 3)** — format JSONL sedia untuk QLoRA. Bila sistem dipakai oleh uni, log penggunaan sebenar akan menambah data, dan dataset ini menjadi data benih (seed data).

## Struktur entri

```json
{
  "id": "bm-001",
  "track": "AI & Smart Technology",
  "kategori": "University (IPT)",
  "input": { "namaProjek": "...", "masalah": "...", "penyelesaian": "...", "pasukan": "..." },
  "output": {
    "tajuk": "...",
    "abstract": "SATU perenggan, maksimum 250 patah perkataan",
    "keywords": ["maksimum 5"],
    "extended": {
      "PENGENALAN": "...", "MASALAH DAN KEPERLUAN": "...", "OBJEKTIF": "...",
      "METODOLOGI DAN ARKITEKTUR": "...", "INOVASI DAN KEASLIAN": "...",
      "KEPUTUSAN DAN IMPAK": "...", "POTENSI KOMERSIAL": "..."
    }
  }
}
```

EN menggunakan tajuk seksyen Inggeris: INTRODUCTION, PROBLEM AND NEED, OBJECTIVES, METHODOLOGY AND ARCHITECTURE, INNOVATION AND ORIGINALITY, RESULTS AND IMPACT, COMMERCIAL POTENTIAL.

## Ciri "gaya emas" (piawai yang ditegakkan setiap entri)
1. **Masalah mula dengan angka** — bukan "lambat", tapi "purata 3 hari", "22% pelajar", "12% kadar kitar semula"
2. **Impak dikuantiti** — % pengurangan, bilangan pengguna/peserta, jam dijimatkan
3. **Keaslian dinyatakan eksplisit** — apa yang tiada dalam penyelesaian sedia ada
4. **Potensi komersial konkrit** — model lesenan/langganan, pasaran, pulangan
5. **Bahasa formal tapi hidup** — ayat pendek, ayat aktif, tiada kualitatif kosong
6. **Patuh format pertandingan** — abstract ≤250 patah, satu perenggan, ≤5 kata kunci, 7 seksyen extended

## Fail
| Fail | Isi |
|---|---|
| `contoh_emas_bm.json` / `contoh_emas_en.json` | 1 entri emas setiap bahasa — disuntik ke prompt sistem |
| `abstracts_bm.jsonl` / `abstracts_en.jsonl` | Dataset penuh JSONL (3 entri setiap bahasa) untuk fine-tune |
| `entries/*.json` | Entri asal (sumber JSONL) |

## Entri semasa
| ID | Track | Bahasa | Projek |
|---|---|---|---|
| bm-001 | AI & Smart Technology | BM | SISFAK (tempahan fasiliti) |
| bm-002 | AI & Smart Technology | BM | eHADIR (QR anti-penipuan) |
| bm-003 | Sustainability | BM | EcoBin (kitar semula bergamifikasi) |
| en-001 | AI & Smart Technology | EN | SmartPath (ML pelajar berisiko) |
| en-002 | Education & Digital Learning | EN | LabAR (makmal kimia AR) |
| en-003 | Social Innovation | EN | SIGNA (sarung penterjemah isyarat) |

## Nota penting
- Semua entri ialah **contoh sintetik gaya emas** (bukan projek sebenar yang telah dihakimi) — angka kewujudannya adalah untuk mengajar gaya dan struktur, bukan untuk diklaim.
- Untuk fine-tune: guna `input` sebagai prompt dan `output` sebagai jawapan. Sasaran minimum 50-100 entri sebelum latihan; tambah entri daripada log penggunaan sebenar sistem (lihat `data/pertandingan/projects/`).
