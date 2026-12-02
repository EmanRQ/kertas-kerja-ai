// Rujukan: PI HEP 2026 (daripada "PI 2026 LATEST.pdf") + 17 SDG standard
// Senarai ringkas untuk membantu AI memetakan objektif program kepada PI & SDG.

const PI_HEP_2026 = [
  { code: "KPIB01", name: "Bilangan graduan yang menceburkan diri dalam bidang keusahawanan serta mewujudkan peluang pekerjaan (berdasarkan takrifan SKPG)." },
  { code: "KPIB02", name: "Jumlah keseluruhan jualan usahawan pelajar yang mencapai sekurang-kurangnya RM109,500 setahun." },
  { code: "KPIB03", name: "Jumlah syarikat, perusahaan atau projek perniagaan yang dibiayai oleh pemodal awal, pemodal teroka, entiti pendanaan awam, geran agensi kerajaan, dan hadiah pertandingan pitching berkaitan keusahawanan." },
  { code: "KPIB04", name: "Bilangan projek berimpak yang dilaksanakan hasil daripada kolaborasi dan disahkan melalui dokumen rasmi (Tempatan/Antarabangsa)." },
  { code: "KPIB05", name: "Bilangan tenaga pengajar yang menyumbang kepada ekosistem keusahawanan." },
  { code: "KPIB07", name: "Jumlah pelajar yang memanfaatkan projek inovasi atau teknologi." },
  { code: "KPIB08", name: "Number of students participated in volunteerism programmes (keterlibatan komuniti, inisiatif kemampanan atau projek impak sosial, selari dengan Model Mahasiswa Terbilang)." },
  { code: "KPIB09", name: "Number of leadership programmes (program kepimpinan berasaskan modul TAMU: MKSB, MKD, MKI, MKP, Modul Kenegaraan, AKM, IIM)." },
  { code: "KPIB10", name: "Number of communication skill related programmes (program yang meningkatkan kemahiran komunikasi pelajar secara atas talian/fizikal, selari MMT)." },
  { code: "KPIB11", name: "Number of value-added programmes with certification by an authorised organisation (program bersijil oleh UiTM atau badan luar)." },
  { code: "KPIB13", name: "Number of students involved in cultural programmes (program kebudayaan bagi memupuk kenegaraan, identiti bangsa dan nilai berdasarkan DAKEN 2021)." },
  { code: "KPIB14", name: "Number of programme/module related to patriotism & ESI-IDART and Model BUDI initiatives (program memupuk patriotisme dan nilai ESI-IDART serta Model BUDI)." },
  { code: "KPIB15", name: "Number of programme related to student well-being (program kesejahteraan pelajar: mental, emosi, fizikal, sosial dan kesihatan)." },
  { code: "KPIB16", name: "Inisiatif pemerkasaan Usaha, Taqwa, Mulia (Modul Aspirasi UTAMA 1-6 serta penghayatan konsep 3R - Religion, Race, Royal)." },
  { code: "KPIB17", name: "Number of students involved in Sporting Campus activities (sebagai peserta, sukarelawan dan penganjur)." },
];

const SDG_LIST = [
  { no: 1,  name: "No Poverty" },
  { no: 2,  name: "Zero Hunger" },
  { no: 3,  name: "Good Health and Well-Being" },
  { no: 4,  name: "Quality Education" },
  { no: 5,  name: "Gender Equality" },
  { no: 6,  name: "Clean Water and Sanitation" },
  { no: 7,  name: "Affordable and Clean Energy" },
  { no: 8,  name: "Decent Work and Economic Growth" },
  { no: 9,  name: "Industry, Innovation and Infrastructure" },
  { no: 10, name: "Reduced Inequalities" },
  { no: 11, name: "Sustainable Cities and Communities" },
  { no: 12, name: "Responsible Consumption and Production" },
  { no: 13, name: "Climate Action" },
  { no: 14, name: "Life Below Water" },
  { no: 15, name: "Life on Land" },
  { no: 16, name: "Peace, Justice and Strong Institutions" },
  { no: 17, name: "Partnerships for the Goals" },
];

module.exports = { PI_HEP_2026, SDG_LIST };
