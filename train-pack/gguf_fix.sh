#!/bin/bash
# GGUF FIX: buang lapuk -> rebina llama.cpp penuh -> convert -> quantize -> upload
set -e
cd /workspace
export HF_TOKEN="$(cat /workspace/.hf_token)"
echo "RAM: $(free -g | awk 'NR==2{print $2"GB"}') | disk awal: $(df -h /workspace | tail -1 | awk '{print $4}')"
rm -rf /workspace/merged-fp16 /workspace/gguf-tes /workspace/actigen-q4_k_m.gguf
echo "disk: $(df -h /workspace | tail -1 | awk '{print $4}')"

if [ ! -d llama.cpp ]; then git clone --depth 1 https://github.com/ggml-org/llama.cpp 2>&1 | tail -1; fi
cd llama.cpp
rm -rf build
cmake -B build -DGGML_CUDA=OFF > /dev/null 2>&1
cmake --build build -j > /dev/null 2>&1
cd ..
echo "rebina siap: $(ls llama.cpp/build/bin/llama-quantize 2>/dev/null || echo TIADA)"

python3 llama.cpp/convert_hf_to_gguf.py /workspace/merged-v4 --outfile /workspace/actigen-f16.gguf --outtype f16 2>&1 | tail -1
ls -la /workspace/actigen-f16.gguf
./llama.cpp/build/bin/llama-quantize /workspace/actigen-f16.gguf /workspace/actigen-q4_k_m.gguf Q4_K_M 2>&1 | tail -3
ls -la /workspace/actigen-q4_k_m.gguf

rm -f /workspace/actigen-f16.gguf
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.upload_file(path_or_fileobj="/workspace/actigen-q4_k_m.gguf", path_in_repo="actigen-q4_k_m.gguf",
                repo_id="EmanRQ/actigen-model-gguf", repo_type="model")
print("GGUF_FIX_PUSH_OK", flush=True)
EOF
echo "GGUF_FIX_SIAP | disk: $(df -h /workspace | tail -1 | awk '{print $4}')"
