#!/bin/bash
# ============================================================
#  ACTIGEN TRAIN PACK v3 — jalankan SEKALI pada instance Vast baharu
#  Saluran paip: latih QLoRA -> merge -> dequant fp16 -> UJI -> GGUF
#  Anggaran masa: 2-3 jam | Kos: ~$1.5-2 (4090/A100 ~$0.59/jam)
# ============================================================
set -e
cd /workspace
export HF_TOKEN="$(cat /workspace/.hf_token 2>/dev/null || echo "$HF_TOKEN")"

echo "=== 0/5 Upload dataset v3 ke HF (simpanan versi) ==="
python3 - <<'EOF' || echo "  (langkau - mungkin sedia ada)"
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-training", repo_type="dataset", private=True, exist_ok=True)
api.upload_file(path_or_fileobj="/workspace/training_set_v3.jsonl",
                path_in_repo="training_set_v3.jsonl",
                repo_id="EmanRQ/actigen-training", repo_type="dataset")
print("DATASET_PUSH_OK")
EOF

echo "=== 1/5 Pasang kebergantungan (2-4 minit) ==="
pip install -q transformers peft datasets accelerate bitsandbytes sentencepiece huggingface_hub 2>&1 | tail -1

echo "=== 2/5 LATIH QLoRA Qwen2.5-7B (1-2 jam) ==="
echo "    223 sampel v3 | max_length 8192 | 4 epoch | ~111 langkah"
python3 /workspace/train_actigen.py 2>&1 | tee train.log | grep -E "'loss'|contoh|melebihi|SELESAI|PUSH|rror" || true
grep -q "PUSH_HF_OK" train.log && echo "✅ Model merged di-push ke EmanRQ/actigen-model" || { echo "❌ LATIHAN GAGAL - semak train.log"; exit 1; }

echo "=== 3/5 Dequant NF4 -> fp16 + push (20-30 minit) ==="
python3 /workspace/dequant_layerwise.py 2>&1 | tee dequant.log | grep -E "^[0-9]\.|selesai|OK|rror" || true
grep -q "DEQUANT_PUSH_OK" dequant.log && echo "✅ fp16 di-push ke EmanRQ/actigen-model-fp16" || { echo "❌ DEQUANT GAGAL - semak dequant.log"; exit 1; }

echo "=== 4/5 UJI SEKALI pada GPU (semak kualiti SEBELUM destroy) ==="
python3 - <<'EOF' 2>&1 | tail -8
import json, torch, os
from transformers import AutoModelForCausalLM, AutoTokenizer
tok = AutoTokenizer.from_pretrained("/workspace/fp16", token=os.environ.get("HF_TOKEN"))
model = AutoModelForCausalLM.from_pretrained("/workspace/fp16", torch_dtype=torch.float16, device_map={"": 0}, token=os.environ.get("HF_TOKEN"))
d = json.loads(open("/workspace/training_set_v3.jsonl").readline())
msgs = d["messages"][:2]
text = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
ids = tok(text, return_tensors="pt").to(model.device)
torch.manual_seed(7)
out = model.generate(**ids, max_new_tokens=2048, do_sample=True, temperature=0.7)
hasil = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
try:
    o = json.loads(hasil[hasil.index("{"):hasil.rindex("}")+1])
    print("UJIAN: JSON sah ✓ | objektif:", len(o.get("objektif", [])), "| AJK:", len(o.get("jawatankuasa", [])),
          "| atur hari:", len(o.get("aturcara", [])), "| aktiviti:", sum(len(x.get("aktiviti", [])) for x in o.get("aturcara", [])),
          "| PI:", o.get("nomborPI", ""))
    print("namaProgram:", o.get("namaProgram", ""))
except Exception as e:
    print("UJIAN: JSON ROSAK —", e)
    print(hasil[:400])
EOF

echo "=== 5/5 GGUF Q4_K_M untuk Ollama P15 (pilihan, ~20 minit) ==="
if [ "${SKIP_GGUF:-0}" = "1" ]; then
  echo "    (langkau - SKIP_GGUF=1)"
else
  (
    if [ ! -d llama.cpp ]; then
      git clone --depth 1 https://github.com/ggml-org/llama.cpp 2>&1 | tail -1
      cd llama.cpp && cmake -B build -DGGML_CUDA=OFF > /dev/null 2>&1 && cmake --build build --target llama-quantize -j > /dev/null 2>&1 && cd ..
    fi
    python3 llama.cpp/convert_hf_to_gguf.py /workspace/fp16 --outfile /workspace/actigen-f16.gguf --outtype f16 2>&1 | tail -1
    ./llama.cpp/build/bin/llama-quantize /workspace/actigen-f16.gguf /workspace/actigen-q4_k_m.gguf Q4_K_M 2>&1 | tail -1
    python - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-model-gguf", repo_type="model", private=True, exist_ok=True)
api.upload_file(path_or_fileobj="/workspace/actigen-q4_k_m.gguf",
                path_in_repo="actigen-q4_k_m.gguf",
                repo_id="EmanRQ/actigen-model-gguf", repo_type="model")
print("GGUF_PUSH_OK")
EOF
  ) && echo "✅ GGUF di-push ke EmanRQ/actigen-model-gguf" || echo "⚠ GGUF gagal — boleh buat kemudian (bukan kritikal)"
fi

echo ""
echo "============================================================"
echo " SIAP! Catat keputusan UJIAN di atas, lepas tu:"
echo "  vastai destroy instance <ID> -y   <- billing stop"
echo "============================================================"
