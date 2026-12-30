# -*- coding: utf-8 -*-
"""Fasa 3.5: penjana data sintetik v4 — ATAS GPU via vLLM (laju, selari).
Input senario BAHARU (pelbagai) -> output model ACTiGen v3 sendiri (format kanon 27/27).
Pintu kualiti ketat ikut build_training_set_v3. Sasaran ~120 sampel baharu."""
import json, random, time, os, re
import requests
from concurrent.futures import ThreadPoolExecutor, as_completed

API = "http://localhost:8000/v1/chat/completions"
MODEL = "actigen"
TARGET = int(os.environ.get("GEN_TARGET", "130"))
OUT = "/workspace/v4_synthetic.jsonl"

KELAB = ["ADMINUS","BS","CAC","DFC","EC","GESUMA","GPS","HAC","I-TECHQS","JPK","JSP","KDP","KEB","KPM","MAC","MPKK","MPP","MUSE","MYAGROSIS","MYTECC","PEERS","PHOENIX","PMC","PSSCPH","SISPA","SPM","URAC","URDBC","URVC","VIPERS","YOS"]
JENIS = [
    "Program Sukan (futsal/badminton/bowling)", "Pertandingan e-Sukan", "Majlis Malam Gala/Penghargaan",
    "Annual General Meeting (AGM)", "Emergency General Meeting (EGM)", "Bengkel Kemahiran (fotografi/editing/koding)",
    "Program Khidmat Masyarakat (komuniti kampung)", "Program Keusahawanan (bazar/jualan)",
    "Kursus Profesional (persijilan)", "Lawatan Industri/Sambutan", "Program Kebudayaan (teater/puisi/tarian)",
    "Pertandingan Akademik (kuiz/debat)", "Program Kepimpinan (LDK/tam)", "Webinar/Forum Ilmiah",
    "Program Keriangan (explorace/fun run)", "Minggu Orientasi/Engagement", "Program Kesedaran (kesihatan mental)",
    "Bengkel Kewangan/Finansial Literasi", "Program Alam Sekitar (pembersihan/kitar semula)",
    "Majlis Perhimpunan/Penutup Sesi", "Program Dakwah/Kemuliaan Islam", "Pertandingan Memasak/Kuliner",
    "Kem Musim Cuti Sekolah", "Program Gotong-Royong Komuniti", "Malam Anugerah Kokurikulum",
]
SEASONS = ["Januari","Februari","Mac","April","Mei","Jun","Julai","Ogos","September","Oktober","November","Disember"]
TEMPAT = ["Dewan Titiwangsa","Dewan Al-Mutanabbi","Dewan Gemilang","Dewan Al-Biruni 1","Padang Kolej","Bilik Mesyuarat HEP","Kafe Kolej","Dewan Kuliah 1","Lobi Kolej Seri Iskandar","Padang Ragbi","Dewan Al-Raziqi","Kompleks Sukan Kampus"]

PI_MAP = {
    "Sukan": ["KPIB17"], "e-Sukan": ["KPIB17"], "Gala": ["KPIB10","KPIB13"], "AGM": ["KPIB09","KPIB16"],
    "EGM": ["KPIB09"], "Kemahiran": ["KPIB10","KPIB11"], "Khidmat": ["KPIB08","KPIB14"],
    "Keusahawanan": ["KPIB01","KPIB02"], "Kursus": ["KPIB11","KPIB10"], "Lawatan": ["KPIB04"],
    "Kebudayaan": ["KPIB13","KPIB14"], "Akademik": ["KPIB10"], "Kepimpinan": ["KPIB09","KPIB16"],
    "Webinar": ["KPIB10","KPIB15"], "Keriangan": ["KPIB17"], "Orientasi": ["KPIB16"],
    "Kesedaran": ["KPIB15"], "Kewangan": ["KPIB01"], "Alam Sekitar": ["KPIB08","KPIB14"],
    "Perhimpunan": ["KPIB09","KPIB16"], "Dakwah": ["KPIB16","KPIB14"], "Memasak": ["KPIB13","KPIB02"],
    "Kem": ["KPIB09","KPIB15"], "Gotong": ["KPIB08"], "Anugerah": ["KPIB09","KPIB10"],
}
PI_LIST = "\n".join([
    "KPIB01: Bilangan graduan yang menceburkan diri dalam bidang keusahawanan serta mewujudkan peluang pekerjaan (berdasarkan takrifan SKPG).",
    "KPIB02: Jumlah keseluruhan jualan usahawan pelajar yang mencapai sekurang-kurangnya RM109,500 setahun.",
    "KPIB03: Jumlah syarikat, perusahaan atau projek perniagaan yang dibiayai oleh pemodal awal, pemodal teroka, entiti pendanaan awam, geran agensi kerajaan, dan hadiah pertandingan pitching berkaitan keusahawanan.",
    "KPIB04: Bilangan projek berimpak yang dilaksanakan hasil daripada kolaborasi dan disahkan melalui dokumen rasmi (Tempatan/Antarabangsa).",
    "KPIB05: Bilangan tenaga pengajar yang menyumbang kepada ekosistem keusahawanan.",
    "KPIB07: Jumlah pelajar yang memanfaatkan projek inovasi atau teknologi.",
    "KPIB08: Number of students participated in volunteerism programmes (keterlibatan komuniti, inisiatif kemampanan atau projek impak sosial, selari dengan Model Mahasiswa Terbilang).",
    "KPIB09: Number of leadership programmes (program kepimpinan berasaskan modul TAMU: MKSB, MKD, MKI, MKP, Modul Kenegaraan, AKM, IIM).",
    "KPIB10: Number of communication skill related programmes (program yang meningkatkan kemahiran komunikasi pelajar secara atas talian/fizikal, selari MMT).",
    "KPIB11: Number of value-added programmes with certification by an authorised organisation (program bersijil oleh UiTM atau badan luar).",
    "KPIB13: Number of students involved in cultural programmes (program kebudayaan bagi memupuk kenegaraan, identiti bangsa dan nilai berdasarkan DAKEN 2021).",
    "KPIB14: Number of programme/module related to patriotism & ESI-IDART and Model BUDI initiatives (program memupuk patriotisme dan nilai ESI-IDART serta Model BUDI).",
    "KPIB15: Number of programme related to student well-being (program kesejahteraan pelajar: mental, emosi, fizikal, sosial dan kesihatan).",
    "KPIB16: Inisiatif pemerkasaan Usaha, Taqwa, Mulia (Modul Aspirasi UTAMA 1-6 serta penghayatan konsep 3R - Religion, Race, Royal).",
    "KPIB17: Number of students involved in Sporting Campus activities (sebagai peserta, sukarelawan dan penganjur).",
])
SDG_LIST = "\n".join(f"SDG {n}: {x}" for n, x in [
    (1,"No Poverty"),(2,"Zero Hunger"),(3,"Good Health and Well-Being"),(4,"Quality Education"),
    (5,"Gender Equality"),(6,"Clean Water and Sanitation"),(7,"Affordable and Clean Energy"),
    (8,"Decent Work and Economic Growth"),(9,"Industry, Innovation and Infrastructure"),
    (10,"Reduced Inequalities"),(11,"Sustainable Cities and Communities"),(12,"Responsible Consumption and Production"),
    (13,"Climate Action"),(14,"Life Below Water"),(15,"Life on Land"),(16,"Peace, Justice and Strong Institutions"),
    (17,"Partnerships for the Goals")])

def make_input(i):
    jenis = random.choice(JENIS)
    kelab = random.choice(KELAB)
    bulan = random.choice(SEASONS)
    hari = random.randint(1, 3)
    peserta = random.randint(40, 420)
    tahun = random.choice([2026, 2027])
    h1 = random.randint(1, 28)
    tarikh = f"{h1} {bulan} {tahun}" if hari == 1 else f"{h1}-{min(28, h1 + hari - 1)} {bulan} {tahun}"
    namaProgram = f"{jenis.split('(')[0].strip()} {kelab} {tahun}".upper()
    yuran = random.choice([0, 0, 5, 10, 15, 20])
    bajet = []
    if yuran:
        bajet.append(f"yuran penyertaan RM{yuran} x {peserta} peserta")
    bajet.append(f"makan RM{random.randint(6,10)} x {peserta} peserta")
    if random.random() > 0.5:
        bajet.append(f"cenderahati RM{random.randint(10,25)} x {random.randint(3,10)} orang")
    if random.random() > 0.6:
        bajet.append(f"banner RM{random.randint(60,150)}")
    if random.random() > 0.7:
        bajet.append(f"trofi/sijil RM{random.randint(80,300)}")
    form = {
        "namaProgram": namaProgram,
        "kelab": kelab if (kelab.startswith("UR") or kelab.startswith("MY")) else f"Kelab/Persatuan {kelab} UiTM Cawangan Pahang",
        "kampus": random.choice(["Raub", "Jengka"]),
        "tarikh": tarikh, "tarikhMasa": random.choice(["8:00 pagi - 5:00 petang","8:30 malam - 11:00 malam","9:00 pagi - 1:00 tengah hari","8:00 malam - 10:30 malam"]),
        "tempat": random.choice(TEMPAT),
        "bilanganPeserta": str(peserta + random.randint(10, 40)),
        "tujuan": jenis,
        "sasaran": f"Pelajar UiTM Cawangan Pahang Kampus {random.choice(['Raub','Jengka'])}",
        "pengarahProgram": "", "penasihatProgram": "",
        "bajet": ", ".join(bajet),
        "nota": f"Program {hari} hari. {jenis}.",
        "hari": hari, "peserta": peserta, "yuran": yuran,
    }
    return form

def buat_prompt(form):
    kod = next((v for k, v in PI_MAP.items() if k.lower() in form["tujuan"].lower()), ["KPIB09"])
    saranan = (
        "\nCADANGAN AWAL (dijana automatik secara rule-based - SEMAK & BETULKAN jika tidak tepat):\n"
        f"PI: {', '.join(kod[:2])}\nSDG: (tiada)\n"
        "Arahan: Guna cadangan ini sebagai titik mula. Kekalkan jika tepat; hanya tukar jika anda yakin ada padanan lebih tepat."
    )
    return (
        "MAKLUMAT PROGRAM (daripada pelajar):\n" + json.dumps(form, ensure_ascii=False, indent=2) + saranan +
        "\nSENARAI PI HEP 2026 (pilih daripada senarai ini SAHAJA):\n" + PI_LIST +
        "\n\nSENARAI SDG:\n" + SDG_LIST + "\n\nHasilkan JSON kertas kerja penuh sekarang."
    )

KPIB_SET = {"KPIB01","KPIB02","KPIB03","KPIB04","KPIB05","KPIB07","KPIB08","KPIB09","KPIB10","KPIB11","KPIB13","KPIB14","KPIB15","KPIB16","KPIB17"}

def sah(o):
    if not isinstance(o, dict): return "bukan objek"
    hilang = [k for k in ["namaProgram","kelab","kerjasama","kampus","nomborPI","tujuan","latarBelakang","objektif","pelaksanaan","moto","anjuran","tarikh","tarikhMasa","tempat","peringkat","kumpulanSasaran","tetamu","jawatankuasa","aturcara","perbelanjaan","pendapatan","keperluanProgram","pemetaanPI","sdg","penutup","pengarahProgram","penasihatProgram"] if k not in o]
    if hilang: return f"medan tiada: {','.join(hilang)}"
    ajk = o.get("jawatankuasa")
    if not isinstance(ajk, list) or len(ajk) < 8: return f"AJK {len(ajk) if isinstance(ajk,list) else 'salah'} < 8"
    atur = o.get("aturcara")
    akt = sum(len(x.get("aktiviti", [])) for x in atur if isinstance(x, dict)) if isinstance(atur, list) else 0
    if akt < 8: return f"atur {akt} < 8"
    pi = str(o.get("nomborPI", "")).replace(" ", "").split(",")
    if not all(c in KPIB_SET for c in pi if c): return "PI lari"
    obj = o.get("objektif")
    if not isinstance(obj, list) or len(obj) < 3: return f"obj {len(obj) if isinstance(obj,list) else 0} < 3"
    if len(str(o.get("penutup", ""))) < 80: return "penutup pendek"
    if len(str(o.get("moto", "")).strip()) < 4: return "moto kosong"
    pb = o.get("perbelanjaan")
    if not isinstance(pb, list) or not any(isinstance(k.get("item"), list) and k["item"] for k in pb if isinstance(k, dict)): return "perbelanjaan kosong"
    return None

def jana(i):
    form = make_input(i)
    try:
        r = requests.post(API, json={
            "model": MODEL,
            "messages": [
                {"role": "system", "content": "Anda ACTiGen — penjana kertas kerja rasmi aktiviti pelajar UiTM Cawangan Pahang mengikut format DEM 2026 (TEMPLATE RASMI — KETAATI SEPENUHNYA)."},
                {"role": "user", "content": buat_prompt(form)},
            ],
            "temperature": 0.8, "top_p": 0.9, "max_tokens": 3072,
        }, timeout=600)
        raw = r.json()["choices"][0]["message"]["content"]
        o = json.loads(raw[raw.index("{"): raw.rindex("}") + 1])
        err = sah(o)
        if err: return ("tolak", i, err)
        return ("ok", i, {"messages": [
            {"role": "system", "content": "Anda adalah pembantu penulisan kertas kerja rasmi universiti untuk pelajar UiTM Cawangan Pahang (Kampus Raub/Jengka)."},
            {"role": "user", "content": buat_prompt(form)},
            {"role": "assistant", "content": json.dumps(o, ensure_ascii=False, indent=1)},
        ]})
    except Exception as e:
        return ("gagal", i, str(e)[:80])

if __name__ == "__main__":
    print("tunggu vLLM hidup...", flush=True)
    for _ in range(120):
        try:
            requests.get("http://localhost:8000/v1/models", timeout=5); break
        except Exception:
            time.sleep(10)
    print("vLLM hidup — mula jana...", flush=True)
    ok, n = 0, 0
    with open(OUT, "w", encoding="utf-8") as f, ThreadPoolExecutor(max_workers=12) as ex:
        futs = [ex.submit(jana, i) for i in range(TARGET)]
        for fu in as_completed(futs):
            status, i, hasil = fu.result()
            n += 1
            if status == "ok":
                ok += 1
                f.write(json.dumps(hasil, ensure_ascii=False) + "\n")
                f.flush()
                print(f"✓ {ok} (cuba {n}) — #{i}", flush=True)
            else:
                print(f"✗ #{i}: {hasil}", flush=True)
    print(f"SELESAI: {ok} sah daripada {n} cubaan -> {OUT}", flush=True)
    print("GEN_V4_SIAP", flush=True)
