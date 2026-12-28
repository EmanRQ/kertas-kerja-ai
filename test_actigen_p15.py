# -*- coding: utf-8 -*-
"""Uji kualiti model ACTiGen (NF4) atas Thinkpad P15 — device_map auto (GPU 4GB + offload RAM)."""
import io, sys, os, json, time
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

print("muat model EmanRQ/actigen-model (NF4)...", flush=True)
tok = AutoTokenizer.from_pretrained("EmanRQ/actigen-model")
model = AutoModelForCausalLM.from_pretrained(
    "EmanRQ/actigen-model",
    device_map="auto",
    max_memory={0: "3GiB", "cpu": "10GiB"},
    offload_folder=os.path.join(os.path.expandvars(r"%TEMP%"), "offload"),
)
print("model dimuat. GPU:", torch.cuda.get_device_name(0), flush=True)

SAMPels = [
    {
        "namaProgram": "MAJLIS MALAM PENGHARGAAN SUKAN KOLEJ 2027",
        "kelab": "Kolej Siswa Juara UiTM Cawangan Pahang",
        "kampus": "Raub",
        "tarikh": "10 Mac 2027", "tarikhMasa": "8:30 malam - 11:00 malam",
        "tempat": "Dewan Gemilang", "bilanganPeserta": "200",
        "tujuan": "Menganugerahkan atlet kolej terbaik",
        "sasaran": "Pelajar kolej & urusetia", "bajet": "yuran RM5 x 200 peserta, makan RM8 x 200, cenderahati RM15 x 10",
        "pengarahProgram": "", "penasihatProgram": "", "nota": "Majlis penghargaan sukan 1 malam.",
    },
    {
        "namaProgram": "BENGKEL KODING ASAS PYTHON FAKULTI",
        "kelab": "MYTECC UiTM Cawangan Pahang",
        "kampus": "Jengka",
        "tarikh": "5 April 2027", "tarikhMasa": "9:00 pagi - 4:00 petang",
        "tempat": "Makmal Komputer FTMK", "bilanganPeserta": "80",
        "tujuan": "Mendedahkan asas pengaturcaraan Python kepada pelajar baharu",
        "sasaran": "Pelajar semester 1 FTMK", "bajet": "makan RM8 x 80, sijil RM3 x 80",
        "pengarahProgram": "", "penasihatProgram": "", "nota": "Bengkel koding 1 hari.",
    },
]
SAMPels = SAMPels[:1]  # 1 sampel dahulu — offload inference perlahan (~10-20 min)

SYS = ("Anda ACTiGen — penjana kertas kerja rasmi aktiviti pelajar UiTM Cawangan Pahang mengikut format DEM 2026. "
       "Terima maklumat borang dan hasilkan JSON kertas kerja penuh: namaProgram, kelab, tujuan, latarBelakang, "
       "objektif, pelaksanaan, jawatankuasa, aturcara, perbelanjaan, pemetaanPI, sdg, penutup, moto. "
       "Bahasa Melayu formal. JSON sah sahaja.")

out_file = os.path.expandvars(r"%TEMP%\actigen_test_output.md")
out = open(out_file, "w", encoding="utf-8")
out.write("# UJIAN MODEL ACTiGen (Thinkpad P15)\n\n")

for i, inp in enumerate(SAMPels):
    msgs = [
        {"role": "system", "content": SYS},
        {"role": "user", "content": "MAKLUMAT PROGRAM:\n" + json.dumps(inp, ensure_ascii=False, indent=1) + "\n\nHasilkan JSON kertas kerja penuh."},
    ]
    prompt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    ids = tok(prompt, return_tensors="pt").to(model.device)
    t0 = time.time()
    with torch.no_grad():
        gen = model.generate(**ids, max_new_tokens=400, temperature=0.7, do_sample=True, top_p=0.9,
                             streamer=__import__("transformers").TextStreamer(tok, skip_prompt=True))
    dt = round(time.time() - t0, 1)
    text = tok.decode(gen[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
    print(f"sampel {i+1}: {dt}s | {len(text)} aksara", flush=True)
    out.write(f"## SAMPEL {i+1} ({dt}s)\n\n```\n{text}\n```\n\n")

out.close()
print("selesai ->", out_file, flush=True)
