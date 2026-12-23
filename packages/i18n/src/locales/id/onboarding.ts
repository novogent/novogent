import type { Translated } from "../../translation";

export const onboarding: Translated = {
  skip: "Lewati",
  welcome: {
    title: "Kenalan dengan Novogent",
    body: "Bot yang bekerja untuk Anda, langsung di komputer sendiri.",
    start: "Mulai",
  },
  look: {
    title: "Sesuaikan dengan selera Anda",
    body: "Pilih bahasa dan penampilan. Keduanya bisa diubah kapan saja di Pengaturan.",
    detected: "Diambil dari bahasa perangkat ini.",
    fallback:
      "Novogent belum tersedia dalam bahasa perangkat ini, jadi dimulai dalam bahasa Inggris.",
    continue: "Lanjut",
  },
  ready: {
    title: "Sedang disiapkan",
    body: "Menghubungkan Novogent ke Hermes.",
    slow: "Masih berjalan. Pertama kali dijalankan, prosesnya bisa memakan waktu satu atau dua menit.",
    failedTitle: "Tidak bisa terhubung ke Hermes",
    failedBody:
      "Server Novogent tidak bisa terhubung ke Hermes. Pastikan Hermes berjalan, lalu coba lagi.",
    retry: "Coba lagi",
    later: "Lewati dulu",
  },
  connect: {
    title: "Hubungkan model",
    body: "Bot Anda perlu model untuk berpikir. Modelnya bisa diganti kapan saja di Pengaturan.",
    checking: "Memeriksa apakah Hermes bisa memakainya…",
    unusable:
      "{{name}} sudah terhubung, tetapi Hermes belum bisa memakainya. Coba cara lain, atau lewati dan selesaikan nanti di Pengaturan.",
    unusableUnnamed:
      "Layanan itu sudah terhubung, tetapi Hermes belum bisa memakainya. Coba cara lain, atau lewati dan selesaikan nanti di Pengaturan.",
    unreachable:
      "Tidak bisa terhubung ke Hermes untuk memeriksa model. Pastikan Hermes berjalan, lalu coba lagi.",
    localUnsupported: "Hermes ini tidak bisa menjalankan model di server ini. Pilih cara lain.",
    localEmpty: "Hermes tidak punya model yang muat di server ini. Pilih cara lain.",
    localStarting: "Memulai unduhan…",
  },
  name: {
    title: "Bot Anda mau diberi nama apa?",
    body: "Ini Bot pertama yang Anda ajak chat. Namanya bisa diganti kapan saja.",
  },
  purpose: {
    title: "Novogent akan Anda pakai untuk apa?",
    body: "Pilihan ini menentukan susunan menu dan chat pertama dengan Bot Anda. Semua fitur tetap bisa dipakai.",
    personal: {
      title: "Asisten pribadi",
      body: "Merencanakan hari dan mengingat urusan saya.",
    },
    study: {
      title: "Belajar dan riset",
      body: "Merapikan bahan bacaan dan mencatat yang saya pelajari.",
    },
    freelance: {
      title: "Freelance dan proyek",
      body: "Mengelola pekerjaan klien dan tenggatnya.",
    },
    company: {
      title: "Perusahaan dan tim",
      body: "Berbagi pekerjaan dengan tim dan Bot saya.",
    },
    custom: {
      title: "Lainnya",
      body: "Menceritakan rencana saya kepada Bot.",
    },
  },
  done: {
    title: "{{name}} sudah siap",
    body: "Beri tahu Bot Anda apa yang ingin dibantu lebih dulu.",
    meet: "Kenalan dengan {{name}}",
    needsModel: "Hubungkan model di Pengaturan agar Bot Anda bisa membalas.",
    start: "Mulai chat",
    lookFailed:
      "Gagal memberi nama dan penampilan untuk Bot utama. Anda bisa mengubahnya di halaman Bot itu.",
    setupFailed: "{{name}} gagal memulai percakapan. Coba lagi, atau lewati untuk membuka chat.",
  },
  arrived: {
    title_other: "Bot Anda sudah di sini",
    withChats: "{{who}} ikut pindah, lengkap dengan semua chat.",
    ready_other: "{{who}} siap diajak chat.",
    more_other: "{{count}} lainnya",
    faces: "+{{count}}",
    counts: "{{bots}} · {{chats}}",
    bots_other: "{{count}} Bot",
    chats_other: "{{count}} chat",
    chatsCapped: "100+ chat",
    openChat: "Mulai chat",
    openRoster: "Lihat Bot Anda",
  },
  waiting: {
    title: "Ruang kerja Anda masih disiapkan",
    body: "Orang yang menyiapkan Novogent belum selesai. Halaman ini lanjut sendiri setelah semuanya siap.",
    model: "Yang belum ada: model untuk Bot berpikir.",
    bot: "Bot utama masih disiapkan.",
    lookAround: "Lihat-lihat dulu",
  },
};
