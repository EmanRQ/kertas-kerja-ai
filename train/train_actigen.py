# -*- coding: utf-8 -*-
"""QLoRA fine-tune Qwen2.5-7B-Instruct untuk ACTiGen — transformers + peft tulen (stabil)."""
import os, torch
from datasets import load_dataset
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

ds = load_dataset("json", data_files="/workspace/training_set_v3.jsonl", split="train")
print("contoh latihan:", len(ds))

def to_ids(ex):
    text = tok.apply_chat_template(ex["messages"], tokenize=False, add_generation_prompt=False)
    # 8192: sampel v3 median ~4.4k token, max ~5.5k — jangan potong JSON separuh jalan!
    ids = tok(text, truncation=True, max_length=8192, add_special_tokens=False)
    return {"input_ids": ids["input_ids"], "attention_mask": ids["attention_mask"], "labels": list(ids["input_ids"])}

ds = ds.map(to_ids, remove_columns=ds.column_names)
terpotong = sum(1 for x in ds if len(x["input_ids"]) >= 8191)
print(f"melebihi 8192 token: {terpotong} (sepatutnya 0)")

args = TrainingArguments(
    output_dir="/workspace/out", per_device_train_batch_size=1, gradient_accumulation_steps=8,
    num_train_epochs=4, learning_rate=2e-4, lr_scheduler_type="cosine", warmup_steps=30,
    bf16=True, logging_steps=10, save_strategy="no", report_to="none", optim="paged_adamw_8bit",
)
trainer = Trainer(model=model, args=args, train_dataset=ds,
                  data_collator=DataCollatorForSeq2Seq(tok, padding=True))
trainer.train()

model.save_pretrained("/workspace/actigen-lora")
tok.save_pretrained("/workspace/actigen-lora")
merged = model.merge_and_unload()
merged.save_pretrained("/workspace/actigen-merged", safe_serialization=True)
tok.save_pretrained("/workspace/actigen-merged")
print("TRAINING_SELESAI")

from huggingface_hub import HfApi
api = HfApi(token=os.environ.get("HF_TOKEN"))
api.upload_folder(folder_path="/workspace/actigen-merged", repo_id="EmanRQ/actigen-model", repo_type="model", private=True)
print("PUSH_HF_OK")
