// Membina fail .docx mengikut format TEMPLATE KERTAS KERJA DEM 2026.
// Struktur: Cover -> 1.0 Pengenalan -> 2.0 Objektif -> 3.0 Maklumat Program
//           -> 4.0 Pemetaan PI -> 5.0 SDG -> 6.0 Penutup -> Lampiran I/II/III -> Sekatan tandatangan.

const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, AlignmentType, BorderStyle, PageBreak, Header, Footer,
  PageNumber, NumberFormat,
} = require("docx");

const FONT = "Times New Roman";
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const TABLE_BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER, insideHorizontal: BORDER, insideVertical: BORDER };

// ---------- helper ----------
function p(text, { bold = false, size = 24, align = AlignmentType.JUSTIFIED, spacing = { after: 200, line: 360 }, breakBefore = false } = {}) {
  return new Paragraph({
    alignment: align,
    spacing,
    pageBreakBefore: breakBefore,
    children: [new TextRun({ text, bold, size, font: FONT })],
  });
}

function heading(text) {
  return p(text, { bold: true, align: AlignmentType.LEFT, spacing: { before: 240, after: 200, line: 360 } });
}

function subHeading(text, indent = 0) {
  return p(text, { bold: true, align: AlignmentType.LEFT, spacing: { before: 160, after: 120, line: 360 }, });
}

function cell(text, { bold = false, width, align = AlignmentType.LEFT } = {}) {
  return new TableCell({
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    children: [new Paragraph({ alignment: align, children: [new TextRun({ text: String(text ?? ""), bold, size: 22, font: FONT })] })],
  });
}

function money(n) {
  if (n === "-" || n === "" || n === null || n === undefined) return "-";
  const num = Number(n);
  if (Number.isNaN(num)) return String(n);
  return num.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Jadual 5 kolum standard: BIL | PERKARA | RM (1 unit) | KUANTITI | JUMLAH (RM)
function belanjaTable(items) {
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        cell("BIL.", { bold: true, align: AlignmentType.CENTER }),
        cell("PERKARA", { bold: true, align: AlignmentType.CENTER }),
        cell("RM (1 unit)", { bold: true, align: AlignmentType.CENTER }),
        cell("KUANTITI", { bold: true, align: AlignmentType.CENTER }),
        cell("JUMLAH (RM)", { bold: true, align: AlignmentType.CENTER }),
      ],
    }),
  ];
  let total = 0;
  items.forEach((it, i) => {
    const unit = Number(it.rmUnit) || 0;
    const qty = Number(it.kuantiti) || 0;
    const sum = unit * qty;
    total += sum;
    rows.push(new TableRow({
      children: [
        cell(`${i + 1}.`, { align: AlignmentType.CENTER }),
        cell(it.perkara || "-"),
        cell(money(it.rmUnit), { align: AlignmentType.CENTER }),
        cell(String(it.kuantiti ?? "-"), { align: AlignmentType.CENTER }),
        cell(money(sum), { align: AlignmentType.CENTER }),
      ],
    }));
  });
  rows.push(new TableRow({
    children: [
      cell("", {}),
      cell("JUMLAH", { bold: true }),
      cell("", {}),
      cell("", {}),
      cell(money(total), { bold: true, align: AlignmentType.CENTER }),
    ],
  }));
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows });
}

function pemetaanPiTable(items) {
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [cell("NO. PI", { bold: true, align: AlignmentType.CENTER }), cell("PENERANGAN PI", { bold: true, align: AlignmentType.CENTER })],
    }),
    ...items.map(it => new TableRow({
      children: [cell(it.no, { align: AlignmentType.CENTER }), cell(it.penerangan)],
    })),
  ];
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows });
}

function aturcaraTable(day) {
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [cell("MASA", { bold: true, align: AlignmentType.CENTER }), cell("AKTIVITI", { bold: true, align: AlignmentType.CENTER })],
    }),
    ...day.aktiviti.map(a => new TableRow({
      children: [cell(a.masa, { align: AlignmentType.CENTER }), cell(a.aktiviti)],
    })),
  ];
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows });
}

function pendapatanTable(items) {
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        cell("BIL.", { bold: true, align: AlignmentType.CENTER }),
        cell("PERKARA", { bold: true, align: AlignmentType.CENTER }),
        cell("RM", { bold: true, align: AlignmentType.CENTER }),
        cell("KUANTITI", { bold: true, align: AlignmentType.CENTER }),
        cell("JUMLAH (RM)", { bold: true, align: AlignmentType.CENTER }),
      ],
    }),
  ];
  let total = 0;
  items.forEach((it, i) => {
    const sum = Number(it.jumlah) || (Number(it.rm) || 0) * (Number(it.kuantiti) || 0);
    total += sum;
    rows.push(new TableRow({
      children: [
        cell(`${i + 1}.`, { align: AlignmentType.CENTER }),
        cell(it.perkara || "-"),
        cell(money(it.rm), { align: AlignmentType.CENTER }),
        cell(String(it.kuantiti ?? "-"), { align: AlignmentType.CENTER }),
        cell(money(sum), { align: AlignmentType.CENTER }),
      ],
    }));
  });
  rows.push(new TableRow({
    children: [cell("", {}), cell("JUMLAH", { bold: true }), cell("", {}), cell("", {}), cell(money(total), { bold: true, align: AlignmentType.CENTER })],
  }));
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows });
}

function keperluanTable(items) {
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        cell("BIL.", { bold: true, align: AlignmentType.CENTER }),
        cell("PERKARA", { bold: true, align: AlignmentType.CENTER }),
        cell("KUANTITI", { bold: true, align: AlignmentType.CENTER }),
        cell("BAHAGIAN", { bold: true, align: AlignmentType.CENTER }),
        cell("TARIKH", { bold: true, align: AlignmentType.CENTER }),
      ],
    }),
    ...items.map((it, i) => new TableRow({
      children: [
        cell(`${i + 1}.`, { align: AlignmentType.CENTER }),
        cell(it.perkara || "-"),
        cell(it.kuantiti ?? "-", { align: AlignmentType.CENTER }),
        cell(it.bahagian || "-"),
        cell(it.tarikh || "-", { align: AlignmentType.CENTER }),
      ],
    })),
  ];
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows });
}

// ---------- builder ----------
async function buildDocx(data, outPath) {
  const kampus = (data.kampus || "Raub").trim();
  const headerLines = [
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "BERSAMA MENERAJUI ASPIRASI MAHASISWA", bold: true, size: 18, font: FONT })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `"${(data.namaProgram || "").toUpperCase()}"`, bold: true, size: 18, font: FONT })] }),
  ];

  const children = [];

  // ================= COVER =================
  children.push(p("", { breakBefore: false }));
  children.push(p(`Nombor PI: ${data.nomborPI || "-"}`, { bold: true, align: AlignmentType.RIGHT }));
  children.push(p("", {}));
  children.push(p("UNIVERSITI TEKNOLOGI MARA (UiTM)", { bold: true, align: AlignmentType.CENTER, size: 28 }));
  children.push(p(`CAWANGAN PAHANG, KAMPUS ${kampus.toUpperCase()}`, { bold: true, align: AlignmentType.CENTER, size: 28 }));
  children.push(p("", {}));
  const kerjasama = (data.kerjasama || "").trim();
  const adaKerjasama = kerjasama && !/^(-|tiada|x+)$/i.test(kerjasama);
  children.push(p("DISEDIAKAN OLEH", { bold: true, align: AlignmentType.CENTER }));
  children.push(p((data.kelab || "").toUpperCase(), { bold: true, align: AlignmentType.CENTER }));
  if (adaKerjasama) {
    children.push(p("DENGAN KERJASAMA", { bold: true, align: AlignmentType.CENTER }));
    children.push(p(kerjasama.toUpperCase(), { bold: true, align: AlignmentType.CENTER }));
  }
  children.push(p("", {}));
  children.push(p("KERTAS CADANGAN", { bold: true, align: AlignmentType.CENTER, size: 28 }));
  children.push(p(`"${(data.namaProgram || "").toUpperCase()}"`, { bold: true, align: AlignmentType.CENTER, size: 28 }));
  children.push(p(data.tarikh || "", { bold: true, align: AlignmentType.CENTER }));
  children.push(p(data.tempat || "", { bold: true, align: AlignmentType.CENTER }));

  // ================= 1.0 PENGENALAN =================
  children.push(p("1.0 PENGENALAN", { bold: true, align: AlignmentType.LEFT, breakBefore: true }));
  String(data.pengenalan || "").split(/\n\s*\n/).forEach(par => {
    const t = par.trim();
    if (t) children.push(p(t));
  });

  // ================= 2.0 OBJEKTIF =================
  children.push(p("2.0 OBJEKTIF", { bold: true, align: AlignmentType.LEFT, breakBefore: true }));
  (data.objektif || []).forEach((obj, i) => {
    children.push(new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 160, line: 360 },
      indent: { left: 720 },
      children: [new TextRun({ text: `2.${i + 1}\t${obj}`, size: 24, font: FONT })],
    }));
  });

  // ================= 3.0 MAKLUMAT PROGRAM =================
  children.push(p("3.0 MAKLUMAT PROGRAM", { bold: true, align: AlignmentType.LEFT, breakBefore: true }));
  const info = [
    ["3.1 ANJURAN", data.anjuran],
    ["3.2 TARIKH", data.tarikh],
    ["3.3 MASA", data.tarikhMasa],
    ["3.4 TEMPAT CADANGAN", data.tempat],
    ["3.5 PENGLIBATAN", data.peringkat],
    ["3.6 KUMPULAN SASARAN", data.kumpulanSasaran],
  ];
  info.forEach(([label, val]) => {
    if (!val) return;
    children.push(new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { before: 160, after: 120, line: 360 },
      children: [new TextRun({ text: `${label}`, bold: true, size: 24, font: FONT })],
    }));
    children.push(new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 200, line: 360 },
      indent: { left: 720 },
      children: [new TextRun({ text: String(val), size: 24, font: FONT })],
    }));
  });
  if (Array.isArray(data.tetamu) && data.tetamu.length) {
    children.push(subHeading("3.7 TETAMU JEMPUTAN"));
    data.tetamu.forEach((t, i) => {
      const prefix = data.tetamu.length > 1 ? `${i + 1}. ` : "";
      children.push(new Paragraph({
        alignment: AlignmentType.LEFT, spacing: { after: 120, line: 360 }, indent: { left: 720 },
        children: [new TextRun({ text: `${prefix}${t.nama || ""}`, bold: true, size: 24, font: FONT })],
      }));
      if (t.jawatan) children.push(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 60, line: 360 }, indent: { left: 720 }, children: [new TextRun({ text: t.jawatan, size: 24, font: FONT })] }));
      if (t.peranan) children.push(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 160, line: 360 }, indent: { left: 720 }, children: [new TextRun({ text: t.peranan, size: 24, font: FONT })] }));
    });
    children.push(subHeading("3.8 JAWATANKUASA PELAKSANA"));
    children.push(p("Lampiran I", { align: AlignmentType.LEFT, indent: {} }));
    children.push(subHeading("3.9 ATURCARA PROGRAM"));
    children.push(p("Lampiran II", { align: AlignmentType.LEFT }));
    children.push(subHeading("3.10 ANGGARAN PERBELANJAAN"));
    children.push(p("Lampiran III", { align: AlignmentType.LEFT }));
  } else {
    children.push(subHeading("3.7 JAWATANKUASA PELAKSANA"));
    children.push(p("Lampiran I", { align: AlignmentType.LEFT }));
    children.push(subHeading("3.8 ATURCARA PROGRAM"));
    children.push(p("Lampiran II", { align: AlignmentType.LEFT }));
    children.push(subHeading("3.9 ANGGARAN PERBELANJAAN"));
    children.push(p("Lampiran III", { align: AlignmentType.LEFT }));
  }

  // ================= 4.0 PEMETAAN PI =================
  children.push(p("4.0 PEMETAAN OBJEKTIF PROGRAM/AKTIVITI DENGAN PI BHEP", { bold: true, align: AlignmentType.LEFT, breakBefore: true }));
  if (Array.isArray(data.pemetaanPI) && data.pemetaanPI.length) {
    children.push(p(`Program ini menggunakan ${data.nomborPI || data.pemetaanPI.map(x => x.no).join(", ")}`, {}));
    children.push(pemetaanPiTable(data.pemetaanPI));
  }

  // ================= 5.0 SDG =================
  children.push(p("5.0 SASARAN SUSTAINABLE DEVELOPMENT GOALS (SDG)", { bold: true, align: AlignmentType.LEFT, breakBefore: true }));
  if (Array.isArray(data.sdg) && data.sdg.length) {
    data.sdg.forEach((s, i) => {
      children.push(new Paragraph({
        alignment: AlignmentType.LEFT, spacing: { before: 160, after: 80, line: 360 }, indent: { left: 720 },
        children: [new TextRun({ text: `5.${i + 1}\tSDG ${s.no}: ${s.nama}`, bold: true, size: 24, font: FONT })],
      }));
      children.push(new Paragraph({
        alignment: AlignmentType.JUSTIFIED, spacing: { after: 160, line: 360 }, indent: { left: 720 },
        children: [new TextRun({ text: s.penerangan || "", size: 24, font: FONT })],
      }));
    });
  }

  // ================= 6.0 PENUTUP =================
  children.push(p("6.0 PENUTUP", { bold: true, align: AlignmentType.LEFT, breakBefore: true }));
  String(data.penutup || "").split(/\n\s*\n/).forEach(par => {
    const t = par.trim();
    if (t) children.push(p(t));
  });

  // ================= LAMPIRAN I =================
  children.push(p("LAMPIRAN I", { bold: true, align: AlignmentType.CENTER, breakBefore: true }));
  children.push(p("JAWATANKUASA PELAKSANA", { bold: true, align: AlignmentType.CENTER }));
  children.push(p("", {}));
  (data.jawatankuasa || []).forEach(jk => {
    children.push(p(String(jk.jawatan || "").toUpperCase(), { bold: true, align: AlignmentType.CENTER, spacing: { after: 80 } }));
    children.push(p(jk.nama || "xxxxx", { align: AlignmentType.CENTER, spacing: { after: 200 } }));
  });

  // ================= LAMPIRAN II =================
  children.push(p("LAMPIRAN II", { bold: true, align: AlignmentType.CENTER, breakBefore: true }));
  children.push(p("ATURCARA PROGRAM", { bold: true, align: AlignmentType.CENTER }));
  children.push(p("", {}));
  (data.aturcara || []).forEach(day => {
    children.push(p(day.tarikh || "", { bold: true, align: AlignmentType.CENTER, spacing: { after: 120 } }));
    children.push(aturcaraTable(day));
    children.push(p("", {}));
  });

  // ================= LAMPIRAN III =================
  children.push(p("LAMPIRAN III", { bold: true, align: AlignmentType.CENTER, breakBefore: true }));
  children.push(p("ANGGARAN PERBELANJAAN", { bold: true, align: AlignmentType.CENTER }));
  children.push(p("JENIS PERBELANJAAN", { bold: true, align: AlignmentType.LEFT, spacing: { before: 240, after: 120 } }));

  const semuaItem = [];
  (data.perbelanjaan || []).forEach(kat => {
    const items = (kat.item || []).filter(it => it.perkara && it.perkara !== "-");
    if (!items.length) return;
    children.push(p(String(kat.kategori || "LAIN-LAIN").toUpperCase(), { bold: true, align: AlignmentType.LEFT, spacing: { before: 240, after: 120 } }));
    children.push(belanjaTable(items));
    items.forEach(it => semuaItem.push({ perkara: it.perkara, jumlah: (Number(it.rmUnit) || 0) * (Number(it.kuantiti) || 0) }));
    children.push(p("", {}));
  });

  // JUMLAH KESELURUHAN
  const grandTotal = semuaItem.reduce((s, it) => s + (it.jumlah || 0), 0);
  children.push(p("JUMLAH KESELURUHAN :", { bold: true, align: AlignmentType.LEFT, spacing: { before: 240, after: 120 } }));
  const ktRows = [
    new TableRow({
      tableHeader: true,
      children: [
        cell("BIL.", { bold: true, align: AlignmentType.CENTER }),
        cell("PERKARA", { bold: true, align: AlignmentType.CENTER }),
        cell("JUMLAH (RM)", { bold: true, align: AlignmentType.CENTER }),
      ],
    }),
    ...semuaItem.map((it, i) => new TableRow({
      children: [cell(`${i + 1}.`, { align: AlignmentType.CENTER }), cell(it.perkara), cell(money(it.jumlah), { align: AlignmentType.CENTER })],
    })),
    new TableRow({
      children: [cell("", {}), cell("JUMLAH KESELURUHAN", { bold: true }), cell(money(grandTotal), { bold: true, align: AlignmentType.CENTER })],
    }),
  ];
  children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: TABLE_BORDERS, rows: ktRows }));

  // ANGGARAN PENDAPATAN
  if (Array.isArray(data.pendapatan) && data.pendapatan.length && data.pendapatan.some(x => x.perkara && x.perkara !== "-")) {
    children.push(p("ANGGARAN PENDAPATAN", { bold: true, align: AlignmentType.LEFT, spacing: { before: 360, after: 120 } }));
    children.push(pendapatanTable(data.pendapatan));
  }

  // KEPERLUAN PROGRAM
  if (Array.isArray(data.keperluanProgram) && data.keperluanProgram.length && data.keperluanProgram.some(x => x.perkara && x.perkara !== "-")) {
    children.push(p("KEPERLUAN PROGRAM", { bold: true, align: AlignmentType.LEFT, spacing: { before: 360, after: 120 } }));
    children.push(keperluanTable(data.keperluanProgram));
  }

  // ================= SEKATAN TANDATANGAN =================
  children.push(p("Disediakan oleh,\t\t\t\tDisemak dan disahkan oleh,", { bold: true, align: AlignmentType.LEFT, breakBefore: true }));
  children.push(p("", {}));
  children.push(p("……………………………………\t\t\t……………………………………", {}));
  children.push(p((data.pengarahProgram || "NAMA PENUH").toUpperCase() + "\t\t\t\t" + (data.penasihatProgram || "NAMA PENASIHAT").toUpperCase(), { bold: true }));
  children.push(p("Pengarah Program\t\t\t\tPenasihat Program"));
  children.push(p("UiTM Cawangan Pahang\t\t\tUiTM Cawangan Pahang"));
  children.push(p(`Kampus ${kampus}\t\t\t\tKampus ${kampus}`));
  children.push(p("", {}));
  children.push(p("Pengesahan wakil pelajar oleh,", { bold: true }));
  children.push(p("", {}));
  children.push(p("……………………………………", {}));
  children.push(p("AMEEN HAITHAM BIN FAUZI", { bold: true }));
  children.push(p("Pengerusi"));
  children.push(p("Jawatankuasa Saringan Kertas Kerja Aktiviti Pelajar"));
  children.push(p("UiTM Cawangan Pahang"));
  children.push(p("Kampus Raub"));
  children.push(p("", {}));
  children.push(p("Kegunaan Pejabat HEP :", { bold: true }));
  children.push(p("Semakan oleh Pegawai HEP,\t\tSokongan oleh Penolong Rektor,", { bold: true }));
  children.push(p("", {}));
  children.push(p("……………………………………\t\t\t……………………………………", {}));
  children.push(p("AMIR ABDUL AZIM BIN JAMALUDIN\t\tDR. SAHARANI BIN ABDUL RASHID", { bold: true }));
  children.push(p("Penolong Pendaftar HEP\t\t\tPenolong Rektor"));
  children.push(p("UiTM Cawangan Pahang Kampus Raub\tUiTM Cawangan Pahang Kampus Raub"));
  children.push(p("", {}));
  children.push(p("Diluluskan / Disokong untuk kelulusan jawatankuasa,", { bold: true }));
  children.push(p("", {}));
  children.push(p("……………………………………", {}));
  children.push(p("DR. HAJI MOHD KAMAL AZMAN BIN JUSOH", { bold: true }));
  children.push(p("Timbalan Rektor Hal Ehwal Pelajar"));
  children.push(p("UiTM Cawangan Pahang"));

  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    headers: { default: new Header({ children: headerLines }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 20, font: FONT })] })] }) },
    sections: [{
      properties: {
        page: {
          margin: { top: 1134, bottom: 1134, left: 1418, right: 1134 },
          pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
        },
      },
      children,
    }],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buffer);
  return outPath;
}

module.exports = { buildDocx };
