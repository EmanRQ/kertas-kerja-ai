// Rule-based PI & SDG mapper (percuma, tanpa AI)
// Tugas: cadangkan padanan PI HEP 2026 & SDG daripada teks projek menggunakan kamus kata kunci.
// AI kemudian hanya perlu SEMAK cadangan ini (double-check) — jimat kuota & masa.

const PI_KEYWORDS = {
  "KPIB01": ["usahawan", "keusahawanan", "perniagaan", "entrepreneur", "startup", "peniaga", "bisnes"],
  "KPIB02": ["jualan", "pasar", "bazar", "gerai", "jual", "merchandise"],
  "KPIB03": ["pembiayaan", "geran", "pelabur", "pitching", "dana usahawan", "modal"],
  "KPIB04": ["kolaborasi", "industri", "mou", "moa", "perkongsian industri", "syarikat", "korporat industri"],
  "KPIB05": ["tenaga pengajar", "pensyarah keusahawanan", "mentor industri"],
  "KPIB07": ["inovasi", "teknologi", "aplikasi", "robotik", "dron", "iot", "koding", "sains data", "artificial intelligence", "kecerdasan buatan", "digital"],
  "KPIB08": ["khidmat masyarakat", "sukarela", "sukarelawan", "volunteer", "komuniti", "kampung", "pembersihan", "kebajikan masyarakat", "gotong-royong", "bakti"],
  "KPIB09": ["kepimpinan", "leadership", "pemimpin", "ketua", "tamu", "mksb", "mkd", "mki", "mkp", "kursus kepimpinan", "aspirasi kepimpinan", "pengurusan organisasi"],
  "KPIB10": ["komunikasi", "pengucapan awam", "pengacara", "emcee", "wacana", "debat", "forum", "public speaking", "bahasa inggeris", "pembentangan", "presentasi"],
  "KPIB11": ["sijil", "pensijilan", "bersijil", "certification", "bertauliah", "kemahiran bersijil"],
  "KPIB13": ["kebudayaan", "budaya", "kesusasteraan", "sajak", "puisi", "teater", "muzik", "tarian", "dikir", "seni", "kraf", "daken"],
  "KPIB14": ["patriotik", "patriotisme", "kemerdekaan", "negaraku", "cinta negara", "nilai murni", "budi", "idart", "esi", "3r", "kenegaraan"],
  "KPIB15": ["kesejahteraan", "well-being", "wellbeing", "kesihatan mental", "emosi", "stres", "kaunseling", "sedar diri", "kesihatan", "cergas", "motivasi"],
  "KPIB16": ["usaha taqwa mulia", "aspirasi utama", "usaha", "taqwa", "mulia", "religion race royal", "agama bangsa", "institusi diraja"],
  "KPIB17": ["sukan", "olahraga", "futsal", "bola", "badminton", "kejohanan", "sporting", "e-sport", "permainan", "rebak"],
};

const SDG_KEYWORDS = {
  1: ["kemiskinan", "miskin", "asnaf", "bantuan kewangan"],
  2: ["kebuluran", "makanan percuma", "bantuan makanan", "pertanian", "ketidakcukupan makanan"],
  3: ["kesihatan", "mental", "penyakit", "gaya hidup sihat", "kesejahteraan", "kaunseling", "pemeriksaan", "denggi"],
  4: ["pendidikan", "pembelajaran", "bengkel", "ilmu", "kemahiran", "latihan", "akademik", "tuisyen", "kelas", "seminar", "kertas kerja", "laporan"],
  5: ["wanita", "perempuan", "gender", "kesaksamaan jantina"],
  6: ["air", "sanitasi", "kebersihan air"],
  7: ["tenaga", "elektrik", "solar", "tenaga hijau"],
  8: ["pekerjaan", "kerjaya", "ekonomi", "employability", "graduan", "keusahawanan", "interaktif pekerja"],
  9: ["inovasi", "teknologi", "infrastruktur", "industri", "digitalisasi", "aplikasi", "automasi"],
  10: ["ketidaksamaan", "oku", "kurang berkemampuan", "inklusif", "golongan berpendapatan rendah", "anak yatim"],
  11: ["komuniti", "bandar", "kampung", "masyarakat", "kolej", "persekitaran kediaman"],
  12: ["kitar semula", "plastik", "sisa", "penggunaan bertanggungjawab", "amalan hijau"],
  13: ["alam sekitar", "iklim", "karbon", "pemanasan", "hijau", "penjagaan alam"],
  14: ["laut", "marin", "ikan", "ekosistem air"],
  15: ["hutan", "pokok", "tanam", "hidupan liar", "landskap", "taman"],
  16: ["institusi", "telus", "keadilan", "tadbir urus", "organisasi", "dialog", "resolusi", "pengurusan"],
  17: ["perkongsian", "kerjasama", "kolaborasi", "mou", "rangkaian", "gabungan"],
};

function scoreText(text, keywords) {
  const t = " " + text.toLowerCase() + " ";
  let score = 0;
  let hit = [];
  for (const kw of keywords) {
    const re = new RegExp(`(^|[^a-z])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i");
    if (re.test(t)) {
      score += kw.length > 8 ? 2 : 1;
      hit.push(kw);
    }
  }
  return { score, hit };
}

function projectText(form) {
  return [
    form.namaProgram, form.tujuan, form.sasaran, form.kategori,
    form.masalah, form.penyelesaian, form.catatan, form.bajet, form.nota,
  ].filter(Boolean).join(" ");
}

function suggestPI(form, top = 3) {
  const text = projectText(form);
  if (!text.trim()) return [];
  return Object.entries(PI_KEYWORDS)
    .map(([no, kws]) => {
      const { score, hit } = scoreText(text, kws);
      return { no, skor: score, sebab: hit.slice(0, 3) };
    })
    .filter(x => x.skor > 0)
    .sort((a, b) => b.skor - a.skor)
    .slice(0, top);
}

function suggestSDG(form, top = 3) {
  const text = projectText(form);
  if (!text.trim()) return [];
  return Object.entries(SDG_KEYWORDS)
    .map(([no, kws]) => {
      const { score, hit } = scoreText(text, kws);
      return { no: `SDG ${no}`, skor: score, sebab: hit.slice(0, 3) };
    })
    .filter(x => x.skor > 0)
    .sort((a, b) => b.skor - a.skor)
    .slice(0, top);
}

module.exports = { suggestPI, suggestSDG };
