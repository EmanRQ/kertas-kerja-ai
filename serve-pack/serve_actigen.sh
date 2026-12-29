#!/bin/bash
# ============================================================
#  ACTiGEN HARI-H SERVE SCRIPT (Vast.ai GPU)
#  Jalankan SEKALI pada instance baharu — semua terpasang automatik
#  Anggaran: 15-25 minit (vLLM install + model download)
# ============================================================
set -e
echo "=== 1/4 vLLM install (5-10 minit) ==="
pip install -q --upgrade vllm 2>&1 | tail -1

echo "=== 2/4 Download model ACTiGen dari HF (5-10 minit) ==="
export HF_TOKEN="$(cat /workspace/.hf_token 2>/dev/null || echo "$HF_TOKEN")"
huggingface-cli download EmanRQ/actigen-model-fp16 --local-dir /workspace/model 2>&1 | tail -1

echo "=== 3/4 Serve model (port 8000, OpenAI-compatible) ==="
nohup python -m vllm.entrypoints.openai.api_server \
  --model /workspace/model \
  --served-model-name actigen \
  --port 8000 \
  --max-model-len 8192 \
  --gpu-memory-utilization 0.92 \
  > /workspace/vllm.log 2>&1 &

echo "=== 4/4 Tunggu server siap... ==="
for i in $(seq 1 60); do
  sleep 5
  if curl -s http://localhost:8000/v1/models > /dev/null 2>&1; then
    echo "✅ ACTiGen GPU SERVER HIDUP!"
    echo "   Endpoint: http://$(curl -s ifconfig.me):8000/v1"
    echo "   Model name: actigen"
    break
  fi
  echo "   menunggu... ($((i*5))s)"
done
echo "=== SIAP — kembalikan ke laptop: alamat IP instance + port 8000 ==="
