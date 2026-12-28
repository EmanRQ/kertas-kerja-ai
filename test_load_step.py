# -*- coding: utf-8 -*-
"""Uji muat model berperingkat — kenal pasti di mana ia tersangkut."""
import io, sys, os, time, json
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace", line_buffering=True)
import torch
print("1. torch OK | CUDA:", torch.cuda.is_available(), flush=True)
from transformers import AutoTokenizer, AutoModelForCausalLM
print("2. transformers diimport:", __import__("transformers").__version__, flush=True)

tok = AutoTokenizer.from_pretrained("EmanRQ/actigen-model")
print("3. tokenizer OK", flush=True)

cfg_path = os.path.expandvars(r"%USERPROFILE%\.cache\huggingface\hub\models--EmanRQ--actigen-model\snapshots")
snap = os.path.join(cfg_path, os.listdir(cfg_path)[0])
cfg = json.load(open(os.path.join(snap, "config.json"), encoding="utf-8"))
print("4. quantization_config dalam model:", json.dumps(cfg.get("quantization_config", {}))[:200], flush=True)
print("5. torch_dtype:", cfg.get("torch_dtype"), flush=True)

t0 = time.time()
model = AutoModelForCausalLM.from_pretrained(
    "EmanRQ/actigen-model",
    device_map="auto",
    max_memory={0: "3GiB", "cpu": "10GiB"},
    offload_folder=os.path.join(os.path.expandvars(r"%TEMP%"), "offload"),
)
print(f"6. MODEL DIMUAT dalam {round(time.time()-t0,1)}s", flush=True)
