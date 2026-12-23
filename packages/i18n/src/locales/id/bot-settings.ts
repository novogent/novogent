import type { Translated } from "../../translation";

export const botSettings: Translated = {
  row: "Cara kerja {{name}}",
  rowNote: "Batas, kecepatan, dan lainnya",
  title: "Cara kerja {{name}}",
  intro:
    "Hermes sudah memilih nilai yang baik untuk semua ini. Ubah hanya jika ada yang terasa kurang. Perubahan berlaku di chat baru berikutnya atau saat Hermes membuka lagi chat ini.",
  loadError: "Gagal memuat pengaturan. Pastikan Hermes berjalan, lalu coba lagi.",
  groups: {
    work: "Berapa lama bekerja",
    summary: "Meringkas chat panjang",
    helpers: "Asisten",
    time: "Batas waktu",
    speed: "Kecepatan",
    channels: "Di aplikasi pesan",
  },
  summaryNote: "Perubahan di sini berlaku mulai pesan berikutnya.",
  helpersNote:
    "Asisten adalah salinan Bot yang mengerjakan bagian-bagian tugas besar secara bersamaan.",
  known: {
    maxTurns: "Langkah per pesan",
    maxTurnsNote:
      "Setiap alat yang dipakai Bot dihitung satu langkah. Bot berhenti saat mencapai batas.",
    runBudget: "Waktu per pesan",
    runBudgetNote: "Menjelang akhir waktu ini, Bot diminta merampungkan pekerjaannya.",
    summarize: "Ringkas chat panjang",
    summarizeNote:
      "Pesan lama dijadikan ringkasan, jadi chat tidak pernah terlalu panjang untuk model.",
    summarizeAt: "Ringkas saat memori model",
    summarizeAtNote: "Model dengan memori kecil menunggu sampai setidaknya 75% terisi.",
    helpersAtOnce: "Asisten yang bekerja bersamaan",
    helpersAtOnceNote: "Makin banyak asisten, makin cepat selesai dan makin besar biayanya.",
    helperSteps: "Langkah per asisten",
    helperStepsNote: "Asisten berhenti saat mencapai batas.",
    questionWait: "Menunggu jawaban Anda",
    questionWaitNote:
      "Saat Bot mengajukan pertanyaan, Bot lanjut tanpa jawaban Anda setelah waktu ini.",
    helperIdle: "Menunggu asisten yang macet",
    helperIdleNote: "Asisten yang tidak ada kemajuan selama ini akan dihentikan.",
    fast: "Balasan cepat",
    fastNote: "Hanya sebagian model yang bisa menjawab lebih cepat, dan biasanya lebih mahal.",
    streaming: "Tampilkan balasan selagi ditulis",
    streamingNote:
      "Berlaku setelah aplikasi pesan dimulai ulang. Hanya sebagian aplikasi yang bisa menampilkannya.",
    interim: "Beri tahu apa yang sedang dikerjakan",
    interimNote:
      "Pesan singkat selama Bot bekerja, sebelum jawaban akhirnya. Berlaku juga di Novogent.",
    footer: "Tambahkan detail di bawah balasan",
    footerNote: "Satu baris berisi nama model dan seberapa penuh memorinya.",
  },
  fast: {
    off: "Nonaktif",
    fast: "Selalu",
    auto: "Awal setiap balasan",
    cold: "Balasan pertama di chat",
  },
  noLimit: "Tanpa batas",
  steps_other: "{{count}} langkah",
  helpers_other: "{{count}} asisten",
  full: "{{percent}} terisi",
  standard: "Default Hermes: {{value}}",
  reset: "Kembali ke default",
  resetNamed: "Kembalikan “{{setting}}” ke default",
  saved: "“{{setting}}” disimpan.",
  applies: {
    now: "Berlaku mulai pesan berikutnya.",
    nextSession: "Berlaku di chat baru berikutnya atau saat Hermes membuka lagi chat ini.",
    messagingRestart: "Berlaku setelah aplikasi pesan dimulai ulang.",
  },
  undo: "Urungkan",
  undone: "Diurungkan. Pengaturan kembali seperti semula.",
  failed: "Gagal menyimpan pengaturan. Coba lagi.",
  refused: "Hermes tidak menerima nilai ini.",
  changes: "Riwayat perubahan",
  advanced: {
    title: "Lanjutan",
    note: "Semua pengaturan Hermes lainnya, dengan istilah dari Hermes sendiri. Nilai yang salah bisa membuat Bot berhenti berfungsi.",
    search: "Cari di semua pengaturan",
    none: "Tidak ada pengaturan yang cocok dengan kata-kata ini.",
    more_other: "Ada {{count}} hasil. Tambahkan kata untuk mempersempitnya.",
    failed: "Gagal mencari pengaturan. Coba lagi.",
    elsewhere: "Di halaman lain",
    locked: "Terkunci",
    secret: "Rahasia",
    parts: "Beberapa nilai",
    on: "Aktif",
    off: "Nonaktif",
    empty: "Kosong",
    value: "Nilai",
    listHint: "Satu per baris.",
    anyHint: "Teks, angka, true, atau false. Kosongkan jika tidak ada.",
    notNumber: "Masukkan angka.",
    save: "Simpan",
    openPage: "Buka halaman itu",
    held: {
      action: "Pengaturan ini punya tempat sendiri di Novogent, jadi diubah di sana.",
      secret:
        "Isinya kata sandi atau kunci, jadi tidak pernah ditampilkan. Kata sandi ditambahkan di halaman Kata sandi Bot ini.",
      shape: "Pengaturan ini terdiri dari beberapa nilai, jadi tidak bisa diubah di sini.",
      bot: "Bot tidak bisa mengubah ini.",
    },
    guard: {
      approvals:
        "Ini menentukan apa yang dijalankan Bot tanpa bertanya. Aturannya ada di kebijakan perusahaan Anda.",
      allowedCommands:
        "Perintah di daftar ini berjalan tanpa bertanya. Anda menambahkannya saat menjawab permintaan Bot.",
      container:
        "Ini akan membuat perintah Bot bisa keluar dari ruang tertutup tempatnya berjalan.",
      suggestions:
        "Novogent tidak menampilkan saran pesan, jadi setiap saran hanya akan menambah biaya.",
      apiHost: "Bagian Hermes ini dipakai oleh Novogent sendiri.",
      remoteAccess:
        "Ini akan membuka jalan masuk lain ke komputer. Siapa yang bisa masuk ditentukan akses jarak jauh di Pengaturan.",
      skillWords:
        "Novogent menjaga nilai ini cukup besar agar Bot tahu kapan memakai setiap keahlian.",
    },
  },
};
