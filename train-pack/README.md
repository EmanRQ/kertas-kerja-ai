# 🏋️ TRAIN PACK — ACTiGen v3 (Retrain Malam Ini)

Punca output "kasar" telah **dijumpai & dibaiki** dalam dataset v3:

| Punca | Dulu (v2) | Sekarang (v3) |
|---|---|---|
| Aturcara bentuk salah (flat) → Lampiran II kosong | 253/355 sampel | ✅ semua ditukar ke bentuk nested kanon |
| JSON terpotong separuh jalan (max_length 4096) | **189/223 sampel terjejas!** | ✅ max_length 8192, semua muat |
| 6 bentuk skema PI/SDG/AJK bercampur | ya | ✅ 1 skema tepat = skema runtime |
| nomborPI pelbagai gaya ("PI 1.1", kosong) | 288 sampel | ✅ kod KPIB sahaja (248 dibaiki) |
| Prompt latihan ≠ prompt runtime | 3 prompt berbeza | ✅ prompt runtime sebenar + saranan rule-based |
| Pintu kualiti longgar (AJK ≥ 3) | lolos sampah | ✅ AJK ≥ 8, atur ≥ 8 aktiviti, objektif 3-5 |

**Dataset: 223 contoh bersih (daripada 355 mentah — 132 sampah dibuang, 61 penutup dipulihkan, 248 PI dibaiki)**

## 📋 Senarai persediaan malam ini

| # | Perkara | Status |
|---|---|---|
| 1 | Topup $10 Vast | ⏳ (malam ni) |
| 2 | Kunci SSH Vast didaftar | ✅ |
| 3 | Token HF sah | ✅ |
| 4 | `training_set_v3.jsonl` sedia (3.1 MB) | ✅ `train/processed/` |
| 5 | `train/train_actigen.py` + `dequant_layerwise.py` dikemas kini | ✅ |

## 🚀 Langkah malam ini (~5 minit tangan anda, sisanya mesin)

### 1. Sewa GPU (bila topup dah masuk)
```bash
vastai search offers "gpu_name=RTX_4090 num_gpus=1 verified=true rentable=true reliability>0.95" -o "dph_total-" --raw
vastai create instance <OFFER_ID> --image pytorch/pytorch:@vastai-automatic-tag --disk 50 --ssh --direct --label actigen-train
vastai attach ssh <INSTANCE_ID> "ssh-ed25519 AAAA..."   # kunci yang sama macam dulu
```
> GPU lebih murah pun boleh (3090/A5000/4060Ti 16GB) — cuma perlahan sikit. Yang PENTING: VRAM ≥ 20 GB untuk latihan 8192 token.

### 2. Upload 4 fail
```bash
vastai copy "local:train/processed/training_set_v3.jsonl" <INSTANCE_ID>:/workspace/
vastai copy "local:train/train_actigen.py" <INSTANCE_ID>:/workspace/
vastai copy "local:dequant_layerwise.py" <INSTANCE_ID>:/workspace/
vastai copy "local:train-pack/train_v3.sh" <INSTANCE_ID>:/workspace/
ssh -p <PORT> root@<HOST> "echo hf_TOKEN_ANDA > /workspace/.hf_token"
```

### 3. Jalankan SATU arahan, biarkan ia kerja 2-3 jam
```bash
ssh -p <PORT> root@<HOST> "cd /workspace && nohup bash train_v3.sh > pack.log 2>&1 &"
# semak kemajuan bila-bila:
ssh -p <PORT> root@<HOST> "tail -5 /workspace/train.log"
```

### 4. Bila siap — skrip akan UJI sendiri & papar:
```
UJIAN: JSON sah ✓ | objektif: 4 | AJK: 11 | aturcara hari: 1 | PI: KPIB09, KPIB15
```
Kalau AJK ≥ 8 & aturcara ≥ 1 → **kualiti naik** ✅. Lepas tu destroy:
```bash
vastai destroy instance <INSTANCE_ID> -y
```

## 💰 Anggaran kos

| Perkara | Masa | Kos |
|---|---|---|
| Latihan 223 × 4 epoch @ 8192 tok | 1-2 jam | ~$1.5-2 |
| Dequant fp16 + push | 30 min | ~$0.5 |
| GGUF Q4_K_M + push | 30 min | ~$0.5 |
| Ujian + standby | 30 min | ~$0.5 |
| **JUMLAH** | **~3 jam** | **~$3-4** ✓ (dalam $10) |

## 🎁 Selepas siap (esok, tanpa GPU)

1. **Model baharu sedia di 3 tempat:**
   - `EmanRQ/actigen-model` (merged) → sumber dequant
   - `EmanRQ/actigen-model-fp16` → untuk vLLM hari mesyuarat (Serve Pack)
   - `EmanRQ/actigen-model-gguf` → untuk Ollama P15 (harian, sifar kos)
2. **Kemas kini Ollama P15:**
   ```bash
   huggingface-cli download EmanRQ/actigen-model-gguf actigen-q4_k_m.gguf --local-dir C:\ACTiGenAI\gguf --force
   # tulis Modelfile baharu / ollama create actigen -f Modelfile
   ```
3. **Kemas kini cache ACTiGen** — kosongkan cache lama (`server\cache`) supaya draf baharu dijana dengan model baharu.
4. **Uji perbandingan**: jana kertas kerja sama sebelum/selepas — bandingkan AJK, aturcara, format PI.

## 🛡️ Kalau latihan gagal malam ni
- Semak `ssh ... "tail -30 /workspace/pack.log"`
- Skrip berhenti automatik dengan mesej ❌ — hantar output itu, Alang akan betulkan.
- GPU boleh destroy bila-bila — semuanya di-push ke HF, tiada kerja hilang.
