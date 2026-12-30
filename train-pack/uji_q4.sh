#!/bin/bash
# UJIAN LAJU Q4: vLLM serve GGUF Q4_K_M — sasaran <30 saat
pkill -9 -f vllm 2>/dev/null
sleep 5
(setsid nohup python3 -m vllm.entrypoints.openai.api_server \
  --model /workspace/actigen-q4_k_m.gguf \
  --tokenizer /workspace/merged-v4 \
  --served-model-name actigen --port 8000 --max-model-len 8192 \
  --gpu-memory-utilization 0.90 > /workspace/vllm3.log 2>&1 < /dev/null &)
python3 - <<'EOF'
import time, requests
for _ in range(60):
    try:
        requests.get("http://localhost:8000/v1/models", timeout=5); print("VLLM3_HIDUP"); break
    except Exception: time.sleep(10)
else:
    print("VLLM3_GAGAL"); raise SystemExit(1)
import json
lines = open("/workspace/training_set_v3.jsonl", encoding="utf-8").read().strip().split("\n")
KPIB = {"KPIB01","KPIB02","KPIB03","KPIB04","KPIB05","KPIB07","KPIB08","KPIB09","KPIB10","KPIB11","KPIB13","KPIB14","KPIB15","KPIB16","KPIB17"}
for i in [0, 80, 160]:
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
        print(f"[{i}] {dt:.1f} SAAT | AJK {ajk} | atur {akt} akt | PI sah={all(c in KPIB for c in pi if c)}", flush=True)
    except Exception as e:
        print(f"[{i}] {dt:.1f} SAAT | ROSAK: {e}", flush=True)
print("Q4_TEST_SIAP", flush=True)
EOF
