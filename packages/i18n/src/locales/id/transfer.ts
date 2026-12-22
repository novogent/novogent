import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Pindahkan dan serahkan",
  intro: "Pindahkan ruang kerja ini ke instalasi Novogent lain, atau serahkan kepada orang lain.",
  settings: {
    title: "Pengaturan ruang kerja",
    explain:
      "Kebijakan operasional, tujuan dan proyek, jalur pelaporan setiap Bot beserta hal yang diurusnya, dan anggaran, semuanya dalam satu file. Novogent lain mengimpornya sebagai perubahan dari pemiliknya. Setiap perubahan tercatat di riwayat perubahan dan bisa diurungkan. Data orang, jabatan, dan riwayat tetap di sini.",
    export: "Ekspor pengaturan",
    exporting: "Mengekspor…",
    exportFailed: "Gagal mengekspor pengaturan. Coba lagi.",
    import: "Impor pengaturan",
    importing: "Mengimpor…",
    ownerOnly: "Hanya pemilik yang bisa mengimpor pengaturan.",
    notSettings: "Itu bukan file pengaturan Novogent.",
    tooLong: "Kebijakan operasional di file itu terlalu panjang untuk instruksi Bot.",
    unreachable:
      "Saat ini data Bot tidak bisa dibaca, jadi tidak ada yang diimpor. Coba lagi sebentar lagi.",
    importFailed: "Gagal mengimpor pengaturan. Coba lagi.",
    done: "Pengaturan diimpor.",
    broughtIn: "Yang diimpor: {{list}}.",
    nothing: "Ruang kerja ini sudah memakai pengaturan tersebut.",
    match:
      "Belum ada yang berubah. Pilih Bot yang berbeda di sini untuk setiap Bot dari file. Bot dengan ID yang cocok memakai pengaturannya dari file.",
    choose: "Pilih Bot",
    notEnough:
      "Bot yang tersedia tidak cukup. Hubungkan komputernya atau impor file Bot yang belum ada, lalu pilih lagi file pengaturannya.",
    cycle: "Jalur pelaporan ini membentuk lingkaran. Periksa pilihan Bot dan struktur tim.",
    summary: {
      policy: "kebijakan operasional",
      goals_other: "{{count}} tujuan",
      projects_other: "{{count}} proyek",
      bots_other: "jalur pelaporan dan data {{count}} Bot",
      budgets_other: "{{count}} anggaran",
    },
  },
  bots: {
    title: "Bot",
    explain:
      "Setiap Bot dipindahkan sebagai file tersendiri, lengkap dengan instruksi, memori, keahlian, dan rutinitasnya. Kunci dan info login tetap di sini.",
    export: "Ekspor",
    exportFailed: "Gagal mengekspor {{name}}. Coba lagi.",
    import: "Impor file Bot",
  },
  owner: {
    title: "Pemilik",
    you: "Anda salah satu pemilik instalasi ini: mengundang orang, mengubah kebijakan dan anggaran, serta menjawab pertanyaan Bot untuk pemilik.",
    member:
      "Pemilik mengundang orang, mengubah kebijakan dan anggaran, serta menjawab pertanyaan Bot untuk pemilik.",
    unknown: "Saat ini daftar pemilik tidak bisa dibaca.",
    nobody: "Undang seseorang dulu: hanya orang yang punya akun yang bisa menjadi pemilik.",
    switch: "{{name}} adalah pemilik",
    last: "Instalasi ini harus punya setidaknya satu pemilik.",
    made: "{{name}} kini menjadi pemilik.",
    removed: "{{name}} kini menjadi anggota.",
    failed: "Gagal mengubahnya. Coba lagi.",
  },
  webhooks: {
    title: "Webhook yang perlu secret baru",
    explain:
      "Seseorang yang sudah bukan pemilik tahu secret webhook ini dan masih bisa memulai rutinitasnya. Buka satu per satu, buat secret baru, lalu tempel di layanan yang memanggilnya.",
    unknown: "Saat ini tidak bisa memeriksa webhook mana yang perlu secret baru.",
  },
};
