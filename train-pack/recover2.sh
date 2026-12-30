#!/bin/bash
# PEMULIHAN v2: config.json ada quantization_config lapuk padahal tensor dah fp32 penuh.
# Padam medan tu -> load fp16 -> save -> push -> EVALUASI -> GGUF
set -e
cd /workspace
export HF_TOKEN="$(cat /workspace/.hf_token)"
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True

echo "=== 1/4 Bersihkan config + tukar fp16 + push (10 minit) ==="
python3 - <<'EOF'
import json, os, torch
from transformers import AutoModelForCausalLM, AutoTokenizer
p = "/workspace/actigen-merged/config.json"
cfg = json.load(open(p))
print("padam quantization_config:", cfg.pop("quantization_config", None) is not None)
cfg["torch_dtype"] = "float16"
json.dump(cfg, open(p, "w"), indent=2)
m = AutoModelForCausalLM.from_pretrained("/workspace/actigen-merged", dtype=torch.float16, low_cpu_mem_usage=True)
tok = AutoTokenizer.from_pretrained("/workspace/actigen-merged")
m.save_pretrained("/workspace/fp16", safe_serialization=True)
tok.save_pretrained("/workspace/fp16")
print("FP16_SIAP")
from huggingface_hub import HfApi
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-model-fp16", repo_type="model", private=True, exist_ok=True)
api.upload_folder(folder_path="/workspace/fp16", repo_id="EmanRQ/actigen-model-fp16", repo_type="model")
print("DEQUANT_PUSH_OK")
EOF

echo "=== 2/4 UJI KUALITI atas GPU (6 sampel, ~8 minit) ==="
python3 /workspace/eval_ujian.py 2>&1 | tee /workspace/eval.log | grep -E "^\[|VERDICT|EVAL_SIAP|ROSAK" || true

echo "=== 3/4 GGUF Q4_K_M untuk Ollama P15 (~20 minit) ==="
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
echo "RECOVER2_SIAP"
