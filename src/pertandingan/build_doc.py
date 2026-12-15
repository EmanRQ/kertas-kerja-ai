# -*- coding: utf-8 -*-
"""
Bina DOCX Abstract & Extended Abstract (format pertandingan: A4, margin 2.5cm,
Times New Roman 12, tajuk 14 bold, single spacing, justified) daripada draf JSON.
Guna: python build_doc.py <draft.json> <out_dir>
"""
import sys, io, re, json
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
from docx import Document
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING

draft_path, out_dir = sys.argv[1], sys.argv[2]
draft = json.load(open(draft_path, encoding="utf-8"))

def base_doc():
    d = Document()
    for s in d.sections:
        s.top_margin = Cm(2.5); s.bottom_margin = Cm(2.5)
        s.left_margin = Cm(2.5); s.right_margin = Cm(2.5)
    st = d.styles["Normal"]
    st.font.name = "Times New Roman"; st.font.size = Pt(12)
    return d

def p(d, text, size=12, bold=False, align=WD_ALIGN_PARAGRAPH.JUSTIFY, after=6, spacing=None):
    par = d.add_paragraph(); par.alignment = align
    par.paragraph_format.space_after = Pt(after)
    if spacing: par.paragraph_format.line_spacing = spacing
    r = par.add_run(text); r.font.size = Pt(size); r.bold = bold
    return par

def safe(s):
    return re.sub(r"[^\w\s-]", "", str(s or "projek")).strip().replace(" ", "_")[:50] or "projek"

tajuk = str(draft.get("tajuk") or "PROJEK TANPA TAJUK").upper()
lang = str(draft.get("lang") or "Bahasa Melayu")
kw_label = "Keywords: " if "english" in lang.lower() else "Kata kunci: "

# ---------- barisan pengarang (gaya IGI: superskrip + afiliasi + emel berurusan) ----------
SUP = ["\u00b9", "\u00b2", "\u00b3", "\u2074", "\u2075", "\u2076", "\u2077", "\u2078"]
pasukan = draft.get("pasukan") or []
def author_block(d):
    if pasukan:
        # nombor afiliasi unik mengikut institusi
        affil_map, affil_lines = {}, []
        for m in pasukan:
            inst = (m.get("institusi") or "Institusi").strip()
            if inst not in affil_map:
                affil_map[inst] = len(affil_map) + 1
                affil_lines.append(f"{affil_map[inst]} {inst}")
        authors = ", ".join(f"{m.get('nama','').strip()}{SUP[i]}" for i, m in enumerate(pasukan))
        corr = pasukan[draft.get("corresponding") or 0] if draft.get("corresponding") is not None else pasukan[0]
        p(d, authors, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
        for al in affil_lines:
            p(d, al, align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
        email = (corr.get("emel") or "").strip()
        p(d, "*Corresponding author\u2019s email* : " + (email or "xxxxx@yyyy.zzzz"), align=WD_ALIGN_PARAGRAPH.CENTER, after=10)
    else:
        p(d, "Author Name\u00b9", align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
        p(d, "1 Universiti / Institusi", align=WD_ALIGN_PARAGRAPH.CENTER, after=2)
        p(d, "*Corresponding author\u2019s email* : xxxxx@yyyy.zzzz", align=WD_ALIGN_PARAGRAPH.CENTER, after=10)

# ---------- ABSTRACT ----------
d = base_doc()
p(d, tajuk, size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)
author_block(d)
p(d, str(draft.get("abstract") or ""), spacing=WD_LINE_SPACING.SINGLE)
kw = draft.get("keywords") or []
p(d, kw_label + "; ".join(str(k) for k in kw), spacing=WD_LINE_SPACING.SINGLE, after=0)
a_path = f"{out_dir}/Abstract_{safe(draft.get('tajuk'))}.docx"
d.save(a_path)

# ---------- EXTENDED ABSTRACT ----------
d = base_doc()
p(d, tajuk, size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
author_block(d)
p(d, "Extended Abstract", size=11, align=WD_ALIGN_PARAGRAPH.CENTER, after=12)
ext = draft.get("extended") or {}
for title, body in ext.items():
    p(d, str(title).upper(), bold=True, align=WD_ALIGN_PARAGRAPH.LEFT, after=4)
    for para in str(body or "").split("\n"):
        if para.strip():
            p(d, para.strip(), after=8)
e_path = f"{out_dir}/Extended_Abstract_{safe(draft.get('tajuk'))}.docx"
d.save(e_path)

print(f"OK|{a_path}|{e_path}")
