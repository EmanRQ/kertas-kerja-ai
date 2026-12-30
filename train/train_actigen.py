# -*- coding: utf-8 -*-
"""QLoRA fine-tune Qwen2.5-7B-Instruct untuk ACTiGen — transformers + peft tulen (stabil)."""
import os, json, torch
os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
import torch
from transformers import (AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig,
                          TrainingArguments, Trainer, DataCollatorForSeq2Seq)
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training

BASE = "Qwen/Qwen2.5-7B-Instruct"
tok = AutoTokenizer.from_pretrained(BASE, token=os.environ.get("HF_TOKEN"))
if tok.pad_token is None:
    tok.pad_token = tok.eos_token

bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                         bnb_4bit_compute_dtype=torch.bfloat16, bnb_4bit_use_double_quant=True)
model = AutoModelForCausalLM.from_pretrained(BASE, quantization_config=bnb, device_map="auto",
                                             token=os.environ.get("HF_TOKEN"), torch_dtype=torch.bfloat16)
model.config.use_cache = False
model = prepare_model_for_kbit_training(model)
model.enable_input_require_grads()  # penyelesaian gradient checkpointing (peft + trainer)
model = get_peft_model(model, LoraConfig(
    r=16, lora_alpha=16, lora_dropout=0.05,
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    task_type="CAUSAL_LM"))
model.print_trainable_parameters()

# muat JSONL secara manual (elak konflik versi datasets/huggingface_hub)
class JsonlDataset(torch.utils.data.Dataset):
    def __init__(self, path, tok):
        self.rows = []
        for l in open(path, encoding="utf-8"):
            if l.strip():
                self.rows.append(self._tok(json.loads(l), tok))
    @staticmethod
    def _tok(ex, tok):
        full_text = tok.apply_chat_template(ex["messages"], tokenize=False, add_generation_prompt=False)
        prompt_text = tok.apply_chat_template(ex["messages"][:2], tokenize=False, add_generation_prompt=True)
        ids = tok(full_text, truncation=True, max_length=6400, add_special_tokens=False)
        ids_prompt = tok(prompt_text, truncation=True, max_length=6400, add_special_tokens=False)
        cutoff = min(len(ids_prompt["input_ids"]), len(ids["input_ids"]))
        labels = [-100] * cutoff + list(ids["input_ids"][cutoff:])
        return {"input_ids": ids["input_ids"], "attention_mask": ids["attention_mask"], "labels": labels}
    def __len__(self):
        return len(self.rows)
    def __getitem__(self, i):
        return self.rows[i]

ds = JsonlDataset("/workspace/training_set_v3.jsonl", tok)
print("contoh latihan:", len(ds))
terpotong = sum(1 for x in ds if len(x["input_ids"]) >= 6399)
print(f"melebihi 6400 token: {terpotong} (sepatutnya 0)")

args = TrainingArguments(
    output_dir="/workspace/out", per_device_train_batch_size=1, gradient_accumulation_steps=8,
    num_train_epochs=4, learning_rate=2e-4, lr_scheduler_type="cosine", warmup_steps=30,
    bf16=True, logging_steps=10, save_strategy="no", report_to="none", optim="paged_adamw_8bit",
)
trainer = Trainer(model=model, args=args, train_dataset=ds,
                  data_collator=DataCollatorForSeq2Seq(tok, padding=True))
trainer.train()

# simpan ADAPTER sahaja — JANGAN merge ke dalam berat 4-bit (merosakkan model!)
model.save_pretrained("/workspace/actigen-lora")
tok.save_pretrained("/workspace/actigen-lora")
print("LATIH_SELESAI_ADAPTER_DISIMPAN")

# push adapter ke HF (KESELAMATAN — jangan biar adapter hilang macam tadi!)
from huggingface_hub import HfApi
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.create_repo("EmanRQ/actigen-lora-v3", repo_type="model", private=True, exist_ok=True)
api.upload_folder(folder_path="/workspace/actigen-lora", repo_id="EmanRQ/actigen-lora-v3", repo_type="model")
print("ADAPTER_PUSH_OK")
