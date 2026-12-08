# -*- coding: utf-8 -*-
"""
Ekstrak outline templat KRISA: senarai seksyen (tajuk + tahap) dan seksyen mana
boleh diisi oleh AI (ada perenggan arahan / jadual). Output: fail JSON.
Guna: python krisa_outline.py <template.docx> <out.json>
"""
import sys, re, json, unicodedata
from docx import Document
from docx.oxml.ns import qn

W_P, W_TBL, W_T = qn("w:p"), qn("w:tbl"), qn("w:t")

def el_text(el):
    return "".join(t.text or "" for t in el.findall(f".//{W_T}"))

def style_of(p_el):
    ppr = p_el.find(qn("w:pPr"))
    st = ppr.find(qn("w:pStyle")) if ppr is not None else None
    return st.get(qn("w:val")) if st is not None else ""

def level_of(style):
    m = re.match(r"(?:Style|Heading)(\d)", style or "")
    return int(m.group(1)) if m else None

INSTR = re.compile(
    r"^(sub\s+)?seksyen ini|^ruangan|^rujuk|^senaraikan|^nyatakan|^terangkan|^sertakan|^masukkan|^bina|^jika |^contoh|^\(jika |^penentuan nombor|^\(?sertakan",
    re.I)

doc = Document(sys.argv[1])
body = doc.element.body

sections = []
cur = None
for el in body.iterchildren():
    if el.tag == W_P:
        text = el_text(el).strip()
        lvl = level_of(style_of(el))
        if text and lvl:
            cur = {"tajuk": text, "level": lvl, "instr": 0, "jadual": 0}
            sections.append(cur)
        elif cur is not None and text and INSTR.match(text):
            cur["instr"] += 1
    elif el.tag == W_TBL and cur is not None:
        cur["jadual"] += 1

out = {"sections": [s for s in sections if s["instr"] > 0 or s["jadual"] > 0]}
with open(sys.argv[2], "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print(f"OK: {len(out['sections'])} seksyen ({sum(1 for s in out['sections'] if s['instr'])} ada arahan)")
