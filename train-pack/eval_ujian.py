# -*- coding: utf-8 -*-
"""UJIAN KUALITI model ACTiGen v3 vs output gateway (standard emas = assistant gold dalam dataset).
Jana semula daripada input sebenar, banding struktur & format dengan gold."""
import json, time, torch
from transformers import AutoModelForCausalLM, AutoTokenizer

ORDER = ["namaProgram","kelab","kerjasama","kampus","nomborPI","tujuan","latarBelakang","objektif",
         "pelaksanaan","moto","anjuran","tarikh","tarikhMasa","tempat","peringkat","kumpulanSasaran",
         "tetamu","jawatankuasa","aturcara","perbelanjaan","pendapatan","keperluanProgram",
         "pemetaanPI","sdg","penutup","pengarahProgram","penasihatProgram"]
KPIB = {"KPIB01","KPIB02","KPIB03","KPIB04","KPIB05","KPIB07","KPIB08","KPIB09","KPIB10","KPIB11",
        "KPIB13","KPIB14","KPIB15","KPIB16","KPIB17"}

tok = AutoTokenizer.from_pretrained("/workspace/fp16")
print("muat fp16...", flush=True)
model = AutoModelForCausalLM.from_pretrained("/workspace/fp16", torch_dtype=torch.float16, device_map={"": 0})
model.eval()

lines = open("/workspace/training_set_v3.jsonl").read().strip().split("\n")
IDX = [0, 40, 80, 120, 160, 210]  # 6 jenis program berbeza
hasil = []
for i in IDX:
    d = json.loads(lines[i])
    msgs = d["messages"][:2]
    gold = json.loads(d["messages"][2]["content"])
    nama = gold.get("namaProgram", "?")[:40]
    text = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    ids = tok(text, return_tensors="pt").to(model.device)
    t0 = time.time()
    torch.manual_seed(42 + i)
    out = model.generate(**ids, max_new_tokens=3072, do_sample=True, temperature=0.7, top_p=0.9,
                         repetition_penalty=1.05, pad_token_id=tok.eos_token_id)
    dt = time.time() - t0
    raw = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
    try:
        o = json.loads(raw[raw.index("{"): raw.rindex("}") + 1])
        sah = True
    except Exception as e:
        o = None; sah = False
        print(f"[{i}] {nama}: JSON ROSAK — {e}", flush=True)
        hasil.append({"i": i, "nama": nama, "jsonSah": False, "masaS": round(dt, 1)}); continue

    kunci_hilang = [k for k in ORDER if k not in o]
    kunci_asing = [k for k in o if k not in ORDER]
    obj = o.get("objektif", [])
    ajk = o.get("jawatankuasa", [])
    atur = o.get("aturcara", [])
    akt = sum(len(x.get("aktiviti", [])) for x in atur if isinstance(x, dict))
    pi = str(o.get("nomborPI", ""))
    kodPi = [c for c in pi.replace(" ", "").split(",") if c]
    piSah = all(c in KPIB for c in kodPi) and len(kodPi) >= 1
    pb = o.get("perbelanjaan", [])
    pbOK = bool(pb) and all(isinstance(it.get("rmUnit"), (int, float)) and it.get("perkara")
                            for k in pb for it in (k.get("item") or []))
    m = {
        "i": i, "nama": nama, "jsonSah": True, "masaS": round(dt, 1),
        "skema": f"{len(ORDER)-len(kunci_hilang)}/{len(ORDER)}", "kunciHilang": kunci_hilang[:3], "kunciAsing": kunci_asing,
        "objektif": len(obj), "objUntuk": sum(1 for x in obj if str(x).strip().lower().startswith("untuk")),
        "ajk": len(ajk), "ajkGold": len(gold.get("jawatankuasa", [])),
        "aturHari": len(atur), "aturAktiviti": akt, "aturGold": sum(len(x.get("aktiviti", [])) for x in gold.get("aturcara", [])),
        "piSah": piSah, "pi": pi[:30], "perbelanjaanOK": pbOK,
        "penutupLen": len(str(o.get("penutup", ""))), "moto": bool(str(o.get("moto", "")).strip()),
    }
    hasil.append(m)
    print(f"[{i}] {nama}: AJK {m['ajk']} (gold {m['ajkGold']}) | atur {m['aturHari']} hari/{akt} akt (gold {m['aturGold']}) | PI {pi[:20]} sah={piSah} | obj {len(obj)} | skema {m['skema']} | {dt:.0f}s", flush=True)

ok = sum(1 for h in hasil if h.get("jsonSah") and h.get("ajk", 0) >= 8 and h.get("aturAktiviti", 0) >= 8
         and h.get("piSah") and h.get("perbelanjaanOK") and len(str(h.get("skema", "")).split("/")[0] if "/" in h.get("skema","") else 0) >= 26)
json.dump(hasil, open("/workspace/hasil_ujian.json", "w"), ensure_ascii=False, indent=1)
print(f"\nVERDICT: {ok}/{len(hasil)} sampel lulus semua kriteria kualiti", flush=True)
print("EVAL_SIAP", flush=True)
