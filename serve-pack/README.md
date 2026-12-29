# 🎤 SERVE PACK — ACTiGen Hari Mesyuarat/Pembentangan

Panduan menjalankan model ACTiGen **live** pada hari-H — peserta guna sistem dengan tangan mereka sendiri, jana live di depan mata.

## 📋 Checklist SEBELUM hari-H

| # | Perkara | Status |
|---|---|---|
| 1 | Tarikh & masa mesyuarat disahkan | ⏳ |
| 2 | Kredit Vast cukup (perlu ~$3-5; ada $7.08) | ✅ |
| 3 | Kunci SSH Vast didaftar | ✅ |
| 4 | Token HF `actigen-training` (rotate jika perlu) | ✅ |
| 5 | ACTiGen server di P15 berjalan (`START_ACTIGEN.bat`) | ✅ |
| 6 | Tailscale ON di P15 + telefon peserta (jika demo jarak jauh) | ⏳ |

## 🚀 Hari-H: Langkah demi langkah

### Langkah 1 — Sewa GPU (15 minit sebelum mesyuarat)
```bash
vastai search offers "gpu_name=RTX_4090 num_gpus=1 verified=true rentable=true reliability>0.95" -o "dph_total-" --raw
# pilih ~$1-1.5/jam
vastai create instance <OFFER_ID> --image pytorch/pytorch:@vastai-automatic-tag --disk 40 --ssh --direct --label actigen-demo --env "-e HF_TOKEN=hf_XXX"
vastai attach ssh <INSTANCE_ID> "ssh-ed25519 AAAA..."   # kunci yang sama
# tunggu status = running
```

### Langkah 2 — Jalankan Serve Pack (15-25 minit)
```bash
# tulis token HF ke instance
ssh -p <PORT> root@<HOST> "echo hf_XXX > /workspace/.hf_token"
# upload + jalankan skrip
vastai copy local:serve-pack/serve_actigen.sh <INSTANCE_ID>:/workspace/
ssh -p <PORT> root@<HOST> "cd /workspace && bash serve_actigen.sh"
# catat: alamat IP instance + port 8000
```

### Langkah 3 — Sambungkan ACTiGen ke GPU (di P15)
Edit `.env`:
```
OPENCODE_BASE_URL=http://<IP-INSTANCE>:8000/v1
OPENCODE_MODEL=actigen
OPENCODE_API_KEY=demo
```
Restart `START_ACTIGEN.bat`.

### Langkah 4 — DEMO! 🎤
- Peserta buka ACTiGen (localhost:3000 di P15, atau Tailscale)
- **Mereka taip sendiri**: nama program, kelab, tujuan...
- Klik Jana → **kertas kerja terjana live dalam 30-60 saat** ⚡
- Tunjuk: format templat DEM 2026, pemetaan PI/SDG, muat turun DOCX+PDF

### Langkah 5 — Lepas mesyuarat
```bash
vastai destroy instance <INSTANCE_ID> -y    # billing STOP
# pulihkan .env ke gateway (kualiti tinggi) atau Ollama (sifar kos)
```

## 🛡️ Sandaran (kalau GPU bermasalah hari-H)
| Sandaran | Masa jana | Nota |
|---|---|---|
| Ollama P15 (CPU) | 5-7.5 minit | Sifar kos, boleh demo sabar |
| Cache pra-jana | 0.1 saat | **Ditolak oleh Eman** — nak live sebenar |
| Gateway OpenCode GO | 1-2 minit | Guna kuota |

## 💡 Tip demo
- Sediakan 2-3 senario contoh di atas kertas (sukan/kebudayaan/khidmat masyarakat) — peserta pilih & taip
- Tunjuk juga prompt telus (ciri ACTiGen) — "kami tak sembunyikan apa-apa"
- Abstrak & paperwork sebenar 31 kelab = bukti sistem sudah digunakan
