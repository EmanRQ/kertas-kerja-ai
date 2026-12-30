#!/bin/bash
# PEMULIHAN: push merged (pembetulan huggingface_hub baharu) -> dequant -> GGUF
set -e
cd /workspace
export HF_TOKEN="$(cat /workspace/.hf_token)"
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True

echo "=== 1/3 Push model merged ke HF (10-15 minit, 15GB) ==="
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-model", repo_type="model", private=True, exist_ok=True)
api.upload_folder(folder_path="/workspace/actigen-merged", repo_id="EmanRQ/actigen-model", repo_type="model")
print("PUSH_HF_OK")
EOF
grep -q "PUSH_HF_OK" /workspace/recover.log 2>/dev/null || true

echo "=== 2/3 Dequant NF4 -> fp16 + push (20-30 minit) ==="
python3 /workspace/dequant_layerwise.py 2>&1 | tee /workspace/dequant.log | grep -E "^[0-9]\.|selesai|OK|rror" || true
grep -q "DEQUANT_PUSH_OK" /workspace/dequant.log && echo "✅ fp16 di-push ke EmanRQ/actigen-model-fp16" || { echo "❌ DEQUANT GAGAL"; exit 1; }

echo "=== 3/3 GGUF Q4_K_M untuk Ollama P15 (~20 minit) ==="
if [ ! -d llama.cpp ]; then
  git clone --depth 1 https://github.com/ggml-org/llama.cpp 2>&1 | tail -1
  cd llama.cpp && cmake -B build -DGGML_CUDA=OFF > /dev/null 2>&1 && cmake --build build --target llama-quantize -j > /dev/null 2>&1 && cd ..
fi
python3 llama.cpp/convert_hf_to_gguf.py /workspace/fp16 --outfile /workspace/actigen-f16.gguf --outtype f16 2>&1 | tail -1
./llama.cpp/build/bin/llama-quantize /workspace/actigen-f16.gguf /workspace/actigen-q4_k_m.gguf Q4_K_M 2>&1 | tail -1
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
echo "RECOVER_SIAP"
