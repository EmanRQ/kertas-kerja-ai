#!/bin/bash
# PEMULIHAN v4: tadb urus disk 50GB — buang cache, dequant semula, eval, GGUF (buang f16 sebelum upload)
set -e
cd /workspace
export HF_TOKEN="$(cat /workspace/.hf_token)"
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True
echo "disk awal: $(df -h /workspace | tail -1 | awk '{print $4}') free"

echo "=== 1/5 Buang cache HF (23GB) ==="
rm -rf ~/.cache/huggingface/hub/models--Qwen--Qwen2.5-7B-Instruct 2>/dev/null
rm -rf ~/.cache/huggingface/hub/models--EmanRQ--actigen-model 2>/dev/null
echo "disk selepas: $(df -h /workspace | tail -1 | awk '{print $4}') free"

echo "=== 2/5 Dequant NF4 -> fp16 + push (15 minit) ==="
python3 /workspace/dequant_layerwise.py 2>&1 | tee /workspace/dequant.log | grep -E "^[0-9]\.|selesai|OK|rror" || true
grep -q "DEQUANT_PUSH_OK" /workspace/dequant.log && echo "✅ fp16 di-push" || { echo "❌ DEQUANT GAGAL"; exit 1; }

echo "=== 3/5 UJI KUALITI atas GPU (6 sampel, ~8 minit) ==="
python3 /workspace/eval_ujian.py 2>&1 | tee /workspace/eval.log | grep -E "^\[|VERDICT|EVAL_SIAP|ROSAK" || true

echo "=== 4/5 Buang merged lokal + cache (jimat 15GB) ==="
rm -rf /workspace/actigen-merged ~/.cache/huggingface/hub/models--EmanRQ--actigen-model 2>/dev/null
echo "disk: $(df -h /workspace | tail -1 | awk '{print $4}') free"

echo "=== 5/5 GGUF Q4_K_M + push (~25 minit) ==="
if [ ! -d llama.cpp ]; then
  git clone --depth 1 https://github.com/ggml-org/llama.cpp 2>&1 | tail -1
  cd llama.cpp && cmake -B build -DGGML_CUDA=OFF > /dev/null 2>&1 && cmake --build build --target llama-quantize -j > /dev/null 2>&1 && cd ..
fi
python3 llama.cpp/convert_hf_to_gguf.py /workspace/fp16 --outfile /workspace/actigen-f16.gguf --outtype f16 2>&1 | tail -1
./llama.cpp/build/bin/llama-quantize /workspace/actigen-f16.gguf /workspace/actigen-q4_k_m.gguf Q4_K_M 2>&1 | tail -1
rm -f /workspace/actigen-f16.gguf   # 15GB free sebelum upload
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
echo "disk akhir: $(df -h /workspace | tail -1 | awk '{print $4}') free"
echo "RECOVER4_SIAP"
