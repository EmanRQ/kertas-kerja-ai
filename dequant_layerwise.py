# -*- coding: utf-8 -*-
"""Dequantize NF4 -> fp16 LAYER DEMI LAYER (GPU -> CPU) elak OOM."""
import io, sys, os, torch
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace", line_buffering=True)
import torch.nn as nn
import bitsandbytes as bnb
from bitsandbytes.functional import dequantize_4bit
from transformers import AutoModelForCausalLM, AutoTokenizer

TOK = os.environ.get("HF_TOKEN") or open("/workspace/.hf_token").read().strip()
print("1. muat NF4 atas GPU...", flush=True)
# tokenizer daripada BASE (fail tokenizer repo merged disimpan oleh transformers baharu, 4.49 tak boleh baca)
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-7B-Instruct", token=TOK)
model = AutoModelForCausalLM.from_pretrained("EmanRQ/actigen-model", device_map={"": 0}, token=TOK)

print("2. dequantize layer demi layer -> CPU...", flush=True)
qmods = [(name, mod) for name, mod in model.named_modules() if isinstance(mod, bnb.nn.Linear4bit)]
print(f"   {len(qmods)} layer 4-bit", flush=True)
done = 0
for name, mod in qmods:
    w_fp = dequantize_4bit(mod.weight.data, mod.weight.quant_state).to("cpu", torch.float16)
    new = nn.Linear(w_fp.shape[1], w_fp.shape[0], bias=mod.bias is not None, dtype=torch.float16, device="cpu")
    with torch.no_grad():
        new.weight.copy_(w_fp)
        if mod.bias is not None:
            new.bias.copy_(mod.bias.to("cpu"))
    parent = model.get_submodule(".".join(name.split(".")[:-1]))
    setattr(parent, name.split(".")[-1], new)
    del w_fp
    torch.cuda.empty_cache()
    done += 1
    if done % 8 == 0:
        print(f"   {done}/{len(qmods)}", flush=True)
print(f"   selesai {done}", flush=True)

print("3. pindahkan model penuh ke CPU...", flush=True)
model = model.to("cpu")
if hasattr(model.config, "quantization_config"):
    try: del model.config.quantization_config
    except Exception: pass
model.config.torch_dtype = "float16"
if model.generation_config is not None and hasattr(model.generation_config, "torch_dtype"):
    model.generation_config.torch_dtype = "float16"

print("4. save fp16...", flush=True)
import json as _json
import torch as _torch
_orig_default = _json.JSONEncoder.default
def _dtype_friendly(self, o):
    if isinstance(o, _torch.dtype):
        return str(o).replace("torch.", "")
    return _orig_default(self, o)
_json.JSONEncoder.default = _dtype_friendly
model.save_pretrained("/workspace/fp16", safe_serialization=True)
tok.save_pretrained("/workspace/fp16")

print("5. push ke HF...", flush=True)
from huggingface_hub import HfApi
api = HfApi(token=TOK)
api.create_repo("EmanRQ/actigen-model-fp16", repo_type="model", private=True, exist_ok=True)
api.upload_folder(folder_path="/workspace/fp16", repo_id="EmanRQ/actigen-model-fp16", repo_type="model")
print("DEQUANT_PUSH_OK", flush=True)
