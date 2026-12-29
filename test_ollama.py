# -*- coding: utf-8 -*-
import io, sys, json, time, urllib.request
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

# format latihan SEBENAR dari gen_synthetic.js
gen = open(r"C:\Users\Eman\Desktop\kERTAS KERJA AI HELPER\kertas-kerja-ai\gen_synthetic.js", encoding="utf-8").read()
SYS_RUNTIME = gen.split("const SYS_RUNTIME = `")[1].split("`;\n\nKEPERLUAN")[0] if False else None
import re
SYS_RUNTIME = re.search(r"const SYS_RUNTIME = `([\s\S]*?)`;", gen).group(1)

inp = {
    "namaProgram": "MAJLIS MALAM PENGHARGAAN SUKAN KOLEJ 2027",
    "kelab": "Kolej Siswa Juara UiTM Cawangan Pahang",
    "kampus": "Raub",
    "tarikh": "10 Mac 2027", "tarikhMasa": "8:30 malam - 11:00 malam",
    "tempat": "Dewan Gemilang", "bilanganPeserta": "200",
    "tujuan": "Menganugerahkan atlet kolej terbaik",
    "sasaran": "Pelajar kolej & urusetia",
    "bajet": "yuran RM5 x 200 peserta, makan RM8 x 200, cenderahati RM15 x 10",
    "nota": "Majlis penghargaan sukan 1 malam.",
}
body = json.dumps({
    "model": "actigen",
    "messages": [
        {"role": "system", "content": SYS_RUNTIME},
        {"role": "user", "content": "MAKLUMAT PROGRAM (daripada pelajar):\n" + json.dumps(inp, ensure_ascii=False, indent=2) + "\n\nHasilkan JSON kertas kerja penuh. KETAATI struktur templat DEM 2026 — semua medan wajib, tiada medan luar skema."},
    ],
    "stream": False,
    "options": {"temperature": 0.7, "num_ctx": 8192},
}, ensure_ascii=False).encode("utf-8")

req = urllib.request.Request("http://localhost:11434/api/chat", data=body, headers={"Content-Type": "application/json"})
t0 = time.time()
with urllib.request.urlopen(req, timeout=1800) as r:
    resp = json.loads(r.read().decode())
dt = round(time.time() - t0, 1)
c = resp.get("message", {}).get("content", "")
tps = round(resp.get("eval_count", 0) / max(resp.get("eval_duration", 1), 1) * 1e9)
print(f"masa: {dt}s | panjang: {len(c)} aksara | tok/s: {tps}")
print("=" * 60)
print(c[:1800])
