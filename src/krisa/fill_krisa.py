# -*- coding: utf-8 -*-
"""
Enjin generik KRISA: isi kandungan AI ke dalam templat dokumen JDN (D01-D18)
tanpa mengubah design. Dikenal pasti seksyen melalui gaya Style1-4 / Heading1-6,
ganti perenggan arahan ("Seksyen ini adalah ruangan...") dengan kandungan AI,
dan isi jadual jika AI beri baris.

Guna: python fill_krisa.py <template.docx> <output.docx> <content.json>
Content: {"cover": {...}, "sections": [{"tajuk","kandungan","jadual":{"tajuk","header","baris"}}]}
"""
import sys, io, re, json, copy, unicodedata, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

W_P, W_R, W_T, W_TBL, W_TR, W_TC, W_PPR = (
    qn("w:p"), qn("w:r"), qn("w:t"), qn("w:tbl"), qn("w:tr"), qn("w:tc"), qn("w:pPr"))

INSTR = re.compile(
    r"^(sub\s+)?seksyen ini|^ruangan|^rujuk|^senaraikan|^nyatakan|^terangkan|^sertakan|^masukkan|^bina|^jika |^contoh|^penentuan nombor|^\(?sertakan|^berikut|^-\s",
    re.I)

def el_text(el):
    return "".join(t.text or "" for t in el.findall(f".//{W_T}"))

def norm(s):
    s = unicodedata.normalize("NFKC", s or "")
    return re.sub(r"[^A-Z0-9]", "", " ".join(s.split()).upper())

def key(s):
    """kunci padanan tahan lasak: buang [kurungan], 'Tahap n', penomboran & semua bukan huruf"""
    s = unicodedata.normalize("NFKC", s or "")
    s = re.sub(r"\[[^\]]*\]|\([^)]*\)", " ", s)
    s = re.sub(r"\btahap\s*\d+\b", " ", s, flags=re.I)
    s = re.sub(r"\d+", " ", s)
    return re.sub(r"[^A-Z]", "", s.upper())

def style_of(p_el):
    ppr = p_el.find(W_PPR)
    st = ppr.find(qn("w:pStyle")) if ppr is not None else None
    return st.get(qn("w:val")) if st is not None else ""

def level_of(style):
    m = re.match(r"(?:Style|Heading)(\d)", style or "")
    return int(m.group(1)) if m else None

def set_el_text(el, text):
    text = str(text if text is not None else "")
    first_run = first_t = None
    for r in el.findall(f"./{W_R}"):
        ts = r.findall(f"./{W_T}")
        if ts:
            first_run, first_t = r, ts[0]
            break
    if first_t is None:
        first_run = OxmlElement("w:r"); first_t = OxmlElement("w:t")
        first_run.append(first_t)
        ppr = el.find(W_PPR)
        if ppr is not None: ppr.addnext(first_run)
        else: el.insert(0, first_run)
    first_t.text = text
    first_t.set(qn("xml:space"), "preserve")
    for t in first_run.findall(f"./{W_T}"):
        if t is not first_t: first_run.remove(t)
    for r in el.findall(f"./{W_R}"):
        if r is not first_run and r.findall(f"./{W_T}"):
            el.remove(r)

def clone_after(el):
    new = copy.deepcopy(el)
    el.addnext(new)
    return new

def delete_el(el):
    p = el.getparent()
    if p is not None: p.remove(el)

def is_table_title(el, next_el):
    t = el_text(el).strip()
    return bool(t) and t.isupper() and len(t) < 60 and next_el is not None and next_el.tag == W_TBL

# ---------------- muat ----------------
template, output, content_path = sys.argv[1], sys.argv[2], sys.argv[3]
data = json.load(open(content_path, encoding="utf-8"))
doc = Document(template)
body = doc.element.body
children = list(body.iterchildren())

# ---------------- struktur seksyen ----------------
heads = []  # {idx, el, level, title}
for i, el in enumerate(children):
    if el.tag == W_P:
        t = el_text(el).strip()
        lvl = level_of(style_of(el))
        if t and lvl:
            heads.append({"idx": i, "el": el, "level": lvl, "title": t})

def section_span(h):
    """elemen dalam seksyen: dari selepas heading hingga heading lain level <="""
    out = []
    for j in range(h["idx"] + 1, len(children)):
        el = children[j]
        if el.tag == W_P:
            t = el_text(el).strip()
            lvl = level_of(style_of(el))
            if t and lvl and lvl <= h["level"]:
                break
        out.append(el)
    return out

# ---------------- padanan kandungan AI ----------------
content = {}
for s in data.get("sections", []):
    content[key(s.get("tajuk", ""))] = s

cover = data.get("cover", {})

def money(v):
    try:
        f = float(v)
        return f"{f:,.2f}" if f == f else "-"
    except (TypeError, ValueError):
        return str(v) if v not in (None, "") else "-"

def set_cell(tc, text):
    """tulis teks ke dalam sel jadual (kandungan berada dalam <w:p>)"""
    ps = tc.findall(f"./{W_P}")
    if not ps: return
    lines = str(text if text is not None else "").split("\n")
    set_el_text(ps[0], lines[0])
    for p in ps[1:]:
        delete_el(p)
    last = ps[0]
    for line in lines[1:]:
        last = clone_after(last)
        set_el_text(last, line)

def fill_table(tbl, header, rows):
    trs = tbl.findall(f"./{W_TR}")
    if not trs or not rows: return
    hcells = trs[0].findall(f"./{W_TC}")
    for i, tc in enumerate(hcells):
        if i < len(header):
            set_cell(tc, header[i])
    data_trs = trs[1:]
    proto = data_trs[0] if data_trs else None
    for tr in data_trs[1:]:
        delete_el(tr)
    if proto is None: return
    last = proto
    set_row(proto, rows[0])
    for row in rows[1:]:
        last = clone_after(last)
        set_row(last, row)

def set_row(tr, values):
    tcs = tr.findall(f"./{W_TC}")
    for i, tc in enumerate(tcs):
        if i < len(values):
            set_cell(tc, values[i])

# ---------------- cover ----------------
cover_map = {
    "NAMASISTEM": str(cover.get("namaSistem") or ""),
    "NAMAAGENSI": str(cover.get("agensi") or ""),
    "NAMAAGENSIINDUK": str(cover.get("agensiInduk") or "-"),
    "TARIKHDOKUMEN": str(cover.get("tarikhDokumen") or "-"),
    "VERSIDOKUMEN": str(cover.get("versi") or "1.0"),
}
for el in children:
    if el.tag != W_P: continue
    t = el_text(el).strip()
    k = norm(t)
    if k in cover_map and cover_map[k]:
        set_el_text(el, cover_map[k])
        continue
    if t.startswith("(Sertakan nama modul"):
        modul = str(cover.get("modul") or "")
        if modul: set_el_text(el, f"Modul: {modul}")
        else: delete_el(el)

# ---------------- isi seksyen ----------------
filled = 0
DEBUG = os.environ.get("KRISA_DEBUG") == "1"
for h in heads:
    c = content.get(key(h["title"]))
    if not c: continue
    span = section_span(h)
    if DEBUG: print(f"[DBG] seksyen: {h['title'][:40]} | span:{len(span)} | jadual dalam span:{sum(1 for el in span if el.tag == W_TBL)}")
    # kandungan perenggan
    paras = [x for x in str(c.get("kandungan") or "").split("\n") if x.strip()]
    # jadual (jika ada)
    jd = c.get("jadual") or {}
    if isinstance(jd, dict) and jd.get("baris"):
        if DEBUG: print(f"[DBG]   jadual AI: header={jd.get('header')} baris={len(jd.get('baris') or [])}")
        for el in span:
            if el.tag == W_TBL:
                if DEBUG: print(f"[DBG]   -> isi jadual (baris asal: {len(el.findall(f'./{W_TR}'))})")
                fill_table(el, jd.get("header") or [], jd.get("baris") or [])
                break
        # ganti tajuk jadual "Contoh ..." dalam span
        for el in span:
            if el.tag == W_P and style_of(el).lower() == "caption" and jd.get("tajuk"):
                t = el_text(el)
                if "contoh" in t.lower():
                    set_el_text(el, str(jd["tajuk"]))
                    break
    if not paras: continue
    # kumpul perenggan arahan dalam span (buang & guna yang pertama sebagai format)
    proto_el = None
    to_delete = []
    for k, el in enumerate(span):
        if el.tag != W_P: continue
        t = el_text(el).strip()
        if not t: continue
        nxt = span[k + 1] if k + 1 < len(span) else None
        if is_table_title(el, nxt):  # label jadual - kekalkan
            continue
        if INSTR.match(t) or t.startswith(("\"", "\u201c")):
            to_delete.append(el)
            if proto_el is None: proto_el = el
    if not to_delete: continue
    # isi: ganti perenggan arahan pertama dengan kandungan, buang selebihnya
    set_el_text(proto_el, paras[0])
    last = proto_el
    for extra in paras[1:]:
        last = clone_after(last)
        set_el_text(last, extra)
    for el in to_delete:
        if el is not proto_el:
            delete_el(el)
    filled += 1

doc.save(output)
print(f"OK: {filled} seksyen diisi -> {output}")
