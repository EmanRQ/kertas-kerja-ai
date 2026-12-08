# -*- coding: utf-8 -*-
"""
Isi kandungan ke dalam TEMPLATE KERTAS KERJA DEM 2026.docx tanpa mengubah design.
Salin template -> ganti teks placeholder dalam struktur asal (font/logo/banner kekal).

Guna: python fill_template.py <template.docx> <output.docx> <data.json>
"""
import sys, io, json, copy, unicodedata, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Emu
from docx.text.paragraph import Paragraph as DocxParagraph

TEMPLATE = sys.argv[1]
OUT = sys.argv[2]
DATA = json.load(open(sys.argv[3], encoding="utf-8"))

doc = Document(TEMPLATE)
body = doc.element.body

# ---------------- util ----------------
W_P, W_R, W_T, W_TBL, W_TR, W_TC, W_PPR = qn('w:p'), qn('w:r'), qn('w:t'), qn('w:tbl'), qn('w:tr'), qn('w:tc'), qn('w:pPr')

def norm(s):
    s = unicodedata.normalize("NFKC", s or "")
    return " ".join(s.split())

def el_text(el):
    return "".join(t.text or "" for t in el.findall(f'.//{W_T}'))

def set_el_text(el, text):
    """Ganti semua teks dalam <w:p> dengan `text`, kekalkan format run pertama."""
    text = str(text if text is not None else "")
    first_run, first_t = None, None
    for r in el.findall(f'./{W_R}'):
        ts = r.findall(f'./{W_T}')
        if ts:
            first_run, first_t = r, ts[0]
            break
    if first_t is None:
        first_run = OxmlElement('w:r')
        first_t = OxmlElement('w:t')
        first_run.append(first_t)
        ppr = el.find(W_PPR)
        if ppr is not None:
            ppr.addnext(first_run)
        else:
            el.insert(0, first_run)
    first_t.text = text
    first_t.set(qn('xml:space'), 'preserve')
    for t in first_run.findall(f'./{W_T}'):
        if t is not first_t:
            first_run.remove(t)
    for r in el.findall(f'./{W_R}'):
        if r is not first_run and r.findall(f'./{W_T}'):
            el.remove(r)

def clone_after(el):
    new = copy.deepcopy(el)
    el.addnext(new)
    return new

def delete_el(el):
    parent = el.getparent()
    if parent is not None:
        parent.remove(el)

# kumpul semua <w:p> top-level & tables
paras = [c for c in body.iterchildren() if c.tag == W_P]
tables = [c for c in body.iterchildren() if c.tag == W_TBL]

def find_para(match, startswith=False):
    for p in paras:
        t = norm(el_text(p))
        if not t:
            continue
        if (startswith and t.startswith(match)) or (not startswith and t == match):
            return p
    return None

def find_all(match, startswith=False):
    return [p for p in paras if (startswith and norm(el_text(p)).startswith(match)) or (not startswith and norm(el_text(p)) == match)]

def textbox_replace(find, replace):
    n = 0
    for tb in body.iter(qn('w:txbxContent')):
        for p in tb.findall(f'./{W_P}'):
            t = norm(el_text(p))
            if t == norm(find):
                set_el_text(p, replace)
                n += 1
    return n

def textbox_delete(find):
    n = 0
    for tb in body.iter(qn('w:txbxContent')):
        for p in list(tb.findall(f'./{W_P}')):
            if norm(el_text(p)) == norm(find):
                delete_el(p)
                n += 1
    return n

def delete_para_and_heading_banner(banner_text):
    """Padam <w:p> yang mengandungi textbox banner (heading seksyen)."""
    for p in paras:
        if el_text(p).strip():
            continue
        for tb in p.findall(f'.//{qn("w:txbxContent")}'):
            txt = "".join(t.text or "" for t in tb.findall(f'.//{W_T}'))
            if norm(txt).startswith(norm(banner_text)):
                delete_el(p)
                return True
    return False

# ---------------- tabel util ----------------
def table_by_header(cells, start=0):
    for t in tables[start:]:
        tr0 = t.findall(f'./{W_TR}')[0]
        heads = [norm(el_text(tc)) for tc in tr0.findall(f'./{W_TC}')]
        if heads == [norm(c) for c in cells]:
            return t
    return None

def fill_table(t, rows_data, keep_last_rows=1):
    """Isi jadual: baris pertama = header (kekal), baris data diganti/clone, keep_last_rows baris terakhir dikekal (JUMLAH)."""
    trs = t.findall(f'./{W_TR}')
    data_rows = trs[1:len(trs)-keep_last_rows] if keep_last_rows else trs[1:]
    total_rows = trs[len(trs)-keep_last_rows:] if keep_last_rows else []
    if not data_rows:
        return
    proto = data_rows[0]
    # padam baris contoh tambahan
    for tr in data_rows[1:]:
        delete_el(tr)
    # isi baris pertama
    set_row(proto, rows_data[0])
    last = proto
    for rd in rows_data[1:]:
        last = clone_after(last)
        set_row(last, rd)
    return total_rows

def set_row(tr, values):
    tcs = tr.findall(f'./{W_TC}')
    for i, tc in enumerate(tcs):
        if i < len(values):
            set_cell(tc, values[i])

def set_cell(tc, text):
    lines = str(text if text is not None else "").split("\n")
    ps = tc.findall(f'./{W_P}')
    if not ps:
        return
    first = ps[0]
    set_el_text(first, lines[0])
    # padam perenggan lain dalam sel
    for p in ps[1:]:
        delete_el(p)
    # tambah baris tambahan (clone format perenggan pertama)
    last = first
    for line in lines[1:]:
        last = clone_after(last)
        set_el_text(last, line)

def money(v):
    try:
        n = float(v)
        return f"{n:,.2f}" if n == n else "-"
    except (TypeError, ValueError):
        return str(v) if v not in (None, "") else "-"

def num(v):
    try:
        f = float(v)
        return str(int(f)) if f == int(f) else str(f)
    except (TypeError, ValueError):
        return str(v) if v not in (None, "") else "-"

# ================= MULA ISI =================
d = DATA

# ---------- COVER ----------
p = find_para("Nombor PI:")
if p is not None and d.get("nomborPI"):
    set_el_text(p, f"Nombor PI: {d['nomborPI']}")

p = find_para("NAMA KELAB DAN PERSATUAN")
if p is not None and d.get("kelab"):
    set_el_text(p, str(d["kelab"]).upper())

p = find_para("NAMA PIHAK BEKERJASAMA")
if p is not None:
    ks = str(d.get("kerjasama") or "-").upper()
    set_el_text(p, ks)

# textbox cover
namaAtas = str(d.get("namaProgram") or "").upper()
textbox_replace("\u201cNAMA PROGRAM\u201d", f"\u201c{namaAtas}\u201d")
textbox_replace('"NAMA PROGRAM"', f"\u201c{namaAtas}\u201d")
textbox_replace("TARIKH PROGRAM", str(d.get("tarikh") or "-"))

# ---------- 1.0 TUJUAN ----------
p = find_para("(Terangkan secara ringkas tetapi jelas tujuan", startswith=True)
if p is not None:
    delete_el(p)
p = find_para("Contoh : Nama kelab/persatuan ingin mengadakan", startswith=True)
if p is not None and d.get("tujuan"):
    set_el_text(p, d["tujuan"])
    last = p
    for extra in d.get("tujuan_extra", []):
        last = clone_after(last)
        set_el_text(last, extra)

# ---------- 2.0 LATAR BELAKANG ----------
p = find_para("(Terangkan secara ringkas latar belakang aktiviti", startswith=True)
if p is not None:
    delete_el(p)
p = find_para("Contoh : Nama Program dianjurkan untuk memperkukuh fungsi", startswith=True)
if p is not None and d.get("latarBelakang"):
    set_el_text(p, d["latarBelakang"])

# ---------- 3.0 OBJEKTIF ----------
p = find_para("(Senaraikan dengan sedikit penjelasan ringkas", startswith=True)
if p is not None:
    delete_el(p)
obj_items = []
for m in ["Untuk mencapai PIXX (Penerangan)", "Untuk mencapai SDGXX (Penerangan)"]:
    q = find_para(m)
    if q is not None:
        delete_el(q)
p = find_para("Menanam sifat kepimpinan dalam diri ahli organisasi", startswith=True)
if p is not None and d.get("objektif"):
    set_el_text(p, d["objektif"][0])
    last = p
    for obj in d["objektif"][1:]:
        last = clone_after(last)
        set_el_text(last, obj)

# ---------- 4.0 MAKLUMAT PROGRAM ----------
p = find_para("Contoh : Majlis Perwakilan Pelajar UiTM Cawangan Pahang")
if p is not None:
    if d.get("anjuran"):
        set_el_text(p, d["anjuran"])
    else:
        delete_el(p)

p = find_para("(Contoh)")
if p is not None:
    delete_el(p)

p = find_para("Tarikh :", startswith=True)
if p is not None:
    set_el_text(p, f"Tarikh : {d.get('tarikh', '-')}")
p = find_para("Masa", startswith=True)
if p is not None:
    set_el_text(p, f"Masa\t: {d.get('tarikhMasa', '-')}")
p = find_para("Tempat :", startswith=True)
if p is not None:
    set_el_text(p, f"Tempat : {d.get('tempat', '-')}")

p = find_para("(Cadangan platform", startswith=True)
if p is not None:
    set_el_text(p, str(d.get("tempat", "-")))

p = find_para("(nyatakan dengan spesifik)")
if p is not None:
    delete_el(p)
p = find_para("Contoh : Peringkat Universiti/Fakulti", startswith=True)
if p is not None:
    if d.get("peringkat"):
        set_el_text(p, d["peringkat"])
    else:
        delete_el(p)
p = find_para("Cawangan Pahang / Terbuka kepada pelajar Fakulti", startswith=True)
if p is not None:
    delete_el(p)

p = find_para("(Nyatakan dengan spesifik dan lampirkan", startswith=True)
if p is not None:
    delete_el(p)
p = find_para("Siapa? Bilangan? (Termasuk Urusetia)")
if p is not None:
    if d.get("kumpulanSasaran"):
        set_el_text(p, d["kumpulanSasaran"])
    else:
        delete_el(p)

# tetamu
p = find_para("(Nama, jawatan, peranan tetamu", startswith=True)
if p is not None:
    delete_el(p)
tetamu = d.get("tetamu") or []
p_contoh = find_para("Contoh :")  # [083] sebelum blok tetamu
g_nama = find_para("Ameen Haitham Bin Fauzi")
g_jaw = find_para("Naib Yang Di-Pertua")
g_org = find_para("Majlis Perwakilan Pelajar")
g_org2 = find_para("UiTM Cawangan Pahang", startswith=False)
p_num = find_para("Numbering sekiranya lebih dari satu")
if tetamu:
    if p_contoh is not None:
        delete_el(p_contoh)
    if p_num is not None:
        delete_el(p_num)
    # ganti blok pertama dengan tetamu pertama
    if g_nama is not None:
        set_el_text(g_nama, str(tetamu[0].get("nama", "-")))
        if g_jaw is not None:
            set_el_text(g_jaw, str(tetamu[0].get("jawatan", "")))
            if not tetamu[0].get("jawatan"):
                delete_el(g_jaw)
        if g_org is not None:
            set_el_text(g_org, str(tetamu[0].get("peranan", "")))
            if not tetamu[0].get("peranan"):
                delete_el(g_org)
        if g_org2 is not None:
            delete_el(g_org2)
        last = g_org if (g_org is not None and tetamu[0].get("peranan")) else g_jaw if (g_jaw is not None and tetamu[0].get("jawatan")) else g_nama
        for t in tetamu[1:]:
            # clone blok: nama, jawatan, peranan
            n1 = clone_after(last); set_el_text(n1, str(t.get("nama", "-")))
            last = n1
            if t.get("jawatan"):
                n2 = clone_after(last); set_el_text(n2, str(t["jawatan"])); last = n2
            if t.get("peranan"):
                n3 = clone_after(last); set_el_text(n3, str(t["peranan"])); last = n3
elif g_nama is not None:
    # tiada tetamu: buang contoh
    for x in [p_contoh, g_nama, g_jaw, g_org, g_org2, p_num]:
        if x is not None:
            delete_el(x)

# ---------- 5.0 KAEDAH PELAKSANAAN ----------
p = find_para("(Terangkan bagaimana aktiviti tersebut dilaksanakan", startswith=True)
if p is not None:
    delete_el(p)
p = find_para("Contoh : Program ini akan dilaksanakan dalam bentuk forum", startswith=True)
if p is not None:
    if d.get("pelaksanaan"):
        set_el_text(p, d["pelaksanaan"])
    else:
        delete_el(p)

# ---------- 6.0 BIODATA PENCERAMAH ----------
p = find_para("(Sertakan CV/resume penceramah serta borang arahan semakan penceramah)")
ada_penceramah = any("ceramah" in str(t.get("peranan", "")).lower() or "penceramah" in str(t.get("peranan", "")).lower() for t in tetamu)
if p is not None:
    if ada_penceramah:
        pc = [t for t in tetamu if "ceramah" in str(t.get("peranan", "")).lower() or "penceramah" in str(t.get("peranan", "")).lower()]
        lines = [f"{t.get('nama','')}: {t.get('peranan','')}" for t in pc]
        set_el_text(p, "\n".join(lines) + "\n(CV/resume penceramah dilampirkan)")
    else:
        delete_el(p)
        delete_para_and_heading_banner("6.0BIODATA PENCERAMAH")
        textbox_delete("6.0BIODATA PENCERAMAH (SEKIRANYA BERKAITAN)")

# ---------- 7.0 PEMETAAN PI ----------
for m in ["(rujuk senarai PI dalam drive template", "Contoh :"]:
    q = find_para(m, startswith=True)
    if q is not None:
        delete_el(q)
pi_table = table_by_header(["NO. PI", "PENERANGAN PI"])
pemetaan = d.get("pemetaanPI") or []
if pi_table is not None:
    if pemetaan:
        fill_table(pi_table, [[x.get("no", ""), x.get("penerangan", "")] for x in pemetaan], keep_last_rows=0)
    else:
        delete_el(pi_table)

# ---------- 8.0 SDG ----------
for m in ["(rujuk senarai SDG dalam drive template", "Contoh :"]:
    q = find_para(m, startswith=True)
    if q is not None:
        delete_el(q)
sdg_table = table_by_header(["NO. SDG", "PENERANGAN SDG"])
sdgs = d.get("sdg") or []
if sdg_table is not None:
    if sdgs:
        fill_table(sdg_table, [[f"SDG {x.get('no','')}: {x.get('nama','')}", x.get("penerangan", "")] for x in sdgs], keep_last_rows=0)
    else:
        delete_el(sdg_table)

# ---------- LAMPIRAN I : JAWATANKUASA ----------
p = find_para("(jenis jawatankuasa adalah bergantung", startswith=True)
if p is not None:
    delete_el(p)

label_map = {}
labels = ["PENASIHAT PROGRAM", "PENGARAH PROGRAM", "TIMBALAN PENGARAH PROGRAM", "SETIAUSAHA",
          "BENDAHARI", "BIRO PROGRAM", "BIRO PROTOKOL DAN KORPORAT", "BIRO MULTIMEDIA DAN PUBLISITI",
          "BIRO TUGAS-TUGAS KHAS"]
for lab in labels:
    lp = find_para(lab)
    if lp is not None:
        # slot nama = <w:p> seterusnya selepas label
        nxt = lp.getnext()
        while nxt is not None and nxt.tag != W_P:
            nxt = nxt.getnext()
        label_map[lab] = (lp, nxt)

jk = d.get("jawatankuasa") or []
def jk_find(*keywords):
    for e in jk:
        j = norm(str(e.get("jawatan", ""))).upper().replace(" ", "")
        if all(k.replace(" ", "") in j for k in keywords):
            return e
    return None

def jk_name(e, default="xxxxx"):
    if e is None or not norm(str(e.get("nama", ""))):
        return default
    return str(e["nama"])

pairs = [
    ("PENASIHAT PROGRAM", jk_find("PENASIHAT", "PROGRAM"), jk_name(jk_find("PENASIHAT", "PROGRAM"), str(d.get("penasihatProgram") or "xxxxx"))),
    ("PENGARAH PROGRAM", None, str(d.get("pengarahProgram") or "xxxxx")),
    ("TIMBALAN PENGARAH PROGRAM", None, jk_name(jk_find("TIMBALAN"))),
    ("SETIAUSAHA", None, jk_name(jk_find("SETIAUSAHA"))),
    ("BENDAHARI", None, jk_name(jk_find("BENDAHARI"))),
    ("BIRO PROGRAM", None, jk_name(jk_find("BIRO", "PROGRAM"))),
    ("BIRO PROTOKOL DAN KORPORAT", None, jk_name(jk_find("PROTOKOL"))),
    ("BIRO MULTIMEDIA DAN PUBLISITI", None, jk_name(jk_find("MULTIMEDIA"))),
    ("BIRO TUGAS-TUGAS KHAS", None, jk_name(jk_find("TUGAS-TUGAS", "KHAS"), jk_name(jk_find("TUGAS", "KHAS")))),
]
last_pair_el = None
used = set()
for lab, _e, name in pairs:
    if lab in label_map:
        lp, np_ = label_map[lab]
        set_el_text(np_, name)
        last_pair_el = np_
        # tanda digunakan
        for e in jk:
            j = norm(str(e.get("jawatan", ""))).upper().replace(" ", "")
            if norm(lab).replace(" ", "") in j:
                used.add(id(e))
# contoh nama penasihat
p = find_para("Contoh: Abu Bin Ali")
if p is not None:
    set_el_text(p, pairs[0][2])
# biro tambahan daripada AI (contoh: BIRO MAKANAN DAN KEBERSIHAN)
extra_pairs = []
for e in jk:
    if id(e) in used:
        continue
    j = norm(str(e.get("jawatan", ""))).upper()
    if not j or norm(e.get("nama", "")) in ("", "xxxxx"):
        continue
    skip = any(k in j.replace(" ", "") for k in ["PENASIHATPROGRAM", "PENGARAH", "TIMBALAN", "SETIAUSAHA", "BENDAHARI", "BIROPROGRAM", "PROTOKOL", "MULTIMEDIA", "TUGAS-TUGASKHAS", "PENAUNG"])
    if skip and "MAKANAN" not in j:
        continue
    extra_pairs.append((j, str(e.get("nama", ""))))
if extra_pairs and last_pair_el is not None:
    p_num2 = find_para("Numbering jika lebih dari satu nama")
    anchor = p_num2 if p_num2 is not None else last_pair_el
    for j, n in extra_pairs:
        lp_new = clone_after(anchor); set_el_text(lp_new, j)
        np_new = clone_after(lp_new); set_el_text(np_new, n)
        anchor = np_new
p_num2 = find_para("Numbering jika lebih dari satu nama")
if p_num2 is not None:
    delete_el(p_num2)

# ---------- LAMPIRAN II : ATURCARA ----------
p = find_para("(nyatakan aturcara program", startswith=True)
if p is not None:
    delete_el(p)
p = find_para("Contoh :", startswith=False)
# contoh "Contoh :" sebelum aturcara - padam yang bertentangan dengan heading hari
for q in find_all("Contoh :"):
    delete_el(q)

aturcara = d.get("aturcara") or []
day_heads = []
day_tables = []
for t in tables:
    trs = t.findall(f'./{W_TR}')
    if trs and norm(el_text(trs[0])).replace(" ", "").upper() == "MASAAKTIVITI":
        day_tables.append(t)
# heading hari = <w:p> sebelum setiap jadual aturcara
for t in day_tables:
    prev = t.getprevious()
    while prev is not None and prev.tag != W_P:
        prev = prev.getprevious()
    day_heads.append(prev)

if day_tables:
    proto_head = day_heads[0]
    proto_table = day_tables[0]
    # buang contoh hari kedua dahulu
    for head, t in zip(day_heads[1:], day_tables[1:]):
        delete_el(head)
        delete_el(t)
    day_tables = day_tables[:1]
    day_heads = day_heads[:1]
    # isikan hari-hari
    last_el = None
    for i, day in enumerate(aturcara):
        head = proto_head
        table = proto_table
        if i > 0:
            new_head = copy.deepcopy(proto_head)
            set_el_text(new_head, str(day.get("tarikh", f"HARI {i+1}")))
            last_el.addnext(new_head)
            new_table = copy.deepcopy(proto_table)
            new_head.addnext(new_table)
            head, table = new_head, new_table
        else:
            set_el_text(head, str(day.get("tarikh", "")))
        last_el = table
        # isi baris
        trs = table.findall(f'./{W_TR}')
        data_rows = trs[1:]
        proto_row = data_rows[0]
        for tr in data_rows[1:]:
            delete_el(tr)
        akt = day.get("aktiviti") or []
        if akt:
            set_row(proto_row, [akt[0].get("masa", ""), akt[0].get("aktiviti", "")])
            last_row = proto_row
            for a in akt[1:]:
                last_row = clone_after(last_row)
                set_row(last_row, [a.get("masa", ""), a.get("aktiviti", "")])
        else:
            set_row(proto_row, ["-", "-"])

# ---------- LAMPIRAN III : PERBELANJAAN ----------
p = find_para("Contoh :", startswith=False)
BELANJA_HEADS = ["BIL. PERKARA RM (1 unit) Kuantiti JUMLAH (RM)"]
def belanja_table_find():
    for t in tables:
        trs = t.findall(f'./{W_TR}')
        if not trs:
            continue
        h = [norm(el_text(tc)) for tc in trs[0].findall(f'./{W_TC}')]
        if h == ["BIL.", "PERKARA", "RM (1 unit)", "Kuantiti", "JUMLAH (RM)"]:
            yield t

all_belanja = list(belanja_table_find())
# label kategori = <w:p> (berisi teks) sebelum jadual
kategori = ["MAKANAN", "CENDERAHATI", "CETAKAN", "LAIN-LAIN PERKARA"]
kategori_labels = []
for t in all_belanja:
    prev = t.getprevious()
    while prev is not None and (prev.tag != W_P or not el_text(prev).strip()):
        prev = prev.getprevious()
    kategori_labels.append(prev)

perb = d.get("perbelanjaan") or []
def get_items(kw):
    for k in perb:
        kname = norm(str(k.get("kategori", ""))).upper()
        if kw in kname:
            items = [it for it in (k.get("item") or []) if norm(str(it.get("perkara", ""))) not in ("", "-", "x", "xxx")]
            return items
    return []

cats_data = [
    ("MAKANAN", get_items("MAKAN")),
    ("CENDERAHATI", get_items("CENDERAHATI")),
    ("CETAKAN", get_items("CETAK")),
    ("LAIN-LAIN PERKARA", get_items("LAIN")),
]
# kategori lain-lain: gabung semua kategori yang tak dikenal pasti
known_kw = ["MAKAN", "CENDERAHATI", "CETAK"]
others = []
for k in perb:
    kname = norm(str(k.get("kategori", ""))).upper()
    if not any(kw in kname for kw in known_kw):
        for it in (k.get("item") or []):
            if norm(str(it.get("perkara", ""))) not in ("", "-", "x", "xxx"):
                others.append(it)
# jika tiada "LAIN" dalam AI tapi ada others, gabung
cats_data[3] = ("LAIN-LAIN PERKARA", cats_data[3][1] + others)

used_names = set()
for i, (label, items) in enumerate(cats_data):
    if i >= len(all_belanja):
        break
    lp, t = kategori_labels[i], all_belanja[i]
    if items:
        used_names.add(label)
        if lp is not None:
            set_el_text(lp, label)
        fill_table(t, [[num(j+1), it.get("perkara", "-"), money(it.get("rmUnit")), num(it.get("kuantiti")), money((float(it.get("rmUnit") or 0) * (float(it.get("kuantiti") or 0))))] for j, it in enumerate(items)] + [["", "JUMLAH", "", "", money(sum((float(it.get("rmUnit") or 0) * (float(it.get("kuantiti") or 0))) for it in items))]], keep_last_rows=0)
    else:
        # buang kategori tidak digunakan ("Buang jika tak perlu")
        if lp is not None:
            delete_el(lp)
        delete_el(t)

# ---- JUMLAH KESELURUHAN ----
p = find_para("JUMLAH KESELURUHAN :")
kt_table = None
for t in tables:
    trs = t.findall(f'./{W_TR}')
    if not trs:
        continue
    h = [norm(el_text(tc)) for tc in trs[0].findall(f'./{W_TC}')]
    if h == ["BIL.", "PERKARA", "JUMLAH (RM)"]:
        kt_table = t
if kt_table is not None and perb:
    # ringkasan: kategori -> jumlah
    summary = []
    seen_kw = []
    for k, label, items in zip([c[1] for c in cats_data], [c[0] for c in cats_data], [c[1] for c in cats_data]):
        pass
    summary_rows = []
    for k in perb:
        kname = norm(str(k.get("kategori", ""))).upper()
        items = [it for it in (k.get("item") or []) if norm(str(it.get("perkara", ""))) not in ("", "-", "x", "xxx")]
        if not items:
            continue
        total = sum(float(it.get("rmUnit") or 0) * (float(it.get("kuantiti") or 0) if True else 0) for it in items)
        # normalisasi kuantiti
        def qty(v):
            try:
                return float(v)
            except (TypeError, ValueError):
                return 0.0
        total = sum(float(it.get("rmUnit") or 0) * qty(it.get("kuantiti")) for it in items)
        display = "MAKANAN" if "MAKAN" in kname else ("CENDERAHATI" if "CENDERAHATI" in kname else ("CETAKAN" if "CETAK" in kname else "LAIN-LAIN"))
        merged = False
        for s in summary_rows:
            if s[0] == display:
                s[2] = money(float(s[2].replace(",", "")) + total)
                merged = True
        if not merged:
            summary_rows.append([display, money(total)])
    rows = []
    for i, s in enumerate(summary_rows):
        rows.append([num(i+1), s[0], s[1]])
    while len(rows) < 4:
        rows.append([num(len(rows)+1), "-", "-"])
    grand = sum(float(s[1].replace(",", "")) for s in summary_rows)
    # isi: kekalkan 4 baris contoh (JUMLAH datang daripada baris terakhir template)
    trs = kt_table.findall(f'./{W_TR}')
    data_rows = trs[1:len(trs)-1]
    total_row = trs[-1]
    proto = data_rows[0]
    for tr in data_rows[1:]:
        delete_el(tr)
    set_row(proto, rows[0])
    last_row = proto
    for rd in rows[1:]:
        last_row = clone_after(last_row)
        set_row(last_row, rd)
    # baris terakhir = JUMLAH KESELURUHAN
    set_row(total_row, ["", "JUMLAH KESELURUHAN", money(grand)])

# ---- ANGGARAN PENDAPATAN ----
pend_heading = find_para("ANGGARAN PENDAPATAN", startswith=True)
pend_table = None
for t in tables:
    trs = t.findall(f'./{W_TR}')
    if not trs:
        continue
    h = [norm(el_text(tc)) for tc in trs[0].findall(f'./{W_TC}')]
    if h == ["BIL.", "PERKARA", "RM", "KUANTITI", "JUMLAH (RM)"]:
        pend_table = t
pend = [x for x in (d.get("pendapatan") or []) if norm(str(x.get("perkara", ""))) not in ("", "-", "xxx") and norm(str(x.get("perkara", ""))).upper() != "JUMLAH"]
if pend_heading is not None and pend_table is not None:
    if pend:
        trs = pend_table.findall(f'./{W_TR}')
        data_rows = trs[1:len(trs)-1]
        total_row = trs[-1]
        proto = data_rows[0]
        for tr in data_rows[1:]:
            delete_el(tr)
        rows = [[num(i+1), x.get("perkara"), money(x.get("rm")), num(x.get("kuantiti")) if norm(str(x.get("kuantiti"))) != "-" else "-", money(x.get("jumlah") if x.get("jumlah") not in (None, "", "-") else (float(x.get("rm") or 0) * (float(x.get("kuantiti")) if str(x.get("kuantiti")).replace(".", "").isdigit() else 1)))] for i, x in enumerate(pend)]
        set_row(proto, rows[0])
        last_row = proto
        for rd in rows[1:]:
            last_row = clone_after(last_row)
            set_row(last_row, rd)
        grand = sum(float(str(r[4]).replace(",", "")) for r in rows)
        set_row(total_row, ["", "JUMLAH", "", "", money(grand)])
    else:
        delete_el(pend_heading)
        delete_el(pend_table)

# ---- KEPERLUAN PROGRAM ----
kep_heading = find_para("KEPERLUAN PROGRAM", startswith=True)
kep_table = None
for t in tables:
    trs = t.findall(f'./{W_TR}')
    if not trs:
        continue
    h = [norm(el_text(tc)) for tc in trs[0].findall(f'./{W_TC}')]
    if h == ["BIL.", "PERKARA", "KUANTITI", "BAHAGIAN", "TARIKH"]:
        kep_table = t
kep = [x for x in (d.get("keperluanProgram") or []) if norm(str(x.get("perkara", ""))) not in ("", "-", "xxx")]
if kep_heading is not None and kep_table is not None:
    if kep:
        fill_table(kep_table, [[num(i+1), x.get("perkara", "-"), x.get("kuantiti", "-"), x.get("bahagian", "-"), x.get("tarikh", "-")] for i, x in enumerate(kep)], keep_last_rows=0)
    else:
        delete_el(kep_heading)
        delete_el(kep_table)

# ---------- 9.0 PENUTUP ----------
p = find_para("(nyatakan penutup secara ringkas", startswith=True)
if p is not None:
    delete_el(p)
for q in find_all("Contoh :"):
    delete_el(q)
p = find_para("Nama Kelab dan Persatuan berharap dengan berlangsungnya", startswith=True)
if p is not None:
    if d.get("penutup"):
        set_el_text(p, d["penutup"])

# ---------- SEKATAN TANDATANGAN ----------
p = find_para("NAMA PENUH", startswith=True)
if p is not None:
    set_el_text(p, f"{str(d.get('pengarahProgram') or 'NAMA PENUH').upper()}\t\t\t\t{str(d.get('penasihatProgram') or 'NAMA PENASIHAT').upper()}")
p = find_para("Kampus Raub/Jengka", startswith=True)
if p is not None:
    kampus = str(d.get("kampus") or "Raub")
    set_el_text(p, f"Kampus {kampus}\t\t\t\t\tKampus {kampus}")

# ---------- FOOTER ----------
for section in doc.sections:
    ft = section.footer
    for t in ft.tables:
        for row in t.rows:
            for cell in row.cells:
                for pp in cell._tc.findall(f'./{W_P}'):
                    txt = norm(el_text(pp))
                    if txt == norm("Moto Kelab dan Persatuan") and d.get("moto"):
                        set_el_text(pp, str(d["moto"]))
                    elif "NAMA PROGRAM" in txt:
                        set_el_text(pp, f"\u201c{namaAtas}\u201d")

# textbox footer fallback (jika ada)
for tb in body.iter(qn('w:txbxContent')):
    for pp in tb.findall(f'./{W_P}'):
        txt = norm(el_text(pp))
        if "NAMA PROGRAM" in txt and "KERTAS" not in txt.upper():
            set_el_text(pp, f"\u201c{namaAtas}\u201d")

# ---------- LOGO KE DALAM TEXTBOX ----------
def textbox_extents(p_el):
    """Cari saiz textbox (EMU) daripada ancestor wp:extent."""
    for anc in p_el.iterancestors():
        ext = anc.find(qn('wp:extent'))
        if ext is not None:
            try:
                return int(ext.get('cx')), int(ext.get('cy'))
            except (TypeError, ValueError):
                pass
    return None, None

def image_dims(path):
    """Baca dimensi imej tanpa Pillow (python-docx image parser)."""
    from docx.image.image import Image as DocxImage
    img = DocxImage.from_file(path)
    return img.px_width, img.px_height

def insert_logo(key, img_path):
    if not img_path or not os.path.exists(str(img_path)):
        return 0
    n = 0
    for tb in body.iter(qn('w:txbxContent')):
        for p in list(tb.findall(f'./{W_P}')):
            if norm(el_text(p)) != norm(key):
                continue
            cx, cy = textbox_extents(p)
            try:
                px_w, px_h = image_dims(str(img_path))
                aspect = (px_h / px_w) if px_w else 1.0
            except Exception:
                aspect = 1.0
            if cx:
                w = int(cx * 0.9)
                h = int(w * aspect)
                if cy and h > cy * 0.9:
                    h = int(cy * 0.9)
                    w = int(h / aspect)
            else:
                w = Emu(914400)  # 1 inci
                h = int(w * aspect)
            # kosongkan semua run teks placeholder
            for r in p.findall(f'./{W_R}'):
                p.remove(r)
            para = DocxParagraph(p, doc)
            run = para.add_run()
            run.add_picture(str(img_path), width=Emu(w), height=Emu(h))
            n += 1
    return n

insert_logo("LOGO KELAB DAN PERSATUAN", d.get("logoKelab"))
insert_logo("LOGO SDG", d.get("logoSDG"))
insert_logo("LOGO", d.get("logoKerjasama"))  # textbox "LOGO / PIHAK KERJASAMA"

doc.save(OUT)
print(f"OK: {OUT}")