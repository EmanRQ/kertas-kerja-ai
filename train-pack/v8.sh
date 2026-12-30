#!/bin/bash
# ============================================================
#  V8 PIPELINE — data BAHARU atas GPU + retrain v4 + vLLM SPEED TEST
#  Fasa: vllm serve v3 -> jana 120 baru -> v4 (343) -> retrain -> merge ->
#        push -> vllm speed test (<30s sasaran) -> GGUF
# ============================================================
set -e
cd /workspace
export HF_TOKEN="$(cat /workspace/.hf_token)"
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True

echo "=== 1/8 vLLM pasang (5-10 minit) ==="
pip install -q vllm 2>&1 | tail -1
python3 -c "import vllm; print('vllm', vllm.__version__)"

echo "=== 2/8 Muat turun model v3 bersih (15GB, ~2 minit) ==="
python3 - <<'EOF'
from huggingface_hub import snapshot_download
import os
snapshot_download("EmanRQ/actigen-model-fp16", local_dir="/workspace/merged-fp16", token=os.environ.get("HF_TOKEN"))
print("MODEL_SIAP")
EOF

echo "=== 3/8 vLLM serve model v3 (latar) ==="
(setsid nohup python3 -m vllm.entrypoints.openai.api_server --model /workspace/merged-fp16 --served-model-name actigen --port 8000 --max-model-len 8192 --gpu-memory-utilization 0.90 > /workspace/vllm1.log 2>&1 < /dev/null &)
python3 - <<'EOF'
import time, requests
for _ in range(90):
    try:
        requests.get("http://localhost:8000/v1/models", timeout=5); print("VLLM_HIDUP"); break
    except Exception: time.sleep(10)
else:
    print("VLLM_GAGAL"); exit(1)
EOF

echo "=== 4/8 JANA DATA BAHARU (130 cubaan, ~15-25 minit) ==="
python3 /workspace/gen_v4.py 2>&1 | tee /workspace/gen.log | grep -E "✓|SELESAI|GEN_V4_SIAP|✗" | tail -8
SAH=$(grep -c "^✓" /workspace/gen.log || echo 0)
echo "sampel sah: $SAH"
[ "$SAH" -ge 60 ] || { echo "❌ TERLALU SEDIKIT SAH"; exit 1; }

echo "=== 5/8 Bina training_set_v4 + push HF ==="
python3 - <<'EOF'
import json
v3 = open("/workspace/training_set_v3.jsonl", encoding="utf-8").read().strip().split("\n")
baru = open("/workspace/v4_synthetic.jsonl", encoding="utf-8").read().strip().split("\n")
semua = v3 + [b for b in baru if b.strip()]
open("/workspace/training_set_v4.jsonl", "w", encoding="utf-8").write("\n".join(semua) + "\n")
print(f"v4: {len(v3)} lama + {len(baru)} baru = {len(semua)} sampel")
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-training", repo_type="dataset", private=True, exist_ok=True)
api.upload_file(path_or_fileobj="/workspace/training_set_v4.jsonl", path_in_repo="training_set_v4.jsonl",
                repo_id="EmanRQ/actigen-training", repo_type="dataset")
print("V4_PUSH_OK")
EOF
grep -q "V4_PUSH_OK" /workspace/v8.log 2>/dev/null || true

echo "=== 6/8 Hentikan vLLM + LATIH SEMULA v4 (343 sampel, ~70-90 minit) ==="
pkill -9 -f "vllm.entrypoints" 2>/dev/null || true
sleep 5
sed -i 's|training_set_v3.jsonl|training_set_v4.jsonl|g' /workspace/train_actigen.py
python3 /workspace/train_actigen.py 2>&1 | tee /workspace/train.log | grep -E "latihan|melebihi|LATIH_SELESAI|ADAPTER_PUSH_OK|rror" | tail -4
grep -q "ADAPTER_PUSH_OK" /workspace/train.log && echo "✅ adapter v4 di-push" || { echo "❌ LATIHAN GAGAL"; exit 1; }

echo "=== 7/8 Merge bersih + push + vLLM SPEED TEST ==="
python3 - <<'EOF'
import os, torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel
TOK = os.environ.get("HF_TOKEN")
base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-7B-Instruct", torch_dtype=torch.float16, device_map={"": 0}, token=TOK)
m = PeftModel.from_pretrained(base, "/workspace/actigen-lora", token=TOK)
m = m.merge_and_unload()
m.save_pretrained("/workspace/merged-v4", safe_serialization=True)
AutoTokenizer.from_pretrained("Qwen/Qwen2.5-7B-Instruct", token=TOK).save_pretrained("/workspace/merged-v4")
print("MERGE_SIAP", flush=True)
EOF
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
for repo in ["EmanRQ/actigen-model", "EmanRQ/actigen-model-fp16"]:
    api.create_repo(repo, repo_type="model", private=True, exist_ok=True)
    api.upload_folder(folder_path="/workspace/merged-v4", repo_id=repo, repo_type="model")
    print("PUSH_OK:", repo, flush=True)
EOF
rm -rf /root/.cache/huggingface/hub/models--Qwen--Qwen2.5-7B-Instruct 2>/dev/null
(setsid nohup python3 -m vllm.entrypoints.openai.api_server --model /workspace/merged-v4 --served-model-name actigen --port 8000 --max-model-len 8192 --gpu-memory-utilization 0.90 > /workspace/vllm2.log 2>&1 < /dev/null &)
python3 - <<'EOF'
import time, requests
for _ in range(90):
    try:
        requests.get("http://localhost:8000/v1/models", timeout=5); print("VLLM2_HIDUP"); break
    except Exception: time.sleep(10)
else:
    print("VLLM2_GAGAL"); exit(1)
EOF
python3 - <<'EOF'
# SPEED TEST + KUALITI: 6 sampel penuh melalui vLLM — ukur masa setiap satu
import json, time, requests
lines = open("/workspace/training_set_v3.jsonl", encoding="utf-8").read().strip().split("\n")
IDX = [0, 40, 80, 120, 160, 210]
KPIB = {"KPIB01","KPIB02","KPIB03","KPIB04","KPIB05","KPIB07","KPIB08","KPIB09","KPIB10","KPIB11","KPIB13","KPIB14","KPIB15","KPIB16","KPIB17"}
for i in IDX:
    d = json.loads(lines[i])
    t0 = time.time()
    r = requests.post("http://localhost:8000/v1/chat/completions", json={
        "model": "actigen", "messages": d["messages"][:2],
        "temperature": 0.7, "top_p": 0.9, "max_tokens": 3072}, timeout=600)
    dt = time.time() - t0
    raw = r.json()["choices"][0]["message"]["content"]
    try:
        o = json.loads(raw[raw.index("{"): raw.rindex("}") + 1])
        ajk = len(o.get("jawatankuasa", []))
        akt = sum(len(x.get("aktiviti", [])) for x in o.get("aturcara", []))
        pi = str(o.get("nomborPI", "")).replace(" ", "").split(",")
        piSah = all(c in KPIB for c in pi if c)
        skema = len([k for k in ["namaProgram","kelab","kerjasama","kampus","nomborPI","tujuan","latarBelakang","objektif","pelaksanaan","moto","anjuran","tarikh","tarikhMasa","tempat","peringkat","kumpulanSasaran","tetamu","jawatankuasa","aturcara","perbelanjaan","pendapatan","keperluanProgram","pemetaanPI","sdg","penutup","pengarahProgram","penasihatProgram"] if k in o])
        print(f"[{i}] {dt:.1f} SAAT | AJK {ajk} | atur {akt} akt | PI sah={piSah} | skema {skema}/27 | obj {len(o.get('objektif',[]))}", flush=True)
    except Exception as e:
        print(f"[{i}] {dt:.1f} SAAT | JSON ROSAK: {e}", flush=True)
print("SPEED_TEST_SIAP", flush=True)
EOF

echo "=== 8/8 GGUF Q4_K_M + push (untuk P15) ==="
if [ ! -d llama.cpp ]; then
  git clone --depth 1 https://github.com/ggml-org/llama.cpp 2>&1 | tail -1
  cd llama.cpp && cmake -B build -DGGML_CUDA=OFF > /dev/null 2>&1 && cmake --build build --target llama-quantize -j > /dev/null 2>&1 && cd ..
fi
python3 llama.cpp/convert_hf_to_gguf.py /workspace/merged-v4 --outfile /workspace/actigen-f16.gguf --outtype f16 2>&1 | tail -1
./llama.cpp/build/bin/llama-quantize /workspace/actigen-f16.gguf /workspace/actigen-q4_k_m.gguf Q4_K_M 2>&1 | tail -1
rm -f /workspace/actigen-f16.gguf
python3 - <<'EOF'
from huggingface_hub import HfApi
import os
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-model-gguf", repo_type="model", private=True, exist_ok=True)
api.upload_file(path_or_fileobj="/workspace/actigen-q4_k_m.gguf", path_in_repo="actigen-q4_k_m.gguf",
                repo_id="EmanRQ/actigen-model-gguf", repo_type="model")
print("GGUF_PUSH_OK", flush=True)
EOF
echo "V8_SIAP"
