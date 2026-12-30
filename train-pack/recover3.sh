#!/bin/bash
# PEMULIHAN v3: turun transformers ke versi serasi 4-bit (4.49) -> dequant -> eval -> GGUF
set -e
cd /workspace
export HF_TOKEN="$(cat /workspace/.hf_token)"
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True

echo "=== 1/4 Pin transformers 4.49.0 (2 minit) ==="
pip install -q "transformers==4.49.0" "tokenizers<0.22" 2>&1 | grep -E "Successfully|error" | tail -2 || true
python3 -c "import transformers; print('transformers', transformers.__version__)"

echo "=== 2/4 Dequant NF4 -> fp16 (20-30 minit) ==="
python3 /workspace/dequant_layerwise.py 2>&1 | tee /workspace/dequant.log | grep -E "^[0-9]\.|selesai|OK|rror" || true
grep -q "DEQUANT_PUSH_OK" /workspace/dequant.log && echo "✅ fp16 di-push ke EmanRQ/actigen-model-fp16" || { echo "❌ DEQUANT GAGAL"; exit 1; }

echo "=== 3/4 UJI KUALITI atas GPU (6 sampel, ~8 minit) ==="
python3 /workspace/eval_ujian.py 2>&1 | tee /workspace/eval.log | grep -E "^\[|VERDICT|EVAL_SIAP|ROSAK" || true

echo "=== 4/4 GGUF Q4_K_M untuk Ollama P15 (~20 minit) ==="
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
echo "RECOVER3_SIAP"
