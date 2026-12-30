#!/bin/bash
# PEMULIHAN v6 — SALURAN PAIP BETUL (QLoRA standard):
# latih -> adapter push -> MERGE ke asas fp16 BERSIH (bukan 4-bit!) -> push -> eval -> GGUF
set -e
cd /workspace
export HF_TOKEN="$(cat /workspace/.hf_token)"
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True

echo "=== 1/7 Bersih disk (padam hasil merge rosak tadi) ==="
rm -rf /workspace/fp16 /workspace/actigen-q4_k_m.gguf /root/.cache/huggingface 2>/dev/null
echo "free: $(df -h /workspace | tail -1 | awk '{print $4}')"

echo "=== 2/7 LATIH SEMULA QLoRA + label completion-only (45-55 minit) ==="
python3 /workspace/train_actigen.py 2>&1 | tee /workspace/train.log | grep -E "'loss'|contoh|melebihi|LATIH_SELESAI|ADAPTER_PUSH_OK|rror" || true
grep -q "ADAPTER_PUSH_OK" /workspace/train.log && echo "✅ adapter selamat di-push (EmanRQ/actigen-lora-v3)" || { echo "❌ LATIHAN GAGAL"; exit 1; }

echo "=== 3/7 Merge bersih: asas fp16 + adapter (10 minit) ==="
python3 - <<'EOF'
import os, torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel
TOK = os.environ.get("HF_TOKEN")
print("muat asas fp16 (15GB)...", flush=True)
base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-7B-Instruct", dtype=torch.float16, device_map={"": 0}, token=TOK)
print("muat adapter + merge pada berat fp16 BERSIH...", flush=True)
m = PeftModel.from_pretrained(base, "/workspace/actigen-lora", token=TOK)
m = m.merge_and_unload()
m.save_pretrained("/workspace/merged-fp16", safe_serialization=True)
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-7B-Instruct", token=TOK)
tok.save_pretrained("/workspace/merged-fp16")
print("MERGE_BERSIH_SIAP")
EOF
grep -q "MERGE_BERSIH_SIAP" /workspace/merge.log 2>/dev/null || true

echo "=== 4/7 Push model bersih ke HF (2 repos, ~5 minit) ==="
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
for repo in ["EmanRQ/actigen-model", "EmanRQ/actigen-model-fp16"]:
    api.create_repo(repo, repo_type="model", private=True, exist_ok=True)
    api.upload_folder(folder_path="/workspace/merged-fp16", repo_id=repo, repo_type="model")
    print("PUSH_OK:", repo)
EOF

echo "=== 5/7 UJI KUALITI atas GPU (6 sampel, ~8 minit) ==="
sed -i 's|/workspace/fp16|/workspace/merged-fp16|g' /workspace/eval_ujian.py
python3 /workspace/eval_ujian.py 2>&1 | tee /workspace/eval.log | grep -E "^\[|VERDICT|EVAL_SIAP|ROSAK" || true

echo "=== 6/7 Buang asas + cache (jimat 30GB) ==="
rm -rf /root/.cache/huggingface/hub/models--Qwen--Qwen2.5-7B-Instruct
echo "free: $(df -h /workspace | tail -1 | awk '{print $4}')"

echo "=== 7/7 GGUF Q4_K_M + push (~25 minit) ==="
if [ ! -d llama.cpp ]; then
  git clone --depth 1 https://github.com/ggml-org/llama.cpp 2>&1 | tail -1
  cd llama.cpp && cmake -B build -DGGML_CUDA=OFF > /dev/null 2>&1 && cmake --build build --target llama-quantize -j > /dev/null 2>&1 && cd ..
fi
python3 llama.cpp/convert_hf_to_gguf.py /workspace/merged-fp16 --outfile /workspace/actigen-f16.gguf --outtype f16 2>&1 | tail -1
./llama.cpp/build/bin/llama-quantize /workspace/actigen-f16.gguf /workspace/actigen-q4_k_m.gguf Q4_K_M 2>&1 | tail -1
rm -f /workspace/actigen-f16.gguf
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-model-gguf", repo_type="model", private=True, exist_ok=True)
api.upload_file(path_or_fileobj="/workspace/actigen-q4_k_m.gguf",
                path_in_repo="actigen-q4_k_m.gguf",
                repo_id="EmanRQ/actigen-model-gguf", repo_type="model")
print("GGUF_PUSH_OK")
EOF
rm -rf /root/.cache/huggingface 2>/dev/null
echo "free akhir: $(df -h /workspace | tail -1 | awk '{print $4}')"
echo "V6_SIAP"
